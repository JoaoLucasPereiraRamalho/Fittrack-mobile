import { useMutation, useQuery } from "@tanstack/react-query";
import {
  inviteAcceptanceAccept,
  inviteLookupResolve,
  type InviteLookupResolve200,
} from "@/api/generated/fittrack";

export type ResolvedInvite = InviteLookupResolve200["data"];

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
      const { data } = await inviteLookupResolve(reference ?? { code: "" });
      return data;
    },
  });
}

export function useAcceptInvite() {
  return useMutation({
    mutationFn: async (inviteId: string) => {
      const { data } = await inviteAcceptanceAccept({ inviteId });
      return data;
    },
  });
}
