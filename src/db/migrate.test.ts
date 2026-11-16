import { MigrationError, migrate, type Migration } from "@/db/migrate";
import { FakeDatabase } from "@/test/fake-database";

function createTable(version: number, table: string): Migration {
  return {
    version,
    name: `create_${table}`,
    up: (tx) => tx.execAsync(`CREATE TABLE ${table} (id TEXT PRIMARY KEY NOT NULL)`),
  };
}

const now = () => "2026-11-16T12:00:00.000Z";

describe("migrações locais", () => {
  it("banco novo aplica todas as migrações em ordem", async () => {
    const database = new FakeDatabase();

    const result = await migrate(
      database,
      [createTable(1, "alpha"), createTable(2, "beta")],
      now,
    );

    expect(result).toEqual({ from: 0, to: 2, applied: [1, 2] });
    expect(database.tables).toEqual(["alpha", "beta", "schema_migrations"]);
  });

  it("banco na versão N aplica só as seguintes", async () => {
    const database = new FakeDatabase();
    await migrate(database, [createTable(1, "alpha")], now);

    const result = await migrate(
      database,
      [createTable(1, "alpha"), createTable(2, "beta"), createTable(3, "gamma")],
      now,
    );

    expect(result).toEqual({ from: 1, to: 3, applied: [2, 3] });
    expect(database.appliedVersions).toEqual([1, 2, 3]);
  });

  it("sem migrações pendentes não altera nada", async () => {
    const database = new FakeDatabase();

    await expect(migrate(database, [], now)).resolves.toEqual({
      from: 0,
      to: 0,
      applied: [],
    });
  });

  it("falha em uma migração desfaz aquela migração e não avança a versão", async () => {
    const database = new FakeDatabase();
    const broken: Migration = {
      version: 2,
      name: "broken",
      up: async (tx) => {
        await tx.execAsync("CREATE TABLE beta (id TEXT)");
        throw new Error("sintaxe inválida");
      },
    };

    const error = await migrate(
      database,
      [createTable(1, "alpha"), broken, createTable(3, "gamma")],
      now,
    ).catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(MigrationError);
    expect((error as MigrationError).version).toBe(2);
    expect(database.appliedVersions).toEqual([1]);
    expect(database.tables).toEqual(["alpha", "schema_migrations"]);
  });

  it("recusa migrações fora de ordem ou com versão repetida", async () => {
    const database = new FakeDatabase();

    await expect(
      migrate(database, [createTable(2, "beta"), createTable(1, "alpha")], now),
    ).rejects.toThrow(/fora de ordem/);
    await expect(
      migrate(database, [createTable(1, "alpha"), createTable(1, "beta")], now),
    ).rejects.toThrow(/fora de ordem/);
  });
});
