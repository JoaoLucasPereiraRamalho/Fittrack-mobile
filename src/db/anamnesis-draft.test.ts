import { NodeSqliteDatabase } from "@/test/node-sqlite-database";
import {
  clearAnamnesisDraft,
  loadAnamnesisDraft,
  saveAnamnesisDraft,
} from "./anamnesis-draft";
import { migrate } from "./migrate";
import { migrations } from "./migrations";

describe("rascunho da anamnese", () => {
  it("a migração cria a tabela do rascunho", async () => {
    const db = new NodeSqliteDatabase();
    await migrate(db, migrations, () => "2026-11-21T12:00:00Z");

    expect(db.tables).toContain("anamnesis_draft");
    expect(db.appliedVersions).toEqual([1, 2, 3, 4]);
  });

  it("guarda uma linha só: salvar de novo substitui, limpar apaga", async () => {
    const db = new NodeSqliteDatabase();
    await migrate(db, migrations);

    expect(await loadAnamnesisDraft(db)).toBeNull();
    await saveAnamnesisDraft({ step: 1, content: '{"goal":"A"}', updatedAt: "t1" }, db);
    await saveAnamnesisDraft({ step: 2, content: '{"goal":"B"}', updatedAt: "t2" }, db);
    expect(await loadAnamnesisDraft(db)).toEqual({
      step: 2,
      content: '{"goal":"B"}',
      updatedAt: "t2",
    });

    await clearAnamnesisDraft(db);
    expect(await loadAnamnesisDraft(db)).toBeNull();
  });
});
