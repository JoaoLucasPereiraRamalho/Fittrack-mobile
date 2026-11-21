import type { Migration } from "../migrate";

/**
 * Rascunho da anamnese enquanto o aluno preenche as etapas (uma linha só). Fica no banco do app,
 * que é privado do aplicativo, e é apagado quando a anamnese é salva na API ou no logout.
 */
export const anamnesisDraft: Migration = {
  version: 1,
  name: "anamnesis_draft",
  async up(tx) {
    await tx.execAsync(
      `CREATE TABLE anamnesis_draft (
        id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
        step INTEGER NOT NULL,
        content TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
    );
  },
};
