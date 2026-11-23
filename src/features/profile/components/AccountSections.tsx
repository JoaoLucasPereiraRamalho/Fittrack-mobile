import { router } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";
import { endSession } from "@/api/session";
import { ApiError } from "@/api/errors";
import { Button, Checkbox, Notice, Text, TextField } from "@/components/ui";
import { formatDayTime } from "@/lib/time";
import { useTheme } from "@/theme";
import {
  useAccountDeletion,
  useCancelDeletion,
  useDataExport,
  useRequestDataExport,
  useScheduleDeletion,
} from "@/features/profile/api/use-account";

const passwordError = (error: unknown) =>
  error instanceof ApiError && error.status === 422 ? "Senha incorreta." : undefined;

function retryAfterHours(error: unknown): number | null {
  if (!(error instanceof ApiError) || error.code !== "DATA_EXPORT_TOO_SOON")
    return null;
  const first: unknown = Array.isArray(error.details) ? error.details[0] : null;
  const seconds =
    typeof first === "object" && first !== null && "retryAfterSeconds" in first
      ? Number(first.retryAfterSeconds)
      : NaN;
  return Number.isFinite(seconds) ? Math.max(1, Math.ceil(seconds / 3600)) : null;
}

/** Exportar os próprios dados: pede com a senha e abre o arquivo quando fica pronto. */
export function DataExportSection() {
  const theme = useTheme();
  const current = useDataExport();
  const request = useRequestDataExport();
  const [password, setPassword] = useState("");
  const data = current.data;
  const hours = retryAfterHours(request.error);

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Text variant="subtitle">Exportar meus dados</Text>
      <Text tone="textSecondary">
        Um arquivo com sua conta, treinos, conquistas, dados de saúde e mensagens que
        você escreveu. Uma exportação por dia.
      </Text>
      {data?.status === "PENDING" ? (
        <Notice message="Preparando o arquivo. Avisamos por e-mail quando ficar pronto." />
      ) : null}
      {data?.status === "READY" && data.downloadUrl ? (
        <>
          <Notice
            message={`Arquivo pronto${data.expiresAt ? `, disponível até ${formatDayTime(data.expiresAt)}` : ""}.`}
            tone="success"
          />
          <Button
            label="Baixar meus dados"
            onPress={() => void Linking.openURL(data.downloadUrl!)}
            variant="secondary"
          />
        </>
      ) : null}
      {data?.status !== "PENDING" ? (
        <>
          <TextField
            autoComplete="current-password"
            error={passwordError(request.error)}
            label="Senha atual para exportar"
            onChangeText={setPassword}
            secureTextEntry
            value={password}
          />
          <Button
            disabled={!password}
            label="Pedir exportação"
            loading={request.isPending}
            onPress={() =>
              request.mutate(password, { onSuccess: () => setPassword("") })
            }
          />
        </>
      ) : null}
      {hours !== null ? (
        <Notice
          message={`Você já pediu uma exportação recentemente. Tente de novo em ${hours} h.`}
          tone="error"
        />
      ) : request.isError && !passwordError(request.error) ? (
        <Notice
          message="Não foi possível pedir a exportação. Tente de novo."
          tone="error"
        />
      ) : null}
    </View>
  );
}

/** Excluir a conta: sai de todos os aparelhos agora e apaga depois do prazo de arrependimento. */
export function AccountDeletionSection() {
  const theme = useTheme();
  const deletion = useAccountDeletion();
  const schedule = useScheduleDeletion();
  const cancel = useCancelDeletion();
  const [password, setPassword] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  if (deletion.data) {
    return (
      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="subtitle">Excluir minha conta</Text>
        <Notice
          message={`Exclusão agendada para ${formatDayTime(deletion.data.scheduledFor)}.`}
          tone="error"
        />
        <Button
          label="Desistir da exclusão"
          loading={cancel.isPending}
          onPress={() => cancel.mutate()}
          variant="secondary"
        />
      </View>
    );
  }

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Text variant="subtitle">Excluir minha conta</Text>
      <Text tone="textSecondary">
        Você sai de todos os aparelhos agora. Em 7 dias apagamos seus dados pessoais;
        até lá, entre de novo para desistir.
      </Text>
      <TextField
        autoComplete="current-password"
        error={passwordError(schedule.error)}
        label="Senha atual para excluir"
        onChangeText={setPassword}
        secureTextEntry
        value={password}
      />
      <Checkbox
        checked={confirmed}
        label="Entendo que a exclusão não pode ser desfeita depois do prazo."
        onChange={setConfirmed}
      />
      {schedule.isError && !passwordError(schedule.error) ? (
        <Notice
          message="Não foi possível pedir a exclusão. Tente de novo."
          tone="error"
        />
      ) : null}
      <Button
        disabled={!password || !confirmed}
        label="Excluir conta"
        loading={schedule.isPending}
        onPress={() =>
          schedule.mutate(password, {
            // O servidor já encerrou as sessões e tirou o aparelho da push.
            onSuccess: () => void endSession().then(() => router.replace("/login")),
          })
        }
      />
    </View>
  );
}
