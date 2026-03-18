import { useEffect } from "react";
import { useUIStore } from "../stores/uiStore";
import { useChatStore } from "../stores/chatStore";

export function useKeyboardShortcuts() {
  const {
    toggleCommandPalette,
    closeCommandPalette,
    commandPaletteOpen,
    setView,
  } = useUIStore();

  const { newConversation, stopStreaming, isStreaming } = useChatStore();

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      const inInput =
        (tag === "INPUT" || tag === "TEXTAREA") && !commandPaletteOpen;

      if (e.key === "Escape") {
        if (commandPaletteOpen) {
          closeCommandPalette();
          return;
        }
        if (isStreaming) {
          stopStreaming();
          return;
        }
        return;
      }

      if (e.metaKey || e.ctrlKey) {
        switch (e.key) {
          case "k":
            e.preventDefault();
            toggleCommandPalette();
            return;
          case "n":
            e.preventDefault();
            newConversation();
            setView("chat");
            return;
          case ",":
            e.preventDefault();
            setView("settings");
            return;
        }
      }

      if (inInput) return;

      if (e.key === "/" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        document
          .querySelector<HTMLTextAreaElement>("textarea")
          ?.focus();
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [
    commandPaletteOpen,
    isStreaming,
    toggleCommandPalette,
    closeCommandPalette,
    newConversation,
    stopStreaming,
    setView,
  ]);
}
