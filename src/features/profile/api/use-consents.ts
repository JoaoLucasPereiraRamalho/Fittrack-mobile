import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  consentsGrant,
  consentsRevoke,
  consentsStatus,
  privacyAccessLog,
  type ConsentsStatus200,
  type PrivacyAccessLog200,
} from "@/api/generated/fittrack";

export type Consents = ConsentsStatus200["data"];
export type ConsentType = Consents["consents"][number]["type"];
export type AccessLogEntry = PrivacyAccessLog200["data"][number];

export const privacyKeys = {
  all: ["privacy"] as const,
  consents: () => [...privacyKeys.all, "consents"] as const,
  accessLog: () => [...privacyKeys.all, "access-log"] as const,
};

export function useConsents(enabled = true) {
  return useQuery({
    queryKey: privacyKeys.consents(),
    queryFn: async () => (await consentsStatus()).data,
    enabled,
  });
}

export function useGrantConsent() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { type: ConsentType; version: string }) =>
      (await consentsGrant(input)).data,
    onSuccess: (data) => client.setQueryData(privacyKeys.consents(), data),
  });
}

export function useRevokeConsent() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (type: ConsentType) => (await consentsRevoke(type)).data,
    onSuccess: (data) => client.setQueryData(privacyKeys.consents(), data),
  });
}

/** Quem leu os dados de saúde do aluno, mais recentes primeiro (cursor opaco). */
export function useAccessLog() {
  return useInfiniteQuery({
    queryKey: privacyKeys.accessLog(),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      privacyAccessLog({ limit: 20, ...(pageParam && { cursor: pageParam }) }),
    getNextPageParam: (last) => (last.page.hasMore ? last.page.nextCursor : null),
  });
}
