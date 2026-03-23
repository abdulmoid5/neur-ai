import { useState, useRef, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { Search, ArrowUpRight, Square, Sparkles } from "lucide-react";
import { spotlightChat } from "../lib/spotlight-chat";
import { getHistory, pushQuery } from "../lib/spotlight-history";
import { useModelStore } from "../stores/modelStore";

export function SpotlightOverlay() {
  const [query, setQuery] = useState("");
  const [response, setResponse] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const responseRef = useRef<HTMLDivElement>(null);

  const modelId = useModelStore.getState().selectedModelId || "qwen2.5:14b";

  // Auto-focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Resize window based on content
  const updateWindowSize = useCallback((hasResponse: boolean) => {
    const baseHeight = 72;
    if (!hasResponse) {
      invoke("resize_spotlight", { height: baseHeight }).catch(() => {});
      return;
    }
    // Give a small delay for the DOM to render
    requestAnimationFrame(() => {
      const responseEl = responseRef.current;
      if (responseEl) {
        const contentHeight = responseEl.scrollHeight;
        const totalHeight = Math.min(baseHeight + contentHeight + 16, 480);
        invoke("resize_spotlight", { height: totalHeight }).catch(() => {});
      }
    });
  }, []);

  // Resize when response changes
  useEffect(() => {
    updateWindowSize(response.length > 0 || isStreaming);
  }, [response, isStreaming, updateWindowSize]);

  const hideSpotlight = useCallback(() => {
    abortRef.current?.abort();
    invoke("hide_spotlight").catch(() => {});
  }, []);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    setIsStreaming(false);
  }, []);

  const sendQuery = useCallback(async () => {
    const trimmed = query.trim();
    if (!trimmed || isStreaming) return;

    pushQuery(trimmed);
    setHistoryIndex(-1);
    setResponse("");
    setIsStreaming(true);

    const ac = new AbortController();
    abortRef.current = ac;

    try {
      await spotlightChat({
        query: trimmed,
        onToken: (token) => {
          setResponse((prev) => prev + token);
        },
        signal: ac.signal,
      });
    } catch (err: unknown) {
      const error = err as Error;
      if (error?.name !== "AbortError") {
        setResponse(
          (prev) =>
            prev ||
            "Could not connect to AI server. Make sure the server is running."
        );
      }
    } finally {
      setIsStreaming(false);
    }
  }, [query, isStreaming]);

  const openInNeur = useCallback(async () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    await emit("spotlight-open-in-app", { query: trimmed });
    await invoke("show_main_window").catch(() => {});
    hideSpotlight();
  }, [query, hideSpotlight]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (isStreaming) {
          stopStreaming();
        } else {
          hideSpotlight();
        }
        return;
      }

      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        openInNeur();
        return;
      }

      if (e.key === "Enter") {
        e.preventDefault();
        sendQuery();
        return;
      }

      // History navigation
      if (e.key === "ArrowUp" && !isStreaming) {
        e.preventDefault();
        const history = getHistory();
        if (history.length === 0) return;
        const newIdx = Math.min(historyIndex + 1, history.length - 1);
        setHistoryIndex(newIdx);
        setQuery(history[newIdx]);
        return;
      }

      if (e.key === "ArrowDown" && !isStreaming) {
        e.preventDefault();
        const history = getHistory();
        const newIdx = historyIndex - 1;
        if (newIdx < 0) {
          setHistoryIndex(-1);
          setQuery("");
        } else {
          setHistoryIndex(newIdx);
          setQuery(history[newIdx]);
        }
        return;
      }
    },
    [isStreaming, historyIndex, sendQuery, openInNeur, hideSpotlight, stopStreaming]
  );

  return (
    <div
      style={{
        width: "100%",
        minHeight: 72,
        background: "rgba(13, 13, 20, 0.88)",
        backdropFilter: "blur(40px) saturate(1.8)",
        WebkitBackdropFilter: "blur(40px) saturate(1.8)",
        borderRadius: 16,
        border: "1px solid rgba(124, 111, 224, 0.2)",
        boxShadow:
          "0 24px 80px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.05) inset, 0 0 60px rgba(124, 111, 224, 0.08)",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        fontFamily:
          "'Plus Jakarta Sans', 'Geist', 'SF Pro Display', system-ui, sans-serif",
        color: "var(--text-primary, #F0F0FF)",
      }}
    >
      {/* Input row */}
      <div
        style={{
          height: 72,
          display: "flex",
          alignItems: "center",
          padding: "0 20px",
          gap: 14,
          flexShrink: 0,
        }}
      >
        {isStreaming ? (
          <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
            <div className="thinking-dot" />
            <div className="thinking-dot" />
            <div className="thinking-dot" />
          </div>
        ) : (
          <Search
            size={20}
            style={{ color: "rgba(124, 111, 224, 0.7)", flexShrink: 0 }}
          />
        )}

        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setHistoryIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Ask Neur anything..."
          autoFocus
          style={{
            flex: 1,
            height: 44,
            background: "transparent",
            border: "none",
            outline: "none",
            fontSize: 16,
            fontFamily: "inherit",
            fontWeight: 400,
            color: "#F0F0FF",
            letterSpacing: "-0.01em",
          }}
        />

        {/* Model badge */}
        <div
          style={{
            fontSize: 10,
            fontWeight: 600,
            color: "rgba(124, 111, 224, 0.6)",
            background: "rgba(124, 111, 224, 0.08)",
            border: "1px solid rgba(124, 111, 224, 0.15)",
            borderRadius: 6,
            padding: "3px 8px",
            flexShrink: 0,
            letterSpacing: "0.02em",
            textTransform: "uppercase",
            fontFamily: "'Geist Mono', monospace",
          }}
        >
          {modelId.split(":")[0]}
        </div>

        {/* Shortcut hints */}
        {!response && !isStreaming && (
          <div
            style={{
              display: "flex",
              gap: 6,
              alignItems: "center",
              flexShrink: 0,
            }}
          >
            <kbd
              style={{
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.1)",
                borderBottomWidth: 2,
                borderRadius: 4,
                padding: "1px 6px",
                fontSize: 10,
                fontFamily: "'Geist Mono', monospace",
                color: "rgba(255,255,255,0.35)",
              }}
            >
              esc
            </kbd>
          </div>
        )}

        {isStreaming && (
          <button
            onClick={stopStreaming}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 28,
              height: 28,
              borderRadius: 8,
              background: "rgba(248, 113, 113, 0.12)",
              border: "1px solid rgba(248, 113, 113, 0.25)",
              cursor: "pointer",
              flexShrink: 0,
              color: "#F87171",
            }}
            title="Stop generation"
          >
            <Square size={12} fill="currentColor" />
          </button>
        )}
      </div>

      {/* Response area */}
      {(response || isStreaming) && (
        <div
          ref={responseRef}
          style={{
            maxHeight: 380,
            overflowY: "auto",
            padding: "0 20px 16px",
            borderTop: "1px solid rgba(255, 255, 255, 0.06)",
          }}
        >
          <div
            className="md-content selectable"
            style={{
              fontSize: 13,
              lineHeight: 1.7,
              color: "rgba(240, 240, 255, 0.9)",
              paddingTop: 14,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {response}
            {isStreaming && <span className="streaming-cursor" />}
          </div>

          {/* Action bar */}
          {response && !isStreaming && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginTop: 12,
                paddingTop: 10,
                borderTop: "1px solid rgba(255, 255, 255, 0.04)",
              }}
            >
              <button
                onClick={() => {
                  navigator.clipboard.writeText(response);
                }}
                style={{
                  fontSize: 11,
                  color: "rgba(160, 160, 192, 0.7)",
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  fontFamily: "inherit",
                  padding: "4px 0",
                }}
              >
                Copy
              </button>

              <button
                onClick={openInNeur}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 11,
                  fontWeight: 500,
                  color: "rgba(124, 111, 224, 0.9)",
                  background: "rgba(124, 111, 224, 0.08)",
                  border: "1px solid rgba(124, 111, 224, 0.2)",
                  borderRadius: 8,
                  padding: "5px 12px",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                <Sparkles size={12} />
                Open in Neur
                <ArrowUpRight size={11} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
