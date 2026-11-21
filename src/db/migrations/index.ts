import type { Migration } from "../migrate";
import { anamnesisDraft } from "./0001-anamnesis-draft";

export const migrations: readonly Migration[] = [anamnesisDraft];
