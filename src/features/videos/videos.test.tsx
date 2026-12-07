import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { createUploadTask } from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";
import { seedWorkout } from "@/test/workout-fixture";

const originalBypass = appEnv.devBypassAuth;
const MB = 1024 * 1024;
const VIDEO_ID = "0193fa00-0000-7000-8000-000000000001";

const video = (extra: Record<string, unknown> = {}) => ({
  id: VIDEO_ID,
  student: { id: "u1", name: "Ana" },
  exercise: { id: "e1", name: "Supino reto" },
  note: null,
  status: "PENDING_REVIEW",
  durationSeconds: 42,
  sizeBytes: 20 * MB,
  createdAt: "2026-12-06T12:00:00Z",
  submittedAt: "2026-12-06T12:01:00Z",
  reviewedAt: null,
  feedback: null,
  playbackUrl: null,
  ...extra,
});
const upload = (receivedParts: number[] = []) => ({
  partSizeBytes: 8 * MB,
  parts: [1, 2, 3].map((n) => ({
    partNumber: n,
    url: `https://armazenamento.teste/p${n}`,
  })),
  receivedParts,
  expiresAt: "2026-12-06T13:00:00Z",
});

let list: unknown[];
let fetchSpy: jest.SpyInstance;

beforeEach(async () => {
  appEnv.devBypassAuth = false;
  list = [];
  await seedWorkout();
  await startSession(
    { accessToken: fakeAccessToken("u1"), refreshToken: "r1" },
    { id: "u1", name: "Ana", role: "STUDENT" },
  );
  fetchSpy = jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const path = new URL(String(input)).pathname.replace(/^\/v1/, "");
    const method = init?.method ?? "GET";
    if (path === "/me/videos" && method === "POST") {
      return jsonResponse(201, {
        data: { video: video({ status: "UPLOADING" }), upload: upload() },
      });
    }
    if (path === "/me/videos") {
      return jsonResponse(200, {
        data: list,
        page: { limit: 20, nextCursor: null, hasMore: false },
      });
    }
    if (path.endsWith("/upload")) return jsonResponse(200, { data: upload([1, 2]) });
    if (path.endsWith("/complete")) return jsonResponse(200, { data: video() });
    if (path === `/me/videos/${VIDEO_ID}`) {
      return jsonResponse(200, {
        data: video({
          status: "REVIEWED",
          feedback: "Desça mais o quadril.",
          playbackUrl: "https://armazenamento.teste/v.mp4",
        }),
      });
    }
    if (path === "/config") {
      return jsonResponse(200, {
        data: { videoMaxDurationSeconds: 60, videoMaxBytes: 100 * MB },
      });
    }
    return jsonResponse(200, {
      data: [],
      page: { limit: 20, nextCursor: null, hasMore: false },
    });
  });
});

afterEach(async () => {
  fetchSpy.mockRestore();
  jest.clearAllMocks();
  await endSession();
});

afterAll(() => {
  appEnv.devBypassAuth = originalBypass;
});

const pickVideo = (extra: Partial<ImagePicker.ImagePickerAsset> = {}) =>
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [
      {
        uri: "file:///galeria/agachamento.mp4",
        width: 720,
        height: 1280,
        type: "video",
        mimeType: "video/mp4",
        fileSize: 20 * MB,
        duration: 41_200,
        ...extra,
      },
    ],
  });
const calls = (suffix: string) =>
  fetchSpy.mock.calls.filter(([input]) => String(input).includes(suffix));

describe("aba Vídeos", () => {
  it("histórico vazio convida a enviar; com vídeos mostra situação e comentário", async () => {
    await renderRouter("./app", { initialUrl: "/videos" });
    expect(await screen.findByText("Nenhum vídeo enviado")).toBeOnTheScreen();

    list = [video({ status: "REVIEWED", feedback: "Desça mais o quadril." })];
    await endSession();
    await startSession(
      { accessToken: fakeAccessToken("u1"), refreshToken: "r1" },
      { id: "u1", name: "Ana", role: "STUDENT" },
    );
    await renderRouter("./app", { initialUrl: "/videos" });
    expect(
      await screen.findByRole("button", { name: /^Supino reto, Revisado/ }),
    ).toBeOnTheScreen();
    expect(screen.getByText("“Desça mais o quadril.”")).toBeOnTheScreen();
  });

  it("escolhe exercício e vídeo da galeria, envia em partes e confirma", async () => {
    pickVideo();
    await renderRouter("./app", { initialUrl: "/videos/novo" });

    await fireEvent.press(await screen.findByRole("radio", { name: "Supino reto" }));
    await fireEvent.press(screen.getByRole("button", { name: "Escolher da galeria" }));
    expect(await screen.findByText("Duração: 0:42")).toBeOnTheScreen();
    await fireEvent.changeText(
      screen.getByLabelText("Observação (opcional)"),
      "Senti o ombro",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Enviar para o treinador" }),
    );

    expect(
      await screen.findByText("Vídeo enviado! Seu treinador foi avisado."),
    ).toBeOnTheScreen();
    const start = calls("/me/videos").find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(start?.[1]?.body))).toEqual({
      exerciseId: "e1",
      contentType: "video/mp4",
      sizeBytes: 20 * MB,
      durationSeconds: 42,
      note: "Senti o ombro",
    });
    expect(createUploadTask).toHaveBeenCalledTimes(3);
    expect(calls("/complete")).toHaveLength(1);
  });

  it("queda no meio: mostra o erro e continua só com as partes que faltam", async () => {
    pickVideo();
    jest.mocked(createUploadTask).mockReturnValueOnce({
      uploadAsync: jest.fn(async () => {
        throw new Error("Network request failed");
      }),
      cancelAsync: jest.fn(async () => undefined),
    } as unknown as ReturnType<typeof createUploadTask>);
    await renderRouter("./app", { initialUrl: "/videos/novo" });

    await fireEvent.press(await screen.findByRole("radio", { name: "Supino reto" }));
    await fireEvent.press(screen.getByRole("button", { name: "Escolher da galeria" }));
    await screen.findByText("Duração: 0:42");
    await fireEvent.press(
      screen.getByRole("button", { name: "Enviar para o treinador" }),
    );

    expect(await screen.findByText(/O envio parou/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Continuar envio" }));

    expect(
      await screen.findByText("Vídeo enviado! Seu treinador foi avisado."),
    ).toBeOnTheScreen();
    expect(calls("/upload")).toHaveLength(1);
    // 1 tentativa que falhou + só a parte 3 na retomada (1 e 2 já tinham chegado).
    expect(createUploadTask).toHaveBeenCalledTimes(2);
  });

  it("vídeo mais longo que o limite é recusado antes de enviar", async () => {
    pickVideo({ duration: 75_000 });
    await renderRouter("./app", { initialUrl: "/videos/novo" });

    await fireEvent.press(await screen.findByRole("radio", { name: "Supino reto" }));
    await fireEvent.press(screen.getByRole("button", { name: "Escolher da galeria" }));

    expect(
      await screen.findByText("Escolha um vídeo de até 60 segundos."),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Enviar para o treinador" }),
    ).toBeDisabled();
  });

  it("detalhe mostra o vídeo e o comentário do treinador", async () => {
    await renderRouter("./app", { initialUrl: `/videos/${VIDEO_ID}` });

    expect(await screen.findByLabelText("Vídeo: Supino reto")).toBeOnTheScreen();
    expect(screen.getByText("Desça mais o quadril.")).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByText(/Revisado/)).toBeOnTheScreen());
  });
});
