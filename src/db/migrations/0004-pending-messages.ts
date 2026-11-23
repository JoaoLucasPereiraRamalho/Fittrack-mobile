import type { Migration } from "../migrate";

/**
 * Mensagens do chat escritas no aparelho e ainda não confirmadas pela API. O id é o messageId
 * (chave de idempotência): reenviar depois de cair a conexão não cria outra mensagem.
 */
export const pendingMessages: Migration = {
  version: 4,
  name: "pending_messages",
  async up(tx) {
    await tx.execAsync(`
      CREATE TABLE pending_messages (
        message_id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        text TEXT,
        attachment_file_id TEXT,
        attachment_name TEXT,
        created_at TEXT NOT NULL,
        state TEXT NOT NULL DEFAULT 'PENDING' CHECK (state IN ('PENDING', 'FAILED')),
        error_code TEXT
      );
      CREATE INDEX pending_messages_by_conversation ON pending_messages (conversation_id, created_at);
    `);
  },
};
