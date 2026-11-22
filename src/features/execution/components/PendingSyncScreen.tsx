import { View } from "react-native";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button, Notice, Screen, Text } from "@/components/ui";
import { formatDayTime } from "@/lib/time";
import { syncEngine } from "@/sync";
import { useTheme } from "@/theme";
import {
  useOutboxEntries,
  useOutboxProblem,
  useSyncState,
} from "@/features/execution/hooks/use-sync-state";
import {
  MUTATION_LABELS,
  reasonOf,
  statusLabel,
  statusOf,
} from "@/features/execution/sync-messages";

/** O que ainda não chegou ao servidor, com o motivo e a opção de tentar de novo. */
export function PendingSyncScreen() {
  const theme = useTheme();
  const state = useSyncState();
  const problem = useOutboxProblem();
  const entries = useOutboxEntries(state);
  const status = statusOf(state);

  if (entries.isPending) return <LoadingState message="Abrindo os registros" />;
  if (entries.isError) {
    return (
      <Screen>
        <ErrorState
          description="Não foi possível ler os registros do aparelho."
          onRetry={() => void entries.refetch()}
        />
      </Screen>
    );
  }
  return (
    <Screen scroll>
      <Text variant="title">Sincronização</Text>
      <Text accessibilityLiveRegion="polite" tone="textSecondary">
        {statusLabel(state)}
      </Text>
      {status === "offline" ? (
        <Notice message="Seus treinos estão salvos no aparelho e serão enviados quando a internet voltar." />
      ) : null}
      {status === "error" ? (
        <Notice
          message="Alguns registros foram recusados pelo servidor e não serão enviados de novo sozinhos."
          tone="error"
        />
      ) : null}
      {entries.data.length === 0 ? (
        <EmptyState
          description="Tudo o que você registrou já está no servidor."
          title="Nada pendente"
        />
      ) : (
        <View
          accessibilityLabel="Registros pendentes"
          style={{ gap: theme.spacing.sm }}
        >
          {entries.data.map((entry) => (
            <View
              key={entry.clientMutationId}
              style={{
                gap: theme.spacing.xs,
                padding: theme.spacing.md,
                borderRadius: theme.radii.md,
                borderWidth: 1,
                borderColor:
                  entry.state === "REJECTED" ? theme.colors.error : theme.colors.border,
              }}
            >
              <View
                accessible
                accessibilityLabel={`${MUTATION_LABELS[entry.type]}, ${formatDayTime(entry.occurredAt)}, ${reasonOf(entry.lastError)}`}
                style={{ gap: theme.spacing.xs }}
              >
                <Text variant="label">{MUTATION_LABELS[entry.type]}</Text>
                <Text tone="textMuted" variant="caption">
                  {formatDayTime(entry.occurredAt)}
                </Text>
                <Text
                  tone={entry.state === "REJECTED" ? "error" : "textSecondary"}
                  variant="caption"
                >
                  {reasonOf(entry.lastError)}
                </Text>
              </View>
              {entry.state === "REJECTED" ? (
                <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <Button
                      accessibilityLabel={`Tentar de novo: ${MUTATION_LABELS[entry.type]}`}
                      disabled={problem.isPending}
                      label="Tentar de novo"
                      onPress={() =>
                        problem.mutate({ action: "retry", seq: entry.seq })
                      }
                      variant="secondary"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      accessibilityLabel={`Descartar: ${MUTATION_LABELS[entry.type]}`}
                      disabled={problem.isPending}
                      label="Descartar"
                      onPress={() =>
                        problem.mutate({ action: "discard", seq: entry.seq })
                      }
                      variant="secondary"
                    />
                  </View>
                </View>
              ) : null}
            </View>
          ))}
        </View>
      )}
      {state.pending > 0 ? (
        <Button
          disabled={state.syncing}
          label={state.syncing ? "Enviando…" : "Tentar de novo agora"}
          onPress={() => void syncEngine.retryNow()}
        />
      ) : null}
    </Screen>
  );
}
