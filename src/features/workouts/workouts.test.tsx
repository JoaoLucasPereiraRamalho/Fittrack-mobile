import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { appEnv } from "@/core/env";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";

const originalBypass = appEnv.devBypassAuth;

const card = (id: string, name: string, group: string) => ({
  id,
  name,
  thumbnailUrl: null,
  muscleGroup: { key: group, label: group === "CHEST" ? "Peito" : "Tríceps" },
  equipment: { key: "BARBELL", label: "Barra" },
});

const item = (n: number, exercise: ReturnType<typeof card>, extra = {}) => ({
  prescribedItemId: `i${n}`,
  order: n,
  exerciseId: exercise.id,
  exercise,
  sets: 4,
  repsMin: 8,
  repsMax: 12,
  restSeconds: 90,
  cadence: null,
  note: null,
  group: null,
  ...extra,
});

const bench = card("e1", "Supino reto", "CHEST");
const triceps = card("e2", "Tríceps corda", "TRICEPS");

const activeMesocycle = {
  id: "m1",
  status: "ACTIVE",
  version: 1,
  ownerId: "t1",
  studentId: "u1",
  clonedFromId: null,
  name: "Hipertrofia ABC",
  focus: "Hipertrofia",
  startsOn: "2026-11-23",
  endsOn: "2027-01-17",
  createdAt: "2026-11-21T12:00:00Z",
  updatedAt: "2026-11-21T12:00:00Z",
  activatedAt: "2026-11-21T12:00:00Z",
  archivedAt: null,
  sessions: [
    {
      prescribedSessionId: "s1",
      name: "Treino A",
      subtitle: "Peito e tríceps",
      order: 1,
      estimatedMinutes: 25,
      items: [item(1, bench), item(2, triceps, { group: { key: "g", type: "BISET" } })],
    },
    {
      prescribedSessionId: "s2",
      name: "Treino B",
      subtitle: null,
      order: 2,
      estimatedMinutes: 12,
      items: [{ ...item(1, bench), prescribedItemId: "i3" }],
    },
  ],
};

const exerciseDetail = (exercise: ReturnType<typeof card>) => ({
  ...exercise,
  scope: "BASE",
  videoUrl: null,
  mediaUrl: null,
  mediaType: null,
  instructions: ["Mantenha os cotovelos fixos."],
  badgeKey: null,
  inUse: false,
  alternatives: [],
});

let active: typeof activeMesocycle | null = activeMesocycle;
let online = true;

function mockApi() {
  return jest.spyOn(globalThis, "fetch").mockImplementation((input) => {
    if (!online) return Promise.reject(new TypeError("Network request failed"));
    const path = new URL(String(input)).pathname.replace(/^\/v1/, "");
    if (path === "/me/mesocycle/active")
      return Promise.resolve(jsonResponse(200, { data: active }));
    const exercise = [bench, triceps].find((e) => path === `/exercises/${e.id}`);
    return Promise.resolve(
      exercise
        ? jsonResponse(200, { data: exerciseDetail(exercise) })
        : jsonResponse(404, { error: { code: "NOT_FOUND" } }),
    );
  });
}

beforeEach(async () => {
  active = activeMesocycle;
  online = true;
  mockApi();
  appEnv.devBypassAuth = false;
  await startSession(
    { accessToken: fakeAccessToken("u1"), refreshToken: "r1" },
    { id: "u1", name: "Ana", role: "STUDENT" },
  );
});

afterEach(async () => {
  jest.spyOn(globalThis, "fetch").mockRestore();
  await endSession();
});

afterAll(() => {
  appEnv.devBypassAuth = originalBypass;
});

describe("treinos (lidos do aparelho)", () => {
  it("baixa a ficha ao abrir e lista as sessões com grupamentos, exercícios e tempo", async () => {
    await renderRouter("./app", { initialUrl: "/treinos" });

    expect(
      await screen.findByRole("header", { name: "Hipertrofia ABC" }),
    ).toBeOnTheScreen();
    expect(screen.getByText("Peito · Tríceps")).toBeOnTheScreen();
    expect(screen.getByText("2 exercícios · cerca de 25 min")).toBeOnTheScreen();
    expect(screen.getByText("1 exercício · cerca de 12 min")).toBeOnTheScreen();
    expect(screen.getByText(/^Treino atualizado em /)).toBeOnTheScreen();
  });

  it("sem ficha ativa mostra o estado vazio", async () => {
    active = null;
    await renderRouter("./app", { initialUrl: "/treinos" });

    expect(await screen.findByText("Nenhum treino ativo")).toBeOnTheScreen();
  });

  it("modo avião: atualizar falha, avisa e continua mostrando o treino salvo", async () => {
    await renderRouter("./app", { initialUrl: "/treinos" });
    expect(await screen.findByText("Peito · Tríceps")).toBeOnTheScreen();

    online = false;
    await fireEvent.press(screen.getByRole("button", { name: "Atualizar treino" }));

    expect(
      await screen.findByText("Sem conexão. Mostrando o treino salvo no aparelho."),
    ).toBeOnTheScreen();
    expect(screen.getByText("Peito · Tríceps")).toBeOnTheScreen();
  });

  it("abre a sessão salva e, dela, o detalhe do exercício", async () => {
    const router = await renderRouter("./app", { initialUrl: "/treinos" });

    await fireEvent.press(await screen.findByRole("button", { name: /^Treino A/ }));
    await waitFor(() => expect(router.getPathname()).toBe("/treino/s1"));
    expect(await screen.findByText("Bi-set")).toBeOnTheScreen();
    expect(screen.getAllByText("4 × 8–12 · 90 s de descanso")).toHaveLength(2);

    await fireEvent.press(screen.getByRole("button", { name: /^2\. Tríceps corda/ }));
    await waitFor(() => expect(router.getPathname()).toBe("/exercicio/e2"));
    expect(
      await screen.findByRole("header", { name: "Tríceps corda" }),
    ).toBeOnTheScreen();
  });

  it("sessão que não está no aparelho é não encontrada", async () => {
    await renderRouter("./app", { initialUrl: "/treino/zz" });
    expect(await screen.findByText("Sessão não encontrada")).toBeOnTheScreen();
  });
});
