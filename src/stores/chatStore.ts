import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { streamChat } from "../lib/llm-client";
import { isModelDownloaded } from "../lib/models";
import { useModelStore } from "./modelStore";
import { needsWebSearch, searchWeb, buildSearchContext } from "../lib/web-search";
import type { Message, Conversation, Attachment, SearchSource } from "../types/chat";

interface ChatStore {
  conversations: Conversation[];
  activeConversationId: string | null;
  isStreaming: boolean;
  _abortController: AbortController | null;

  activeConversation: () => Conversation | undefined;
  newConversation: () => string;
  selectConversation: (id: string) => void;
  deleteConversation: (id: string) => void;
  clearConversation: () => void;
  clearAllConversations: () => void;
  sendMessage: (content: string, modelId: string, attachments?: Attachment[]) => Promise<void>;
  stopStreaming: () => void;
  _updateMessageContent: (
    convId: string,
    msgId: string,
    token: string
  ) => void;
  _finaliseMessage: (convId: string, msgId: string) => void;
  _addSystemMessage: (text: string, isError?: boolean) => void;
}

export const useChatStore = create<ChatStore>()(
  persist(
    (set, get) => ({
      conversations: [],
      activeConversationId: null,
      isStreaming: false,
      _abortController: null,

      activeConversation: () => {
        const { conversations, activeConversationId } = get();
        return conversations.find((c) => c.id === activeConversationId);
      },

      newConversation: () => {
        const id = crypto.randomUUID();
        set((state) => ({
          conversations: [
            {
              id,
              title: "New Chat",
              messages: [],
              model: useModelStore.getState().selectedModelId,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            },
            ...state.conversations,
          ],
          activeConversationId: id,
        }));
        return id;
      },

      selectConversation: (id: string) => {
        if (get().isStreaming) get().stopStreaming();
        set({ activeConversationId: id });
      },

      deleteConversation: (id: string) => {
        if (get().isStreaming && get().activeConversationId === id) {
          get().stopStreaming();
        }
        set((state) => {
          const remaining = state.conversations.filter((c) => c.id !== id);
          const newActive =
            state.activeConversationId === id
              ? (remaining[0]?.id ?? null)
              : state.activeConversationId;
          return {
            conversations: remaining,
            activeConversationId: newActive,
          };
        });
      },

      clearConversation: () => {
        const id = get().activeConversationId;
        if (!id) return;
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id === id
              ? { ...c, messages: [], updatedAt: Date.now() }
              : c
          ),
        }));
      },

      clearAllConversations: () => {
        set({ conversations: [], activeConversationId: null });
      },

      stopStreaming: () => {
        get()._abortController?.abort();
        const conv = get().activeConversation();
        if (conv) {
          const msg = conv.messages.find((m) => m.isStreaming);
          if (msg) get()._finaliseMessage(conv.id, msg.id);
        }
        set({ isStreaming: false, _abortController: null });
      },

      sendMessage: async (content: string, modelId: string, attachments?: Attachment[]) => {
        const trimmed = content.trim();
        if (!trimmed && (!attachments || attachments.length === 0)) return;

        // Model not installed guard
        const { downloadedModels } = useModelStore.getState();
        const endpoint = localStorage.getItem('neur-ollama-endpoint') ?? 'http://localhost:8090';
        const isMLX = endpoint.includes('8080') || endpoint.includes('8090') || endpoint.includes('/v1');
        if (
          !isMLX &&
          downloadedModels.length > 0 &&
          !isModelDownloaded(modelId, downloadedModels)
        ) {
          let convId = get().activeConversationId;
          if (!convId) convId = get().newConversation();
          get()._addSystemMessage(
            `Model "${modelId}" is not installed. Open the Models page to download it.`,
            true
          );
          return;
        }

        // Ensure active conversation
        let convId = get().activeConversationId;
        if (!convId) convId = get().newConversation();

        // User message
        const userMsg: Message = {
          id: crypto.randomUUID(),
          role: "user",
          content: trimmed,
          timestamp: Date.now(),
          ...(attachments && attachments.length > 0 ? { attachments } : {}),
        };
        set((state) => ({
          conversations: state.conversations.map((c) => {
            if (c.id !== convId) return c;
            const msgs = [...c.messages, userMsg];
            const isFirst =
              msgs.filter((m) => m.role === "user").length === 1;
            const title = isFirst
              ? trimmed.slice(0, 52) +
                (trimmed.length > 52 ? "\u2026" : "")
              : c.title;
            return { ...c, messages: msgs, title, updatedAt: Date.now() };
          }),
        }));

        // Web search (optional)
        const webSearchEnabled = localStorage.getItem("neur-web-search-enabled") === "true";
        const autoDetect = localStorage.getItem("neur-web-search-auto") !== "false";
        let searchSources: SearchSource[] = [];
        let searchContext = "";
        const shouldSearch = webSearchEnabled && (autoDetect ? needsWebSearch(trimmed) : false) ||
          (webSearchEnabled && localStorage.getItem("neur-web-search-always") === "true");

        // Empty assistant message (show searching state if applicable)
        const assistantMsgId = crypto.randomUUID();
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id !== convId
              ? c
              : {
                  ...c,
                  messages: [
                    ...c.messages,
                    {
                      id: assistantMsgId,
                      role: "assistant" as const,
                      content: "",
                      timestamp: Date.now(),
                      model: modelId,
                      isStreaming: true,
                      isSearching: shouldSearch,
                    },
                  ],
                }
          ),
          isStreaming: true,
        }));

        if (shouldSearch) {
          try {
            searchSources = await searchWeb(trimmed);
            searchContext = buildSearchContext(searchSources, trimmed);
          } catch (err: unknown) {
            const msg = (err as Error)?.message ?? "Web search failed.";
            console.warn("[web-search]", msg);
            // Show warning to user but continue without search context
            get()._addSystemMessage(`Web search failed: ${msg}`, true);
            searchSources = [];
          }
          // Clear searching flag
          set((state) => ({
            conversations: state.conversations.map((c) => {
              if (c.id !== convId) return c;
              return {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId ? { ...m, isSearching: false } : m
                ),
              };
            }),
          }));
        }

        // Build history
        const conv = get().conversations.find((c) => c.id === convId)!;
        const hasFileAttachments = conv.messages.some(
          (m) => m.attachments?.some((a) => a.type === "file")
        );
        const systemMessage = {
          role: 'system' as const,
          content: `You are Neur, a helpful AI assistant.
Always format responses with clear markdown structure:
- Use ## headers for sections
- Use bullet points and numbered lists
- Use **bold** for important terms
- Use tables for comparisons
- Be thorough but well-organised

When the user asks you to create, generate, or export CSV data, always output the CSV content inside a \`\`\`csv code block. The user will be able to download it directly. Example:
\`\`\`csv
column1,column2,column3
value1,value2,value3
\`\`\`
${hasFileAttachments ? "\nThe user has attached files to this conversation. File contents are provided in <file> tags. Read and analyse the full content of attached files to answer questions about them. You can reference specific parts, summarise, transform, or extract data from these files as requested." : ""}`,
        };
        const pastMessages = conv.messages
          .filter(
            (m) =>
              (m.role === "user" || m.role === "assistant") &&
              !m.isError &&
              m.id !== assistantMsgId &&
              (m.content.length > 0 || (m.attachments && m.attachments.length > 0))
          )
          .map((m) => {
            const ollamaMsg: any = {
              role: m.role as "user" | "assistant",
              content: m.content,
            };
            if (m.attachments?.some((a) => a.type === "image")) {
              ollamaMsg.images = m.attachments
                .filter((a) => a.type === "image")
                .map((a) => a.data); // raw base64, no prefix
            }
            if (m.attachments?.some((a) => a.type === "file")) {
              const fileContext = m.attachments
                .filter((a) => a.type === "file")
                .map((a) => {
                  let content: string;
                  try {
                    // Decode UTF-8 safe base64
                    content = decodeURIComponent(escape(atob(a.data)));
                  } catch {
                    // Fallback for plain ASCII base64
                    try {
                      content = atob(a.data);
                    } catch {
                      content = "[Unable to decode file content]";
                    }
                  }
                  return `<file name="${a.name}">\n${content}\n</file>`;
                })
                .join("\n\n");
              ollamaMsg.content = fileContext + "\n\n" + ollamaMsg.content;
            }
            return ollamaMsg;
          });

        // Assemble final history: system prompt, past messages, then
        // inject fresh search context right before the latest user message
        // so the LLM prioritises it over older conversation context.
        const history: any[] = [systemMessage];
        if (searchContext) {
          // Insert all messages except the last one (current user msg)
          const allButLast = pastMessages.slice(0, -1);
          const lastMsg = pastMessages[pastMessages.length - 1];
          history.push(...allButLast);
          history.push({
            role: 'system' as const,
            content: searchContext,
          });
          if (lastMsg) history.push(lastMsg);
        } else {
          history.push(...pastMessages);
        }

        // Stream
        const ac = new AbortController();
        set({ _abortController: ac });

        try {
          await streamChat(
            modelId,
            history,
            (token) =>
              get()._updateMessageContent(convId!, assistantMsgId, token),
            ac.signal
          );
        } catch (err: unknown) {
          const error = err as Error;
          if (error?.name !== "AbortError") {
            const isConnError =
              error?.message?.includes("fetch") ||
              error?.message?.includes("Failed to fetch") ||
              error?.message?.includes("NetworkError") ||
              error?.message?.includes("connect");
            get()._addSystemMessage(
              isConnError
                ? "Cannot connect to Neur AI server. Make sure the AI server is running.\nNeur will start it automatically on next launch."
                : (error?.message ?? "An unexpected error occurred."),
              true
            );
          }
        } finally {
          get()._finaliseMessage(convId!, assistantMsgId);
          // Attach search sources if any
          if (searchSources.length > 0) {
            set((state) => ({
              conversations: state.conversations.map((c) => {
                if (c.id !== convId) return c;
                return {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId ? { ...m, sources: searchSources } : m
                  ),
                };
              }),
            }));
          }
          set({ isStreaming: false, _abortController: null });
        }
      },

      _updateMessageContent: (
        convId: string,
        msgId: string,
        token: string
      ) => {
        set((state) => ({
          conversations: state.conversations.map((c) => {
            if (c.id !== convId) return c;
            return {
              ...c,
              updatedAt: Date.now(),
              messages: c.messages.map((m) =>
                m.id === msgId
                  ? { ...m, content: m.content + token }
                  : m
              ),
            };
          }),
        }));
      },

      _finaliseMessage: (convId: string, msgId: string) => {
        set((state) => ({
          conversations: state.conversations.map((c) => {
            if (c.id !== convId) return c;
            return {
              ...c,
              messages: c.messages.map((m) =>
                m.id === msgId ? { ...m, isStreaming: false } : m
              ),
            };
          }),
        }));
      },

      _addSystemMessage: (text: string, isError = false) => {
        const convId = get().activeConversationId;
        if (!convId) return;
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id !== convId
              ? c
              : {
                  ...c,
                  messages: [
                    ...c.messages,
                    {
                      id: crypto.randomUUID(),
                      role: "system" as const,
                      content: text,
                      timestamp: Date.now(),
                      isError,
                    },
                  ],
                }
          ),
        }));
      },
    }),
    {
      name: "neur-chats-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        conversations: state.conversations.map((c) => ({
          ...c,
          messages: c.messages.map((m) => ({ ...m, isStreaming: false })),
        })),
        activeConversationId: state.activeConversationId,
      }),
    }
  )
);

// Migrate stale model references on boot
const conversations = useChatStore.getState().conversations;
const needsUpdate = conversations.some(
  (c) =>
    c.model === "qwen3:32b" ||
    c.model === "mistral:7b" ||
    c.messages.some((m) => m.model === "qwen3:32b" || m.model === "mistral:7b")
);
if (needsUpdate) {
  const migrate = (id: string | undefined) =>
    id === "qwen3:32b" || id === "mistral:7b" ? "qwen2.5:14b" : id;
  useChatStore.setState({
    conversations: conversations.map((c) => ({
      ...c,
      model: migrate(c.model) as string,
      messages: c.messages.map((m) => ({
        ...m,
        model: migrate(m.model),
      })),
    })),
  });
}
