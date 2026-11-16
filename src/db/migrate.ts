import { runInTransaction } from "./database";
import type { LocalDatabase, SqlExecutor } from "./types";

export interface Migration {
  version: number;
  name: string;
  up(tx: SqlExecutor): Promise<void>;
}

export interface MigrationResult {
  from: number;
  to: number;
  applied: number[];
}

export class MigrationError extends Error {
  readonly version: number;

  constructor(migration: Migration, cause: unknown) {
    super(
      `Falha ao aplicar a migração local ${migration.version} (${migration.name}).`,
    );
    this.name = "MigrationError";
    this.version = migration.version;
    this.cause = cause;
  }
}

export async function migrate(
  database: LocalDatabase,
  migrations: readonly Migration[],
  now: () => string = () => new Date().toISOString(),
): Promise<MigrationResult> {
  assertOrdered(migrations);

  await database.execAsync(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    )`,
  );
  const row = await database.getFirstAsync<{ version: number | null }>(
    "SELECT MAX(version) AS version FROM schema_migrations",
  );
  const from = row?.version ?? 0;
  const applied: number[] = [];

  for (const migration of migrations) {
    if (migration.version <= from) {
      continue;
    }
    try {
      await runInTransaction(database, async (tx) => {
        await migration.up(tx);
        await tx.runAsync(
          "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
          migration.version,
          migration.name,
          now(),
        );
      });
    } catch (cause) {
      throw new MigrationError(migration, cause);
    }
    applied.push(migration.version);
  }

  return { from, to: applied.at(-1) ?? from, applied };
}

function assertOrdered(migrations: readonly Migration[]): void {
  migrations.forEach((migration, index) => {
    const previous = migrations[index - 1];
    if (!Number.isInteger(migration.version) || migration.version < 1) {
      throw new Error(`Versão de migração inválida: ${migration.version}.`);
    }
    if (previous && migration.version <= previous.version) {
      throw new Error(
        `Migrações fora de ordem: ${migration.version} vem depois de ${previous.version}.`,
      );
    }
  });
}
