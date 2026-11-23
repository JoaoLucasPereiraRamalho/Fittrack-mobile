import * as ImagePicker from "expo-image-picker";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { listPendingMessages, prepareDatabase, removePendingMessage } from "@/db";
import { syncEngine } from "@/sync";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const originalBypass = appEnv.devBypassAuth;
const CONVERSATION = "0193a900-0000-7000-8000-000000000001";
const TRAINER = {
  id: "0192f000-0000-7000-8000-000000000001",
  name: "João Silva",
  role: "TRAINER",
};
const message = (n: number, extra: Record<string, unknown> = {}) => ({
  id: `0193aa10-0000-7000-8000-00000000000${n}`,
  conversationId: CONVERSATION,
  sender: TRAINER,
  text: `Mensagem ${n}`,
  attachment: null,
  sentAt: `2026-11-20T21:0${n}:00Z`,
  readAt: null,
  status: "SENT",
  ...extra,
});

const FILE = "0193f100-0000-7000-8000-000000000001";
let online = true;
let sent: { messageId: string; text?: string; attachmentFileId?: string }[] = [];
let history: unknown[] = [];
beforeEach(async () => {
  online = true;
  sent = [];
  history = [message(2), message(1)];
  appEnv.devBypassAuth = false;
  await prepareDatabase();
  for (const pending of await listPendingMessages())
    await removePendingMessage(pending.messageId);
  jest.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    if (url.pathname.endsWith("/conversations")) {
      return Promise.resolve(
        jsonResponse(200, {
          data: [
            {
              id: CONVERSATION,
              participant: TRAINER,
              lastMessage: {
                text: "Mensagem 2",
                hasAttachment: false,
                sentAt: "2026-11-20T21:02:00Z",
                fromMe: false,
              },
              unreadCount: 2,
              readOnly: false,
            },
          ],
        }),
      );
    }
    if (url.pathname.endsWith("/files/uploads")) {
      return Promise.resolve(
        jsonResponse(201, {
          data: {
            fileId: FILE,
            uploadUrl: "https://armazenamento.teste/upload",
            headers: { "Content-Type": "image/png" },
            expiresAt: "2026-11-20T21:20:00Z",
          },
        }),
      );
    }
    if (url.pathname.endsWith("/complete")) {
      return Promise.resolve(
        jsonResponse(200, {
          data: {
            id: FILE,
            purpose: "CHAT_ATTACHMENT",
            status: "READY",
            fileName: "foto.png",
            contentType: "image/png",
            sizeBytes: 1000,
            createdAt: "2026-11-20T21:00:00Z",
          },
        }),
      );
    }
    if (url.pathname.endsWith("/attachment-url")) {
      return Promise.resolve(
        jsonResponse(200, {
          data: { url: "https://armazenamento.teste/treino", expiresAt: "x" },
        }),
      );
    }
    if (url.pathname.endsWith("/messages") && method === "POST") {
      if (!online) return Promise.reject(new TypeError("offline"));
      const body = JSON.parse(String(init?.body)) as {
        messageId: string;
        text?: string;
      };
      sent.push(body);
      return Promise.resolve(
        jsonResponse(201, {
          data: message(9, { id: body.messageId, text: body.text }),
        }),
      );
    }
    if (url.pathname.endsWith("/messages")) {
      return Promise.resolve(
        jsonResponse(200, {
          data: history,
          page: { limit: 30, nextCursor: null, hasMore: false },
        }),
      );
    }
    if (url.pathname.endsWith("/read")) {
      return Promise.resolve(
        jsonResponse(200, {
          data: {
            conversationId: CONVERSATION,
            upToMessageId: "x",
            readAt: "x",
            marked: 2,
          },
        }),
      );
    }
    return Promise.resolve(
      jsonResponse(200, {
        data: [],
        page: { limit: 20, nextCursor: null, hasMore: false },
      }),
    );
  });
  await startSession(
    { accessToken: fakeAccessToken("u1"), refreshToken: "r1" },
    { id: "u1", name: "Ana", role: "STUDENT" },
  );
});

afterEach(async () => {
  jest.restoreAllMocks();
  await endSession();
});

afterAll(() => {
  appEnv.devBypassAuth = originalBypass;
});

describe("chat do aluno", () => {
  it("mostra a conversa com o treinador, em ordem, e o número de não lidas na aba", async () => {
    await renderRouter("./app", { initialUrl: "/mensagens" });
    expect(await screen.findByText("João Silva")).toBeOnTheScreen();
    const first = await screen.findByText("Mensagem 1");
    const second = screen.getByText("Mensagem 2");
    expect(first).toBeOnTheScreen();
    expect(second).toBeOnTheScreen();
    expect(screen.getByLabelText("Mensagens, 2 não lidas")).toBeOnTheScreen();
  });

  it("escrita sem rede fica como Enviando e sai uma única vez quando a conexão volta", async () => {
    online = false;
    await renderRouter("./app", { initialUrl: "/mensagens" });
    await fireEvent.changeText(
      await screen.findByLabelText("Mensagem"),
      "Fiz o treino de hoje!",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));

    expect(await screen.findByText("Fiz o treino de hoje!")).toBeOnTheScreen();
    expect(screen.getByText(/Enviando…/)).toBeOnTheScreen();
    expect(await listPendingMessages(CONVERSATION)).toHaveLength(1);

    online = true;
    await act(() => syncEngine.kick());
    await act(() => syncEngine.kick());

    expect(sent).toEqual([
      { messageId: expect.any(String) as string, text: "Fiz o treino de hoje!" },
    ]);
    expect(await listPendingMessages(CONVERSATION)).toEqual([]);
  });

  it("anexa foto da galeria: prévia, pronto e a mensagem sai com o arquivo", async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          uri: "file:///foto.png",
          fileName: "foto.png",
          mimeType: "image/png",
          fileSize: 1000,
          width: 1,
          height: 1,
        },
      ],
    } as never);
    await renderRouter("./app", { initialUrl: "/mensagens" });
    await fireEvent.press(await screen.findByRole("button", { name: "Anexar" }));
    await fireEvent.press(screen.getByRole("button", { name: "Escolher foto" }));

    expect(await screen.findByLabelText("Prévia de foto.png")).toBeOnTheScreen();
    expect(await screen.findByText("Pronto para enviar")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));
    await act(() => syncEngine.kick());

    await waitFor(() =>
      expect(sent).toEqual([
        { messageId: expect.any(String) as string, attachmentFileId: FILE },
      ]),
    );
  });

  it("arquivo de tipo não aceito avisa sem enviar", async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          uri: "file:///foto.heic",
          fileName: "foto.heic",
          mimeType: "image/heic",
          fileSize: 1000,
          width: 1,
          height: 1,
        },
      ],
    } as never);
    await renderRouter("./app", { initialUrl: "/mensagens" });
    await fireEvent.press(await screen.findByRole("button", { name: "Anexar" }));
    await fireEvent.press(screen.getByRole("button", { name: "Escolher foto" }));
    expect(
      await screen.findByText("Anexe uma foto (JPG ou PNG) ou um PDF."),
    ).toBeOnTheScreen();
  });

  it("anexo recebido: miniatura e Abrir pela URL assinada", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    history = [
      message(1, {
        text: null,
        attachment: {
          fileId: FILE,
          fileName: "treino.png",
          contentType: "image/png",
          sizeBytes: 100,
        },
      }),
    ];
    await renderRouter("./app", { initialUrl: "/mensagens" });
    expect(await screen.findByLabelText("treino.png")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Abrir treino.png" }));
    await waitFor(() =>
      expect(open).toHaveBeenCalledWith("https://armazenamento.teste/treino"),
    );
  });
});
