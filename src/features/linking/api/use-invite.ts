import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/api/http";

// TODO(contrato): trocar pelos tipos do cliente gerado do OpenAPI (FT-68).
export interface ResolvedInvite {
  inviteId: string;
  trainer: { name: string; cref: string; specialties: string[] };
}

export interface AcceptedLink {
  id: string;
  status: "ACTIVE";
  startedAt: string;
  trainer: { id: string; name: string; cref: string; specialties: string[] };
}

/** O link do e-mail traz o token; o código curto é digitado pelo aluno. */
export type InviteReference = { token: string } | { code: string };

export const inviteKeys = {
  all: ["invites"] as const,
  resolve: (reference: InviteReference) =>
    [...inviteKeys.all, "resolve", reference] as const,
};

export function useResolveInvite(reference: InviteReference | null) {
  return useQuery({
    queryKey: inviteKeys.resolve(reference ?? { code: "" }),
    enabled: reference !== null,
    queryFn: async () => {
      const query = new URLSearchParams(
        reference && "token" in reference
          ? { token: reference.token }
          : { code: reference?.code ?? "" },
      );
      const { data } = await apiRequest<ResolvedInvite>(
        `/invites/resolve?${query.toString()}`,
      );
      return data;
    },
  });
}

export function useAcceptInvite() {
  return useMutation({
    mutationFn: async (inviteId: string) => {
      const { data } = await apiRequest<AcceptedLink>("/invites/accept", {
        body: { inviteId },
        auth: true,
      });
      return data;
    },
  });
}
