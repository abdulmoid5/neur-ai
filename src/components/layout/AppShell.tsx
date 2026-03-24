import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Sidebar } from "./Sidebar";
import { ChatPage } from "../../pages/ChatPage";
import { SettingsPage } from "../../pages/SettingsPage";
import { ModelsPage } from "../../pages/ModelsPage";
import { PersonasPage } from "../../pages/PersonasPage";
import { TemplatesPage } from "../../pages/TemplatesPage";
import { CommandPalette } from "../CommandPalette";
import { SearchOverlay } from "../SearchOverlay";
import { TemplatePicker } from "../TemplatePicker";
import { ToastContainer } from "../Toast";
import { useUIStore } from "../../stores/uiStore";
import { useChatStore } from "../../stores/chatStore";
import { useModelStore } from "../../stores/modelStore";
import { useKeyboardShortcuts } from "../../hooks/useKeyboardShortcuts";
import { useTemplateStore } from "../../stores/templateStore";
import { useOrganizationStore } from "../../stores/organizationStore";
import { initTheme } from "../../lib/theme";

const pageTransition = {
  initial: { opacity: 0, y: 3 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -3 },
  transition: { duration: 0.1, ease: "easeOut" as const },
};

export function AppShell() {
  const { currentView, setView } = useUIStore();
  const {
    conversations,
    activeConversationId,
    selectConversation,
    deleteConversation,
    isStreaming,
  } = useChatStore();

  useKeyboardShortcuts();

  // Focus-mode: dim sidebar during streaming
  useEffect(() => {
    document.body.classList.toggle("is-streaming", isStreaming);
    return () => { document.body.classList.remove("is-streaming"); };
  }, [isStreaming]);

  // Boot: refresh models + load templates + apply saved preferences
  useEffect(() => {
    useModelStore.getState().refreshModels();
    useTemplateStore.getState().loadTemplates();
    useOrganizationStore.getState().loadAll();

    // Migrate old Ollama endpoint to MLX
    const savedEndpoint = localStorage.getItem("neur-ollama-endpoint");
    if (!savedEndpoint ||
        savedEndpoint === "http://localhost:11434" ||
        savedEndpoint === "http://localhost:8080") {
      localStorage.setItem("neur-ollama-endpoint", "http://localhost:8090");
    }

    const fontSize =
      localStorage.getItem("neur-font-size") ?? "13";
    document.documentElement.style.setProperty(
      "--chat-font-size",
      `${fontSize}px`
    );

    const compact =
      localStorage.getItem("neur-compact") === "true";
    document.body.classList.toggle("compact", compact);

    // Apply saved theme
    initTheme();
  }, []);

  // Tauri new-chat event from system tray
  useEffect(() => {
    let cancel: (() => void) | undefined;
    import("@tauri-apps/api/event")
      .then(({ listen }) =>
        listen("new-chat", () => {
          useChatStore.getState().newConversation();
          useUIStore.getState().setView("chat");
        })
      )
      .then((unlisten) => {
        cancel = unlisten;
      })
      .catch(() => {}); // safe in browser dev mode without Tauri
    return () => {
      cancel?.();
    };
  }, []);

  // Spotlight "Open in Neur" event
  useEffect(() => {
    let cancel: (() => void) | undefined;
    import("@tauri-apps/api/event")
      .then(({ listen }) =>
        listen<{ query: string }>("spotlight-open-in-app", (event) => {
          const { query } = event.payload;
          if (!query) return;
          const store = useChatStore.getState();
          const modelStore = useModelStore.getState();
          store.newConversation();
          useUIStore.getState().setView("chat");
          // Send the query as a message in the new conversation
          store.sendMessage(query, modelStore.selectedModelId);
        })
      )
      .then((unlisten) => {
        cancel = unlisten;
      })
      .catch(() => {});
    return () => {
      cancel?.();
    };
  }, []);

  return (
    <>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          height: "100%",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            flex: 1,
            overflow: "hidden",
          }}
        >
          <Sidebar
            currentView={currentView}
            onNavigate={setView}
            conversations={conversations}
            activeConversationId={activeConversationId}
            onSelectConversation={(id) => {
              selectConversation(id);
              setView("chat");
            }}
            onDeleteConversation={deleteConversation}
            onNewChat={() => {
              useChatStore.getState().newConversation();
              setView("chat");
            }}
          />
          <main
            style={{
              flex: 1,
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
              position: "relative",
            }}
          >
            <AnimatePresence mode="wait">
              {currentView === "chat" && (
                <motion.div
                  key="chat"
                  {...pageTransition}
                  style={{
                    flex: 1,
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                    height: "100%",
                  }}
                >
                  <ChatPage />
                </motion.div>
              )}
              {currentView === "settings" && (
                <motion.div
                  key="settings"
                  {...pageTransition}
                  style={{
                    flex: 1,
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                    height: "100%",
                  }}
                >
                  <SettingsPage
                    onBack={() => setView("chat")}
                  />
                </motion.div>
              )}
              {currentView === "models" && (
                <motion.div
                  key="models"
                  {...pageTransition}
                  style={{
                    flex: 1,
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                    height: "100%",
                  }}
                >
                  <ModelsPage />
                </motion.div>
              )}
              {currentView === "personas" && (
                <motion.div
                  key="personas"
                  {...pageTransition}
                  style={{
                    flex: 1,
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                    height: "100%",
                  }}
                >
                  <PersonasPage />
                </motion.div>
              )}
              {currentView === "templates" && (
                <motion.div
                  key="templates"
                  {...pageTransition}
                  style={{
                    flex: 1,
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                    height: "100%",
                  }}
                >
                  <TemplatesPage />
                </motion.div>
              )}
            </AnimatePresence>
          </main>
        </div>
      </div>
      <CommandPalette />
      <SearchOverlay />
      <TemplatePicker
        onUseTemplate={(prompt) => {
          const store = useChatStore.getState();
          const modelStore = useModelStore.getState();
          store.newConversation();
          setView("chat");
          store.sendMessage(prompt, modelStore.selectedModelId);
        }}
      />
      <ToastContainer />
    </>
  );
}
