import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Notice, Screen, Text } from "@/components/ui";
import type { LocalExercise } from "@/db";
import { minTouchTarget, useTheme } from "@/theme";

/** O exercício como ficou guardado com o treino: miniatura do cache, instruções e alternativas. */
export function SavedExerciseView({ exercise }: { exercise: LocalExercise }) {
  const theme = useTheme();
  return (
    <Screen scroll>
      <Notice message="Sem conexão. Mostrando o que está salvo no aparelho." />
      {exercise.thumbnailUrl ? (
        <Image
          accessibilityLabel={`Imagem: ${exercise.name}`}
          cachePolicy="disk"
          contentFit="cover"
          source={{ uri: exercise.thumbnailUrl }}
          style={{
            width: "100%",
            aspectRatio: 16 / 9,
            borderRadius: theme.radii.lg,
            backgroundColor: theme.colors.soft,
          }}
        />
      ) : null}
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="title">{exercise.name}</Text>
        <Text tone="textMuted">
          {exercise.muscleGroup} · {exercise.equipment}
        </Text>
        {exercise.videoUrl ? (
          <Text tone="textMuted" variant="caption">
            O vídeo precisa de internet.
          </Text>
        ) : null}
      </View>
      {exercise.instructions.length > 0 ? (
        <View style={{ gap: theme.spacing.sm }}>
          <Text variant="subtitle">Como executar</Text>
          {exercise.instructions.map((step, index) => (
            <Text key={step}>
              {index + 1}. {step}
            </Text>
          ))}
        </View>
      ) : null}
      {exercise.alternatives.length > 0 ? (
        <View style={{ gap: theme.spacing.sm }}>
          <Text variant="subtitle">Alternativas</Text>
          {exercise.alternatives.map((alternative) => (
            <Pressable
              accessibilityHint="Abre o detalhe da alternativa"
              accessibilityRole="button"
              key={alternative.id}
              onPress={() => router.push(`/exercicio/${alternative.id}`)}
              style={{
                minHeight: minTouchTarget,
                justifyContent: "center",
                paddingHorizontal: theme.spacing.lg,
                borderRadius: theme.radii.md,
                borderWidth: 1,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surface,
              }}
            >
              <Text variant="label">{alternative.name}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
