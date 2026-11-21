import { ErrorState, LoadingState } from "@/components/states";
import { Screen } from "@/components/ui";
import { useResolveInvite } from "@/features/linking/api/use-invite";
import { invalidInvite } from "@/features/linking/invite-messages";
import { ApiError } from "@/api/errors";
import { InvalidInviteView } from "./InvalidInviteView";
import { InviteCard } from "./InviteCard";

/** Aberto pelo link do convite (`/convite/<token>`, no app ou pelo esquema fittrack://). */
export function InviteByLink({ token }: { token: string }) {
  const resolved = useResolveInvite({ token });

  if (resolved.isPending) return <LoadingState message="Abrindo o convite" />;
  if (resolved.isError) {
    const invalid = invalidInvite(resolved.error);
    if (invalid) return <InvalidInviteView {...invalid} />;
    return (
      <Screen>
        <ErrorState
          description="Não foi possível abrir o convite agora."
          onRetry={() => void resolved.refetch()}
          traceId={resolved.error instanceof ApiError ? resolved.error.requestId : null}
        />
      </Screen>
    );
  }
  return (
    <InviteCard
      invite={resolved.data}
      loginHref={{ pathname: "/login", params: { convite: token } }}
      registerHref={{ pathname: "/cadastro", params: { convite: token } }}
    />
  );
}
