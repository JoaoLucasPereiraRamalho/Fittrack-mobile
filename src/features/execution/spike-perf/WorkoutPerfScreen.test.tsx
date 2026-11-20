import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { migrate } from "@/db/migrate";
import { countPerfSets, PERF_MIGRATIONS } from "@/db/spike-perf";
import { NodeSqliteDatabase } from "@/test/node-sqlite-database";
import { renderWithProviders } from "@/test/renderWithProviders";
import { WorkoutPerfScreen } from "./WorkoutPerfScreen";

async function openDb() {
  const db = new NodeSqliteDatabase();
  await migrate(db, PERF_MIGRATIONS);
  return db;
}

async function renderScreen() {
  const db = await openDb();
  await renderWithProviders(<WorkoutPerfScreen open={() => Promise.resolve(db)} />);
  await screen.findByText("0 de 32 séries concluídas");
  return db;
}

describe("WorkoutPerfScreen", () => {
  it("mostra os 8 exercícios com 4 séries cada", async () => {
    await renderScreen();

    for (const name of [
      "Supino reto com barra",
      "Supino inclinado com halteres",
      "Crucifixo na polia",
      "Desenvolvimento com halteres",
      "Elevação lateral",
      "Tríceps na polia",
      "Tríceps francês",
      "Mergulho no banco",
    ]) {
      expect(screen.getByRole("header", { name })).toBeOnTheScreen();
    }
    expect(screen.getAllByRole("button", { name: /^Concluir / })).toHaveLength(32);
  });

  it("registra as 32 séries, uma por toque, e grava todas no SQLite", async () => {
    const db = await renderScreen();

    for (let i = 0; i < 32; i++) {
      const [next] = screen.getAllByRole("button", { name: /^Concluir / });
      if (!next) throw new Error("faltou série para concluir");
      await fireEvent.press(next);
      await screen.findByText(`${i + 1} de 32 séries concluídas`);
    }

    expect(screen.queryAllByRole("button", { name: /^Concluir / })).toHaveLength(0);
    expect(await countPerfSets(db)).toBe(32);
  });

  it("grava a carga alterada: campo, valor e concluir", async () => {
    const db = await renderScreen();

    await fireEvent.changeText(
      screen.getByLabelText("Carga em kg, Supino reto com barra, série 1"),
      "62,5",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Concluir Supino reto com barra, série 1" }),
    );

    await screen.findByText("1 de 32 séries concluídas");
    expect(
      await db.getFirstAsync(
        "SELECT load_kg, reps FROM perf_sets WHERE exercise_key = 'bench'",
      ),
    ).toEqual({ load_kg: 62.5, reps: 10 });
  });

  it("não grava série com repetições inválidas e mostra o motivo", async () => {
    const db = await renderScreen();

    await fireEvent.changeText(
      screen.getByLabelText("Repetições, Elevação lateral, série 2"),
      "0",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Concluir Elevação lateral, série 2" }),
    );

    expect(
      await screen.findByText("Informe as repetições entre 1 e 100."),
    ).toBeOnTheScreen();
    expect(await countPerfSets(db)).toBe(0);
  });

  it("desfaz uma série concluída e apaga do SQLite", async () => {
    const db = await renderScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "Concluir Tríceps francês, série 3" }),
    );
    await screen.findByText("1 de 32 séries concluídas");

    await fireEvent.press(
      await screen.findByRole("button", { name: "Desfazer Tríceps francês, série 3" }),
    );

    await screen.findByText("0 de 32 séries concluídas");
    await waitFor(async () => expect(await countPerfSets(db)).toBe(0));
  });

  it("mede o tempo do toque em concluir, mas não do desfazer", async () => {
    await renderScreen();
    expect(screen.getByText("Toque em concluir: nenhuma amostra")).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Concluir Crucifixo na polia, série 1" }),
    );
    expect(
      await screen.findByText(/^Toque em concluir: 1 amostra · média /),
    ).toBeOnTheScreen();

    await fireEvent.press(
      await screen.findByRole("button", {
        name: "Desfazer Crucifixo na polia, série 1",
      }),
    );
    await screen.findByText("0 de 32 séries concluídas");
    expect(screen.getByText(/^Toque em concluir: 1 amostra · /)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Zerar medições" }));
    expect(
      await screen.findByText("Toque em concluir: nenhuma amostra"),
    ).toBeOnTheScreen();
  });

  it("grava 500 séries, mostra os tempos e deixa a tabela como estava", async () => {
    const db = await renderScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Gravar 500 séries" }));

    expect(
      await screen.findByText(/^Gravação de 500 séries: 1 rodada · média /),
    ).toBeOnTheScreen();
    expect(screen.getByText(/^Última rodada, por gravação: média /)).toBeOnTheScreen();
    expect(await countPerfSets(db)).toBe(0);
  });

  it("mostra o erro com nova tentativa se o banco não abrir", async () => {
    await renderWithProviders(
      <WorkoutPerfScreen open={() => Promise.reject(new Error("falhou"))} />,
    );

    expect(
      await screen.findByRole("button", { name: "Tentar de novo" }),
    ).toBeOnTheScreen();
  });
});
