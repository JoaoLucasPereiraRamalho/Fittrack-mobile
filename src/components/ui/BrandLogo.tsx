import { View } from "react-native";
import { useTheme } from "@/theme";
import { Text } from "./Text";

/** Marca FitTrack Pro; `inverted` sobre o fundo escuro (tela do convite). */
export function BrandLogo({ inverted = false }: { inverted?: boolean }) {
  const theme = useTheme();
  return (
    <View
      accessibilityLabel="FitTrack Pro"
      accessible
      style={{ flexDirection: "row", alignItems: "center", gap: theme.spacing.md }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: theme.radii.md,
          backgroundColor: theme.colors.primary,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text
          style={{ fontSize: 20, lineHeight: 24 }}
          tone="primaryContrast"
          variant="label"
        >
          ↗
        </Text>
      </View>
      <Text tone={inverted ? "onInk" : "text"} variant="title">
        FitTrack{" "}
        <Text tone={inverted ? "primaryLight" : "primary"} variant="title">
          Pro
        </Text>
      </Text>
    </View>
  );
}
