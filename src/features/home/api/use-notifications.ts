import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  notificationsList,
  notificationsMarkRead,
  notificationsUnreadCount,
  type NotificationsList200,
  type NotificationsMarkReadBody,
} from "@/api/generated/fittrack";

export type AppNotification = NotificationsList200["data"][number];

export const notificationKeys = {
  all: ["notifications"] as const,
  list: () => [...notificationKeys.all, "list"] as const,
  unread: () => [...notificationKeys.all, "unread-count"] as const,
};

export function useNotifications() {
  return useInfiniteQuery({
    queryKey: notificationKeys.list(),
    queryFn: async ({ pageParam }) =>
      notificationsList({ limit: 20, ...(pageParam ? { cursor: pageParam } : {}) }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.page.hasMore ? last.page.nextCursor : null),
  });
}

/** Número do sino; volta a consultar ao reabrir o app. */
export function useUnreadCount() {
  return useQuery({
    queryKey: notificationKeys.unread(),
    queryFn: async () => (await notificationsUnreadCount()).data.unread,
  });
}

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: NotificationsMarkReadBody) =>
      (await notificationsMarkRead(body)).data,
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}
