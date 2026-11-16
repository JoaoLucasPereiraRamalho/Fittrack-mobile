import { View } from "react-native";
import { Text } from "@/components/ui";
import { useTheme } from "@/theme";

interface EmptyStateProps {
  title: string;
  description?: string;
}

export function EmptyState({ title, description }: EmptyStateProps) {
  const theme = useTheme();

  return (
    <View
      style={{
        gap: theme.spacing.sm,
        padding: theme.spacing.xl,
        borderRadius: theme.radii.lg,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surfaceMuted,
        alignItems: "center",
      }}
    >
      <Text variant="subtitle">{title}</Text>
      {description ? (
        <Text style={{ textAlign: "center" }} tone="textMuted">
          {description}
        </Text>
      ) : null}
    </View>
  );
}
