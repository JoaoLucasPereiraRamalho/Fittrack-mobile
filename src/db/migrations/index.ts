import type { Migration } from "../migrate";
import { anamnesisDraft } from "./0001-anamnesis-draft";
import { workoutAndOutbox } from "./0002-workout-and-outbox";
import { outboxBlockedState } from "./0003-outbox-blocked-state";
import { pendingMessages } from "./0004-pending-messages";

export const migrations: readonly Migration[] = [
  anamnesisDraft,
  workoutAndOutbox,
  outboxBlockedState,
  pendingMessages,
];
