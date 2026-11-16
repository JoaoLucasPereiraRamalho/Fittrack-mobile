import { ActivityIndicator } from "react-native";
import { useTheme } from "@/theme";

interface SpinnerProps {
  label?: string;
  size?: "small" | "large";
}

export function Spinner({ label = "Carregando", size = "large" }: SpinnerProps) {
  const theme = useTheme();

  return (
    <ActivityIndicator
      accessibilityLabel={label}
      accessibilityRole="progressbar"
      color={theme.colors.primary}
      size={size}
    />
  );
}
