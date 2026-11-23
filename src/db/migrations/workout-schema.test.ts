import { migrate } from "@/db/migrate";
import { NodeSqliteDatabase } from "@/test/node-sqlite-database";
import { anamnesisDraft } from "./0001-anamnesis-draft";
import { migrations } from "./index";

const NOW = () => "2026-11-22T12:00:00Z";

describe("esquema local do treino e do chat (migrações 2 a 4)", () => {
  it("cria o banco do zero com todas as tabelas", async () => {
    const db = new NodeSqliteDatabase();

    const result = await migrate(db, migrations, NOW);

    expect(result).toEqual({ from: 0, to: 4, applied: [1, 2, 3, 4] });
    expect(db.tables).toEqual([
      "anamnesis_draft",
      "executed_items",
      "executed_sessions",
      "executed_sets",
      "exercises",
      "mesocycles",
      "outbox",
      "pending_messages",
      "prescribed_items",
      "prescribed_sessions",
      "schema_migrations",
      "sync_meta",
    ]);
  });

  it("migra de um aparelho na versão 1 sem perder o rascunho da anamnese", async () => {
    const db = new NodeSqliteDatabase();
    await migrate(db, [anamnesisDraft], NOW);
    await db.runAsync(
      "INSERT INTO anamnesis_draft (id, step, content, updated_at) VALUES (1, 2, '{}', 't')",
    );

    const result = await migrate(db, migrations, NOW);

    expect(result).toEqual({ from: 1, to: 4, applied: [2, 3, 4] });
    expect(await db.getFirstAsync("SELECT step FROM anamnesis_draft")).toEqual({
      step: 2,
    });
    expect(await migrate(db, migrations, NOW)).toEqual({ from: 4, to: 4, applied: [] });
  });

  it("garante no banco uma sessão em andamento e apaga séries junto com a sessão", async () => {
    const db = new NodeSqliteDatabase();
    await migrate(db, migrations, NOW);
    const session = (id: string, status: string) =>
      db.runAsync(
        `INSERT INTO executed_sessions
          (id, prescribed_session_id, workout_name, status, started_at, last_activity_at, timezone, local_date)
          VALUES (?, 'ps', 'Treino A', ?, 't', 't', 'America/Sao_Paulo', '2026-11-22')`,
        id,
        status,
      );
    await session("s1", "IN_PROGRESS");
    await expect(session("s2", "IN_PROGRESS")).rejects.toThrow(/UNIQUE/);
    await session("s3", "FINISHED");
    await db.runAsync(
      `INSERT INTO executed_sets
        (id, session_id, prescribed_item_id, exercise_id, set_number, load_kg, reps, completed_at)
        VALUES ('x', 's1', 'pi', 'e', 1, 80, 10, 't')`,
    );

    await db.runAsync("DELETE FROM executed_sessions WHERE id = 's1'");

    expect(await db.getAllAsync("SELECT id FROM executed_sets")).toEqual([]);
  });

  it("migração 3: a fila de um aparelho na versão 2 mantém as mutações e ganha a sessão", async () => {
    const db = new NodeSqliteDatabase();
    await migrate(db, migrations.slice(0, 2), NOW);
    await db.runAsync(
      `INSERT INTO outbox (client_mutation_id, type, payload, occurred_at, state, last_error)
       VALUES ('m1', 'SET_UPSERT', '{"sessionId":"s9","setId":"x"}', 't', 'REJECTED', 'VALIDATION_ERROR')`,
    );

    expect(await migrate(db, migrations, NOW)).toEqual({
      from: 2,
      to: 4,
      applied: [3, 4],
    });
    expect(
      await db.getFirstAsync(
        "SELECT client_mutation_id, session_id, state, last_error FROM outbox",
      ),
    ).toEqual({
      client_mutation_id: "m1",
      session_id: "s9",
      state: "REJECTED",
      last_error: "VALIDATION_ERROR",
    });
    await db.runAsync(
      "INSERT INTO outbox (client_mutation_id, type, payload, occurred_at, state) VALUES ('m2', 'X', '{}', 't', 'BLOCKED')",
    );
  });
});
