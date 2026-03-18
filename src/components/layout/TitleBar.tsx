import { useState, useEffect, useRef } from "react";

type OllamaStatus = "checking" | "connected" | "offline";

export function TitleBar() {
  const [ollamaStatus, setOllamaStatus] = useState<OllamaStatus>("checking");
  const intervalRef = useRef<ReturnType<typeof setInterval>>(null);

  useEffect(() => {
    const checkOllama = async () => {
      try {
        await fetch("http://localhost:11434/api/tags", {
          signal: AbortSignal.timeout(2000),
        });
        setOllamaStatus("connected");
      } catch {
        setOllamaStatus("offline");
      }
    };

    checkOllama();
    intervalRef.current = setInterval(checkOllama, 30000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  return (
    <div
      className="titlebar"
      style={{
        height: "var(--titlebar-height)",
        display: "flex",
        alignItems: "center",
        backgroundColor: "var(--bg-secondary)",
        borderBottom: "1px solid var(--border)",
        position: "relative",
        flexShrink: 0,
      }}
    >
      {/* Centre — app name (padded left for native traffic lights) */}
      <div
        className="titlebar-drag"
        data-tauri-drag-region
        style={{
          paddingLeft: 72,
          flex: 1,
          textAlign: "center",
          fontSize: 12,
          fontWeight: 500,
          color: "var(--text-muted)",
          letterSpacing: "0.02em",
          cursor: "default",
        }}
      >
        Neur
      </div>

      {/* Right zone — Ollama status */}
      <div
        style={{
          width: 80,
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-end",
          paddingRight: 12,
          gap: 6,
          flexShrink: 0,
        }}
      >
        <div
          style={{
            width: 5,
            height: 5,
            borderRadius: "50%",
            backgroundColor:
              ollamaStatus === "checking"
                ? "var(--text-muted)"
                : ollamaStatus === "connected"
                  ? "var(--success)"
                  : "var(--danger)",
            animation:
              ollamaStatus === "checking"
                ? "pulse-opacity 1.5s ease-in-out infinite"
                : undefined,
            flexShrink: 0,
          }}
        />
        {ollamaStatus !== "checking" && (
          <span
            style={{
              fontSize: 11,
              color: "var(--text-muted)",
            }}
          >
            {ollamaStatus === "connected" ? "Ollama" : "Offline"}
          </span>
        )}
      </div>

      <style>{`
        @keyframes pulse-opacity {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.3; }
        }
      `}</style>
    </div>
  );
}
