import { column, Schema, Table } from "@powersync/react-native";

// Espelho local das tabelas do servidor que o stream do aluno sincroniza (sync-config.yaml no
// fittrack-api, spike/powersync). trackMetadata leva o clientMutationId de cada escrita até o
// uploadData, para o /sync/push reconhecer o reenvio.
const executed_sessions = new Table(
  {
    student_id: column.text,
    prescribed_session_id: column.text,
    status: column.text,
    started_at: column.text,
    finished_at: column.text,
    rpe: column.integer,
    completed_sets: column.integer,
  },
  { trackMetadata: true },
);

const executed_sets = new Table(
  {
    session_id: column.text,
    prescribed_item_id: column.text,
    exercise_id: column.text,
    set_number: column.integer,
    load_kg: column.real,
    reps: column.integer,
    completed_at: column.text,
  },
  { trackMetadata: true, indexes: { session: ["session_id"] } },
);

export const SpikePowerSyncSchema = new Schema({ executed_sessions, executed_sets });
