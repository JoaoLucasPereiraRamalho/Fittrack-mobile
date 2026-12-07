/** Rotas do app para onde o toque numa notificação leva. */
export type NotificationHref =
  "/mensagens" | "/conquistas" | "/treinos" | "/inicio" | "/notificacoes" | "/videos";

/**
 * Tela que abre ao tocar na notificação, a partir de `data.screen` (o mesmo `target.screen` da
 * notificação na API). Tela desconhecida abre a lista de notificações.
 */
export function routeForNotification(
  data: Record<string, unknown> | undefined,
): NotificationHref {
  switch (data?.screen) {
    case "CONVERSATION":
      return "/mensagens";
    case "ACHIEVEMENTS":
      return "/conquistas";
    case "WORKOUTS":
      return "/treinos";
    case "HOME":
      return "/inicio";
    case "VIDEO":
      return "/videos";
    default:
      return "/notificacoes";
  }
}
