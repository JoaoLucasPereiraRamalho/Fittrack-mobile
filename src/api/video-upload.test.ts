import {
  createUploadTask,
  deleteAsync,
  readAsStringAsync,
} from "expo-file-system/legacy";
import { UploadError } from "@/api/uploads";
import { uploadVideoParts } from "@/api/video-upload";

const MB = 1024 * 1024;
const target = (receivedParts: number[] = []) => ({
  partSizeBytes: 8 * MB,
  parts: [1, 2, 3].map((partNumber) => ({
    partNumber,
    url: `https://armazenamento.teste/v?partNumber=${partNumber}`,
  })),
  receivedParts,
});

afterEach(() => jest.clearAllMocks());

describe("envio do vídeo em partes", () => {
  it("lê cada parte na posição certa, envia por PUT e apaga o temporário", async () => {
    const progress: number[] = [];

    await uploadVideoParts("file:///video.mp4", 20 * MB, target(), (p) =>
      progress.push(p),
    ).done;

    expect(
      jest.mocked(readAsStringAsync).mock.calls.map(([, options]) => options),
    ).toEqual([
      { encoding: "base64", position: 0, length: 8 * MB },
      { encoding: "base64", position: 8 * MB, length: 8 * MB },
      { encoding: "base64", position: 16 * MB, length: 4 * MB },
    ]);
    expect(
      jest
        .mocked(createUploadTask)
        .mock.calls.map(([url, , options]) => [url, options]),
    ).toEqual(
      [1, 2, 3].map((n) => [
        `https://armazenamento.teste/v?partNumber=${n}`,
        { httpMethod: "PUT", uploadType: 0 },
      ]),
    );
    expect(deleteAsync).toHaveBeenCalledTimes(3);
    expect(progress.at(-1)).toBe(100);
  });

  it("na retomada manda só as partes que faltam e conta as recebidas no progresso", async () => {
    const progress: number[] = [];

    await uploadVideoParts("file:///video.mp4", 20 * MB, target([1, 2]), (p) =>
      progress.push(p),
    ).done;

    expect(createUploadTask).toHaveBeenCalledTimes(1);
    expect(jest.mocked(createUploadTask).mock.calls[0]?.[0]).toContain("partNumber=3");
    expect(progress[0]).toBe(80);
  });

  it("resposta de erro do armazenamento falha o envio e ainda apaga o temporário", async () => {
    jest.mocked(createUploadTask).mockReturnValueOnce({
      uploadAsync: jest.fn(async () => ({
        status: 403,
        headers: {},
        body: "",
        mimeType: null,
      })),
      cancelAsync: jest.fn(async () => undefined),
    } as unknown as ReturnType<typeof createUploadTask>);

    await expect(
      uploadVideoParts("file:///video.mp4", 20 * MB, target(), () => undefined).done,
    ).rejects.toBeInstanceOf(UploadError);
    expect(deleteAsync).toHaveBeenCalledTimes(1);
  });
});
