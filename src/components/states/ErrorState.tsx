import { View } from "react-native";
import { Button, Text } from "@/components/ui";
import { useTheme } from "@/theme";

interface ErrorStateProps {
  title?: string;
  description?: string;
  traceId?: string | null;
  onRetry?: () => void;
}

export function ErrorState({
  title = "Algo deu errado",
  description = "Não foi possível carregar as informações.",
  traceId,
  onRetry,
}: ErrorStateProps) {
  const theme = useTheme();

  return (
    <View
      accessibilityRole="alert"
      style={{ gap: theme.spacing.md, alignItems: "center" }}
    >
      <Text variant="subtitle">{title}</Text>
      <Text style={{ textAlign: "center" }} tone="textMuted">
        {description}
      </Text>
      {onRetry ? <Button label="Tentar de novo" onPress={onRetry} /> : null}
      {traceId ? (
        <Text selectable tone="textMuted" variant="caption">
          Código para suporte: {traceId}
        </Text>
      ) : null}
    </View>
  );
}
