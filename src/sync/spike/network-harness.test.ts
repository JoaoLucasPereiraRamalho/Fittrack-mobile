/// <reference types="node" />
import { writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import {
  createConnection,
  createServer,
  type AddressInfo,
  type Server,
  type Socket,
} from "node:net";
import { ApiError } from "@/api/errors";
import type { SyncPushRequest, SyncPushResponse } from "@/api/sync";
import { migrate } from "@/db/migrate";
import { newId } from "@/lib/ids";
import { NodeSqliteDatabase } from "@/test/node-sqlite-database";
import { outboxCounts, retryNow } from "../outbox";
import { pushPending } from "../push";
import {
  uploadNextTransaction,
  type CrudLike,
  type CrudTransactionLike,
  type UploadSource,
} from "../spike-powersync/upload";
import { SPIKE_FIXTURE, SPIKE_TOTAL_SETS } from "./fixture";
import {
  finishWorkout,
  recordNextSet,
  SPIKE_MIGRATIONS,
  startWorkout,
} from "./workout";

/**
 * FT-5, Parte 4: repete 50 vezes "registrar 20 séries, cortar a rede no meio, reconectar" contra a
 * API real (branch spike/sync) e conta séries perdidas e duplicadas no servidor. A rede passa por
 * um proxy TCP que recusa conexões (modo avião) ou derruba a conexão depois que o servidor já
 * respondeu (resposta perdida). Só roda com a API no ar:
 *
 *   SPIKE_HARNESS_API_URL=http://127.0.0.1:3000/v1 pnpm jest src/sync/spike/network-harness
 *
 * Opcionais: SPIKE_HARNESS_RUNS (50), SPIKE_HARNESS_SEED (2026), SPIKE_HARNESS_OUT (arquivo .md).
 */
const API_URL = process.env.SPIKE_HARNESS_API_URL;
const RUNS = Number(process.env.SPIKE_HARNESS_RUNS ?? 50);
const SEED = Number(process.env.SPIKE_HARNESS_SEED ?? 2026);
const OUT = process.env.SPIKE_HARNESS_OUT;
const DEVICE_ID = "0193f000-0000-7000-8000-0000000000cc";

const describeIfApi = API_URL ? describe : describe.skip;

/** Gerador com semente, para repetir exatamente os mesmos cortes. */
function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Proxy entre o cliente e a API. offline recusa conexões; dropResponses derruba as próximas respostas. */
class FlakyProxy {
  offline = false;
  dropResponses = 0;
  requests = 0;
  refused = 0;
  dropped = 0;
  private server: Server | null = null;
  port = 0;

  constructor(
    private readonly targetHost: string,
    private readonly targetPort: number,
  ) {}

  async start(): Promise<void> {
    this.server = createServer((client) => this.handle(client));
    await new Promise<void>((resolve) => this.server?.listen(0, "127.0.0.1", resolve));
    this.port = (this.server.address() as AddressInfo).port;
  }

  async stop(): Promise<void> {
    await new Promise<void>((resolve) => this.server?.close(() => resolve()));
  }

  private handle(client: Socket): void {
    this.requests++;
    if (this.offline) {
      this.refused++;
      client.destroy();
      return;
    }
    const upstream = createConnection(this.targetPort, this.targetHost);
    let decided = false;
    client.on("data", (chunk) => upstream.write(chunk));
    upstream.on("data", (chunk) => {
      if (!decided) {
        decided = true;
        if (this.dropResponses > 0) {
          // O servidor já processou o lote e começou a responder: a resposta se perde no caminho.
          this.dropResponses--;
          this.dropped++;
          client.destroy();
          upstream.destroy();
          return;
        }
      }
      client.write(chunk);
    });
    upstream.on("end", () => client.end());
    client.on("error", () => upstream.destroy());
    upstream.on("error", () => client.destroy());
    client.on("close", () => upstream.destroy());
  }
}

function postJson<T>(url: string, body: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      url,
      {
        method: "POST",
        agent: false,
        headers: {
          "Content-Type": "application/json",
          "X-Student-Id": SPIKE_FIXTURE.studentId,
        },
      },
      (res) => {
        let text = "";
        res.on("data", (chunk) => (text += String(chunk)));
        res.on("error", (error) => reject(ApiError.network(error)));
        res.on("end", () => {
          let payload: unknown;
          try {
            payload = JSON.parse(text);
          } catch {
            reject(ApiError.invalidResponse(res.statusCode ?? 0));
            return;
          }
          if (res.statusCode !== 200) {
            reject(ApiError.fromResponse(res.statusCode ?? 0, payload));
            return;
          }
          resolve((payload as { data: T }).data);
        });
      },
    );
    req.on("error", (error) => reject(ApiError.network(error)));
    req.end(JSON.stringify(body));
  });
}

function getJson<T>(url: string): Promise<T> {
  return new Promise((resolve, reject) => {
    httpRequest(url, { agent: false }, (res) => {
      let text = "";
      res.on("data", (chunk) => (text += String(chunk)));
      res.on("end", () => resolve((JSON.parse(text) as { data: T }).data));
    })
      .on("error", reject)
      .end();
  });
}

interface Plan {
  cutAt: number; // a rede cai antes desta série (0 a 19)
  reconnectAt: number; // volta antes desta série (cutAt+1 a 20; 20 = depois de finalizar)
  dropFirstFlush: boolean; // a resposta do primeiro envio após reconectar se perde
}

function makePlan(random: () => number): Plan {
  const cutAt = Math.floor(random() * SPIKE_TOTAL_SETS);
  const reconnectAt = cutAt + 1 + Math.floor(random() * (SPIKE_TOTAL_SETS - cutAt));
  return { cutAt, reconnectAt, dropFirstFlush: random() < 0.5 };
}

interface RunResult {
  sessionId: string;
  serverSets: number;
  distinctSlots: number;
  finished: boolean;
  leftInQueue: number;
}

interface OptionDriver {
  name: string;
  run(
    plan: Plan,
    proxy: FlakyProxy,
    pushUrl: string,
  ): Promise<Omit<RunResult, "serverSets" | "distinctSlots" | "finished">>;
}

/** Fila própria: SQLite local + outbox + pushPending, como no app. */
const outboxDriver: OptionDriver = {
  name: "Fila própria (outbox)",
  async run(plan, proxy, pushUrl) {
    const db = new NodeSqliteDatabase();
    await migrate(db, SPIKE_MIGRATIONS);
    const transport = (request: SyncPushRequest) =>
      postJson<SyncPushResponse>(pushUrl, request);
    const options = { deviceId: DEVICE_ID, transport };
    const reconnect = async () => {
      proxy.offline = false;
      if (plan.dropFirstFlush) proxy.dropResponses = 1;
      await retryNow(db);
    };

    const sessionId = await startWorkout(db);
    await pushPending(db, options);
    for (let i = 0; i < SPIKE_TOTAL_SETS; i++) {
      if (i === plan.cutAt) proxy.offline = true;
      if (i === plan.reconnectAt) await reconnect();
      await recordNextSet(db, sessionId);
      await pushPending(db, options);
    }
    await finishWorkout(db, sessionId);
    if (plan.reconnectAt === SPIKE_TOTAL_SETS) await reconnect();
    for (let i = 0; i < 20 && (await outboxCounts(db)).pending > 0; i++) {
      await pushPending(db, options);
      await retryNow(db);
    }
    return { sessionId, leftInQueue: (await outboxCounts(db)).pending };
  },
};

/**
 * Caminho de envio do PowerSync: uma transação por escrita, que só sai depois de complete(), e o
 * mesmo uploadNextTransaction do conector do app. O download pelo serviço PowerSync não entra
 * aqui (o SDK só roda no app nativo).
 */
const powersyncUploadDriver: OptionDriver = {
  name: "PowerSync (caminho de envio)",
  async run(plan, proxy, pushUrl) {
    const transactions: CrudLike[][] = [];
    const source: UploadSource = {
      async getNextCrudTransaction(): Promise<CrudTransactionLike | null> {
        const crud = transactions[0];
        return crud ? { crud, complete: async () => void transactions.shift() } : null;
      },
    };
    const push = (request: Omit<SyncPushRequest, "deviceId">) =>
      postJson<SyncPushResponse>(pushUrl, { deviceId: DEVICE_ID, ...request });
    const upload = async () => {
      for (let i = 0; i < 100; i++) {
        try {
          if (!(await uploadNextTransaction(source, push))) return;
        } catch {
          return; // o SDK tenta de novo mais tarde
        }
      }
    };
    const reconnect = () => {
      proxy.offline = false;
      if (plan.dropFirstFlush) proxy.dropResponses = 1;
    };
    const now = () => new Date().toISOString();
    const sessionId = newId();

    transactions.push([
      {
        op: "PUT" as CrudLike["op"],
        table: "executed_sessions",
        id: sessionId,
        metadata: newId(),
        opData: {
          student_id: SPIKE_FIXTURE.studentId,
          prescribed_session_id: SPIKE_FIXTURE.prescribedSessionId,
          status: "IN_PROGRESS",
          started_at: now(),
        },
      },
    ]);
    await upload();
    for (let i = 0; i < SPIKE_TOTAL_SETS; i++) {
      if (i === plan.cutAt) proxy.offline = true;
      if (i === plan.reconnectAt) reconnect();
      const itemIndex = Math.floor(i / SPIKE_FIXTURE.setsPerItem);
      const item = SPIKE_FIXTURE.items[itemIndex];
      transactions.push([
        {
          op: "PUT" as CrudLike["op"],
          table: "executed_sets",
          id: newId(),
          metadata: newId(),
          opData: {
            session_id: sessionId,
            prescribed_item_id: item?.prescribedItemId,
            exercise_id: item?.exerciseId,
            set_number: (i % SPIKE_FIXTURE.setsPerItem) + 1,
            load_kg: 50 + itemIndex * 10,
            reps: 10,
            completed_at: now(),
          },
        },
      ]);
      await upload();
    }
    transactions.push([
      {
        op: "PATCH" as CrudLike["op"],
        table: "executed_sessions",
        id: sessionId,
        metadata: newId(),
        opData: { status: "FINISHED", finished_at: now(), rpe: 8 },
      },
    ]);
    if (plan.reconnectAt === SPIKE_TOTAL_SETS) reconnect();
    for (let i = 0; i < 20 && transactions.length > 0; i++) await upload();
    return { sessionId, leftInQueue: transactions.length };
  },
};

interface Summary {
  option: string;
  runs: number;
  expected: number;
  stored: number;
  lost: number;
  duplicated: number;
  finished: number;
  emptyQueues: number;
  requests: number;
  refused: number;
  droppedResponses: number;
  seconds: number;
}

function toMarkdown(summaries: Summary[], seed: number): string {
  const header =
    "| Opção | Execuções | Séries esperadas | Séries gravadas | Perdidas | Duplicadas | Sessões finalizadas | Fila vazia ao final | Requisições | Recusadas (modo avião) | Respostas perdidas | Tempo |";
  const divider = `|${" --- |".repeat(12)}`;
  const rows = summaries.map(
    (s) =>
      `| ${s.option} | ${s.runs} | ${s.expected} | ${s.stored} | ${s.lost} | ${s.duplicated} | ${s.finished} | ${s.emptyQueues} | ${s.requests} | ${s.refused} | ${s.droppedResponses} | ${s.seconds.toFixed(1)} s |`,
  );
  return [
    `Semente ${seed}. Cada execução: início, 20 séries e fim; a rede cai antes de uma série sorteada,`,
    "volta antes de outra série (ou depois de finalizar) e, em metade das execuções, a resposta do",
    "primeiro envio após reconectar se perde depois de o servidor gravar.",
    "",
    header,
    divider,
    ...rows,
    "",
  ].join("\n");
}

describeIfApi("FT-5: queda de rede, 50 repetições por opção (API real)", () => {
  jest.setTimeout(10 * 60_000);

  it("não perde nem duplica séries", async () => {
    const api = new URL(API_URL ?? "");
    const proxy = new FlakyProxy(api.hostname, Number(api.port || 80));
    await proxy.start();
    const pushUrl = `http://127.0.0.1:${proxy.port}${api.pathname.replace(/\/+$/, "")}/sync/push`;
    const statsUrl = (id: string) =>
      `${API_URL?.replace(/\/+$/, "")}/spike/sync/sessions/${id}/stats`;
    const summaries: Summary[] = [];

    try {
      for (const driver of [outboxDriver, powersyncUploadDriver]) {
        const random = seededRandom(SEED);
        const before = {
          requests: proxy.requests,
          refused: proxy.refused,
          dropped: proxy.dropped,
        };
        const started = Date.now();
        const summary: Summary = {
          option: driver.name,
          runs: RUNS,
          expected: RUNS * SPIKE_TOTAL_SETS,
          stored: 0,
          lost: 0,
          duplicated: 0,
          finished: 0,
          emptyQueues: 0,
          requests: 0,
          refused: 0,
          droppedResponses: 0,
          seconds: 0,
        };
        for (let run = 0; run < RUNS; run++) {
          proxy.offline = false;
          proxy.dropResponses = 0;
          const { sessionId, leftInQueue } = await driver.run(
            makePlan(random),
            proxy,
            pushUrl,
          );
          const stats = await getJson<{
            status: string;
            sets: number;
            distinctSlots: number;
          }>(statsUrl(sessionId));
          summary.stored += stats.sets;
          summary.lost += SPIKE_TOTAL_SETS - stats.distinctSlots;
          summary.duplicated += stats.sets - stats.distinctSlots;
          summary.finished += stats.status === "FINISHED" ? 1 : 0;
          summary.emptyQueues += leftInQueue === 0 ? 1 : 0;
        }
        summary.requests = proxy.requests - before.requests;
        summary.refused = proxy.refused - before.refused;
        summary.droppedResponses = proxy.dropped - before.dropped;
        summary.seconds = (Date.now() - started) / 1000;
        summaries.push(summary);
      }
    } finally {
      await proxy.stop();
    }

    const report = toMarkdown(summaries, SEED);
    console.log(report);
    if (OUT) writeFileSync(OUT, report);

    for (const summary of summaries) {
      expect(summary).toMatchObject({
        lost: 0,
        duplicated: 0,
        finished: RUNS,
        emptyQueues: RUNS,
      });
    }
  });
});
