import { ApiError } from "@/api/errors";
import {
  listPendingMessages,
  prepareDatabase,
  queueMessage,
  removePendingMessage,
} from "@/db";
import { flushPendingMessages, type MessageTransport } from "./messages";

const CONVERSATION = "0193a900-0000-7000-8000-000000000001";

/** Servidor falso do chat: guarda por messageId, como a API (idempotente). */
function fakeServer() {
  const stored = new Map<string, string | undefined>();
  let failNext: ApiError | null = null;
  let loseNextResponse = false;
  const transport: MessageTransport = async (_conversation, body) => {
    if (failNext) {
      const error = failNext;
      failNext = null;
      throw error;
    }
    stored.set(body.messageId, body.text);
    if (loseNextResponse) {
      loseNextResponse = false;
      throw ApiError.network(new TypeError("conexão caiu"));
    }
    return {};
  };
  return {
    stored,
    transport,
    fail: (error: ApiError) => {
      failNext = error;
    },
    loseNextResponse: () => {
      loseNextResponse = true;
    },
  };
}

beforeEach(async () => {
  await prepareDatabase();
  for (const message of await listPendingMessages())
    await removePendingMessage(message.messageId);
});

describe("fila de mensagens do chat", () => {
  it("escrita offline chega uma vez só, mesmo perdendo a resposta e reenviando", async () => {
    const server = fakeServer();
    await queueMessage({
      conversationId: CONVERSATION,
      text: "Oi, treinador!",
      at: "2026-11-20T21:00:00Z",
    });

    server.loseNextResponse();
    expect(await flushPendingMessages({ transport: server.transport })).toMatchObject({
      sent: 0,
      interrupted: true,
    });
    expect(await listPendingMessages(CONVERSATION)).toHaveLength(1);

    expect(await flushPendingMessages({ transport: server.transport })).toMatchObject({
      sent: 1,
    });
    expect([...server.stored.values()]).toEqual(["Oi, treinador!"]);
    expect(await listPendingMessages(CONVERSATION)).toEqual([]);
  });

  it("sem rede para e mantém a ordem; recusa marca como não enviada e segue com as outras", async () => {
    const server = fakeServer();
    await queueMessage({
      conversationId: CONVERSATION,
      text: "primeira",
      at: "2026-11-20T21:00:00Z",
    });
    await queueMessage({
      conversationId: CONVERSATION,
      text: "segunda",
      at: "2026-11-20T21:01:00Z",
    });

    server.fail(new ApiError({ status: 409, code: "LINK_NOT_ACTIVE", message: "x" }));
    const report = await flushPendingMessages({ transport: server.transport });

    expect(report).toEqual({ sent: 1, failed: 1, interrupted: false });
    expect(await listPendingMessages(CONVERSATION)).toEqual([
      expect.objectContaining({
        text: "primeira",
        state: "FAILED",
        errorCode: "LINK_NOT_ACTIVE",
      }),
    ]);
    expect([...server.stored.values()]).toEqual(["segunda"]);
  });
});
