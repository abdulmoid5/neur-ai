import { create } from "zustand";
import type { AppView } from "../types/app";

export type { AppView };

export interface Toast {
  id: string;
  message: string;
  type: "default" | "success" | "error";
}

interface UIStore {
  currentView: AppView;
  setView: (v: AppView) => void;

  commandPaletteOpen: boolean;
  openCommandPalette: () => void;
  closeCommandPalette: () => void;
  toggleCommandPalette: () => void;

  templatePickerOpen: boolean;
  openTemplatePicker: () => void;
  closeTemplatePicker: () => void;
  toggleTemplatePicker: () => void;

  searchOverlayOpen: boolean;
  openSearchOverlay: () => void;
  closeSearchOverlay: () => void;
  toggleSearchOverlay: () => void;

  toasts: Toast[];
  addToast: (message: string, type?: Toast["type"]) => void;
  removeToast: (id: string) => void;
}

export const useUIStore = create<UIStore>((set, get) => ({
  currentView: "chat",
  setView: (v) => set({ currentView: v }),

  commandPaletteOpen: false,
  openCommandPalette: () => set({ commandPaletteOpen: true }),
  closeCommandPalette: () => set({ commandPaletteOpen: false }),
  toggleCommandPalette: () =>
    set((s) => ({ commandPaletteOpen: !s.commandPaletteOpen })),

  templatePickerOpen: false,
  openTemplatePicker: () => set({ templatePickerOpen: true }),
  closeTemplatePicker: () => set({ templatePickerOpen: false }),
  toggleTemplatePicker: () =>
    set((s) => ({ templatePickerOpen: !s.templatePickerOpen })),

  searchOverlayOpen: false,
  openSearchOverlay: () => set({ searchOverlayOpen: true }),
  closeSearchOverlay: () => set({ searchOverlayOpen: false }),
  toggleSearchOverlay: () =>
    set((s) => ({ searchOverlayOpen: !s.searchOverlayOpen })),

  toasts: [],
  addToast: (message, type = "default") => {
    const id = crypto.randomUUID();
    set((s) => ({ toasts: [...s.toasts, { id, message, type }] }));
    setTimeout(() => get().removeToast(id), 2500);
  },
  removeToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
