import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Switch, View } from "react-native";
import { Text } from "@/components/ui";
import { getVideoOnCellular, setVideoOnCellular } from "@/db";
import { useTheme } from "@/theme";

const key = ["preferences", "videoOnCellular"] as const;

/** Vídeos de exercício pelos dados móveis (desligado: só no Wi‑Fi ou quando o aluno pede). */
export function VideoDataSetting() {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const value = useQuery({
    queryKey: key,
    networkMode: "always",
    queryFn: () => getVideoOnCellular(),
  });
  const save = useMutation({
    networkMode: "always",
    mutationFn: (enabled: boolean) =>
      setVideoOnCellular(enabled, new Date().toISOString()),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
  const enabled = save.isPending ? save.variables : (value.data ?? false);
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: theme.spacing.md,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text variant="label">Vídeos pelos dados móveis</Text>
        <Text tone="textMuted" variant="caption">
          Desligado, os vídeos dos exercícios só carregam no Wi‑Fi ou quando você pedir.
        </Text>
      </View>
      <Switch
        accessibilityLabel="Vídeos pelos dados móveis"
        accessibilityRole="switch"
        accessibilityState={{ checked: enabled }}
        disabled={value.isPending}
        onValueChange={(next) => save.mutate(next)}
        value={enabled}
      />
    </View>
  );
}
