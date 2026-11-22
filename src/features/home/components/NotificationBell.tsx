import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Text } from "@/components/ui";
import { minTouchTarget, useTheme } from "@/theme";
import { useUnreadCount } from "@/features/home/api/use-notifications";

export function NotificationBell() {
  const theme = useTheme();
  const unread = useUnreadCount();
  const count = unread.data ?? 0;
  const label =
    count === 0
      ? "Notificações"
      : `Notificações, ${count} ${count === 1 ? "não lida" : "não lidas"}`;
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={() => router.push("/notificacoes")}
      style={{
        minWidth: minTouchTarget,
        minHeight: minTouchTarget,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: theme.radii.pill,
        backgroundColor: theme.colors.soft,
      }}
    >
      {/* TODO(design): ícone de sino do design system. */}
      <Text importantForAccessibility="no-hide-descendants" variant="label">
        Avisos
      </Text>
      {count > 0 ? (
        <View
          importantForAccessibility="no-hide-descendants"
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            minWidth: theme.spacing.lg + theme.spacing.xs,
            paddingHorizontal: theme.spacing.xs,
            borderRadius: theme.radii.pill,
            backgroundColor: theme.colors.error,
            alignItems: "center",
          }}
        >
          <Text style={{ color: theme.colors.primaryContrast }} variant="caption">
            {count > 99 ? "99+" : count}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
