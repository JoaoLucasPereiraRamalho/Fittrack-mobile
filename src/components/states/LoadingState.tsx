import { View } from "react-native";
import { Spinner, Text } from "@/components/ui";
import { useTheme } from "@/theme";

interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = "Carregando…" }: LoadingStateProps) {
  const theme = useTheme();

  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: theme.spacing.md,
      }}
    >
      <Spinner label={message} />
      <Text tone="textMuted">{message}</Text>
    </View>
  );
}
