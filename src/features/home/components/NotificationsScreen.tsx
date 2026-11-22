import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { ApiError } from "@/api/errors";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button, Notice, Screen, Text } from "@/components/ui";
import { formatDayTime } from "@/lib/time";
import { minTouchTarget, useTheme } from "@/theme";
import {
  useMarkRead,
  useNotifications,
  type AppNotification,
} from "@/features/home/api/use-notifications";
import { routeOf } from "@/features/home/targets";

export function NotificationsScreen() {
  const theme = useTheme();
  const notifications = useNotifications();
  const markRead = useMarkRead();

  if (notifications.isPending)
    return <LoadingState message="Carregando notificações" />;
  if (notifications.isError) {
    return (
      <Screen>
        <ErrorState
          description="Não foi possível carregar suas notificações."
          onRetry={() => void notifications.refetch()}
          traceId={
            notifications.error instanceof ApiError
              ? notifications.error.requestId
              : null
          }
        />
      </Screen>
    );
  }

  const items = notifications.data.pages.flatMap((page) => page.data);
  const hasUnread = items.some((item) => item.readAt === null);

  const open = (item: AppNotification) => {
    if (item.readAt === null) markRead.mutate({ ids: [item.id] });
    const route = routeOf(item);
    if (route) router.push(route);
  };

  return (
    <Screen scroll>
      <Text variant="title">Notificações</Text>
      {markRead.isError ? (
        <Notice
          message="Não foi possível marcar como lida. Tente de novo."
          tone="error"
        />
      ) : null}
      {items.length === 0 ? (
        <EmptyState
          description="Avisos do seu treinador e do app aparecem aqui."
          title="Nenhuma notificação"
        />
      ) : (
        <View style={{ gap: theme.spacing.md }}>
          {hasUnread ? (
            <Button
              disabled={markRead.isPending}
              label="Marcar todas como lidas"
              onPress={() => markRead.mutate({ all: true })}
              variant="secondary"
            />
          ) : null}
          {items.map((item) => (
            <Pressable
              accessibilityHint={routeOf(item) ? "Abre a tela do aviso" : undefined}
              accessibilityLabel={[
                item.readAt === null ? "Não lida" : null,
                item.title,
                item.body,
                formatDayTime(item.createdAt),
              ]
                .filter(Boolean)
                .join(", ")}
              accessibilityRole="button"
              key={item.id}
              onPress={() => open(item)}
              style={({ pressed }) => ({
                minHeight: minTouchTarget,
                gap: theme.spacing.xs,
                padding: theme.spacing.lg,
                borderRadius: theme.radii.md,
                borderWidth: 1,
                borderColor:
                  item.readAt === null ? theme.colors.primary : theme.colors.border,
                backgroundColor: pressed
                  ? theme.colors.soft
                  : item.readAt === null
                    ? theme.colors.primarySoft
                    : theme.colors.surface,
              })}
            >
              <Text variant="label">{item.title}</Text>
              {item.body ? <Text tone="textSecondary">{item.body}</Text> : null}
              <Text tone="textMuted" variant="caption">
                {formatDayTime(item.createdAt)}
              </Text>
            </Pressable>
          ))}
          {notifications.hasNextPage ? (
            <Button
              disabled={notifications.isFetchingNextPage}
              label={notifications.isFetchingNextPage ? "Carregando…" : "Carregar mais"}
              onPress={() => void notifications.fetchNextPage()}
              variant="secondary"
            />
          ) : null}
        </View>
      )}
    </Screen>
  );
}
