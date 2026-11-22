import { router } from "expo-router";
import { Pressable } from "react-native";
import { Text } from "@/components/ui";
import { minTouchTarget, useTheme } from "@/theme";
import { useSyncState } from "@/features/execution/hooks/use-sync-state";
import { statusLabel, statusOf } from "@/features/execution/sync-messages";

/** Indicador discreto: tudo sincronizado, pendente (com ou sem conexão) ou erro. */
export function SyncStatusBadge() {
  const theme = useTheme();
  const state = useSyncState();
  const status = statusOf(state);
  const label = statusLabel(state);
  const colors = {
    synced: { bg: theme.colors.successBg, fg: "success" as const },
    pending: { bg: theme.colors.primarySoft, fg: "ink2" as const },
    offline: { bg: theme.colors.warningBg, fg: "warning" as const },
    error: { bg: theme.colors.errorBg, fg: "error" as const },
  }[status];
  return (
    <Pressable
      accessibilityHint="Abre os registros que ainda não chegaram ao servidor"
      accessibilityLabel={`Sincronização: ${label}`}
      accessibilityLiveRegion="polite"
      accessibilityRole="button"
      onPress={() => router.push("/sincronizacao")}
      style={{
        minHeight: minTouchTarget,
        justifyContent: "center",
        alignSelf: "flex-start",
        paddingHorizontal: theme.spacing.lg,
        borderRadius: theme.radii.pill,
        backgroundColor: colors.bg,
      }}
    >
      <Text tone={colors.fg} variant="label">
        {label}
      </Text>
    </Pressable>
  );
}
