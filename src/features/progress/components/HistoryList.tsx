import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { ApiError } from "@/api/errors";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button, Text } from "@/components/ui";
import { minTouchTarget, useTheme } from "@/theme";
import { useHistory } from "@/features/progress/api/use-history";
import { formatKg, formatLocalDate, formatMinutes } from "@/features/progress/format";

/** Lista do histórico: um item por sessão finalizada, com o dia no fuso do aluno. */
export function HistoryList() {
  const theme = useTheme();
  const history = useHistory();

  if (history.isPending) return <LoadingState message="Carregando seu histórico" />;
  if (history.isError) {
    const offline = history.error instanceof ApiError && history.error.status === 0;
    return (
      <ErrorState
        description={
          offline
            ? "O histórico precisa de internet. Seus treinos novos ficam salvos no aparelho até enviar."
            : "Não foi possível carregar seu histórico."
        }
        onRetry={() => void history.refetch()}
        title={offline ? "Sem conexão" : undefined}
        traceId={history.error instanceof ApiError ? history.error.requestId : null}
      />
    );
  }
  const items = history.data.pages.flatMap((page) => page.data);
  if (items.length === 0) {
    return (
      <EmptyState
        description="Os treinos que você finalizar aparecem aqui depois de sincronizar."
        title="Nenhum treino no histórico"
      />
    );
  }
  return (
    <View accessibilityLabel="Histórico de treinos" style={{ gap: theme.spacing.sm }}>
      {items.map((item) => {
        const summary = [
          formatMinutes(item.durationSeconds),
          formatKg(item.volumeKg),
          item.rpe !== null ? `esforço ${item.rpe}` : null,
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <Pressable
            accessibilityHint="Abre as séries da sessão"
            accessibilityLabel={`${formatLocalDate(item.localDate)}, ${item.workoutName}, ${summary}`}
            accessibilityRole="button"
            key={item.id}
            onPress={() => router.push(`/historico/${item.id}`)}
            style={({ pressed }) => ({
              minHeight: minTouchTarget,
              gap: theme.spacing.xs,
              padding: theme.spacing.lg,
              borderRadius: theme.radii.md,
              borderWidth: 1,
              borderColor: theme.colors.border,
              backgroundColor: pressed ? theme.colors.soft : theme.colors.surface,
            })}
          >
            <Text tone="textMuted" variant="caption">
              {formatLocalDate(item.localDate)}
            </Text>
            <Text variant="label">{item.workoutName}</Text>
            <Text tone="textSecondary" variant="caption">
              {summary}
            </Text>
          </Pressable>
        );
      })}
      {history.hasNextPage ? (
        <Button
          disabled={history.isFetchingNextPage}
          label={history.isFetchingNextPage ? "Carregando…" : "Carregar mais"}
          onPress={() => void history.fetchNextPage()}
          variant="secondary"
        />
      ) : null}
    </View>
  );
}
