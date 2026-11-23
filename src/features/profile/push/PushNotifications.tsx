import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect } from "react";
import { routeForNotification } from "./notification-target";
import { registerForPush, type PushConfig } from "./push-registration";

// Com o app aberto, a notificação também aparece (o servidor só manda o que a preferência deixa).
Notifications.setNotificationHandler({
  handleNotification: () =>
    Promise.resolve({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
});

/**
 * Montado nas abas, com a sessão aberta: registra o aparelho de novo se a permissão já foi dada
 * (o token pode mudar) e abre a tela certa ao tocar numa notificação, inclusive com o app fechado.
 */
export function PushNotifications({ config }: { config: PushConfig }) {
  useEffect(() => {
    void registerForPush(config, { ask: false });
  }, [config]);

  useEffect(() => {
    const open = (response: Notifications.NotificationResponse) =>
      router.push(
        routeForNotification(
          response.notification.request.content.data as
            Record<string, unknown> | undefined,
        ),
      );
    void Notifications.getLastNotificationResponseAsync().then((last) => {
      if (last) open(last);
    });
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, []);

  return null;
}
