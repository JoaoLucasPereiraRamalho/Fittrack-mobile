import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import {
  messagingAttachmentUrl,
  messagingHistory,
  messagingList,
  messagingRead,
  type MessagingHistory200,
  type MessagingList200,
} from "@/api/generated/fittrack";
import {
  listPendingMessages,
  queueMessage,
  removePendingMessage,
  retryMessage,
} from "@/db";
import { requestSync } from "@/sync";

export type Conversation = MessagingList200["data"][number];
export type Message = MessagingHistory200["data"][number];
type HistoryPages = InfiniteData<MessagingHistory200, string | null>;

export const messagingKeys = {
  all: ["messaging"] as const,
  conversations: () => [...messagingKeys.all, "conversations"] as const,
  history: (conversationId: string) =>
    [...messagingKeys.all, "history", conversationId] as const,
  pending: (conversationId: string) =>
    [...messagingKeys.all, "pending", conversationId] as const,
};

/** Conversas (o aluno tem no máximo uma ativa, com o treinador) e as não lidas. */
export function useConversations(enabled = true) {
  return useQuery({
    queryKey: messagingKeys.conversations(),
    enabled,
    queryFn: async () => (await messagingList()).data,
  });
}

/** Total de não lidas, para o número na aba. */
export function useUnreadMessages(enabled: boolean): number {
  const conversations = useConversations(enabled);
  return (conversations.data ?? []).reduce((sum, c) => sum + c.unreadCount, 0);
}

export function useHistory(conversationId: string) {
  return useInfiniteQuery({
    queryKey: messagingKeys.history(conversationId),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      messagingHistory(conversationId, {
        limit: 30,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    getNextPageParam: (last) => (last.page.hasMore ? last.page.nextCursor : null),
  });
}

/** Escritas no aparelho e ainda não confirmadas (lidas do SQLite, funcionam offline). */
export function usePendingMessages(conversationId: string) {
  return useQuery({
    queryKey: messagingKeys.pending(conversationId),
    networkMode: "always",
    queryFn: () => listPendingMessages(conversationId),
  });
}

/** Guarda a mensagem no aparelho e pede o envio; offline ela fica como "enviando". */
export function useSendMessage(conversationId: string) {
  const client = useQueryClient();
  return useMutation({
    networkMode: "always",
    mutationFn: (input: {
      text: string | null;
      attachment?: { fileId: string; name: string };
    }) => queueMessage({ conversationId, ...input, at: new Date().toISOString() }),
    onSuccess: () => {
      void client.invalidateQueries({
        queryKey: messagingKeys.pending(conversationId),
      });
      requestSync();
    },
  });
}

export function useRetryMessage(conversationId: string) {
  const client = useQueryClient();
  return useMutation({
    networkMode: "always",
    mutationFn: (messageId: string) => retryMessage(messageId),
    onSuccess: () => {
      void client.invalidateQueries({
        queryKey: messagingKeys.pending(conversationId),
      });
      requestSync();
    },
  });
}

export function useDiscardMessage(conversationId: string) {
  const client = useQueryClient();
  return useMutation({
    networkMode: "always",
    mutationFn: (messageId: string) => removePendingMessage(messageId),
    onSuccess: () =>
      void client.invalidateQueries({
        queryKey: messagingKeys.pending(conversationId),
      }),
  });
}

export function useMarkRead(conversationId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (upToMessageId: string) =>
      messagingRead(conversationId, { upToMessageId }),
    onSuccess: () =>
      void client.invalidateQueries({ queryKey: messagingKeys.conversations() }),
  });
}

/** Põe a mensagem no topo do histórico em cache, sem duplicar (resposta e WebSocket). */
export function addToHistory(
  client: ReturnType<typeof useQueryClient>,
  message: Message,
): void {
  client.setQueryData<HistoryPages>(
    messagingKeys.history(message.conversationId),
    (current) => {
      if (!current) return current;
      if (current.pages.some((page) => page.data.some((m) => m.id === message.id)))
        return current;
      const [first, ...rest] = current.pages;
      if (!first) return current;
      return {
        ...current,
        pages: [{ ...first, data: [message, ...first.data] }, ...rest],
      };
    },
  );
}

/** URL assinada do anexo (vale poucos minutos; o cache acompanha). */
export function useAttachmentUrl(
  conversationId: string,
  messageId: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...messagingKeys.all, "attachment", messageId] as const,
    enabled,
    staleTime: 4 * 60_000,
    queryFn: async () =>
      (await messagingAttachmentUrl(conversationId, messageId)).data.url,
  });
}
