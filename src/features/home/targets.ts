import type { Href } from "expo-router";
import type { AppNotification } from "./api/use-notifications";

/** Para onde a notificação leva (o servidor diz a tela; o app só mapeia para a rota). */
export function routeOf(notification: AppNotification): Href | null {
  switch (notification.target.screen) {
    case "WORKOUTS":
      return "/treinos";
    case "VIDEO": {
      const videoId = notification.target.params.videoId;
      return videoId ? `/videos/${videoId}` : "/videos";
    }
    default:
      return null;
  }
}
