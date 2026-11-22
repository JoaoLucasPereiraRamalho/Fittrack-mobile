import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Text } from "@/components/ui";
import type { LocalExercise, LocalPrescribedSession } from "@/db";
import { minTouchTarget, useTheme } from "@/theme";
import { muscleGroupsOf, sessionSummary } from "@/features/workouts/format";

export function SessionCard({
  session,
  exercises,
  highlight,
}: {
  session: LocalPrescribedSession;
  exercises: Map<string, LocalExercise>;
  highlight?: string;
}) {
  const theme = useTheme();
  const groups = muscleGroupsOf(session, exercises);
  const summary = sessionSummary(session.items.length, session.estimatedMinutes);
  return (
    <Pressable
      accessibilityHint="Abre os exercícios da sessão"
      accessibilityLabel={[highlight, session.name, session.subtitle, summary]
        .filter(Boolean)
        .join(", ")}
      accessibilityRole="button"
      onPress={() => router.push(`/treino/${session.id}`)}
      style={({ pressed }) => ({
        minHeight: minTouchTarget,
        gap: theme.spacing.xs,
        padding: theme.spacing.lg,
        borderRadius: theme.radii.lg,
        borderWidth: 1,
        borderColor: highlight ? theme.colors.primary : theme.colors.border,
        backgroundColor: pressed ? theme.colors.soft : theme.colors.surface,
      })}
    >
      {highlight ? (
        <Text tone="primary" variant="caption">
          {highlight}
        </Text>
      ) : null}
      <Text variant="subtitle">{session.name}</Text>
      {session.subtitle ? <Text tone="textSecondary">{session.subtitle}</Text> : null}
      <View style={{ gap: theme.spacing.xs }}>
        {groups.length > 0 ? (
          <Text tone="textMuted" variant="caption">
            {groups.join(" · ")}
          </Text>
        ) : null}
        <Text tone="textMuted" variant="caption">
          {summary}
        </Text>
      </View>
    </Pressable>
  );
}
