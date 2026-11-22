import { Image } from "expo-image";
import { useNetInfo } from "@react-native-community/netinfo";
import { useVideoPlayer, VideoView } from "expo-video";
import { useState } from "react";
import { Linking, View, type ViewStyle } from "react-native";
import { Button, Text } from "@/components/ui";
import type { ExerciseDetail } from "@/features/library/api/use-exercise";
import { useVideoOnCellular } from "@/features/library/hooks/use-saved-exercise";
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
    return <OnDemandVideo name={exercise.name} style={frame} uri={exercise.mediaUrl} />;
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

/**
 * Vídeo sob demanda: no Wi‑Fi (ou com a opção do Perfil ligada) carrega direto; nos dados móveis,
 * só quando o aluno pede.
 */
function OnDemandVideo({
  uri,
  name,
  style,
}: {
  uri: string;
  name: string;
  style: ViewStyle;
}) {
  const theme = useTheme();
  const net = useNetInfo();
  const allowed = useVideoOnCellular();
  const [requested, setRequested] = useState(false);
  const onCellular = net.type === "cellular";
  if (!onCellular || allowed.data === true || requested) {
    return <ExerciseVideo name={name} style={style} uri={uri} />;
  }
  return (
    <View
      style={[
        style,
        { alignItems: "center", justifyContent: "center", gap: theme.spacing.sm },
      ]}
    >
      <Text tone="textMuted">Você está usando dados móveis.</Text>
      <Button
        label="Carregar vídeo"
        onPress={() => setRequested(true)}
        variant="secondary"
      />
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
