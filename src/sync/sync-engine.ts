import NetInfo from "@react-native-community/netinfo";
import type { SqlExecutor } from "@/db/types";
import { outboxCounts, retryNow, type OutboxCounts } from "./outbox";
import { pushPending, type PushTransport } from "./push";

export interface SyncState extends OutboxCounts {
  online: boolean;
  syncing: boolean;
}

export interface SyncEngineOptions {
  deviceId: string;
  transport: PushTransport;
  now?: () => number;
}

type Listener = (state: SyncState) => void;

/**
 * Dispara o envio da fila: logo depois de cada ação, ao reconectar e no horário da próxima
 * tentativa. Um envio por vez; um pedido no meio de outro só agenda mais uma rodada.
 */
export class SyncEngine {
  private state: SyncState = {
    online: true,
    syncing: false,
    pending: 0,
    rejected: 0,
    nextAttemptAt: null,
    lastError: null,
  };
  private listeners = new Set<Listener>();
  private running: Promise<void> | null = null;
  private again = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private unsubscribeNetInfo: (() => void) | null = null;
  private readonly now: () => number;

  constructor(
    private readonly db: SqlExecutor,
    private readonly options: SyncEngineOptions,
  ) {
    this.now = options.now ?? Date.now;
  }

  start(): void {
    this.unsubscribeNetInfo = NetInfo.addEventListener((net) => {
      const online = net.isConnected === true && net.isInternetReachable !== false;
      const reconnected = online && !this.state.online;
      this.update({ online });
      if (reconnected) {
        void retryNow(this.db).then(() => this.kick());
      }
    });
    void this.kick();
  }

  stop(): void {
    this.unsubscribeNetInfo?.();
    this.unsubscribeNetInfo = null;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  /** Pede um envio. Devolve quando a rodada (e as que ela agendou) terminar. */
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
          await pushPending(this.db, {
            deviceId: this.options.deviceId,
            transport: this.options.transport,
            now: this.now,
          });
        }
      } finally {
        this.update({ syncing: false, ...(await outboxCounts(this.db)) });
      }
    } while (this.again);
    this.scheduleNext();
  }

  private scheduleNext(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const { pending, nextAttemptAt, online } = this.state;
    if (!online || pending === 0 || nextAttemptAt === null) return;
    const delay = Math.max(0, nextAttemptAt - this.now());
    this.timer = setTimeout(() => void this.kick(), delay);
  }

  private update(patch: Partial<SyncState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener(this.state);
  }
}
