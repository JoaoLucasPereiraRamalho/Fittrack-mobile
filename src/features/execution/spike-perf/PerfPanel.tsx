import { View } from "react-native";
import { Button, Text } from "@/components/ui";
import { useTheme } from "@/theme";
import { formatMs, type PerfSummary } from "./perf-stats";

interface PerfPanelProps {
  bulkCount: number;
  tap: PerfSummary | null;
  bulkTotal: PerfSummary | null;
  lastBulkWrites: PerfSummary | null;
  bulkRunning: boolean;
  bulkError: string | null;
  onRunBulk: () => void;
  onReset: () => void;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const summaryText = (summary: PerfSummary) =>
  `média ${formatMs(summary.meanMs)} · pior ${formatMs(summary.worstMs)}`;

export function PerfPanel({
  bulkCount,
  tap,
  bulkTotal,
  lastBulkWrites,
  bulkRunning,
  bulkError,
  onRunBulk,
  onReset,
}: PerfPanelProps) {
  const theme = useTheme();

  return (
    <View
      style={{
        gap: theme.spacing.sm,
        padding: theme.spacing.md,
        borderRadius: theme.radii.md,
        backgroundColor: theme.colors.surfaceMuted,
      }}
    >
      <Text accessibilityRole="header" variant="subtitle">
        Medições
      </Text>
      <Text accessibilityLiveRegion="polite">
        {tap
          ? `Toque em concluir: ${plural(tap.count, "amostra", "amostras")} · ${summaryText(tap)}`
          : "Toque em concluir: nenhuma amostra"}
      </Text>
      <Text accessibilityLiveRegion="polite">
        {bulkTotal
          ? `Gravação de ${bulkCount} séries: ${plural(bulkTotal.count, "rodada", "rodadas")} · ${summaryText(bulkTotal)}`
          : `Gravação de ${bulkCount} séries: nenhuma rodada`}
      </Text>
      {lastBulkWrites ? (
        <Text tone="textMuted">
          Última rodada, por gravação: {summaryText(lastBulkWrites)}
        </Text>
      ) : null}
      {bulkError ? (
        <Text accessibilityRole="alert" tone="error">
          {bulkError}
        </Text>
      ) : null}
      <Button
        label={`Gravar ${bulkCount} séries`}
        loading={bulkRunning}
        onPress={onRunBulk}
      />
      <Button
        disabled={bulkRunning}
        label="Zerar medições"
        onPress={onReset}
        variant="secondary"
      />
    </View>
  );
}
