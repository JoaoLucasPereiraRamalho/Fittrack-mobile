import { useState } from "react";
import { ApiError } from "@/api/errors";
import { ErrorState } from "@/components/states";
import { Button, Screen, Text, TextField } from "@/components/ui";
import { useResolveInvite } from "@/features/linking/api/use-invite";
import { invalidInvite } from "@/features/linking/invite-messages";
import { inviteCodeSchema } from "@/features/linking/schemas/invite-code.schema";
import { InvalidInviteView } from "./InvalidInviteView";
import { InviteCard } from "./InviteCard";

/**
 * Para quem recebeu só o código. Sem o token, a conta nova é criada sem vínculo e o aluno volta
 * aqui logado para aceitar (`/convite?codigo=...`).
 */
export function InviteByCode({ initialCode }: { initialCode?: string }) {
  const [input, setInput] = useState(initialCode ?? "");
  const [code, setCode] = useState<string | null>(
    initialCode?.trim().toUpperCase() || null,
  );
  const [error, setError] = useState<string | undefined>();
  const resolved = useResolveInvite(code ? { code } : null);

  function submit() {
    const parsed = inviteCodeSchema.safeParse({ code: input });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    setCode(parsed.data.code);
  }

  if (code && resolved.isSuccess) {
    return (
      <InviteCard
        invite={resolved.data}
        loginHref={{ pathname: "/login", params: { codigo: code } }}
        registerHref={{ pathname: "/cadastro", params: { codigo: code } }}
      />
    );
  }
  if (code && resolved.isError) {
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
    <Screen scroll>
      <Text variant="title">Abrir convite</Text>
      <Text tone="textMuted">Digite o código que veio no e-mail do seu treinador.</Text>
      <TextField
        autoCapitalize="characters"
        autoCorrect={false}
        error={error}
        label="Código do convite"
        onChangeText={setInput}
        placeholder="JS-7K2QX9"
        value={input}
      />
      <Button
        label="Continuar"
        loading={code !== null && resolved.isFetching}
        onPress={submit}
      />
    </Screen>
  );
}
