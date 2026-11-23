import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  accountDeletionCancel,
  accountDeletionSchedule,
  accountDeletionStatus,
  dataExportLatest,
  dataExportRequest,
} from "@/api/generated/fittrack";

export const accountKeys = {
  all: ["account"] as const,
  dataExport: () => [...accountKeys.all, "data-export"] as const,
  deletion: () => [...accountKeys.all, "deletion"] as const,
};

/** Última exportação; enquanto o arquivo é montado, confere de novo a cada 5 s. */
export function useDataExport() {
  return useQuery({
    queryKey: accountKeys.dataExport(),
    queryFn: async () => (await dataExportLatest()).data,
    refetchInterval: (query) =>
      query.state.data?.status === "PENDING" ? 5_000 : false,
  });
}

export function useRequestDataExport() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (password: string) =>
      (await dataExportRequest({ password })).data,
    onSuccess: (data) => client.setQueryData(accountKeys.dataExport(), data),
  });
}

export function useAccountDeletion() {
  return useQuery({
    queryKey: accountKeys.deletion(),
    queryFn: async () => (await accountDeletionStatus()).data,
  });
}

export function useScheduleDeletion() {
  return useMutation({
    mutationFn: async (password: string) =>
      (await accountDeletionSchedule({ password })).data,
  });
}

export function useCancelDeletion() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => accountDeletionCancel(),
    onSuccess: () => client.setQueryData(accountKeys.deletion(), null),
  });
}
