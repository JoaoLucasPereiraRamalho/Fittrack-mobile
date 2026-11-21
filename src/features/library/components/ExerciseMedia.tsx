import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { Linking, View, type ViewStyle } from "react-native";
import { Button, Text } from "@/components/ui";
import type { ExerciseDetail } from "@/features/library/api/use-exercise";
import { useTheme } from "@/theme";

/**
 * Vídeo enviado toca no próprio app; imagem vem do cache em disco do expo-image (não baixa de
 * novo em rede móvel); link externo (YouTube, Vimeo) abre no app ou navegador do sistema.
 */
export function ExerciseMedia({ exercise }: { exercise: ExerciseDetail }) {
  const theme = useTheme();
  const frame = {
    width: "100%" as const,
    aspectRatio: 16 / 9,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.soft,
    overflow: "hidden" as const,
  };

  if (exercise.mediaUrl && exercise.mediaType?.startsWith("video/")) {
    return <ExerciseVideo name={exercise.name} style={frame} uri={exercise.mediaUrl} />;
  }
  if (exercise.mediaUrl) {
    return (
      <Image
        accessibilityLabel={`Demonstração: ${exercise.name}`}
        cachePolicy="disk"
        contentFit="cover"
        // A URL assinada muda a cada consulta; a chave estável mantém o cache.
        source={{ uri: exercise.mediaUrl, cacheKey: `exercise-media-${exercise.id}` }}
        style={frame}
      />
    );
  }
  return (
    <View
      style={[
        frame,
        { alignItems: "center", justifyContent: "center", gap: theme.spacing.sm },
      ]}
    >
      {exercise.videoUrl ? (
        <Button
          label="Assistir vídeo"
          onPress={() => void Linking.openURL(exercise.videoUrl ?? "")}
          variant="secondary"
        />
      ) : (
        <Text tone="textMuted">Sem vídeo</Text>
      )}
    </View>
  );
}

function ExerciseVideo({
  uri,
  name,
  style,
}: {
  uri: string;
  name: string;
  style: ViewStyle;
}) {
  // Demonstração sem fala: começa mudo e só toca quando o aluno aperta play.
  const player = useVideoPlayer(uri, (instance) => {
    instance.muted = true;
    instance.loop = true;
  });
  return (
    <VideoView
      accessibilityLabel={`Vídeo: ${name}`}
      contentFit="contain"
      nativeControls
      player={player}
      style={style}
    />
  );
}
