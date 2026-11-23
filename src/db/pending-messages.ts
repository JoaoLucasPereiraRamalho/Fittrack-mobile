import { newId } from "@/lib/ids";
import { localDatabase } from "./local";
import type { LocalDatabase } from "./types";

export interface PendingMessage {
  messageId: string;
  conversationId: string;
  text: string | null;
  attachmentFileId: string | null;
  attachmentName: string | null;
  createdAt: string;
  state: "PENDING" | "FAILED";
  errorCode: string | null;
}

interface Row {
  message_id: string;
  conversation_id: string;
  text: string | null;
  attachment_file_id: string | null;
  attachment_name: string | null;
  created_at: string;
  state: "PENDING" | "FAILED";
  error_code: string | null;
}

const toMessage = (row: Row): PendingMessage => ({
  messageId: row.message_id,
  conversationId: row.conversation_id,
  text: row.text,
  attachmentFileId: row.attachment_file_id,
  attachmentName: row.attachment_name,
  createdAt: row.created_at,
  state: row.state,
  errorCode: row.error_code,
});

/** Guarda a mensagem escrita; o envio pela API acontece na próxima rodada do src/sync. */
export async function queueMessage(
  input: {
    conversationId: string;
    text: string | null;
    attachment?: { fileId: string; name: string } | null;
    at: string;
  },
  database?: LocalDatabase,
): Promise<PendingMessage> {
  const db = await localDatabase(database);
  const message: PendingMessage = {
    messageId: newId(),
    conversationId: input.conversationId,
    text: input.text,
    attachmentFileId: input.attachment?.fileId ?? null,
    attachmentName: input.attachment?.name ?? null,
    createdAt: input.at,
    state: "PENDING",
    errorCode: null,
  };
  await db.runAsync(
    `INSERT INTO pending_messages (message_id, conversation_id, text, attachment_file_id,
      attachment_name, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    message.messageId,
    message.conversationId,
    message.text,
    message.attachmentFileId,
    message.attachmentName,
    message.createdAt,
  );
  return message;
}

/** Em ordem de escrita; sem conversa, todas (para o envio). */
export async function listPendingMessages(
  conversationId?: string,
  database?: LocalDatabase,
): Promise<PendingMessage[]> {
  const db = await localDatabase(database);
  const rows = conversationId
    ? await db.getAllAsync<Row>(
        "SELECT * FROM pending_messages WHERE conversation_id = ? ORDER BY created_at, message_id",
        conversationId,
      )
    : await db.getAllAsync<Row>(
        "SELECT * FROM pending_messages ORDER BY created_at, message_id",
      );
  return rows.map(toMessage);
}

export async function removePendingMessage(
  messageId: string,
  database?: LocalDatabase,
): Promise<void> {
  const db = await localDatabase(database);
  await db.runAsync("DELETE FROM pending_messages WHERE message_id = ?", messageId);
}

/** Recusada pela API (ex.: vínculo encerrado): fica visível como não enviada, sem reenviar. */
export async function markMessageFailed(
  messageId: string,
  errorCode: string,
  database?: LocalDatabase,
): Promise<void> {
  const db = await localDatabase(database);
  await db.runAsync(
    "UPDATE pending_messages SET state = 'FAILED', error_code = ? WHERE message_id = ?",
    errorCode,
    messageId,
  );
}

/** "Tentar de novo": volta para a fila com o mesmo messageId. */
export async function retryMessage(
  messageId: string,
  database?: LocalDatabase,
): Promise<void> {
  const db = await localDatabase(database);
  await db.runAsync(
    "UPDATE pending_messages SET state = 'PENDING', error_code = NULL WHERE message_id = ?",
    messageId,
  );
}
