import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  preferencesGet,
  preferencesUpdate,
  type PreferencesGet200,
  type PreferencesUpdateBody,
} from "@/api/generated/fittrack";

export type NotificationPreferences = PreferencesGet200["data"];

const key = ["notification-preferences"] as const;

export function useNotificationPreferences() {
  return useQuery({
    queryKey: key,
    queryFn: async () => (await preferencesGet()).data,
  });
}

/** PATCH: o servidor devolve as preferências completas, que substituem o cache. */
export function useUpdateNotificationPreferences() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: PreferencesUpdateBody) =>
      (await preferencesUpdate(body)).data,
    onSuccess: (data) => client.setQueryData(key, data),
  });
}
