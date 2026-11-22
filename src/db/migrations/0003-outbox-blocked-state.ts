import type { Migration } from "../migrate";

/**
 * Fila com o estado BLOCKED (depende de uma mutação recusada da mesma sessão) e a sessão de cada
 * mutação numa coluna, para manter a ordem por sessão sem travar as outras. O SQLite não altera
 * CHECK: a tabela é recriada com os dados copiados.
 */
export const outboxBlockedState: Migration = {
  version: 3,
  name: "outbox_blocked_state",
  async up(tx) {
    await tx.execAsync(`
      CREATE TABLE outbox_v3 (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        client_mutation_id TEXT NOT NULL UNIQUE,
        type TEXT NOT NULL,
        payload TEXT NOT NULL,
        occurred_at TEXT NOT NULL,
        session_id TEXT,
        state TEXT NOT NULL DEFAULT 'PENDING' CHECK (state IN ('PENDING', 'REJECTED', 'BLOCKED')),
        attempts INTEGER NOT NULL DEFAULT 0,
        next_attempt_at INTEGER NOT NULL DEFAULT 0,
        last_error TEXT
      );
      INSERT INTO outbox_v3 (seq, client_mutation_id, type, payload, occurred_at, session_id, state,
        attempts, next_attempt_at, last_error)
      SELECT seq, client_mutation_id, type, payload, occurred_at,
        json_extract(payload, '$.sessionId'), state, attempts, next_attempt_at, last_error
      FROM outbox;
      DROP TABLE outbox;
      ALTER TABLE outbox_v3 RENAME TO outbox;
      CREATE INDEX outbox_by_session ON outbox (session_id, seq);
    `);
  },
};
