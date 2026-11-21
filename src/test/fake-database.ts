import type { LocalDatabase, SqlExecutor, SqlValue } from "@/db/types";

interface MigrationRow {
  version: number;
  name: string;
  applied_at: string;
}

interface DraftRow {
  step: number;
  content: string;
  updated_at: string;
}

interface State {
  tables: Set<string>;
  migrations: MigrationRow[];
  draft: DraftRow | null;
}

/**
 * Banco em memória que entende só o necessário para o executor de migrações (criação de tabelas,
 * schema_migrations e transações com desfazer) e para o rascunho da anamnese.
 */
export class FakeDatabase implements LocalDatabase {
  private state: State = { tables: new Set(), migrations: [], draft: null };
  readonly executed: string[] = [];

  get tables(): string[] {
    return [...this.state.tables].sort();
  }

  get appliedVersions(): number[] {
    return this.state.migrations.map((row) => row.version);
  }

  async execAsync(source: string): Promise<void> {
    this.executed.push(source);
    for (const match of source.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?(\w+)/gi)) {
      const table = match[1];
      if (!table) continue;
      if (this.state.tables.has(table) && !/IF NOT EXISTS/i.test(match[0])) {
        throw new Error(`table ${table} already exists`);
      }
      this.state.tables.add(table);
    }
  }

  async runAsync(source: string, ...params: SqlValue[]): Promise<unknown> {
    this.executed.push(source);
    if (/^INSERT INTO schema_migrations/i.test(source)) {
      const [version, name, appliedAt] = params;
      this.state.migrations.push({
        version: Number(version),
        name: String(name),
        applied_at: String(appliedAt),
      });
    }
    if (/^INSERT OR REPLACE INTO anamnesis_draft/i.test(source)) {
      const [step, content, updatedAt] = params;
      this.state.draft = {
        step: Number(step),
        content: String(content),
        updated_at: String(updatedAt),
      };
    }
    if (/^DELETE FROM anamnesis_draft/i.test(source)) this.state.draft = null;
    return { changes: 1 };
  }

  async getFirstAsync<T>(source: string): Promise<T | null> {
    if (/MAX\(version\)/i.test(source)) {
      const versions = this.appliedVersions;
      return { version: versions.length ? Math.max(...versions) : null } as T;
    }
    if (/FROM anamnesis_draft/i.test(source)) {
      return (this.state.draft ? { ...this.state.draft } : null) as T | null;
    }
    return null;
  }

  async getAllAsync<T>(): Promise<T[]> {
    return [];
  }

  async withExclusiveTransactionAsync(task: (tx: SqlExecutor) => Promise<void>) {
    const snapshot: State = {
      tables: new Set(this.state.tables),
      migrations: [...this.state.migrations],
      draft: this.state.draft ? { ...this.state.draft } : null,
    };
    try {
      await task(this);
    } catch (error) {
      this.state = snapshot;
      throw error;
    }
  }
}
