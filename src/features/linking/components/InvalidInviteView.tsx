import { router } from "expo-router";
import { View } from "react-native";
import { Button, Screen, Text } from "@/components/ui";
import type { InvalidInvite } from "@/features/linking/invite-messages";
import { useTheme } from "@/theme";

/** Design: app-convite-invalido. */
export function InvalidInviteView({ title, description }: InvalidInvite) {
  const theme = useTheme();
  return (
    <Screen contentStyle={{ alignItems: "center", paddingTop: theme.spacing.xxl * 2 }}>
      <View
        importantForAccessibility="no-hide-descendants"
        style={{
          width: 64,
          height: 64,
          borderRadius: theme.radii.pill,
          backgroundColor: theme.colors.errorBg,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text tone="error" variant="title">
          !
        </Text>
      </View>
      <Text style={{ textAlign: "center" }} variant="title">
        {title}
      </Text>
      <Text style={{ textAlign: "center" }} tone="textMuted">
        {description}
      </Text>
      <Button
        label="Voltar ao início"
        onPress={() => router.replace("/")}
        variant="secondary"
      />
    </Screen>
  );
}
