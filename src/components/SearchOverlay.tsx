import { formatDistanceToNow } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";
import { Clock, Code, MessageSquare, Search, User } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { dbSearchMessages } from "../lib/database";
import { useChatStore } from "../stores/chatStore";
import { useUIStore } from "../stores/uiStore";

interface SearchResult {
  conversationId: string;
  conversationTitle: string;
  message: {
    id: string;
    role: "user" | "assistant" | "system";
    content: string;
    timestamp: number;
    model?: string;
    isError?: boolean;
  };
}

function highlightMatch(text: string, query: string): React.ReactNode {
  if (!query.trim()) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark
        style={{
          background: "rgba(124,111,224,0.35)",
          color: "var(--text-primary)",
          borderRadius: 2,
          padding: "0 1px",
        }}
      >
        {text.slice(idx, idx + query.length)}
      </mark>
      {text.slice(idx + query.length)}
    </>
  );
}

function getSnippet(content: string, query: string, maxLen = 160): string {
  const lower = content.toLowerCase();
  const idx = lower.indexOf(query.toLowerCase());
  if (idx === -1) return content.slice(0, maxLen);
  const start = Math.max(0, idx - 60);
  const end = Math.min(content.length, idx + query.length + 100);
  let snippet = content.slice(start, end).replace(/\n+/g, " ").trim();
  if (start > 0) snippet = "\u2026" + snippet;
  if (end < content.length) snippet = snippet + "\u2026";
  return snippet;
}

function isCodeContent(content: string): boolean {
  return content.includes("```") || /^\s{4}\S/m.test(content);
}

export function SearchOverlay() {
  const { searchOverlayOpen, closeSearchOverlay, setView } = useUIStore();
  const { selectConversation, setScrollToMessage } = useChatStore();

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("neur-recent-searches") ?? "[]");
    } catch {
      return [];
    }
  });
  const [filter, setFilter] = useState<"all" | "user" | "assistant">("all");

  const inputRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Reset state when overlay opens
  useEffect(() => {
    if (searchOverlayOpen) {
      setQuery("");
      setResults([]);
      setSelectedIndex(0);
      setFilter("all");
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [searchOverlayOpen]);

  // Scroll selected item into view
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  // Debounced search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim()) {
      setResults([]);
      setIsSearching(false);
      return;
    }
    setIsSearching(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await dbSearchMessages(query.trim());
        setResults(res);
      } catch {
        setResults([]);
      } finally {
        setIsSearching(false);
        setSelectedIndex(0);
      }
    }, 200);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  const filteredResults = useMemo(() => {
    if (filter === "all") return results;
    return results.filter((r) => r.message.role === filter);
  }, [results, filter]);

  const saveRecentSearch = useCallback(
    (q: string) => {
      const trimmed = q.trim();
      if (!trimmed) return;
      const updated = [trimmed, ...recentSearches.filter((s) => s !== trimmed)].slice(0, 10);
      setRecentSearches(updated);
      localStorage.setItem("neur-recent-searches", JSON.stringify(updated));
    },
    [recentSearches]
  );

  const navigateToResult = useCallback(
    (result: SearchResult) => {
      saveRecentSearch(query);
      selectConversation(result.conversationId);
      setScrollToMessage(result.message.id);
      setView("chat");
      closeSearchOverlay();
    },
    [query, selectConversation, setScrollToMessage, setView, closeSearchOverlay, saveRecentSearch]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const total = filteredResults.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((i) => (i + 1) % Math.max(total, 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((i) => (i - 1 + Math.max(total, 1)) % Math.max(total, 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filteredResults[selectedIndex]) {
        navigateToResult(filteredResults[selectedIndex]);
      }
    } else if (e.key === "Escape") {
      closeSearchOverlay();
    }
  };

  const overlay = (
    <>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.1 }}
        onClick={closeSearchOverlay}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 300,
          background: "rgba(0,0,0,0.7)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
        }}
      />

      {/* Panel */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: -8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: -8 }}
        transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
        style={{
          position: "fixed",
          top: "10vh",
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 301,
          width: "min(680px, calc(100vw - 40px))",
          maxHeight: "75vh",
          background: "rgba(18,18,28,0.97)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: "var(--radius-2xl)",
          overflow: "hidden",
          boxShadow: "0 24px 64px rgba(0,0,0,0.8), 0 0 0 1px rgba(124,111,224,0.1)",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Search input */}
        <div
          style={{
            padding: "0 16px",
            height: 56,
            display: "flex",
            alignItems: "center",
            gap: 12,
            borderBottom: "1px solid var(--border)",
            flexShrink: 0,
          }}
        >
          <Search size={18} color="var(--accent)" style={{ flexShrink: 0 }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search all conversations\u2026"
            style={{
              flex: 1,
              background: "transparent",
              border: "none",
              outline: "none",
              fontSize: 15,
              color: "var(--text-primary)",
              fontFamily: "inherit",
            }}
          />
          <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
            <kbd>⌘</kbd>
            <kbd>⇧</kbd>
            <kbd>F</kbd>
          </div>
        </div>

        {/* Filter tabs */}
        {query.trim() && results.length > 0 && (
          <div
            style={{
              display: "flex",
              gap: 2,
              padding: "8px 16px 4px",
              flexShrink: 0,
            }}
          >
            {(["all", "user", "assistant"] as const).map((f) => (
              <button
                key={f}
                onClick={() => {
                  setFilter(f);
                  setSelectedIndex(0);
                }}
                style={{
                  padding: "4px 10px",
                  fontSize: 11,
                  fontWeight: 500,
                  borderRadius: 6,
                  border: "1px solid",
                  borderColor: filter === f ? "rgba(124,111,224,0.3)" : "transparent",
                  background: filter === f ? "rgba(124,111,224,0.12)" : "transparent",
                  color: filter === f ? "var(--accent)" : "var(--text-muted)",
                  cursor: "default",
                  textTransform: "capitalize",
                  transition: "all 80ms ease",
                }}
              >
                {f === "all" ? "All" : f === "user" ? "You" : "AI"}
              </button>
            ))}
          </div>
        )}

        {/* Results */}
        <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
          {/* Empty state: no query */}
          {!query.trim() && recentSearches.length > 0 && (
            <div style={{ padding: "12px 16px" }}>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "var(--text-muted)",
                  marginBottom: 8,
                }}
              >
                Recent Searches
              </div>
              {recentSearches.map((s, i) => (
                <div
                  key={i}
                  onClick={() => setQuery(s)}
                  style={{
                    height: 32,
                    padding: "0 8px",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    cursor: "default",
                    borderRadius: 6,
                    fontSize: 13,
                    color: "var(--text-secondary)",
                    transition: "background 60ms ease",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "rgba(255,255,255,0.04)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "transparent";
                  }}
                >
                  <Clock size={12} color="var(--text-muted)" />
                  {s}
                </div>
              ))}
            </div>
          )}

          {!query.trim() && recentSearches.length === 0 && (
            <div
              style={{
                padding: "40px 16px",
                textAlign: "center",
                color: "var(--text-muted)",
                fontSize: 13,
              }}
            >
              Search across all your conversations
            </div>
          )}

          {/* Searching indicator */}
          {query.trim() && isSearching && (
            <div
              style={{
                padding: "32px 16px",
                textAlign: "center",
                fontSize: 13,
                color: "var(--text-muted)",
              }}
            >
              Searching\u2026
            </div>
          )}

          {/* No results */}
          {query.trim() && !isSearching && filteredResults.length === 0 && results.length === 0 && (
            <div
              style={{
                padding: "32px 16px",
                textAlign: "center",
                fontSize: 13,
                color: "var(--text-muted)",
              }}
            >
              No messages found for &ldquo;{query}&rdquo;
            </div>
          )}

          {/* No results for current filter */}
          {query.trim() && !isSearching && filteredResults.length === 0 && results.length > 0 && (
            <div
              style={{
                padding: "32px 16px",
                textAlign: "center",
                fontSize: 13,
                color: "var(--text-muted)",
              }}
            >
              No {filter === "user" ? "your" : "AI"} messages match this search
            </div>
          )}

          {/* Results list */}
          {filteredResults.map((result, i) => {
            const isSelected = i === selectedIndex;
            const snippet = getSnippet(result.message.content, query);
            const hasCode = isCodeContent(result.message.content);
            return (
              <div
                key={`${result.message.id}-${i}`}
                ref={isSelected ? selectedRef : undefined}
                onClick={() => navigateToResult(result)}
                onMouseEnter={() => setSelectedIndex(i)}
                style={{
                  padding: "10px 16px",
                  cursor: "default",
                  background: isSelected ? "rgba(124,111,224,0.1)" : "transparent",
                  borderLeft: `2px solid ${isSelected ? "var(--accent)" : "transparent"}`,
                  transition: "background 60ms ease, border-color 60ms ease",
                }}
              >
                {/* Header row */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    marginBottom: 4,
                  }}
                >
                  {/* Role badge */}
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 3,
                      fontSize: 10,
                      fontWeight: 600,
                      padding: "1px 6px",
                      borderRadius: 4,
                      background:
                        result.message.role === "user"
                          ? "rgba(124,111,224,0.15)"
                          : "rgba(52,211,153,0.15)",
                      color:
                        result.message.role === "user"
                          ? "var(--accent)"
                          : "#34d399",
                    }}
                  >
                    {result.message.role === "user" ? (
                      <User size={9} />
                    ) : (
                      <MessageSquare size={9} />
                    )}
                    {result.message.role === "user" ? "You" : "AI"}
                  </span>

                  {hasCode && (
                    <Code size={11} color="var(--text-muted)" />
                  )}

                  {/* Conversation title */}
                  <span
                    style={{
                      flex: 1,
                      fontSize: 11,
                      color: "var(--text-muted)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {result.conversationTitle}
                  </span>

                  {/* Timestamp */}
                  <span
                    style={{
                      fontSize: 10,
                      color: "var(--text-muted)",
                      flexShrink: 0,
                      opacity: 0.7,
                    }}
                  >
                    {formatDistanceToNow(result.message.timestamp, {
                      addSuffix: true,
                    })}
                  </span>
                </div>

                {/* Snippet */}
                <div
                  style={{
                    fontSize: 12.5,
                    lineHeight: 1.5,
                    color: "var(--text-secondary)",
                    overflow: "hidden",
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                  }}
                >
                  {highlightMatch(snippet, query)}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div
          style={{
            height: 32,
            padding: "0 16px",
            background: "rgba(255,255,255,0.02)",
            borderTop: "1px solid var(--border)",
            display: "flex",
            alignItems: "center",
            gap: 16,
            flexShrink: 0,
          }}
        >
          <span
            style={{
              fontSize: 10,
              color: "var(--text-muted)",
              display: "flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            <kbd>↑↓</kbd> navigate
          </span>
          <span
            style={{
              fontSize: 10,
              color: "var(--text-muted)",
              display: "flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            <kbd>↵</kbd> open
          </span>
          <span
            style={{
              fontSize: 10,
              color: "var(--text-muted)",
              display: "flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            <kbd>esc</kbd> close
          </span>
          {query.trim() && !isSearching && (
            <span
              style={{
                fontSize: 10,
                color: "var(--text-muted)",
                marginLeft: "auto",
              }}
            >
              {filteredResults.length} result{filteredResults.length !== 1 ? "s" : ""}
            </span>
          )}
        </div>
      </motion.div>
    </>
  );

  return createPortal(
    <AnimatePresence>{searchOverlayOpen && overlay}</AnimatePresence>,
    document.body
  );
}
