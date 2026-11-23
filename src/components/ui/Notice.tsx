import { useEffect } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import { useTheme } from "@/theme";
import { Text } from "./Text";

interface NoticeProps {
  message: string;
  tone?: "info" | "success" | "error";
}

/**
 * Caixa de aviso do design system; sucesso e erro são anunciados assim que aparecem. A região
 * viva só existe no Android, então no iOS o anúncio é pedido ao VoiceOver.
 */
export function Notice({ message, tone = "info" }: NoticeProps) {
  const theme = useTheme();
  useEffect(() => {
    if (Platform.OS === "ios" && tone !== "info") {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, [message, tone]);
  const colors = {
    info: { bg: theme.colors.primarySoft, fg: "text" as const },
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
