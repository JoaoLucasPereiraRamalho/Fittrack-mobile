import { View } from "react-native";
import { useTheme } from "@/theme";
import { Text } from "./Text";

interface NoticeProps {
  message: string;
  tone?: "info" | "success" | "error";
}

/** Caixa de aviso do design system; erro é anunciado assim que aparece. */
export function Notice({ message, tone = "info" }: NoticeProps) {
  const theme = useTheme();
  const colors = {
    info: { bg: theme.colors.primarySoft, fg: "ink2" as const },
    success: { bg: theme.colors.successBg, fg: "success" as const },
    error: { bg: theme.colors.errorBg, fg: "error" as const },
  }[tone];
  return (
    <View
      accessibilityLiveRegion={tone === "info" ? "none" : "polite"}
      accessibilityRole={tone === "error" ? "alert" : undefined}
      style={{
        backgroundColor: colors.bg,
        borderRadius: theme.radii.md,
        padding: theme.spacing.lg,
      }}
    >
      <Text tone={colors.fg}>{message}</Text>
    </View>
  );
}
