import { create } from "zustand";
import { streamChat } from "../lib/llm-client";
import { isModelDownloaded } from "../lib/models";
import { trimToContextWindow } from "../lib/token-utils";
import { buildToolSystemPrompt, hasToolCalls, parseToolCalls, executeToolCalls } from "../lib/tools";
import { buildDocumentContext } from "../lib/documents";
import { useModelStore } from "./modelStore";
import { needsWebSearch, searchWeb, buildSearchContext } from "../lib/web-search";
import {
  dbGetAllConversations,
  dbUpsertConversation,
  dbUpsertMessage,
  dbDeleteConversation,
  dbDeleteMessages,
  dbDeleteMessagesByIds,
  dbClearAllConversations,
  migrateFromLocalStorage,
} from "../lib/database";
import {
  getVisibleMessages,
  upgradeToTree,
  getDescendants,
} from "../lib/branch-utils";
import { usePersonaStore } from "./personaStore";
import type { Message, MessageStats, Conversation, Attachment, SearchSource } from "../types/chat";

interface StreamingStats {
  startTime: number;
  firstTokenTime: number | null;
  tokenCount: number;
  lastUpdateTime: number;
}

interface ChatStore {
  conversations: Conversation[];
  activeConversationId: string | null;
  isStreaming: boolean;
  isDbReady: boolean;
  _abortController: AbortController | null;
  scrollToMessageId: string | null;
  streamingStats: StreamingStats | null;

  activeConversation: () => Conversation | undefined;
  initDb: () => Promise<void>;
  newConversation: () => string;
  selectConversation: (id: string) => void;
  deleteConversation: (id: string) => void;
  clearConversation: () => void;
  clearAllConversations: () => void;
  setConversationPersona: (convId: string, personaId: string) => void;
  sendMessage: (content: string, modelId: string, attachments?: Attachment[]) => Promise<void>;
  editMessage: (messageId: string, newContent: string, modelId: string) => Promise<void>;
  switchBranch: (parentId: string | "__root__", childId: string) => void;
  deleteBranch: (messageId: string) => void;
  stopStreaming: () => void;
  setScrollToMessage: (messageId: string | null) => void;
  _updateMessageContent: (convId: string, msgId: string, token: string) => void;
  _finaliseMessage: (convId: string, msgId: string) => void;
  _addSystemMessage: (text: string, isError?: boolean) => void;
  _persistConversation: (convId: string) => void;
}

/** Synchronous setting read (localStorage only, for hot paths during streaming) */
function getSettingSync(key: string, fallback: string | null = null): string | null {
  return localStorage.getItem(key) ?? fallback;
}

export const useChatStore = create<ChatStore>()(
  (set, get) => ({
    conversations: [],
    activeConversationId: null,
    isStreaming: false,
    isDbReady: false,
    _abortController: null,
    scrollToMessageId: null,
    streamingStats: null,

    activeConversation: () => {
      const { conversations, activeConversationId } = get();
      return conversations.find((c) => c.id === activeConversationId);
    },

    initDb: async () => {
      try {
        // Migrate localStorage data to SQLite on first run
        await migrateFromLocalStorage();
        // Load personas
        await usePersonaStore.getState().loadPersonas();
        // Load all conversations from SQLite
        const conversations = await dbGetAllConversations();
        set({
          conversations,
          activeConversationId: conversations[0]?.id ?? null,
          isDbReady: true,
        });
      } catch (err) {
        console.error("[chatStore] DB init failed, falling back to memory:", err);
        set({ isDbReady: true });
      }
    },

    newConversation: () => {
      const id = crypto.randomUUID();
      const personaId = usePersonaStore.getState().activePersonaId;
      const conv: Conversation = {
        id,
        title: "New Chat",
        messages: [],
        model: useModelStore.getState().selectedModelId,
        personaId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      set((state) => ({
        conversations: [conv, ...state.conversations],
        activeConversationId: id,
      }));
      dbUpsertConversation(conv).catch(console.error);
      return id;
    },

    setConversationPersona: (convId: string, personaId: string) => {
      set((state) => ({
        conversations: state.conversations.map((c) =>
          c.id === convId ? { ...c, personaId, updatedAt: Date.now() } : c
        ),
      }));
      const conv = get().conversations.find((c) => c.id === convId);
      if (conv) dbUpsertConversation(conv).catch(console.error);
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
        return { conversations: remaining, activeConversationId: newActive };
      });
      dbDeleteConversation(id).catch(console.error);
    },

    clearConversation: () => {
      const id = get().activeConversationId;
      if (!id) return;
      set((state) => ({
        conversations: state.conversations.map((c) =>
          c.id === id ? { ...c, messages: [], updatedAt: Date.now() } : c
        ),
      }));
      dbDeleteMessages(id).catch(console.error);
      const conv = get().conversations.find((c) => c.id === id);
      if (conv) dbUpsertConversation(conv).catch(console.error);
    },

    clearAllConversations: () => {
      set({ conversations: [], activeConversationId: null });
      dbClearAllConversations().catch(console.error);
    },

    setScrollToMessage: (messageId: string | null) => set({ scrollToMessageId: messageId }),

    stopStreaming: () => {
      get()._abortController?.abort();
      const conv = get().activeConversation();
      if (conv) {
        const msg = conv.messages.find((m) => m.isStreaming);
        if (msg) get()._finaliseMessage(conv.id, msg.id);
      }
      set({ isStreaming: false, _abortController: null });
    },

    /** Persist a conversation and all its messages to SQLite */
    _persistConversation: (convId: string) => {
      const conv = get().conversations.find((c) => c.id === convId);
      if (!conv) return;
      (async () => {
        try {
          await dbUpsertConversation(conv);
          for (let i = 0; i < conv.messages.length; i++) {
            await dbUpsertMessage(conv.id, conv.messages[i], i);
          }
        } catch (err) {
          console.error("[chatStore] persist failed:", err);
        }
      })();
    },

    sendMessage: async (content: string, modelId: string, attachments?: Attachment[]) => {
      const trimmed = content.trim();
      if (!trimmed && (!attachments || attachments.length === 0)) return;

      // Model not installed guard
      const { downloadedModels } = useModelStore.getState();
      const endpoint = getSettingSync("neur-ollama-endpoint", "http://localhost:8090");
      const isMLX = endpoint!.includes("8080") || endpoint!.includes("8090") || endpoint!.includes("/v1");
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

      // Determine parentId for tree structure
      const existingConv = get().conversations.find((c) => c.id === convId);
      const hasTree = existingConv?.messages.some((m) => m.parentId !== undefined) ?? false;
      let parentId: string | null | undefined;
      if (hasTree && existingConv) {
        const visible = getVisibleMessages(existingConv);
        parentId = visible.length > 0 ? visible[visible.length - 1].id : null;
      }

      // User message
      const userMsg: Message = {
        id: crypto.randomUUID(),
        role: "user",
        content: trimmed,
        timestamp: Date.now(),
        ...(attachments && attachments.length > 0 ? { attachments } : {}),
        ...(parentId !== undefined ? { parentId } : {}),
      };
      set((state) => ({
        conversations: state.conversations.map((c) => {
          if (c.id !== convId) return c;
          const msgs = [...c.messages, userMsg];
          const isFirst = msgs.filter((m) => m.role === "user").length === 1;
          const title = isFirst
            ? trimmed.slice(0, 52) + (trimmed.length > 52 ? "\u2026" : "")
            : c.title;
          return { ...c, messages: msgs, title, updatedAt: Date.now() };
        }),
      }));

      // Web search (optional)
      const webSearchEnabled = getSettingSync("neur-web-search-enabled") === "true";
      const autoDetect = getSettingSync("neur-web-search-auto") !== "false";
      let searchSources: SearchSource[] = [];
      let searchContext = "";
      const shouldSearch =
        (webSearchEnabled && (autoDetect ? needsWebSearch(trimmed) : false)) ||
        (webSearchEnabled && getSettingSync("neur-web-search-always") === "true");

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
                    ...(parentId !== undefined ? { parentId: userMsg.id } : {}),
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

      // Build history — use visible thread for tree conversations
      const conv = get().conversations.find((c) => c.id === convId)!;
      const contextMessages = conv.messages.some((m) => m.parentId !== undefined)
        ? getVisibleMessages(conv)
        : conv.messages;
      const hasFileAttachments = contextMessages.some(
        (m) => m.attachments?.some((a) => a.type === "file")
      );

      // Resolve persona system prompt
      const persona = conv.personaId
        ? usePersonaStore.getState().personas.find((p) => p.id === conv.personaId)
        : usePersonaStore.getState().getActivePersona();
      const basePrompt = persona?.systemPrompt ?? `You are Neur, a helpful AI assistant.
Always format responses with clear markdown structure:
- Use ## headers for sections
- Use bullet points and numbered lists
- Use **bold** for important terms
- Use tables for comparisons
- Be thorough but well-organised`;

      const systemMessage = {
        role: "system" as const,
        content: `${basePrompt}

When the user asks you to create, generate, or export CSV data, always output the CSV content inside a \`\`\`csv code block. The user will be able to download it directly. Example:
\`\`\`csv
column1,column2,column3
value1,value2,value3
\`\`\`
${hasFileAttachments ? "\nThe user has attached files to this conversation. File contents are provided in <file> tags. Read and analyse the full content of attached files to answer questions about them. You can reference specific parts, summarise, transform, or extract data from these files as requested." : ""}

${buildToolSystemPrompt()}`,
      };
      const pastMessages = contextMessages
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
              .map((a) => a.data);
          }
          if (m.attachments?.some((a) => a.type === "file")) {
            const fileContext = m.attachments
              .filter((a) => a.type === "file")
              .map((a) => {
                let content: string;
                try {
                  content = decodeURIComponent(escape(atob(a.data)));
                } catch {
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

      // Document RAG: search ingested documents for relevant context
      let documentContext = "";
      try {
        documentContext = await buildDocumentContext(trimmed);
      } catch { /* no documents or DB not ready */ }

      // Assemble final history
      const history: any[] = [systemMessage];
      if (documentContext) {
        history.push({ role: "system" as const, content: documentContext });
      }
      if (searchContext) {
        const allButLast = pastMessages.slice(0, -1);
        const lastMsg = pastMessages[pastMessages.length - 1];
        history.push(...allButLast);
        history.push({ role: "system" as const, content: searchContext });
        if (lastMsg) history.push(lastMsg);
      } else {
        history.push(...pastMessages);
      }

      // Trim history to fit model's context window
      const trimmedHistory = trimToContextWindow(modelId, history) as typeof history;

      // Stream — reset streaming stats
      const ac = new AbortController();
      set({
        _abortController: ac,
        streamingStats: { startTime: Date.now(), firstTokenTime: null, tokenCount: 0, lastUpdateTime: Date.now() },
      });

      try {
        await streamChat(
          modelId,
          trimmedHistory,
          (token) => get()._updateMessageContent(convId!, assistantMsgId, token),
          ac.signal
        );

        // Tool use: check if the model wants to call tools
        const assistantContent = get().conversations
          .find((c) => c.id === convId)
          ?.messages.find((m) => m.id === assistantMsgId)?.content ?? "";

        if (hasToolCalls(assistantContent)) {
          const toolCalls = parseToolCalls(assistantContent);
          if (toolCalls.length > 0) {
            const toolResults = await executeToolCalls(toolCalls);

            // Create a follow-up: feed tool results back to the model
            const followUpMsgId = crypto.randomUUID();
            set((state) => ({
              conversations: state.conversations.map((c) =>
                c.id !== convId
                  ? c
                  : {
                      ...c,
                      messages: [
                        ...c.messages,
                        {
                          id: followUpMsgId,
                          role: "assistant" as const,
                          content: "",
                          timestamp: Date.now(),
                          model: modelId,
                          isStreaming: true,
                        },
                      ],
                    }
              ),
            }));

            // Build follow-up history with tool results
            const followUpHistory = [
              ...trimmedHistory,
              { role: "assistant" as const, content: assistantContent },
              { role: "system" as const, content: `Tool results:\n${toolResults}\n\nNow provide a final answer to the user incorporating these tool results. Do NOT output any more tool_call blocks.` },
            ];

            const followUpTrimmed = trimToContextWindow(modelId, followUpHistory) as typeof followUpHistory;

            const ac2 = new AbortController();
            set({
              _abortController: ac2,
              streamingStats: { startTime: Date.now(), firstTokenTime: null, tokenCount: 0, lastUpdateTime: Date.now() },
            });

            await streamChat(
              modelId,
              followUpTrimmed,
              (token) => get()._updateMessageContent(convId!, followUpMsgId, token),
              ac2.signal
            );

            get()._finaliseMessage(convId!, followUpMsgId);
          }
        }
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
        // Persist to SQLite after stream completes
        get()._persistConversation(convId!);
      }
    },

    editMessage: async (messageId: string, newContent: string, modelId: string) => {
      const trimmed = newContent.trim();
      if (!trimmed) return;
      if (get().isStreaming) return;

      const convId = get().activeConversationId;
      if (!convId) return;

      // Upgrade legacy flat conversation to tree structure
      const conv = get().conversations.find((c) => c.id === convId);
      if (!conv) return;
      const hasTree = conv.messages.some((m) => m.parentId !== undefined);
      if (!hasTree) {
        const upgraded = upgradeToTree(conv.messages);
        set((state) => ({
          conversations: state.conversations.map((c) =>
            c.id !== convId ? c : { ...c, messages: upgraded, activeBranches: c.activeBranches ?? {} }
          ),
        }));
      }

      // Get the edited message to find its parentId
      const freshConv = get().conversations.find((c) => c.id === convId)!;
      const editedMsg = freshConv.messages.find((m) => m.id === messageId);
      if (!editedMsg) return;
      const branchParentId = editedMsg.parentId ?? null;

      // Create new user message as sibling of the edited one
      const newUserMsg: Message = {
        id: crypto.randomUUID(),
        role: "user",
        content: trimmed,
        timestamp: Date.now(),
        parentId: branchParentId,
        ...(editedMsg.attachments ? { attachments: editedMsg.attachments } : {}),
      };

      // Update activeBranches to show the new branch
      const branchKey = branchParentId ?? "__root__";
      set((state) => ({
        conversations: state.conversations.map((c) => {
          if (c.id !== convId) return c;
          return {
            ...c,
            messages: [...c.messages, newUserMsg],
            activeBranches: { ...(c.activeBranches ?? {}), [branchKey]: newUserMsg.id },
            updatedAt: Date.now(),
          };
        }),
      }));

      // Create assistant placeholder as child of new user message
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
                    parentId: newUserMsg.id,
                  },
                ],
              }
        ),
        isStreaming: true,
      }));

      // Build context: walk up the tree from the new user message
      const updatedConv = get().conversations.find((c) => c.id === convId)!;
      const visibleMsgs = getVisibleMessages(updatedConv);
      const hasFileAttachments = visibleMsgs.some(
        (m) => m.attachments?.some((a) => a.type === "file")
      );

      const persona = updatedConv.personaId
        ? usePersonaStore.getState().personas.find((p) => p.id === updatedConv.personaId)
        : usePersonaStore.getState().getActivePersona();
      const basePrompt = persona?.systemPrompt ?? `You are Neur, a helpful AI assistant.
Always format responses with clear markdown structure:
- Use ## headers for sections
- Use bullet points and numbered lists
- Use **bold** for important terms
- Use tables for comparisons
- Be thorough but well-organised`;

      const systemMessage = {
        role: "system" as const,
        content: `${basePrompt}

When the user asks you to create, generate, or export CSV data, always output the CSV content inside a \`\`\`csv code block. The user will be able to download it directly. Example:
\`\`\`csv
column1,column2,column3
value1,value2,value3
\`\`\`
${hasFileAttachments ? "\nThe user has attached files to this conversation. File contents are provided in <file> tags. Read and analyse the full content of attached files to answer questions about them. You can reference specific parts, summarise, transform, or extract data from these files as requested." : ""}

${buildToolSystemPrompt()}`,
      };

      const pastMessages = visibleMsgs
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
              .map((a) => a.data);
          }
          if (m.attachments?.some((a) => a.type === "file")) {
            const fileContext = m.attachments
              .filter((a) => a.type === "file")
              .map((a) => {
                let content: string;
                try {
                  content = decodeURIComponent(escape(atob(a.data)));
                } catch {
                  try { content = atob(a.data); } catch { content = "[Unable to decode file content]"; }
                }
                return `<file name="${a.name}">\n${content}\n</file>`;
              })
              .join("\n\n");
            ollamaMsg.content = fileContext + "\n\n" + ollamaMsg.content;
          }
          return ollamaMsg;
        });

      const history: any[] = [systemMessage, ...pastMessages];
      const trimmedHistory = trimToContextWindow(modelId, history) as typeof history;

      // Stream response
      const ac = new AbortController();
      set({
        _abortController: ac,
        streamingStats: { startTime: Date.now(), firstTokenTime: null, tokenCount: 0, lastUpdateTime: Date.now() },
      });

      try {
        await streamChat(
          modelId,
          trimmedHistory,
          (token) => get()._updateMessageContent(convId, assistantMsgId, token),
          ac.signal
        );
      } catch (err: unknown) {
        const error = err as Error;
        if (error?.name !== "AbortError") {
          get()._addSystemMessage(error?.message ?? "An unexpected error occurred.", true);
        }
      } finally {
        get()._finaliseMessage(convId, assistantMsgId);
        set({ isStreaming: false, _abortController: null });
        get()._persistConversation(convId);
      }
    },

    switchBranch: (parentId: string | "__root__", childId: string) => {
      const convId = get().activeConversationId;
      if (!convId) return;
      set((state) => ({
        conversations: state.conversations.map((c) =>
          c.id !== convId
            ? c
            : {
                ...c,
                activeBranches: { ...(c.activeBranches ?? {}), [parentId]: childId },
                updatedAt: Date.now(),
              }
        ),
      }));
      // Persist the branch switch
      const conv = get().conversations.find((c) => c.id === convId);
      if (conv) dbUpsertConversation(conv).catch(console.error);
    },

    deleteBranch: (messageId: string) => {
      const convId = get().activeConversationId;
      if (!convId) return;
      const conv = get().conversations.find((c) => c.id === convId);
      if (!conv) return;

      // Find all descendants of this message (including the message itself)
      const toDelete = getDescendants(conv.messages, messageId);
      const deletedMsg = conv.messages.find((m) => m.id === messageId);
      if (!deletedMsg) return;

      // Find siblings to switch to after deletion
      const parentId = deletedMsg.parentId ?? null;
      const branchKey = parentId ?? "__root__";
      const siblings = conv.messages.filter(
        (m) => !toDelete.has(m.id) && (parentId === null ? (m.parentId === null || m.parentId === undefined) : m.parentId === parentId)
      );

      const newBranches = { ...(conv.activeBranches ?? {}) };
      if (siblings.length > 0) {
        newBranches[branchKey] = siblings[0].id;
      } else {
        delete newBranches[branchKey];
      }

      const remainingMessages = conv.messages.filter((m) => !toDelete.has(m.id));

      set((state) => ({
        conversations: state.conversations.map((c) =>
          c.id !== convId
            ? c
            : { ...c, messages: remainingMessages, activeBranches: newBranches, updatedAt: Date.now() }
        ),
      }));

      // Persist
      dbDeleteMessagesByIds(Array.from(toDelete)).catch(console.error);
      const updated = get().conversations.find((c) => c.id === convId);
      if (updated) dbUpsertConversation(updated).catch(console.error);
    },

    _updateMessageContent: (convId: string, msgId: string, token: string) => {
      const now = Date.now();
      const prev = get().streamingStats;
      const stats: StreamingStats = prev
        ? {
            ...prev,
            firstTokenTime: prev.firstTokenTime ?? now,
            tokenCount: prev.tokenCount + 1,
            lastUpdateTime: now,
          }
        : {
            startTime: now,
            firstTokenTime: now,
            tokenCount: 1,
            lastUpdateTime: now,
          };
      set((state) => ({
        streamingStats: stats,
        conversations: state.conversations.map((c) => {
          if (c.id !== convId) return c;
          return {
            ...c,
            updatedAt: now,
            messages: c.messages.map((m) =>
              m.id === msgId ? { ...m, content: m.content + token } : m
            ),
          };
        }),
      }));
    },

    _finaliseMessage: (convId: string, msgId: string) => {
      const ss = get().streamingStats;
      let msgStats: MessageStats | undefined;
      if (ss && ss.tokenCount > 0 && ss.firstTokenTime) {
        const totalTime = (Date.now() - ss.startTime) / 1000;
        const ttft = (ss.firstTokenTime - ss.startTime) / 1000;
        const tokensPerSecond =
          totalTime > 0 ? ss.tokenCount / totalTime : 0;
        msgStats = {
          tokensPerSecond: Math.round(tokensPerSecond * 10) / 10,
          totalTokens: ss.tokenCount,
          totalTime: Math.round(totalTime * 10) / 10,
          ttft: Math.round(ttft * 1000) / 1000,
        };
      }
      set((state) => ({
        streamingStats: null,
        conversations: state.conversations.map((c) => {
          if (c.id !== convId) return c;
          return {
            ...c,
            messages: c.messages.map((m) =>
              m.id === msgId
                ? { ...m, isStreaming: false, ...(msgStats ? { stats: msgStats } : {}) }
                : m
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
  })
);

// Boot: initialize DB and load conversations
useChatStore.getState().initDb();
