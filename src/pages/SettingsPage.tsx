import { useState, useEffect } from "react";
import {
  ChevronLeft,
  SlidersHorizontal,
  Palette,
  Keyboard,
  Globe,
  Sparkles,
} from "lucide-react";
import { checkConnection } from "../lib/llm-client";
import { applyTheme } from "../lib/theme";
import { useChatStore } from "../stores/chatStore";
import { useUIStore } from "../stores/uiStore";

type Section = "general" | "appearance" | "keyboard" | "websearch" | "spotlight";

function Toggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      style={{
        width: 32,
        height: 18,
        borderRadius: 9,
        position: "relative",
        flexShrink: 0,
        cursor: "default",
        background: checked
          ? "linear-gradient(135deg, #7C6FE0, #9F6FE0)"
          : "var(--bg-tertiary)",
        border: `1px solid ${checked ? "transparent" : "var(--border)"}`,
        transition:
          "background 100ms ease, border-color 100ms ease",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 1,
          width: 14,
          height: 14,
          borderRadius: "50%",
          background: "white",
          transform: `translateX(${checked ? 15 : 1}px)`,
          transition: "transform 100ms ease",
          boxShadow: "0 1px 3px rgba(0,0,0,0.35)",
        }}
      />
    </div>
  );
}

function Segmented({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexShrink: 0,
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-md)",
        overflow: "hidden",
      }}
    >
      {options.map((opt, i) => (
        <div
          key={opt.value}
          onClick={() => onChange(opt.value)}
          style={{
            padding: "4px 12px",
            fontSize: 12,
            cursor: "default",
            background:
              value === opt.value
                ? "rgba(124,111,224,0.12)"
                : "transparent",
            color:
              value === opt.value
                ? "var(--accent)"
                : "var(--text-muted)",
            borderRight:
              i < options.length - 1
                ? "1px solid var(--border)"
                : "none",
            transition:
              "background 80ms ease, color 80ms ease",
          }}
          onMouseEnter={(e) => {
            if (value !== opt.value)
              (e.currentTarget as HTMLElement).style.color =
                "var(--text-secondary)";
          }}
          onMouseLeave={(e) => {
            if (value !== opt.value)
              (e.currentTarget as HTMLElement).style.color =
                "var(--text-muted)";
          }}
        >
          {opt.label}
        </div>
      ))}
    </div>
  );
}

function SettingRow({
  label,
  sublabel,
  children,
}: {
  label: string;
  sublabel?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "16px 0",
        borderBottom: "1px solid var(--border-subtle)",
      }}
    >
      <div style={{ flex: 1, marginRight: 20, minWidth: 0 }}>
        <div
          style={{
            fontSize: 13,
            color: "var(--text-primary)",
          }}
        >
          {label}
        </div>
        {sublabel && (
          <div
            style={{
              fontSize: 12,
              color: "var(--text-muted)",
              marginTop: 2,
            }}
          >
            {sublabel}
          </div>
        )}
      </div>
      <div style={{ flexShrink: 0 }}>{children}</div>
    </div>
  );
}

export function SettingsPage({
  onBack,
}: {
  onBack: () => void;
}) {
  const [section, setSection] = useState<Section>("general");
  const { clearAllConversations } = useChatStore();
  const { addToast } = useUIStore();

  const [endpoint, setEndpoint] = useState(
    () =>
      localStorage.getItem("neur-ollama-endpoint") ??
      "http://localhost:8090"
  );
  const [sendKey, setSendKey] = useState(
    () =>
      localStorage.getItem("neur-send-key") ?? "cmd-enter"
  );
  const [autoTitle, setAutoTitle] = useState(
    () => localStorage.getItem("neur-auto-title") !== "false"
  );
  const [testResult, setTestResult] = useState<
    null | "ok" | "fail"
  >(null);

  const [theme, setTheme] = useState(
    () => localStorage.getItem("neur-theme") ?? "dark"
  );
  const [fontSize, setFontSize] = useState(
    () =>
      localStorage.getItem("neur-font-size") ?? "13"
  );
  const [compact, setCompact] = useState(
    () => localStorage.getItem("neur-compact") === "true"
  );

  // Web search
  const [webSearchEnabled, setWebSearchEnabled] = useState(
    () => localStorage.getItem("neur-web-search-enabled") === "true"
  );
  const [searchProvider, setSearchProvider] = useState(
    () => localStorage.getItem("neur-search-provider") ?? "duckduckgo"
  );
  const [braveApiKey, setBraveApiKey] = useState(
    () => localStorage.getItem("neur-brave-api-key") ?? ""
  );
  const [searxngEndpoint, setSearxngEndpoint] = useState(
    () => localStorage.getItem("neur-searxng-endpoint") ?? "http://localhost:8888"
  );
  const [searchAlways, setSearchAlways] = useState(
    () => localStorage.getItem("neur-web-search-always") === "true"
  );

  // Spotlight
  const [spotlightEnabled, setSpotlightEnabled] = useState(
    () => localStorage.getItem("neur-spotlight-enabled") !== "false"
  );

  useEffect(() => {
    localStorage.setItem("neur-ollama-endpoint", endpoint);
  }, [endpoint]);

  useEffect(() => {
    localStorage.setItem("neur-send-key", sendKey);
  }, [sendKey]);

  useEffect(() => {
    localStorage.setItem(
      "neur-auto-title",
      String(autoTitle)
    );
  }, [autoTitle]);

  useEffect(() => {
    localStorage.setItem("neur-font-size", fontSize);
    document.documentElement.style.setProperty(
      "--chat-font-size",
      `${fontSize}px`
    );
  }, [fontSize]);

  useEffect(() => {
    localStorage.setItem("neur-compact", String(compact));
    document.body.classList.toggle("compact", compact);
  }, [compact]);

  useEffect(() => {
    localStorage.setItem("neur-web-search-enabled", String(webSearchEnabled));
  }, [webSearchEnabled]);

  useEffect(() => {
    localStorage.setItem("neur-search-provider", searchProvider);
  }, [searchProvider]);

  useEffect(() => {
    localStorage.setItem("neur-brave-api-key", braveApiKey);
  }, [braveApiKey]);

  useEffect(() => {
    localStorage.setItem("neur-searxng-endpoint", searxngEndpoint);
  }, [searxngEndpoint]);

  useEffect(() => {
    localStorage.setItem("neur-web-search-always", String(searchAlways));
  }, [searchAlways]);

  useEffect(() => {
    localStorage.setItem("neur-spotlight-enabled", String(spotlightEnabled));
  }, [spotlightEnabled]);

  const testConnection = async () => {
    const ok = await checkConnection();
    setTestResult(ok ? "ok" : "fail");
    setTimeout(() => setTestResult(null), 2500);
  };

  const navItems: {
    id: Section;
    label: string;
    Icon: React.FC<{ size?: number }>;
  }[] = [
    {
      id: "general",
      label: "General",
      Icon: SlidersHorizontal,
    },
    { id: "appearance", label: "Appearance", Icon: Palette },
    { id: "websearch", label: "Web Search", Icon: Globe },
    { id: "keyboard", label: "Keyboard", Icon: Keyboard },
    { id: "spotlight", label: "Spotlight", Icon: Sparkles },
  ];

  const shortcuts = [
    { action: "New chat", keys: ["\u2318", "N"] },
    { action: "Command palette", keys: ["\u2318", "K"] },
    { action: "Send message", keys: ["\u2318", "\u21B5"] },
    { action: "New line", keys: ["\u21E7", "\u21B5"] },
    { action: "Stop generation", keys: ["Esc"] },
    { action: "Open settings", keys: ["\u2318", ","] },
    { action: "Focus input", keys: ["/"] },
    { action: "Copy last response", keys: ["\u2014"] },
    { action: "Spotlight overlay", keys: ["\u2318", "\u21E7", "Space"] },
  ];

  return (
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
          height: 52,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          padding: "0 16px",
          background: "var(--bg-secondary)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <button
          onClick={onBack}
          style={{
            height: 28,
            padding: "0 8px",
            display: "flex",
            alignItems: "center",
            gap: 4,
            borderRadius: "var(--radius-md)",
            background: "transparent",
            border: "none",
            color: "var(--text-secondary)",
            cursor: "default",
            fontSize: 13,
            transition:
              "background 80ms ease, color 80ms ease",
          }}
          onMouseEnter={(e) => {
            const el = e.currentTarget as HTMLButtonElement;
            el.style.background = "var(--bg-hover)";
            el.style.color = "var(--text-primary)";
          }}
          onMouseLeave={(e) => {
            const el = e.currentTarget as HTMLButtonElement;
            el.style.background = "transparent";
            el.style.color = "var(--text-secondary)";
          }}
        >
          <ChevronLeft size={14} />
          Settings
        </button>
      </div>

      <div
        style={{
          flex: 1,
          display: "flex",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: 160,
            flexShrink: 0,
            padding: 8,
            overflowY: "auto",
            borderRight: "1px solid var(--border)",
          }}
        >
          {navItems.map((item) => {
            const isActive = section === item.id;
            return (
              <div
                key={item.id}
                onClick={() => setSection(item.id)}
                style={{
                  height: 32,
                  padding: "0 8px",
                  marginBottom: 1,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  borderRadius: "var(--radius-md)",
                  cursor: "default",
                  fontSize: 13,
                  background: isActive
                    ? "rgba(124,111,224,0.12)"
                    : "transparent",
                  border: isActive
                    ? "1px solid rgba(124,111,224,0.2)"
                    : "1px solid transparent",
                  color: isActive
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                  fontWeight: isActive ? 500 : 400,
                  transition:
                    "background 60ms ease, color 60ms ease",
                }}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    const el =
                      e.currentTarget as HTMLDivElement;
                    el.style.background = "var(--bg-hover)";
                    el.style.color = "var(--text-primary)";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    const el =
                      e.currentTarget as HTMLDivElement;
                    el.style.background = "transparent";
                    el.style.color = "var(--text-secondary)";
                  }
                }}
              >
                <item.Icon size={15} />
                {item.label}
              </div>
            );
          })}
        </div>

        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "24px 32px",
          }}
        >
          {section === "general" && (
            <>
              <h2
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  letterSpacing: -0.3,
                  marginBottom: 4,
                  color: "var(--text-primary)",
                }}
              >
                General
              </h2>
              <p
                style={{
                  fontSize: 13,
                  color: "var(--text-muted)",
                  paddingBottom: 16,
                  borderBottom: "1px solid var(--border-subtle)",
                  marginBottom: 20,
                }}
              >
                Connection and behaviour preferences.
              </p>

              <SettingRow
                label="AI Server Endpoint"
                sublabel="MLX server address (default: http://localhost:8090) — Running on Apple MLX, M5 Max GPU accelerated"
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <input
                    value={endpoint}
                    placeholder="MLX: http://localhost:8090"
                    onChange={(e) =>
                      setEndpoint(e.target.value)
                    }
                    style={{
                      height: 30,
                      padding: "0 10px",
                      width: 200,
                      fontFamily:
                        "Geist Mono, monospace",
                      fontSize: 12,
                      background: "rgba(255,255,255,0.04)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius-md)",
                      color: "var(--text-primary)",
                      outline: "none",
                      transition:
                        "border-color 120ms ease, box-shadow 120ms ease",
                    }}
                    onFocus={(e) => {
                      e.target.style.borderColor = "var(--accent)";
                      e.target.style.boxShadow = "0 0 0 3px rgba(124,111,224,0.1)";
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = "var(--border)";
                      e.target.style.boxShadow = "none";
                    }}
                  />
                  <button
                    onClick={testConnection}
                    style={{
                      height: 30,
                      padding: "0 12px",
                      borderRadius: "var(--radius-md)",
                      border: "1px solid var(--border)",
                      background: "transparent",
                      fontSize: 12,
                      color: "var(--text-secondary)",
                      cursor: "default",
                      transition: "all 80ms ease",
                    }}
                    onMouseEnter={(e) => {
                      const el =
                        e.currentTarget as HTMLButtonElement;
                      el.style.borderColor =
                        "var(--accent)";
                      el.style.color = "var(--accent)";
                    }}
                    onMouseLeave={(e) => {
                      const el =
                        e.currentTarget as HTMLButtonElement;
                      el.style.borderColor =
                        "var(--border)";
                      el.style.color =
                        "var(--text-secondary)";
                    }}
                  >
                    Test
                  </button>
                  {testResult && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 5,
                      }}
                    >
                      <div
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: "50%",
                          background:
                            testResult === "ok"
                              ? "var(--success)"
                              : "var(--danger)",
                        }}
                      />
                      <span
                        style={{
                          fontSize: 11,
                          color:
                            testResult === "ok"
                              ? "var(--success)"
                              : "var(--danger)",
                        }}
                      >
                        {testResult === "ok"
                          ? "Connected"
                          : "Offline"}
                      </span>
                    </div>
                  )}
                </div>
              </SettingRow>

              <SettingRow
                label="Send Message With"
                sublabel="Keyboard shortcut to submit a message"
              >
                <Segmented
                  options={[
                    {
                      label: "\u2318 Return",
                      value: "cmd-enter",
                    },
                    {
                      label: "Return",
                      value: "enter",
                    },
                  ]}
                  value={sendKey}
                  onChange={setSendKey}
                />
              </SettingRow>

              <SettingRow
                label="Auto-title Chats"
                sublabel="Use first message as the conversation title"
              >
                <Toggle
                  checked={autoTitle}
                  onChange={setAutoTitle}
                />
              </SettingRow>

              <SettingRow
                label="Clear All Conversations"
                sublabel="Permanently delete all chat history"
              >
                <button
                  onClick={() => {
                    if (
                      window.confirm(
                        "Delete all conversations? This cannot be undone."
                      )
                    ) {
                      clearAllConversations();
                      addToast(
                        "Conversation history cleared"
                      );
                    }
                  }}
                  style={{
                    height: 30,
                    padding: "0 12px",
                    borderRadius: "var(--radius-md)",
                    border:
                      "1px solid rgba(248,113,113,0.25)",
                    background: "transparent",
                    fontSize: 12,
                    color: "var(--danger)",
                    cursor: "default",
                    transition: "all 80ms ease",
                  }}
                  onMouseEnter={(e) => {
                    const el =
                      e.currentTarget as HTMLButtonElement;
                    el.style.background =
                      "rgba(248,113,113,0.08)";
                    el.style.borderColor = "var(--danger)";
                  }}
                  onMouseLeave={(e) => {
                    const el =
                      e.currentTarget as HTMLButtonElement;
                    el.style.background = "transparent";
                    el.style.borderColor =
                      "rgba(248,113,113,0.25)";
                  }}
                >
                  Clear History
                </button>
              </SettingRow>
            </>
          )}

          {section === "appearance" && (
            <>
              <h2
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  letterSpacing: -0.3,
                  marginBottom: 4,
                  color: "var(--text-primary)",
                }}
              >
                Appearance
              </h2>
              <p
                style={{
                  fontSize: 13,
                  color: "var(--text-muted)",
                  paddingBottom: 16,
                  borderBottom: "1px solid var(--border-subtle)",
                  marginBottom: 20,
                }}
              >
                Visual preferences for the interface.
              </p>

              <SettingRow
                label="Theme"
                sublabel="Choose your preferred colour scheme"
              >
                <Segmented
                  options={[
                    { label: "Dark", value: "dark" },
                    { label: "Light", value: "light" },
                    { label: "System", value: "system" },
                  ]}
                  value={theme}
                  onChange={(v) => {
                    setTheme(v);
                    applyTheme(v);
                  }}
                />
              </SettingRow>

              <SettingRow
                label="Font Size"
                sublabel="Size of text in chat messages"
              >
                <Segmented
                  options={[
                    { label: "12", value: "12" },
                    { label: "13", value: "13" },
                    { label: "14", value: "14" },
                  ]}
                  value={fontSize}
                  onChange={setFontSize}
                />
              </SettingRow>

              <SettingRow
                label="Compact Messages"
                sublabel="Reduce spacing between messages"
              >
                <Toggle
                  checked={compact}
                  onChange={setCompact}
                />
              </SettingRow>
            </>
          )}

          {section === "websearch" && (
            <>
              <h2
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  letterSpacing: -0.3,
                  marginBottom: 4,
                  color: "var(--text-primary)",
                }}
              >
                Web Search
              </h2>
              <p
                style={{
                  fontSize: 13,
                  color: "var(--text-muted)",
                  paddingBottom: 16,
                  borderBottom: "1px solid var(--border-subtle)",
                  marginBottom: 20,
                }}
              >
                Allow the AI to fetch live information from the web.
              </p>

              <SettingRow
                label="Enable Web Search"
                sublabel="AI can retrieve current information when answering questions"
              >
                <Toggle
                  checked={webSearchEnabled}
                  onChange={setWebSearchEnabled}
                />
              </SettingRow>

              <SettingRow
                label="Search Provider"
                sublabel="DuckDuckGo is free with no setup. Brave needs an API key. SearXNG is self-hosted."
              >
                <Segmented
                  options={[
                    { label: "DuckDuckGo", value: "duckduckgo" },
                    { label: "Brave", value: "brave" },
                    { label: "SearXNG", value: "searxng" },
                  ]}
                  value={searchProvider}
                  onChange={setSearchProvider}
                />
              </SettingRow>

              {searchProvider === "brave" && (
                <SettingRow
                  label="Brave Search API Key"
                  sublabel="Get a free key at brave.com/search/api"
                >
                  <input
                    type="password"
                    value={braveApiKey}
                    placeholder="BSA…"
                    onChange={(e) => setBraveApiKey(e.target.value)}
                    style={{
                      height: 30,
                      padding: "0 10px",
                      width: 200,
                      fontFamily: "Geist Mono, monospace",
                      fontSize: 12,
                      background: "rgba(255,255,255,0.04)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius-md)",
                      color: "var(--text-primary)",
                      outline: "none",
                      transition: "border-color 120ms ease, box-shadow 120ms ease",
                    }}
                    onFocus={(e) => {
                      e.target.style.borderColor = "var(--accent)";
                      e.target.style.boxShadow = "0 0 0 3px rgba(124,111,224,0.1)";
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = "var(--border)";
                      e.target.style.boxShadow = "none";
                    }}
                  />
                </SettingRow>
              )}

              {searchProvider === "searxng" && (
                <SettingRow
                  label="SearXNG Endpoint"
                  sublabel="Base URL of your self-hosted SearXNG instance"
                >
                  <input
                    value={searxngEndpoint}
                    placeholder="http://localhost:8888"
                    onChange={(e) => setSearxngEndpoint(e.target.value)}
                    style={{
                      height: 30,
                      padding: "0 10px",
                      width: 200,
                      fontFamily: "Geist Mono, monospace",
                      fontSize: 12,
                      background: "rgba(255,255,255,0.04)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius-md)",
                      color: "var(--text-primary)",
                      outline: "none",
                      transition: "border-color 120ms ease, box-shadow 120ms ease",
                    }}
                    onFocus={(e) => {
                      e.target.style.borderColor = "var(--accent)";
                      e.target.style.boxShadow = "0 0 0 3px rgba(124,111,224,0.1)";
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = "var(--border)";
                      e.target.style.boxShadow = "none";
                    }}
                  />
                </SettingRow>
              )}

              <SettingRow
                label="Always Search"
                sublabel="Search the web for every message (off = auto-detect based on query)"
              >
                <Toggle
                  checked={searchAlways}
                  onChange={setSearchAlways}
                />
              </SettingRow>
            </>
          )}

          {section === "spotlight" && (
            <>
              <h2
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  letterSpacing: -0.3,
                  marginBottom: 4,
                  color: "var(--text-primary)",
                }}
              >
                Spotlight
              </h2>
              <p
                style={{
                  fontSize: 13,
                  color: "var(--text-muted)",
                  paddingBottom: 16,
                  borderBottom: "1px solid var(--border-subtle)",
                  marginBottom: 20,
                }}
              >
                Quick-access AI overlay from anywhere on your Mac.
              </p>

              <SettingRow
                label="Enable Spotlight"
                sublabel="Press Cmd+Shift+Space to open the overlay from anywhere"
              >
                <Toggle
                  checked={spotlightEnabled}
                  onChange={setSpotlightEnabled}
                />
              </SettingRow>

              <SettingRow
                label="Hotkey"
                sublabel="Global keyboard shortcut to toggle the overlay"
              >
                <div
                  style={{
                    display: "flex",
                    gap: 4,
                    alignItems: "center",
                  }}
                >
                  <kbd>{"\u2318"}</kbd>
                  <kbd>{"\u21E7"}</kbd>
                  <kbd>Space</kbd>
                </div>
              </SettingRow>

              <SettingRow
                label="Behaviour"
                sublabel="Keyboard shortcuts in the overlay"
              >
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--text-muted)",
                    lineHeight: 1.8,
                    textAlign: "right",
                  }}
                >
                  <div>
                    <kbd>Enter</kbd> Send query
                  </div>
                  <div>
                    <kbd>{"\u2318"}</kbd>
                    <kbd>Enter</kbd> Open in Neur
                  </div>
                  <div>
                    <kbd>Esc</kbd> Dismiss
                  </div>
                  <div>
                    <kbd>{"\u2191"}</kbd>
                    <kbd>{"\u2193"}</kbd> History
                  </div>
                </div>
              </SettingRow>
            </>
          )}

          {section === "keyboard" && (
            <>
              <h2
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  letterSpacing: -0.3,
                  marginBottom: 4,
                  color: "var(--text-primary)",
                }}
              >
                Keyboard Shortcuts
              </h2>
              <p
                style={{
                  fontSize: 13,
                  color: "var(--text-muted)",
                  paddingBottom: 16,
                  borderBottom: "1px solid var(--border-subtle)",
                  marginBottom: 20,
                }}
              >
                Shortcuts available throughout the app.
              </p>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto",
                  gap: 0,
                }}
              >
                {shortcuts.map(({ action, keys }) => (
                  <div
                    key={action}
                    style={{ display: "contents" }}
                  >
                    <div
                      style={{
                        padding: "12px 0",
                        fontSize: 13,
                        color: "var(--text-primary)",
                        borderBottom:
                          "1px solid var(--border-subtle)",
                      }}
                    >
                      {action}
                    </div>
                    <div
                      style={{
                        padding: "12px 0",
                        display: "flex",
                        gap: 4,
                        alignItems: "center",
                        justifyContent: "flex-end",
                        borderBottom:
                          "1px solid var(--border-subtle)",
                        paddingLeft: 16,
                      }}
                    >
                      {keys.map((k, i) => (
                        <kbd key={i}>{k}</kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
