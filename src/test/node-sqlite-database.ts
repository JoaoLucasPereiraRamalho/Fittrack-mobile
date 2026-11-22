/// <reference types="node" />
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { LocalDatabase, SqlExecutor, SqlValue } from "@/db/types";

/**
 * SQLite de verdade (o embutido no Node) atrás da interface LocalDatabase, para testar o SQL da
 * fila e dos dados locais sem o módulo nativo do expo-sqlite.
 */
export class NodeSqliteDatabase implements LocalDatabase {
  private readonly db = new DatabaseSync(":memory:");
  private queue: Promise<unknown> = Promise.resolve();

  constructor() {
    this.db.exec("PRAGMA foreign_keys = ON");
  }

  /** Tabelas criadas (sem as internas do SQLite), em ordem alfabética. */
  get tables(): string[] {
    return this.db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
      )
      .all()
      .map((row) => String(row.name));
  }

  get appliedVersions(): number[] {
    return this.db
      .prepare("SELECT version FROM schema_migrations ORDER BY version")
      .all()
      .map((row) => Number(row.version));
  }

  async execAsync(source: string): Promise<void> {
    this.db.exec(source);
  }

  async runAsync(source: string, ...params: SqlValue[]): Promise<unknown> {
    return this.db.prepare(source).run(...toInput(params));
  }

  async getFirstAsync<T>(source: string, ...params: SqlValue[]): Promise<T | null> {
    return (this.db.prepare(source).get(...toInput(params)) as T | undefined) ?? null;
  }

  async getAllAsync<T>(source: string, ...params: SqlValue[]): Promise<T[]> {
    return this.db.prepare(source).all(...toInput(params)) as T[];
  }

  /** Transações em fila, como o expo-sqlite faz com withExclusiveTransactionAsync. */
  withExclusiveTransactionAsync(
    task: (tx: SqlExecutor) => Promise<void>,
  ): Promise<void> {
    const run = this.queue.then(async () => {
      this.db.exec("BEGIN IMMEDIATE");
      try {
        await task(this);
        this.db.exec("COMMIT");
      } catch (error) {
        this.db.exec("ROLLBACK");
        throw error;
      }
    });
    this.queue = run.catch(() => undefined);
    return run;
  }
}

function toInput(params: SqlValue[]): SQLInputValue[] {
  return params;
}
