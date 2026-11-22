import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { endSession, startSession } from "@/api/session";
import { syncEngine } from "@/sync";
import { appEnv } from "@/core/env";
import { listOutbox, markRejected, saveLocalSet, startLocalSession } from "@/db";
import { fakeAccessToken, jsonResponse } from "@/test/tokens";
import { seedWorkout } from "@/test/workout-fixture";

const originalBypass = appEnv.devBypassAuth;
let online = false;

/** Rede: sem conexão rejeita; com conexão, o /sync/push aplica tudo. */
function mockNetwork() {
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    if (!online) throw new TypeError("Network request failed");
    if (String(input).endsWith("/sync/push")) {
      const body = JSON.parse(String(init?.body)) as {
        mutations: { clientMutationId: string }[];
      };
      return jsonResponse(200, {
        data: {
          results: body.mutations.map((m) => ({
            clientMutationId: m.clientMutationId,
            status: "APPLIED",
          })),
        },
      });
    }
    return jsonResponse(200, { data: null });
  });
}

const netListener = () => jest.mocked(NetInfo.addEventListener).mock.calls.at(-1)?.[0];
const setNet = async (isConnected: boolean) =>
  act(async () => {
    netListener()?.({ isConnected, isInternetReachable: isConnected } as NetInfoState);
    await Promise.resolve();
  });

async function workoutOffline() {
  const session = await startLocalSession({
    prescribedSessionId: "s1",
    workoutName: "Treino A",
    startedAt: new Date(Date.now() - 10 * 60_000),
    timezone: "America/Sao_Paulo",
  });
  await saveLocalSet({
    sessionId: session.id,
    prescribedItemId: "i1",
    exerciseId: "e1",
    setNumber: 1,
    loadKg: 80,
    reps: 10,
    actualRestSeconds: null,
    isExtra: false,
    completedAt: new Date(Date.now() - 5 * 60_000),
  });
}

beforeEach(async () => {
  appEnv.devBypassAuth = false;
  online = false;
  mockNetwork();
  await seedWorkout();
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

describe("indicador de sincronização", () => {
  it("modo avião mostra pendente; ao reconectar volta a sincronizado", async () => {
    await workoutOffline();
    await renderRouter("./app", { initialUrl: "/inicio" });
    await setNet(false);

    expect(
      await screen.findByRole("button", {
        name: "Sincronização: Sem conexão · 2 registros pendentes",
      }),
    ).toBeOnTheScreen();

    online = true;
    await setNet(true);

    expect(
      await screen.findByRole("button", { name: "Sincronização: Tudo sincronizado" }),
    ).toBeOnTheScreen();
  });

  it("tela de pendências: motivo de cada registro e tentar de novo", async () => {
    await workoutOffline();
    const router = await renderRouter("./app", { initialUrl: "/inicio" });
    await setNet(false);
    await fireEvent.press(
      await screen.findByRole("button", { name: /^Sincronização: Sem conexão/ }),
    );
    expect(router.getPathname()).toBe("/sincronizacao");
    expect(
      await screen.findAllByText("Sem conexão; vai assim que a internet voltar."),
    ).toHaveLength(2);
    expect(screen.getByText("Início do treino")).toBeOnTheScreen();
    expect(screen.getByText("Série")).toBeOnTheScreen();

    online = true;
    await setNet(true);
    expect(await screen.findByText("Nada pendente")).toBeOnTheScreen();
  });

  it("registro recusado pelo servidor aparece como erro, com o motivo", async () => {
    await workoutOffline();
    const set = (await listOutbox()).find((m) => m.type === "SET_UPSERT");
    await markRejected(set?.seq ?? -1, "SESSION_EDIT_WINDOW_EXPIRED");
    await renderRouter("./app", { initialUrl: "/sincronizacao" });

    expect(
      await screen.findByText("O prazo de 24 horas para alterar esse treino acabou."),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Alguns registros foram recusados pelo servidor e não serão enviados de novo sozinhos.",
      ),
    ).toBeOnTheScreen();
  });

  it("área de problemas: a recusada mostra o motivo e as bloqueadas; tentar de novo e descartar", async () => {
    await workoutOffline();
    const start = (await listOutbox()).find((m) => m.type === "SESSION_START");
    await markRejected(start?.seq ?? -1, "ACTIVE_SESSION_EXISTS");
    await renderRouter("./app", { initialUrl: "/sincronizacao" });

    expect(
      await screen.findByText("Já havia outro treino em andamento no servidor."),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Esperando: um registro anterior deste treino foi recusado. Resolva-o acima.",
      ),
    ).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Tentar de novo: Início do treino" }),
    );
    expect(
      await screen.findAllByText("Sem conexão; vai assim que a internet voltar."),
    ).toHaveLength(2);
    expect((await listOutbox()).every((m) => m.state === "PENDING")).toBe(true);

    const again = (await listOutbox()).find((m) => m.type === "SESSION_START");
    await markRejected(again?.seq ?? -1, "ACTIVE_SESSION_EXISTS");
    await act(async () => {
      await syncEngine.kick();
    });
    await fireEvent.press(
      await screen.findByRole("button", { name: "Descartar: Início do treino" }),
    );
    expect(await screen.findByText("Nada pendente")).toBeOnTheScreen();
  });
});
