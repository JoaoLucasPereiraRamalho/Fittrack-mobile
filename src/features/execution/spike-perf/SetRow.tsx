import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { Button, Text, TextField } from "@/components/ui";
import { useTheme } from "@/theme";

export interface SetRowState {
  load: string;
  reps: string;
  doneId: string | null;
  error: string | null;
}

interface SetRowProps {
  rowKey: string;
  exerciseName: string;
  setNumber: number;
  state: SetRowState;
  busy: boolean;
  onChange: (rowKey: string, field: "load" | "reps", value: string) => void;
  onToggle: (rowKey: string) => void;
}

/** Uma série: carga e repetições já preenchidas, então concluir é um toque. */
export const SetRow = memo(function SetRow({
  rowKey,
  exerciseName,
  setNumber,
  state,
  busy,
  onChange,
  onToggle,
}: SetRowProps) {
  const theme = useTheme();
  const done = state.doneId !== null;
  const label = `${exerciseName}, série ${setNumber}`;

  return (
    <View
      style={[
        styles.row,
        {
          gap: theme.spacing.sm,
          paddingVertical: theme.spacing.sm,
          borderBottomColor: theme.colors.border,
          backgroundColor: done ? theme.colors.surfaceMuted : theme.colors.surface,
        },
      ]}
    >
      <Text
        style={[
          styles.number,
          { width: theme.spacing.xl, paddingBottom: theme.spacing.md },
        ]}
        variant="label"
      >
        {setNumber}
      </Text>
      <View style={styles.field}>
        <TextField
          accessibilityLabel={`Carga em kg, ${label}`}
          editable={!done}
          inputMode="decimal"
          keyboardType="decimal-pad"
          label="kg"
          onChangeText={(value) => onChange(rowKey, "load", value)}
          selectTextOnFocus
          value={state.load}
        />
      </View>
      <View style={styles.field}>
        <TextField
          accessibilityLabel={`Repetições, ${label}`}
          editable={!done}
          inputMode="numeric"
          keyboardType="number-pad"
          label="reps"
          onChangeText={(value) => onChange(rowKey, "reps", value)}
          selectTextOnFocus
          value={state.reps}
        />
      </View>
      <View style={styles.action}>
        <Button
          accessibilityLabel={done ? `Desfazer ${label}` : `Concluir ${label}`}
          disabled={busy}
          label={done ? "Desfazer" : "Concluir"}
          onPress={() => onToggle(rowKey)}
          variant={done ? "secondary" : "primary"}
        />
      </View>
      {state.error ? (
        <Text
          accessibilityRole="alert"
          style={styles.error}
          tone="error"
          variant="caption"
        >
          {state.error}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-end",
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  number: { textAlign: "center" },
  field: { flex: 2 },
  action: { flex: 3 },
  error: { width: "100%" },
});
