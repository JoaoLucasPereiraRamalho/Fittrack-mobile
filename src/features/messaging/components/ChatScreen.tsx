import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { ApiError } from "@/api/errors";
import { useRealtimeEvent, useRealtimeReconnect } from "@/api/realtime";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button, Notice, Screen, Text, TextField } from "@/components/ui";
import { formatDayTime } from "@/lib/time";
import { syncEngine } from "@/sync";
import { useTheme } from "@/theme";
import {
  addToHistory,
  messagingKeys,
  useConversations,
  useDiscardMessage,
  useHistory,
  useMarkRead,
  usePendingMessages,
  useRetryMessage,
  useSendMessage,
  type Conversation,
  type Message,
} from "@/features/messaging/api/use-messaging";

const MAX_LENGTH = 2000;

const FAILURE: Record<string, string> = {
  LINK_NOT_ACTIVE: "O acompanhamento foi encerrado; a mensagem não foi enviada.",
  VALIDATION_ERROR: "A mensagem não pôde ser enviada.",
};

/**
 * Conversa com o treinador (design: app-chat). A mensagem escrita fica no aparelho como
 * "Enviando…" e o envio acontece pela fila, inclusive depois de voltar a conexão.
 */
export function ChatScreen() {
  const conversations = useConversations();
  const client = useQueryClient();

  useRealtimeEvent("message.created", (data) => {
    addToHistory(client, data as Message);
    void client.invalidateQueries({ queryKey: messagingKeys.conversations() });
  });
  useRealtimeReconnect(
    () => void client.invalidateQueries({ queryKey: messagingKeys.all }),
  );

  if (conversations.isPending) return <LoadingState message="Carregando conversa" />;
  if (conversations.isError) {
    return (
      <ErrorState
        description="Não foi possível carregar a conversa."
        onRetry={() => void conversations.refetch()}
        traceId={
          conversations.error instanceof ApiError ? conversations.error.requestId : null
        }
      />
    );
  }
  const conversation =
    conversations.data.find((c) => !c.readOnly) ?? conversations.data[0] ?? null;
  if (!conversation) {
    return (
      <Screen>
        <Text variant="title">Mensagens</Text>
        <EmptyState
          description="Quando você tiver um treinador, a conversa com ele aparece aqui."
          title="Nenhuma conversa"
        />
      </Screen>
    );
  }
  return <ConversationView conversation={conversation} />;
}

function ConversationView({ conversation }: { conversation: Conversation }) {
  const theme = useTheme();
  const client = useQueryClient();
  const history = useHistory(conversation.id);
  const pending = usePendingMessages(conversation.id);
  const send = useSendMessage(conversation.id);
  const retry = useRetryMessage(conversation.id);
  const discard = useDiscardMessage(conversation.id);
  const markRead = useMarkRead(conversation.id);
  const [text, setText] = useState("");

  // A fila roda no motor de sincronização: ao terminar uma rodada, a tela relê o que saiu.
  useEffect(
    () =>
      syncEngine.subscribe((state) => {
        if (state.syncing) return;
        void client.invalidateQueries({
          queryKey: messagingKeys.pending(conversation.id),
        });
        void client.invalidateQueries({
          queryKey: messagingKeys.history(conversation.id),
        });
      }),
    [client, conversation.id],
  );

  const messages = (history.data?.pages.flatMap((page) => page.data) ?? [])
    .slice()
    .reverse();
  const unread = [...messages]
    .reverse()
    .find((m) => m.sender.id === conversation.participant.id && m.readAt === null);
  const { mutate: markAsRead } = markRead;
  useEffect(() => {
    if (unread) markAsRead(unread.id);
  }, [unread?.id, markAsRead, unread]);

  const known = new Set(messages.map((m) => m.id));
  const waiting = (pending.data ?? []).filter((p) => !known.has(p.messageId));

  const submit = () => {
    const value = text.trim();
    if (!value || conversation.readOnly) return;
    send.mutate({ text: value });
    setText("");
  };

  return (
    <Screen scroll>
      <Text variant="title">{conversation.participant.name}</Text>
      {conversation.readOnly ? (
        <Notice message="O acompanhamento foi encerrado: a conversa é só para leitura." />
      ) : null}
      {history.isPending ? <LoadingState message="Carregando mensagens" /> : null}
      {history.isError ? (
        <Notice message="Sem conexão: as mensagens antigas aparecem quando a internet voltar." />
      ) : null}
      {history.hasNextPage ? (
        <Button
          label="Carregar mensagens anteriores"
          loading={history.isFetchingNextPage}
          onPress={() => void history.fetchNextPage()}
          variant="secondary"
        />
      ) : null}
      {history.isSuccess && messages.length === 0 && waiting.length === 0 ? (
        <Text tone="textSecondary">
          Nenhuma mensagem ainda. Mande um oi para o seu treinador.
        </Text>
      ) : null}
      <View accessibilityLabel="Mensagens" style={{ gap: theme.spacing.sm }}>
        {messages.map((message) => (
          <Bubble
            key={message.id}
            mine={message.sender.id !== conversation.participant.id}
            status={
              message.sender.id !== conversation.participant.id
                ? message.status === "READ"
                  ? "Lida"
                  : "Enviada"
                : null
            }
            text={message.text}
            time={formatDayTime(message.sentAt)}
          />
        ))}
        {waiting.map((message) => (
          <View key={message.messageId} style={{ gap: theme.spacing.xs }}>
            <Bubble
              mine
              status={
                message.state === "FAILED"
                  ? (FAILURE[message.errorCode ?? ""] ?? "Não enviada")
                  : "Enviando…"
              }
              text={message.text}
              time={formatDayTime(message.createdAt)}
            />
            {message.state === "FAILED" ? (
              <View
                style={{
                  flexDirection: "row",
                  gap: theme.spacing.sm,
                  alignSelf: "flex-end",
                }}
              >
                <Button
                  label="Tentar de novo"
                  onPress={() => retry.mutate(message.messageId)}
                  variant="link"
                />
                <Button
                  label="Descartar"
                  onPress={() => discard.mutate(message.messageId)}
                  variant="link"
                />
              </View>
            ) : null}
          </View>
        ))}
      </View>
      <TextField
        editable={!conversation.readOnly}
        label="Mensagem"
        maxLength={MAX_LENGTH}
        multiline
        onChangeText={setText}
        value={text}
      />
      <Button
        disabled={conversation.readOnly || text.trim().length === 0}
        label="Enviar"
        loading={send.isPending}
        onPress={submit}
      />
    </Screen>
  );
}

function Bubble({
  text,
  time,
  mine,
  status,
}: {
  text: string | null;
  time: string;
  mine: boolean;
  status: string | null;
}) {
  const theme = useTheme();
  return (
    <View
      accessible
      style={{
        alignSelf: mine ? "flex-end" : "flex-start",
        maxWidth: "85%",
        gap: theme.spacing.xs,
        padding: theme.spacing.md,
        borderRadius: theme.radii.md,
        backgroundColor: mine ? theme.colors.primarySoft : theme.colors.soft,
      }}
    >
      {text ? <Text>{text}</Text> : null}
      <Text tone="textMuted" variant="caption">
        {status ? `${time} · ${status}` : time}
      </Text>
    </View>
  );
}
