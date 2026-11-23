import { ApiError } from "@/api/errors";
import { clearServerSnapshots, prepareDatabase } from "@/db";
import { withSnapshot } from "@/features/gamification/api/use-gamification";

beforeEach(async () => {
  await prepareDatabase();
  await clearServerSnapshots();
});

describe("cópia local das conquistas", () => {
  it("com rede guarda a resposta; sem rede devolve a última cópia com o horário dela", async () => {
    const fresh = await withSnapshot("teste", () =>
      Promise.resolve({ currentStreak: 3 }),
    );
    expect(fresh).toMatchObject({ value: { currentStreak: 3 }, fromCache: false });

    const offline = await withSnapshot("teste", () =>
      Promise.reject(ApiError.network(new TypeError("offline"))),
    );
    expect(offline).toEqual({
      value: { currentStreak: 3 },
      updatedAt: fresh.updatedAt,
      fromCache: true,
    });
  });

  it("sem cópia guardada, a falha de rede aparece como erro", async () => {
    await expect(
      withSnapshot("vazio", () =>
        Promise.reject(ApiError.network(new TypeError("offline"))),
      ),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it("recusa do servidor (4xx) nunca é escondida pela cópia", async () => {
    await withSnapshot("teste", () => Promise.resolve({ currentStreak: 3 }));
    const forbidden = new ApiError({
      status: 403,
      code: "FORBIDDEN",
      message: "x",
      details: [],
      requestId: null,
    });
    await expect(withSnapshot("teste", () => Promise.reject(forbidden))).rejects.toBe(
      forbidden,
    );
  });
});
