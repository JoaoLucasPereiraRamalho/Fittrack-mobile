import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View, type ViewStyle } from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { useTheme } from "@/theme";

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  contentStyle?: ViewStyle;
  /** `ink`: fundo escuro da marca (tela do convite). */
  background?: "surface" | "ink";
}

export function Screen({
  children,
  scroll = false,
  edges,
  contentStyle,
  background = "surface",
}: ScreenProps) {
  const theme = useTheme();
  const content = [{ padding: theme.spacing.lg, gap: theme.spacing.lg }, contentStyle];

  return (
    <SafeAreaView
      edges={edges}
      style={[styles.root, { backgroundColor: theme.colors[background] }]}
    >
      {scroll ? (
        <ScrollView contentContainerStyle={content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.root, content]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
