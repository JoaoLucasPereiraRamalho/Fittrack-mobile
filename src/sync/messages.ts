import { ApiError } from "@/api/errors";
import { messagingSend } from "@/api/generated/fittrack";
import {
  listPendingMessages,
  markMessageFailed,
  removePendingMessage,
  type LocalDatabase,
} from "@/db";

export type MessageTransport = (
  conversationId: string,
  body: { messageId: string; text?: string; attachmentFileId?: string },
) => Promise<unknown>;

export interface MessageDeps {
  transport: MessageTransport;
  database?: LocalDatabase;
}

export const defaultMessageDeps: MessageDeps = {
  transport: (conversationId, body) => messagingSend(conversationId, body),
};

export interface MessageReport {
  sent: number;
  failed: number;
  /** Parou por falta de rede ou erro do servidor: o resto espera a próxima rodada. */
  interrupted: boolean;
}

/**
 * Envia as mensagens escritas no aparelho, na ordem, pelo REST (MESSAGE_SEND não passa pelo
 * /sync/push, decisão do spike FT-5). O messageId é a chave de idempotência: se a resposta se
 * perder e a mensagem for reenviada, a API devolve a mesma, sem duplicar. Recusa (vínculo
 * encerrado, validação) marca a mensagem como não enviada e não tenta de novo sozinha.
 */
export async function flushPendingMessages(
  deps: MessageDeps = defaultMessageDeps,
): Promise<MessageReport> {
  const report: MessageReport = { sent: 0, failed: 0, interrupted: false };
  const pending = (await listPendingMessages(undefined, deps.database)).filter(
    (message) => message.state === "PENDING",
  );
  for (const message of pending) {
    try {
      await deps.transport(message.conversationId, {
        messageId: message.messageId,
        ...(message.text ? { text: message.text } : {}),
        ...(message.attachmentFileId
          ? { attachmentFileId: message.attachmentFileId }
          : {}),
      });
      await removePendingMessage(message.messageId, deps.database);
      report.sent += 1;
    } catch (error) {
      const retryLater =
        !(error instanceof ApiError) ||
        error.status === 0 ||
        error.status === 429 ||
        error.status >= 500;
      if (retryLater) {
        report.interrupted = true;
        return report;
      }
      await markMessageFailed(message.messageId, error.code, deps.database);
      report.failed += 1;
    }
  }
  return report;
}
