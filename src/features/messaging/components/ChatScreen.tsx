import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as Linking from "expo-linking";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import { ApiError } from "@/api/errors";
import { useRealtimeEvent, useRealtimeReconnect } from "@/api/realtime";
import {
  uploadFile,
  UploadCancelledError,
  type LocalFile,
  type UploadHandle,
} from "@/api/uploads";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button, Notice, Screen, Text, TextField } from "@/components/ui";
import { formatDayTime } from "@/lib/time";
import { syncEngine } from "@/sync";
import { useTheme } from "@/theme";
import { pickAttachment, type PickSource } from "@/features/messaging/attachments";
import {
  addToHistory,
  useAttachmentUrl,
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

const PICK_PROBLEM: Record<string, string> = {
  type: "Anexe uma foto (JPG ou PNG) ou um PDF.",
  size: "O arquivo passa de 10 MB.",
  permission: "Libere a câmera nas configurações do celular para tirar a foto.",
};

/** Anexo escolhido, enquanto sobe ou depois de pronto. */
interface Draft {
  file: LocalFile;
  progress: number;
  fileId: string | null;
  error: string | null;
}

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
  const [draft, setDraft] = useState<Draft | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const upload = useRef<UploadHandle | null>(null);

  const attach = async (source: PickSource) => {
    setChoosing(false);
    const picked = await pickAttachment(source);
    if (!picked.ok) {
      setProblem(
        picked.reason === "cancelled" ? null : (PICK_PROBLEM[picked.reason] ?? null),
      );
      return;
    }
    setProblem(null);
    upload.current?.cancel();
    const file = picked.file;
    setDraft({ file, progress: 0, fileId: null, error: null });
    const handle = uploadFile("CHAT_ATTACHMENT", file, (progress) =>
      setDraft((d) => (d?.file === file ? { ...d, progress } : d)),
    );
    upload.current = handle;
    try {
      const fileId = await handle.done;
      setDraft((d) => (d?.file === file ? { ...d, fileId, progress: 100 } : d));
    } catch (error) {
      if (error instanceof UploadCancelledError) return;
      setDraft((d) =>
        d?.file === file
          ? {
              ...d,
              error:
                "Não foi possível enviar o arquivo. Verifique a conexão e tente de novo.",
            }
          : d,
      );
    }
  };

  const cancelDraft = () => {
    upload.current?.cancel();
    upload.current = null;
    setDraft(null);
  };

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

  const uploading = draft !== null && draft.fileId === null && draft.error === null;
  const canSend =
    !conversation.readOnly &&
    !uploading &&
    (text.trim().length > 0 || Boolean(draft?.fileId));

  const submit = () => {
    if (!canSend) return;
    const value = text.trim();
    send.mutate({
      text: value || null,
      ...(draft?.fileId
        ? { attachment: { fileId: draft.fileId, name: draft.file.name } }
        : {}),
    });
    setText("");
    setDraft(null);
    upload.current = null;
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
            attachment={
              message.attachment ? (
                <AttachmentView conversationId={conversation.id} message={message} />
              ) : null
            }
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
              attachment={
                message.attachmentName ? (
                  <Text variant="caption">{`Anexo: ${message.attachmentName}`}</Text>
                ) : null
              }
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
      {problem ? <Notice message={problem} tone="error" /> : null}
      {draft ? (
        <View style={{ gap: theme.spacing.sm }}>
          {draft.file.type.startsWith("image/") ? (
            <Image
              accessibilityLabel={`Prévia de ${draft.file.name}`}
              source={{ uri: draft.file.uri }}
              style={{
                width: theme.spacing.xxl * 3,
                height: theme.spacing.xxl * 3,
                borderRadius: theme.radii.md,
              }}
            />
          ) : null}
          <Text variant="label">{draft.file.name}</Text>
          {draft.error ? (
            <Notice message={draft.error} tone="error" />
          ) : draft.fileId ? (
            <Text tone="textSecondary" variant="caption">
              Pronto para enviar
            </Text>
          ) : (
            <View
              accessibilityLabel={`Envio de ${draft.file.name}`}
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: draft.progress }}
              accessible
              style={{
                height: theme.spacing.xs,
                borderRadius: theme.radii.sm,
                backgroundColor: theme.colors.border,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  width: `${draft.progress}%`,
                  height: "100%",
                  backgroundColor: theme.colors.primary,
                }}
              />
            </View>
          )}
          <Button
            label={uploading ? "Cancelar envio" : "Remover anexo"}
            onPress={cancelDraft}
            variant="link"
          />
        </View>
      ) : null}
      {choosing ? (
        <View style={{ gap: theme.spacing.xs }}>
          <Button
            label="Escolher foto"
            onPress={() => void attach("library")}
            variant="secondary"
          />
          <Button
            label="Tirar foto"
            onPress={() => void attach("camera")}
            variant="secondary"
          />
          <Button
            label="Escolher PDF"
            onPress={() => void attach("document")}
            variant="secondary"
          />
        </View>
      ) : null}
      <TextField
        editable={!conversation.readOnly}
        label="Mensagem"
        maxLength={MAX_LENGTH}
        multiline
        onChangeText={setText}
        value={text}
      />
      <Button
        disabled={conversation.readOnly}
        label={choosing ? "Fechar opções de anexo" : "Anexar"}
        onPress={() => setChoosing((open) => !open)}
        variant="secondary"
      />
      <Button
        disabled={!canSend}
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
  attachment = null,
}: {
  text: string | null;
  time: string;
  mine: boolean;
  status: string | null;
  attachment?: ReactNode;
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
      {attachment}
      <Text tone="textMuted" variant="caption">
        {status ? `${time} · ${status}` : time}
      </Text>
    </View>
  );
}

/** Anexo de uma mensagem: miniatura da imagem e "Abrir" pela URL assinada (só participantes). */
function AttachmentView({
  conversationId,
  message,
}: {
  conversationId: string;
  message: Message;
}) {
  const theme = useTheme();
  const attachment = message.attachment!;
  const isImage = attachment.contentType.startsWith("image/");
  const url = useAttachmentUrl(conversationId, message.id, true);
  const [failed, setFailed] = useState(false);
  return (
    <View style={{ gap: theme.spacing.xs }}>
      {isImage && url.data ? (
        <Image
          accessibilityLabel={attachment.fileName}
          contentFit="cover"
          source={{ uri: url.data }}
          style={{
            width: theme.spacing.xxl * 4,
            height: theme.spacing.xxl * 4,
            borderRadius: theme.radii.md,
          }}
        />
      ) : null}
      <Button
        disabled={!url.data}
        label={`Abrir ${attachment.fileName}`}
        onPress={() => {
          setFailed(false);
          if (url.data) void Linking.openURL(url.data).catch(() => setFailed(true));
        }}
        variant="link"
      />
      {failed || url.isError ? (
        <Text tone="error" variant="caption">
          Não foi possível abrir o anexo agora.
        </Text>
      ) : null}
    </View>
  );
}
