import { create } from "zustand";
import type { Folder, Tag } from "../types/chat";
import {
  dbGetAllFolders,
  dbUpsertFolder,
  dbDeleteFolder,
  dbGetAllTags,
  dbUpsertTag,
  dbDeleteTag,
  dbSetConversationTags,
  dbSetConversationFolder,
} from "../lib/database";

const TAG_COLORS = [
  "#7C6FE0", // purple
  "#F87171", // red
  "#FBBF24", // yellow
  "#34D399", // green
  "#60A5FA", // blue
  "#F472B6", // pink
  "#A78BFA", // violet
  "#FB923C", // orange
];

interface OrganizationStore {
  folders: Folder[];
  tags: Tag[];
  activeFilter: { type: "all" | "folder" | "tag" | "uncategorized"; id?: string } ;
  tagColors: string[];

  loadFolders: () => Promise<void>;
  loadTags: () => Promise<void>;
  loadAll: () => Promise<void>;

  // Folders
  createFolder: (name: string, parentId?: string | null) => Promise<Folder>;
  renameFolder: (id: string, name: string) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;
  toggleFolderCollapse: (id: string) => void;
  setFolderColor: (id: string, color: string) => Promise<void>;

  // Tags
  createTag: (name: string, color?: string) => Promise<Tag>;
  renameTag: (id: string, name: string) => Promise<void>;
  deleteTag: (id: string) => Promise<void>;
  setTagColor: (id: string, color: string) => Promise<void>;

  // Conversation organization
  setConversationFolder: (convId: string, folderId: string | null) => Promise<void>;
  setConversationTags: (convId: string, tagIds: string[]) => Promise<void>;
  addTagToConversation: (convId: string, tagId: string) => Promise<void>;
  removeTagFromConversation: (convId: string, tagId: string) => Promise<void>;

  // Filter
  setFilter: (filter: OrganizationStore["activeFilter"]) => void;
}

export const useOrganizationStore = create<OrganizationStore>()(
  (set, get) => ({
    folders: [],
    tags: [],
    activeFilter: { type: "all" },
    tagColors: TAG_COLORS,

    loadFolders: async () => {
      try {
        const folders = await dbGetAllFolders();
        set({ folders });
      } catch (err) {
        console.error("[org] Failed to load folders:", err);
      }
    },

    loadTags: async () => {
      try {
        const tags = await dbGetAllTags();
        set({ tags });
      } catch (err) {
        console.error("[org] Failed to load tags:", err);
      }
    },

    loadAll: async () => {
      await Promise.all([get().loadFolders(), get().loadTags()]);
    },

    // ── Folders ──

    createFolder: async (name: string, parentId: string | null = null) => {
      const folder: Folder = {
        id: crypto.randomUUID(),
        name,
        parentId,
        sortOrder: get().folders.length,
        isCollapsed: false,
        createdAt: Date.now(),
      };
      set((s) => ({ folders: [...s.folders, folder] }));
      await dbUpsertFolder(folder);
      return folder;
    },

    renameFolder: async (id: string, name: string) => {
      set((s) => ({
        folders: s.folders.map((f) => (f.id === id ? { ...f, name } : f)),
      }));
      const folder = get().folders.find((f) => f.id === id);
      if (folder) await dbUpsertFolder(folder);
    },

    deleteFolder: async (id: string) => {
      set((s) => ({ folders: s.folders.filter((f) => f.id !== id) }));
      await dbDeleteFolder(id);
      // Update in-memory conversations that referenced this folder
      const { useChatStore } = await import("./chatStore");
      const store = useChatStore.getState();
      for (const conv of store.conversations) {
        if (conv.folderId === id) {
          useChatStore.setState((s) => ({
            conversations: s.conversations.map((c) =>
              c.id === conv.id ? { ...c, folderId: null } : c
            ),
          }));
        }
      }
    },

    toggleFolderCollapse: (id: string) => {
      const folder = get().folders.find((f) => f.id === id);
      if (!folder) return;
      const updated = { ...folder, isCollapsed: !folder.isCollapsed };
      set((s) => ({
        folders: s.folders.map((f) => (f.id === id ? updated : f)),
      }));
      dbUpsertFolder(updated).catch(console.error);
    },

    setFolderColor: async (id: string, color: string) => {
      set((s) => ({
        folders: s.folders.map((f) => (f.id === id ? { ...f, color } : f)),
      }));
      const folder = get().folders.find((f) => f.id === id);
      if (folder) await dbUpsertFolder(folder);
    },

    // ── Tags ──

    createTag: async (name: string, color?: string) => {
      const usedColors = get().tags.map((t) => t.color);
      const nextColor = color ?? TAG_COLORS.find((c) => !usedColors.includes(c)) ?? TAG_COLORS[0];
      const tag: Tag = {
        id: crypto.randomUUID(),
        name,
        color: nextColor,
        createdAt: Date.now(),
      };
      set((s) => ({ tags: [...s.tags, tag] }));
      await dbUpsertTag(tag);
      return tag;
    },

    renameTag: async (id: string, name: string) => {
      set((s) => ({
        tags: s.tags.map((t) => (t.id === id ? { ...t, name } : t)),
      }));
      const tag = get().tags.find((t) => t.id === id);
      if (tag) await dbUpsertTag(tag);
    },

    deleteTag: async (id: string) => {
      set((s) => ({ tags: s.tags.filter((t) => t.id !== id) }));
      await dbDeleteTag(id);
      // Remove tag from in-memory conversations
      const { useChatStore } = await import("./chatStore");
      useChatStore.setState((s) => ({
        conversations: s.conversations.map((c) => ({
          ...c,
          tags: (c.tags ?? []).filter((t) => t !== id),
        })),
      }));
    },

    setTagColor: async (id: string, color: string) => {
      set((s) => ({
        tags: s.tags.map((t) => (t.id === id ? { ...t, color } : t)),
      }));
      const tag = get().tags.find((t) => t.id === id);
      if (tag) await dbUpsertTag(tag);
    },

    // ── Conversation organization ──

    setConversationFolder: async (convId: string, folderId: string | null) => {
      const { useChatStore } = await import("./chatStore");
      useChatStore.setState((s) => ({
        conversations: s.conversations.map((c) =>
          c.id === convId ? { ...c, folderId, updatedAt: Date.now() } : c
        ),
      }));
      await dbSetConversationFolder(convId, folderId);
    },

    setConversationTags: async (convId: string, tagIds: string[]) => {
      const { useChatStore } = await import("./chatStore");
      useChatStore.setState((s) => ({
        conversations: s.conversations.map((c) =>
          c.id === convId ? { ...c, tags: tagIds, updatedAt: Date.now() } : c
        ),
      }));
      await dbSetConversationTags(convId, tagIds);
    },

    addTagToConversation: async (convId: string, tagId: string) => {
      const { useChatStore } = await import("./chatStore");
      const conv = useChatStore.getState().conversations.find((c) => c.id === convId);
      if (!conv) return;
      const tags = [...new Set([...(conv.tags ?? []), tagId])];
      await get().setConversationTags(convId, tags);
    },

    removeTagFromConversation: async (convId: string, tagId: string) => {
      const { useChatStore } = await import("./chatStore");
      const conv = useChatStore.getState().conversations.find((c) => c.id === convId);
      if (!conv) return;
      const tags = (conv.tags ?? []).filter((t) => t !== tagId);
      await get().setConversationTags(convId, tags);
    },

    // ── Filter ──

    setFilter: (filter) => set({ activeFilter: filter }),
  })
);
