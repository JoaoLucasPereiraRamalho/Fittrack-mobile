import { useVideoPlayer, VideoView } from "expo-video";
import { router } from "expo-router";
import { Alert, View } from "react-native";
import { ApiError } from "@/api/errors";
import { ErrorState, LoadingState } from "@/components/states";
import { Button, Notice, Screen, Text } from "@/components/ui";
import { useTheme } from "@/theme";
import { useDeleteVideo, useMyVideo } from "@/features/videos/api/use-videos";
import { formatDuration, formatSentAt, STATUS_LABEL } from "@/features/videos/format";

/** Um vídeo do aluno: assistir, ler o comentário do treinador e apagar. */
export function VideoDetailScreen({ videoId }: { videoId: string }) {
  const theme = useTheme();
  const video = useMyVideo(videoId);
  const remove = useDeleteVideo();

  if (video.isPending) {
    return (
      <Screen>
        <LoadingState message="Abrindo o vídeo" />
      </Screen>
    );
  }
  if (video.isError) {
    const gone = video.error instanceof ApiError && video.error.status === 404;
    return (
      <Screen>
        <ErrorState
          description={
            gone ? "Este vídeo não existe mais." : "Não foi possível abrir o vídeo."
          }
          onRetry={gone ? undefined : () => void video.refetch()}
          traceId={video.error instanceof ApiError ? video.error.traceId : null}
        />
      </Screen>
    );
  }
  const data = video.data;

  const confirmDelete = () =>
    Alert.alert(
      "Apagar vídeo?",
      data.status === "UPLOADING"
        ? "O envio incompleto será cancelado."
        : "O vídeo some para você e para o seu treinador.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Apagar",
          style: "destructive",
          onPress: () => remove.mutate(videoId, { onSuccess: () => router.back() }),
        },
      ],
    );

  return (
    <Screen scroll>
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="title">{data.exercise.name}</Text>
        <Text tone="textMuted">
          {formatSentAt(data.createdAt)} · {formatDuration(data.durationSeconds)} ·{" "}
          {STATUS_LABEL[data.status]}
        </Text>
      </View>
      {data.playbackUrl ? (
        <Player name={data.exercise.name} uri={data.playbackUrl} />
      ) : (
        <Notice
          message="O envio deste vídeo não terminou. Apague e envie de novo pela aba Vídeos."
          tone="info"
        />
      )}
      {data.note ? (
        <View style={{ gap: theme.spacing.xs }}>
          <Text variant="label">Sua observação</Text>
          <Text>{data.note}</Text>
        </View>
      ) : null}
      <View
        style={{
          gap: theme.spacing.xs,
          padding: theme.spacing.md,
          borderRadius: theme.radii.lg,
          backgroundColor: theme.colors.soft,
        }}
      >
        <Text variant="label">Comentário do treinador</Text>
        <Text tone={data.feedback ? "text" : "textMuted"}>
          {data.feedback ??
            (data.status === "REVIEWED"
              ? "O treinador revisou sem deixar comentário."
              : "Ainda não revisado. Você recebe um aviso quando o treinador comentar.")}
        </Text>
      </View>
      {remove.isError ? (
        <Notice
          message="Não foi possível apagar o vídeo. Tente de novo."
          tone="error"
        />
      ) : null}
      <Button
        label="Apagar vídeo"
        loading={remove.isPending}
        onPress={confirmDelete}
        variant="secondary"
      />
    </Screen>
  );
}

function Player({ uri, name }: { uri: string; name: string }) {
  const theme = useTheme();
  const player = useVideoPlayer(uri);
  return (
    <VideoView
      accessibilityLabel={`Vídeo: ${name}`}
      contentFit="contain"
      nativeControls
      player={player}
      style={{
        width: "100%",
        aspectRatio: 9 / 16,
        maxHeight: 480,
        borderRadius: theme.radii.lg,
        backgroundColor: theme.colors.ink,
      }}
    />
  );
}
