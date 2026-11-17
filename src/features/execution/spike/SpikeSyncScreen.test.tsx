import { fireEvent, screen } from "@testing-library/react-native";
import { migrate } from "@/db/migrate";
import { SPIKE_MIGRATIONS } from "@/sync/spike/workout";
import { SyncEngine } from "@/sync/sync-engine";
import { FakeSyncServer } from "@/test/fake-sync-server";
import { NodeSqliteDatabase } from "@/test/node-sqlite-database";
import { renderWithProviders } from "@/test/renderWithProviders";
import { SpikeSyncScreen } from "./SpikeSyncScreen";

async function openWith(server: FakeSyncServer) {
  const db = new NodeSqliteDatabase();
  await migrate(db, SPIKE_MIGRATIONS);
  const engine = new SyncEngine(db, {
    deviceId: "device-1",
    transport: server.transport,
  });
  return { db, engine };
}

describe("SpikeSyncScreen", () => {
  it("registra séries e mostra a fila esvaziando", async () => {
    const server = new FakeSyncServer();
    const opened = await openWith(server);
    await renderWithProviders(<SpikeSyncScreen open={() => Promise.resolve(opened)} />);

    fireEvent.press(await screen.findByRole("button", { name: "Começar treino" }));
    fireEvent.press(await screen.findByRole("button", { name: "Registrar série 1" }));

    expect(await screen.findByText("Séries registradas: 1 de 20")).toBeOnTheScreen();
    expect(await screen.findByText("Na fila: 0")).toBeOnTheScreen();
    expect(server.setWrites).toEqual([1]);
  });

  it("sem servidor, mantém as séries na fila e mostra a falha", async () => {
    const server = new FakeSyncServer();
    server.failNext("network", "network", "network");
    const opened = await openWith(server);
    await renderWithProviders(<SpikeSyncScreen open={() => Promise.resolve(opened)} />);

    fireEvent.press(await screen.findByRole("button", { name: "Começar treino" }));

    expect(await screen.findByText("Na fila: 1")).toBeOnTheScreen();
    expect(await screen.findByText("Última falha: NETWORK_ERROR")).toBeOnTheScreen();
  });

  it("mostra o erro com nova tentativa se o banco local não abrir", async () => {
    await renderWithProviders(
      <SpikeSyncScreen open={() => Promise.reject(new Error("falhou"))} />,
    );

    expect(
      await screen.findByRole("button", { name: "Tentar de novo" }),
    ).toBeOnTheScreen();
  });
});
