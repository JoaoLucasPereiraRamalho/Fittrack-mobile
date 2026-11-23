import NetInfo from "@react-native-community/netinfo";
import {
  nextOutboxAttemptAt,
  outboxSummary,
  retryOutboxNow,
  type LocalDatabase,
  type OutboxSummary,
} from "@/db";
import { pullChanges, type PullReport } from "./pull";
import { flushPendingMessages, type MessageReport } from "./messages";
import { pushPending, type PushDeps, type SessionSummary } from "./push";

export interface SyncState extends OutboxSummary {
  online: boolean;
  syncing: boolean;
}

export type SyncListener = (state: SyncState) => void;
export type SummaryListener = (summary: SessionSummary) => void;

/** Rodada de segurança, além dos gatilhos (ação, reconexão, abrir o app, próxima tentativa). */
export const PERIODIC_SYNC_MS = 5 * 60_000;

/**
 * Dispara o envio da fila: depois de cada ação, ao reconectar, ao abrir/voltar ao app, ao
 * finalizar a sessão, a cada poucos minutos e no horário da próxima tentativa. Um envio por vez;
 * um pedido durante outro só agenda mais uma rodada.
 */
export class SyncEngine {
  private state: SyncState = {
    online: true,
    syncing: false,
    pending: 0,
    rejected: 0,
    blocked: 0,
    lastError: null,
  };
  private listeners = new Set<SyncListener>();
  private summaryListeners = new Set<SummaryListener>();
  private running: Promise<void> | null = null;
  private again = false;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private periodic: ReturnType<typeof setInterval> | null = null;
  private unsubscribeNetInfo: (() => void) | null = null;

  constructor(
    private readonly deps: Partial<PushDeps> & {
      database?: LocalDatabase;
      /** Depois de enviar, traz o que mudou no servidor (FT-35). */
      pull?: () => Promise<PullReport>;
      /** Mensagens do chat escritas offline (FT-51). */
      messages?: () => Promise<MessageReport>;
    } = {},
  ) {}

  start(): void {
    if (this.unsubscribeNetInfo) return;
    this.unsubscribeNetInfo = NetInfo.addEventListener((net) => {
      const online = net.isConnected !== false && net.isInternetReachable !== false;
      const reconnected = online && !this.state.online;
      this.update({ online });
      if (reconnected) void retryOutboxNow(this.deps.database).then(() => this.kick());
    });
    this.periodic = setInterval(() => void this.kick(), PERIODIC_SYNC_MS);
    void this.kick();
  }

  stop(): void {
    this.unsubscribeNetInfo?.();
    this.unsubscribeNetInfo = null;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.periodic) clearInterval(this.periodic);
    this.retryTimer = null;
    this.periodic = null;
  }

  get current(): SyncState {
    return this.state;
  }

  subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  onSessionSummary(listener: SummaryListener): () => void {
    this.summaryListeners.add(listener);
    return () => this.summaryListeners.delete(listener);
  }

  /** Tenta já (botão "tentar de novo"), sem esperar a espera crescente. */
  async retryNow(): Promise<void> {
    await retryOutboxNow(this.deps.database);
    await this.kick();
  }

  /** Pede um envio. Resolve quando a rodada (e as que ela agendou) terminar. */
  kick(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.run().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async run(): Promise<void> {
    do {
      this.again = false;
      this.update({ syncing: true });
      try {
        if (this.state.online) {
          const report = await pushPending(this.deps);
          for (const summary of report.summaries) {
            for (const listener of this.summaryListeners) listener(summary);
          }
          await (this.deps.messages ?? flushPendingMessages)().catch(() => undefined);
          // Só depois do envio: o servidor já tem o que o aparelho fez e pode mandar o resto.
          if (!report.failed)
            await (this.deps.pull ?? pullChanges)().catch(() => undefined);
        }
      } catch {
        // Falha do próprio aparelho (SQLite): a fila continua e a rodada periódica tenta de novo.
      } finally {
        this.update({ syncing: false, ...(await outboxSummary(this.deps.database)) });
      }
    } while (this.again);
    await this.scheduleNext();
  }

  /** Acorda no horário da próxima tentativa gravado na cabeça da fila (espera crescente). */
  private async scheduleNext(): Promise<void> {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    if (!this.state.online || this.state.pending === 0) return;
    const at = await nextOutboxAttemptAt(this.deps.database);
    if (at === null) return;
    const now = (this.deps.now ?? Date.now)();
    this.retryTimer = setTimeout(() => void this.kick(), Math.max(0, at - now));
  }

  private update(patch: Partial<SyncState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener(this.state);
  }
}
