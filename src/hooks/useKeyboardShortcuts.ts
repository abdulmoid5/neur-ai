import { useEffect } from "react";
import { useUIStore } from "../stores/uiStore";
import { useChatStore } from "../stores/chatStore";

export function useKeyboardShortcuts() {
  const {
    toggleCommandPalette,
    closeCommandPalette,
    commandPaletteOpen,
    toggleTemplatePicker,
    closeTemplatePicker,
    templatePickerOpen,
    toggleSearchOverlay,
    closeSearchOverlay,
    searchOverlayOpen,
    setView,
  } = useUIStore();

  const { newConversation, stopStreaming, isStreaming } = useChatStore();

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      const inInput =
        (tag === "INPUT" || tag === "TEXTAREA") && !commandPaletteOpen;

      if (e.key === "Escape") {
        if (searchOverlayOpen) {
          closeSearchOverlay();
          return;
        }
        if (templatePickerOpen) {
          closeTemplatePicker();
          return;
        }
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

      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        toggleSearchOverlay();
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
          case "t":
            e.preventDefault();
            toggleTemplatePicker();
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
    templatePickerOpen,
    searchOverlayOpen,
    isStreaming,
    toggleCommandPalette,
    closeCommandPalette,
    toggleTemplatePicker,
    closeTemplatePicker,
    toggleSearchOverlay,
    closeSearchOverlay,
    newConversation,
    stopStreaming,
    setView,
  ]);
}
