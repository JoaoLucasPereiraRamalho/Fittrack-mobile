import { router } from "expo-router";
import { FlatList, Pressable, View } from "react-native";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button, Screen, Text } from "@/components/ui";
import { ApiError } from "@/api/errors";
import { minTouchTarget, useTheme } from "@/theme";
import { useMyVideos, type MyVideo } from "@/features/videos/api/use-videos";
import { formatDuration, formatSentAt, STATUS_LABEL } from "@/features/videos/format";

/** Aba Vídeos: o histórico do aluno e o atalho para enviar um vídeo novo. */
export function VideosScreen() {
  const theme = useTheme();
  const videos = useMyVideos();
  const items = videos.data?.pages.flatMap((page) => page.data) ?? [];

  const header = (
    <View style={{ gap: theme.spacing.md }}>
      <Text variant="title">Vídeos</Text>
      <Text tone="textMuted">
        Grave um exercício e mande para o seu treinador analisar a técnica.
      </Text>
      <Button label="Enviar vídeo" onPress={() => router.push("/videos/novo")} />
    </View>
  );

  if (videos.isPending) {
    return (
      <Screen>
        {header}
        <LoadingState message="Carregando seus vídeos" />
      </Screen>
    );
  }
  if (videos.isError) {
    return (
      <Screen>
        {header}
        <ErrorState
          description="Não foi possível carregar seus vídeos."
          onRetry={() => void videos.refetch()}
          traceId={videos.error instanceof ApiError ? videos.error.traceId : null}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <FlatList
        ItemSeparatorComponent={() => <View style={{ height: theme.spacing.sm }} />}
        ListEmptyComponent={
          <EmptyState
            description="Os vídeos que você enviar aparecem aqui, com o comentário do treinador."
            title="Nenhum vídeo enviado"
          />
        }
        ListFooterComponent={
          videos.hasNextPage ? (
            <Button
              label="Carregar mais"
              loading={videos.isFetchingNextPage}
              onPress={() => void videos.fetchNextPage()}
              variant="secondary"
            />
          ) : undefined
        }
        ListHeaderComponent={
          <View style={{ marginBottom: theme.spacing.lg }}>{header}</View>
        }
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <VideoRow video={item} />}
      />
    </Screen>
  );
}

function VideoRow({ video }: { video: MyVideo }) {
  const theme = useTheme();
  const tone =
    video.status === "REVIEWED"
      ? "success"
      : video.status === "UPLOADING"
        ? "warning"
        : "textMuted";
  return (
    <Pressable
      accessibilityHint="Abre o vídeo"
      accessibilityLabel={`${video.exercise.name}, ${STATUS_LABEL[video.status]}, ${formatSentAt(video.createdAt)}`}
      accessibilityRole="button"
      onPress={() => router.push(`/videos/${video.id}`)}
      style={{
        gap: theme.spacing.xs,
        padding: theme.spacing.md,
        borderRadius: theme.radii.lg,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface,
        minHeight: minTouchTarget,
      }}
    >
      <Text variant="label">{video.exercise.name}</Text>
      <Text tone={tone} variant="caption">
        {STATUS_LABEL[video.status]}
      </Text>
      <Text tone="textMuted" variant="caption">
        {formatSentAt(video.createdAt)} · {formatDuration(video.durationSeconds)}
      </Text>
      {video.feedback ? <Text numberOfLines={2}>“{video.feedback}”</Text> : null}
    </Pressable>
  );
}
