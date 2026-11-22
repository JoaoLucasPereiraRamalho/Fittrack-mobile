import type { Migration } from "../migrate";
import { anamnesisDraft } from "./0001-anamnesis-draft";
import { workoutAndOutbox } from "./0002-workout-and-outbox";

export const migrations: readonly Migration[] = [anamnesisDraft, workoutAndOutbox];
