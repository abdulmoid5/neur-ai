import { create } from "zustand";
import type { Folder } from "../types/chat";
import { dbGetAllFolders, dbUpsertFolder, dbDeleteFolder } from "../lib/database";

interface FolderStore {
  folders: Folder[];
  selectedFolderId: string | null;
  isLoaded: boolean;

  loadFolders: () => Promise<void>;
  createFolder: (name: string, parentId?: string | null) => Promise<Folder>;
  renameFolder: (id: string, name: string) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;
  selectFolder: (id: string | null) => void;
}

export const useFolderStore = create<FolderStore>()((set, get) => ({
  folders: [],
  selectedFolderId: null,
  isLoaded: false,

  loadFolders: async () => {
    try {
      const folders = await dbGetAllFolders();
      set({ folders, isLoaded: true });
    } catch (err) {
      console.error("[folderStore] Failed to load folders:", err);
      set({ isLoaded: true });
    }
  },

  createFolder: async (name: string, parentId: string | null = null) => {
    const now = Date.now();
    const maxOrder = get().folders.reduce((max, f) => Math.max(max, f.sortOrder), -1);
    const folder: Folder = {
      id: crypto.randomUUID(),
      name,
      parentId,
      icon: "📁",
      sortOrder: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    await dbUpsertFolder(folder);
    set((s) => ({ folders: [...s.folders, folder] }));
    return folder;
  },

  renameFolder: async (id: string, name: string) => {
    const folder = get().folders.find((f) => f.id === id);
    if (!folder) return;
    const updated = { ...folder, name, updatedAt: Date.now() };
    await dbUpsertFolder(updated);
    set((s) => ({ folders: s.folders.map((f) => (f.id === id ? updated : f)) }));
  },

  deleteFolder: async (id: string) => {
    await dbDeleteFolder(id);
    set((s) => ({
      folders: s.folders.filter((f) => f.id !== id && f.parentId !== id),
      selectedFolderId: s.selectedFolderId === id ? null : s.selectedFolderId,
    }));
  },

  selectFolder: (id: string | null) => {
    set({ selectedFolderId: id });
  },
}));
