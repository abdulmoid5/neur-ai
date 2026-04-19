import {
  useRef,
  useState,
  useCallback,
  useEffect,
  useLayoutEffect,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import TextareaAutosize from "react-textarea-autosize";
import { formatDistanceToNow } from "date-fns";
import { InfographicGenerator } from "../components/InfographicGenerator";
import { SourceCards } from "../components/SourceCards";
import {
  SquarePen,
  ArrowUp,
  Square,
  AlertCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Paperclip,
  FileText,
  Sparkles,
  Code,
  PenLine,
  Pencil,
  Search,
  Bug,
  FileDown,
  Globe,
  LayoutTemplate,
  Trash2,
  Check,
  X as XIcon,
} from "lucide-react";
import { useChatStore } from "../stores/chatStore";
import { useModelStore } from "../stores/modelStore";
import { useUIStore } from "../stores/uiStore";
import { useMarkdown } from "../hooks/useMarkdown";
import { ModelSelector } from "../components/ModelSelector";
import { PersonaSelector } from "../components/PersonaSelector";
import { MessageContent } from "../components/MessageContent";
import { AttachmentStrip } from "../components/AttachmentStrip";
import { LiveStreamingStats, CompletedMessageStats } from "../components/StreamingStats";
import { ExportButton } from "../components/ExportButton";
import { useAttachments } from "../hooks/useAttachments";
import { getModelDef } from "../lib/models";
import { getVisibleMessages, getMessageSiblings } from "../lib/branch-utils";
import type { Message } from "../types/chat";

const SUGGESTIONS = [
  { text: "Explain a concept", icon: Sparkles },
  { text: "Review my code", icon: Code },
  { text: "Help me write", icon: PenLine },
  { text: "Analyse something", icon: Search },
  { text: "Debug this error", icon: Bug },
  { text: "Summarise this", icon: FileDown },
];

function estimateTokens(messages: Message[]): number {
  return messages.reduce((total, msg) => {
    return total + Math.ceil(msg.content.length / 4);
  }, 0);
}

interface CircularProgressProps {
  used: number;
  total: number;
  size?: number;
}

function CircularProgress({ used, total, size = 32 }: CircularProgressProps) {
  const pct = Math.min(100, Math.round((used / total) * 100))
  const radius = (size - 5) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (pct / 100) * circumference

  const color = pct < 60
    ? '#7C6FE0'
    : pct < 80
    ? '#FBBF24'
    : '#F87171'

  const [showTooltip, setShowTooltip] = useState(false)

  return (
    <div
      style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
    >
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        {/* Track */}
        <circle
          cx={size / 2} cy={size / 2} r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="3"
        />
        {/* Progress */}
        <circle
          cx={size / 2} cy={size / 2} r={radius}
          fill="none"
          stroke={color}
          strokeWidth="3"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 300ms ease' }}
        />
      </svg>
      {/* Percentage text centred */}
      <div style={{
        position: 'absolute', inset: 0,
        display: 'flex', alignItems: 'center',
        justifyContent: 'center',
        fontSize: 8, fontWeight: 700,
        color: color,
        letterSpacing: '-0.3px',
        lineHeight: 1,
      }}>
        {pct}%
      </div>

      {/* Tooltip */}
      {showTooltip && (
        <div style={{
          position: 'absolute',
          bottom: 'calc(100% + 6px)',
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'var(--bg-tertiary)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-sm)',
          padding: '4px 8px',
          fontSize: 11,
          color: 'var(--text-secondary)',
          whiteSpace: 'nowrap',
          zIndex: 50,
          pointerEvents: 'none',
        }}>
          {used.toLocaleString()} / {total.toLocaleString()} tokens
        </div>
      )}
    </div>
  )
}

export function ChatPage() {
  const {
    activeConversation,
    isStreaming,
    newConversation,
    sendMessage,
    editMessage,
    switchBranch,
    deleteBranch,
    stopStreaming,
    scrollToMessageId,
    setScrollToMessage,
  } = useChatStore();
  const { selectedModelId } = useModelStore();
  const renderMarkdown = useMarkdown();

  const conv = activeConversation();
  const allMessages = conv?.messages ?? [];
  const messages = conv ? getVisibleMessages(conv) : [];

  const [inputValue, setInputValue] = useState("");
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [showPill, setShowPill] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");

  const { attachments, addFiles, remove, clear } = useAttachments();

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto scroll
  const lastMsg = messages[messages.length - 1];
  useLayoutEffect(() => {
    if (isAtBottom) {
      messagesEndRef.current?.scrollIntoView({
        behavior: messages.length <= 1 ? "instant" : "smooth",
      });
    }
  }, [messages.length, lastMsg?.content, isAtBottom]);

  // Scroll to a specific message (from search)
  useEffect(() => {
    if (!scrollToMessageId) return;
    const el = messagesContainerRef.current?.querySelector(
      `[data-message-id="${scrollToMessageId}"]`
    ) as HTMLElement | null;
    if (el) {
      requestAnimationFrame(() => {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.style.outline = "2px solid var(--accent)";
        el.style.outlineOffset = "4px";
        el.style.borderRadius = "12px";
        el.style.transition = "outline-color 2s ease";
        setTimeout(() => {
          el.style.outlineColor = "transparent";
          setTimeout(() => {
            el.style.outline = "";
            el.style.outlineOffset = "";
            el.style.borderRadius = "";
            el.style.transition = "";
          }, 2000);
        }, 1500);
      });
    }
    setScrollToMessage(null);
  }, [scrollToMessageId, setScrollToMessage]);

  // Keyboard shortcuts for branch navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!e.altKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      if (!conv || isStreaming) return;

      // Find the first message in the visible thread that has siblings
      const visible = getVisibleMessages(conv);
      for (const msg of visible) {
        const { siblings, currentIndex } = getMessageSiblings(allMessages, msg.id);
        if (siblings.length <= 1) continue;

        const newIndex = e.key === "ArrowLeft"
          ? Math.max(0, currentIndex - 1)
          : Math.min(siblings.length - 1, currentIndex + 1);
        if (newIndex !== currentIndex) {
          const parentKey = msg.parentId ?? "__root__";
          switchBranch(parentKey, siblings[newIndex].id);
          e.preventDefault();
          break;
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [conv, allMessages, isStreaming, switchBranch]);

  const handleScroll = useCallback(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const atBottom =
      el.scrollTop + el.clientHeight >= el.scrollHeight - 80;
    setIsAtBottom(atBottom);
    setShowPill(!atBottom && messages.length > 0);
  }, [messages.length]);

  const send = useCallback(() => {
    const content = inputValue.trim();
    if (!content && attachments.length === 0) return;
    if (isStreaming) return;

    // Intercept /template or /t slash command
    if (content === "/template" || content === "/t") {
      setInputValue("");
      useUIStore.getState().openTemplatePicker();
      return;
    }

    setInputValue("");
    clear();
    setIsAtBottom(true);
    setShowPill(false);
    sendMessage(content || "", selectedModelId, attachments);
  }, [inputValue, attachments, isStreaming, selectedModelId, sendMessage, clear]);

  const modelDef = getModelDef(selectedModelId);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        overflow: "hidden",
        background: "var(--bg-primary)",
      }}
    >
      {/* ── TOP BAR ── */}
      <div
        data-topbar=""
        style={{
          height: 52,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          padding: "0 16px",
          gap: 12,
          background: "rgba(18,18,28,0.8)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <ModelSelector />
        <PersonaSelector />
        <div style={{ flex: 1 }} />

        {isStreaming && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <div style={{ display: "flex", gap: 3 }}>
              <div className="thinking-dot" />
              <div className="thinking-dot" />
              <div className="thinking-dot" />
            </div>
            <span
              style={{ fontSize: 11, color: "var(--text-muted)" }}
            >
              Generating…
            </span>
          </div>
        )}
        {!isStreaming && messages.length > 0 && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid var(--border)',
            borderRadius: 20, padding: '3px 12px',
          }}>
            <CircularProgress
              used={estimateTokens(messages)}
              total={getModelDef(selectedModelId)?.contextWindow ?? 32768}
              size={28}
            />
            <div style={{
              width: 1, height: 12,
              background: 'var(--border)',
              flexShrink: 0
            }} />
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {messages.filter(m => !m.isError).length} msgs
            </span>
          </div>
        )}

        {/* Export button — only visible when a conversation has messages */}
        {conv && messages.length > 0 && (
          <ExportButton conversation={conv} />
        )}

        {/* New chat button */}
        <button
          onClick={() => newConversation()}
          style={{
            height: 32,
            padding: "0 12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            borderRadius: "var(--radius-md)",
            background: "linear-gradient(135deg, #7C6FE0, #9F6FE0)",
            border: "none",
            color: "white",
            cursor: "default",
            fontSize: 12,
            fontWeight: 600,
            transition: "opacity 100ms ease",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.opacity = "0.85";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.opacity = "1";
          }}
          title="New chat (⌘N)"
        >
          <SquarePen size={13} />
          <span>New</span>
        </button>
      </div>

      {/* ── MESSAGES AREA ── */}
      <div
        ref={messagesContainerRef}
        onScroll={handleScroll}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsDragging(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files.length > 0) {
            addFiles(e.dataTransfer.files);
          }
        }}
        style={{
          flex: 1,
          overflowY: "auto",
          position: "relative",
          padding: "0 0 8px 0",
        }}
      >
        {/* Drag overlay */}
        {isDragging && (
          <div
            style={{
              position: "absolute",
              inset: 8,
              zIndex: 10,
              background: "rgba(124,111,224,0.08)",
              border: "2px dashed var(--accent)",
              borderRadius: "var(--radius-lg)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              pointerEvents: "none",
            }}
          >
            <span
              style={{
                fontSize: 14,
                color: "var(--accent)",
                fontWeight: 500,
              }}
            >
              Drop files here
            </span>
          </div>
        )}
        {/* Empty state */}
        {messages.length === 0 && (
          <div
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              pointerEvents: "none",
              width: "100%",
              maxWidth: 420,
            }}
          >
            {/* Logo mark */}
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 14,
                background: "linear-gradient(135deg, #7C6FE0, #9F6FE0)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <span
                style={{
                  fontSize: 22,
                  fontWeight: 800,
                  color: "white",
                  fontFamily: "'Plus Jakarta Sans', sans-serif",
                }}
              >
                N
              </span>
            </div>
            <span
              style={{
                fontSize: 18,
                fontWeight: 300,
                color: "var(--text-primary)",
                letterSpacing: -0.3,
                marginTop: 16,
                userSelect: "none",
              }}
            >
              What can I help you with?
            </span>
            <span
              style={{
                fontSize: 13,
                color: "var(--text-muted)",
                marginTop: 8,
                userSelect: "none",
              }}
            >
              Powered by local AI — private & fast
            </span>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr",
                gap: 8,
                pointerEvents: "auto",
                width: "100%",
                maxWidth: 400,
                marginTop: 24,
              }}
            >
              {SUGGESTIONS.map((s) => {
                const SIcon = s.icon;
                return (
                  <button
                    key={s.text}
                    onClick={() => {
                      setInputValue(s.text);
                      setTimeout(
                        () => textareaRef.current?.focus(),
                        0
                      );
                    }}
                    style={{
                      background: "rgba(255,255,255,0.03)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius-md)",
                      padding: "10px 16px",
                      fontSize: 12,
                      fontWeight: 500,
                      color: "var(--text-secondary)",
                      cursor: "default",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      transition:
                        "border-color 100ms ease, color 100ms ease, background 100ms ease",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor =
                        "rgba(124,111,224,0.25)";
                      e.currentTarget.style.color = "var(--text-primary)";
                      e.currentTarget.style.background =
                        "rgba(124,111,224,0.08)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor =
                        "var(--border)";
                      e.currentTarget.style.color =
                        "var(--text-secondary)";
                      e.currentTarget.style.background =
                        "rgba(255,255,255,0.03)";
                    }}
                  >
                    <SIcon size={12} style={{ color: "var(--accent)", flexShrink: 0 }} />
                    <span>{s.text}</span>
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => useUIStore.getState().openTemplatePicker()}
              style={{
                marginTop: 12,
                background: "rgba(124,111,224,0.06)",
                border: "1px solid rgba(124,111,224,0.2)",
                borderRadius: "var(--radius-md)",
                padding: "8px 16px",
                fontSize: 12,
                fontWeight: 500,
                color: "var(--accent)",
                cursor: "default",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                transition: "all 100ms ease",
                width: "fit-content",
                alignSelf: "center",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "rgba(124,111,224,0.12)";
                e.currentTarget.style.borderColor = "rgba(124,111,224,0.35)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "rgba(124,111,224,0.06)";
                e.currentTarget.style.borderColor = "rgba(124,111,224,0.2)";
              }}
            >
              <LayoutTemplate size={13} />
              Start with a template
              <span style={{ fontSize: 10, color: "var(--text-muted)", marginLeft: 4 }}>⌘T</span>
            </button>
          </div>
        )}

        {/* Messages list */}
        <div
          style={{
            padding: "16px 24px",
            display: "flex",
            flexDirection: "column",
            gap: 0,
          }}
        >
          {messages.map((message) => {
            // Branch navigation helper for this message
            const siblingInfo = getMessageSiblings(allMessages, message.id);
            const hasSiblings = siblingInfo.siblings.length > 1;

            // ── USER ──
            if (message.role === "user") {
              const isEditing = editingMessageId === message.id;
              return (
                <div
                  key={message.id}
                  data-message-id={message.id}
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    marginBottom: 16,
                  }}
                >
                  <div
                    className="group"
                    style={{
                      position: "relative",
                      maxWidth: "70%",
                    }}
                  >
                    {/* Branch navigation */}
                    {hasSiblings && (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "flex-end",
                          gap: 4,
                          marginBottom: 4,
                        }}
                      >
                        <button
                          onClick={() => {
                            if (siblingInfo.currentIndex > 0) {
                              const prev = siblingInfo.siblings[siblingInfo.currentIndex - 1];
                              switchBranch(message.parentId ?? "__root__", prev.id);
                            }
                          }}
                          disabled={siblingInfo.currentIndex <= 0}
                          style={{
                            width: 20, height: 20, display: "flex", alignItems: "center", justifyContent: "center",
                            borderRadius: "var(--radius-sm)", background: "rgba(255,255,255,0.06)",
                            border: "1px solid var(--border)", color: siblingInfo.currentIndex > 0 ? "var(--text-secondary)" : "var(--text-muted)",
                            cursor: siblingInfo.currentIndex > 0 ? "pointer" : "default", fontSize: 10,
                            opacity: siblingInfo.currentIndex > 0 ? 1 : 0.4,
                          }}
                        >
                          <ChevronLeft size={11} />
                        </button>
                        <span style={{ fontSize: 10, color: "var(--text-muted)", fontFamily: "'Geist Mono', monospace", minWidth: 28, textAlign: "center" }}>
                          {siblingInfo.currentIndex + 1}/{siblingInfo.siblings.length}
                        </span>
                        <button
                          onClick={() => {
                            if (siblingInfo.currentIndex < siblingInfo.siblings.length - 1) {
                              const next = siblingInfo.siblings[siblingInfo.currentIndex + 1];
                              switchBranch(message.parentId ?? "__root__", next.id);
                            }
                          }}
                          disabled={siblingInfo.currentIndex >= siblingInfo.siblings.length - 1}
                          style={{
                            width: 20, height: 20, display: "flex", alignItems: "center", justifyContent: "center",
                            borderRadius: "var(--radius-sm)", background: "rgba(255,255,255,0.06)",
                            border: "1px solid var(--border)",
                            color: siblingInfo.currentIndex < siblingInfo.siblings.length - 1 ? "var(--text-secondary)" : "var(--text-muted)",
                            cursor: siblingInfo.currentIndex < siblingInfo.siblings.length - 1 ? "pointer" : "default", fontSize: 10,
                            opacity: siblingInfo.currentIndex < siblingInfo.siblings.length - 1 ? 1 : 0.4,
                          }}
                        >
                          <ChevronRight size={11} />
                        </button>
                        {siblingInfo.siblings.length > 1 && (
                          <button
                            onClick={() => {
                              if (confirm("Delete this branch?")) deleteBranch(message.id);
                            }}
                            style={{
                              width: 20, height: 20, display: "flex", alignItems: "center", justifyContent: "center",
                              borderRadius: "var(--radius-sm)", background: "transparent",
                              border: "none", color: "var(--text-muted)", cursor: "pointer",
                            }}
                            onMouseEnter={(e) => { e.currentTarget.style.color = "var(--danger)"; }}
                            onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text-muted)"; }}
                            title="Delete this branch"
                          >
                            <Trash2 size={10} />
                          </button>
                        )}
                      </div>
                    )}

                    {/* Edit button — visible on hover */}
                    {!isEditing && !isStreaming && (
                      <button
                        className="opacity-0 group-hover:opacity-100"
                        onClick={() => {
                          setEditingMessageId(message.id);
                          setEditContent(message.content);
                        }}
                        style={{
                          position: "absolute",
                          left: -32,
                          top: hasSiblings ? 28 : 4,
                          width: 24,
                          height: 24,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          borderRadius: "var(--radius-sm)",
                          background: "rgba(255,255,255,0.06)",
                          border: "1px solid var(--border)",
                          color: "var(--text-muted)",
                          cursor: "pointer",
                          transition: "opacity 100ms ease, color 100ms ease, background 100ms ease",
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.color = "var(--accent)";
                          e.currentTarget.style.background = "rgba(124,111,224,0.1)";
                          e.currentTarget.style.borderColor = "rgba(124,111,224,0.3)";
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.color = "var(--text-muted)";
                          e.currentTarget.style.background = "rgba(255,255,255,0.06)";
                          e.currentTarget.style.borderColor = "var(--border)";
                        }}
                        title="Edit message"
                      >
                        <Pencil size={11} />
                      </button>
                    )}

                    {isEditing ? (
                      /* Inline editor */
                      <div
                        style={{
                          background: "rgba(255,255,255,0.06)",
                          border: "1px solid rgba(124,111,224,0.3)",
                          borderRadius: "16px 16px 4px 16px",
                          padding: "8px 12px",
                          boxShadow: "0 0 0 3px rgba(124,111,224,0.08)",
                        }}
                      >
                        <TextareaAutosize
                          autoFocus
                          value={editContent}
                          onChange={(e) => setEditContent(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              const content = editContent.trim();
                              if (content && content !== message.content) {
                                editMessage(message.id, content, selectedModelId);
                              }
                              setEditingMessageId(null);
                            }
                            if (e.key === "Escape") {
                              setEditingMessageId(null);
                            }
                          }}
                          minRows={1}
                          maxRows={8}
                          style={{
                            width: "100%",
                            resize: "none",
                            background: "transparent",
                            border: "none",
                            outline: "none",
                            fontSize: 13,
                            lineHeight: 1.6,
                            color: "var(--text-primary)",
                            fontFamily: "inherit",
                          }}
                        />
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: 4, marginTop: 4 }}>
                          <button
                            onClick={() => setEditingMessageId(null)}
                            style={{
                              height: 26, padding: "0 10px", borderRadius: "var(--radius-sm)",
                              background: "rgba(255,255,255,0.06)", border: "1px solid var(--border)",
                              color: "var(--text-secondary)", fontSize: 11, cursor: "pointer",
                              display: "flex", alignItems: "center", gap: 4,
                            }}
                          >
                            <XIcon size={10} /> Cancel
                          </button>
                          <button
                            onClick={() => {
                              const content = editContent.trim();
                              if (content && content !== message.content) {
                                editMessage(message.id, content, selectedModelId);
                              }
                              setEditingMessageId(null);
                            }}
                            disabled={!editContent.trim() || editContent.trim() === message.content}
                            style={{
                              height: 26, padding: "0 10px", borderRadius: "var(--radius-sm)",
                              background: editContent.trim() && editContent.trim() !== message.content
                                ? "linear-gradient(135deg, #7C6FE0, #9F6FE0)" : "rgba(255,255,255,0.06)",
                              border: "none",
                              color: editContent.trim() && editContent.trim() !== message.content ? "white" : "var(--text-muted)",
                              fontSize: 11, cursor: "pointer",
                              display: "flex", alignItems: "center", gap: 4,
                            }}
                          >
                            <Check size={10} /> Submit
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* Normal message display */
                      <>
                        <div
                          className="selectable"
                          style={{
                            background: "linear-gradient(135deg, #7C6FE0, #9F6FE0)",
                            color: "white",
                            borderRadius: "16px 16px 4px 16px",
                            padding: "11px 16px",
                            fontSize: 13,
                            lineHeight: 1.6,
                            whiteSpace: "pre-wrap",
                            wordBreak: "break-word",
                            boxShadow: "0 4px 20px rgba(124,111,224,0.3)",
                          }}
                        >
                          {message.attachments && message.attachments.length > 0 && (
                            <div style={{ marginBottom: message.content ? 8 : 0 }}>
                              {message.attachments.filter((a) => a.type === "image").length > 0 && (
                                <div
                                  style={{
                                    display: "grid",
                                    gridTemplateColumns:
                                      message.attachments.filter((a) => a.type === "image").length > 1
                                        ? "1fr 1fr"
                                        : "1fr",
                                    gap: 4,
                                    marginBottom: 6,
                                  }}
                                >
                                  {message.attachments
                                    .filter((a) => a.type === "image")
                                    .map((a) => (
                                      <img
                                        key={a.id}
                                        src={`data:${a.mimeType};base64,${a.data}`}
                                        style={{
                                          width: "100%",
                                          maxHeight: 200,
                                          objectFit: "cover",
                                          borderRadius: "var(--radius-sm)",
                                        }}
                                      />
                                    ))}
                                </div>
                              )}
                              {message.attachments
                                .filter((a) => a.type === "file")
                                .map((a) => (
                                  <div
                                    key={a.id}
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 6,
                                      padding: "3px 8px",
                                      background: "rgba(255,255,255,0.15)",
                                      border: "1px solid rgba(255,255,255,0.2)",
                                      borderRadius: "var(--radius-sm)",
                                      fontSize: 11,
                                      color: "white",
                                      marginBottom: 4,
                                      marginRight: 4,
                                    }}
                                  >
                                    <FileText size={11} />
                                    {a.name}
                                  </div>
                                ))}
                            </div>
                          )}
                          {message.content}
                        </div>
                        <span
                          style={{
                            position: "absolute",
                            bottom: -16,
                            right: 0,
                            fontSize: 10,
                            color: "var(--text-muted)",
                            opacity: 0.5,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {formatDistanceToNow(message.timestamp, {
                            addSuffix: true,
                          })}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              );
            }

            // ── SYSTEM / ERROR ──
            if (message.role === "system") {
                return (
                <div
                  key={message.id}
                  style={{
                    marginBottom: 12,
                    background: "rgba(248,113,113,0.05)",
                    border: "1px solid rgba(248,113,113,0.12)",
                    borderRadius: "var(--radius-md)",
                    padding: "12px 16px",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 10,
                  }}
                >
                  <AlertCircle
                    size={16}
                    color="var(--danger)"
                    style={{ flexShrink: 0, marginTop: 1 }}
                  />
                  <div
                    style={{
                      flex: 1,
                      fontSize: 13,
                      color: "var(--text-secondary)",
                      lineHeight: 1.6,
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    {message.content}
                  </div>
                </div>
              );
            }

            // ── ASSISTANT ──
            const msgModelDef = getModelDef(
              message.model ?? selectedModelId
            );
            return (
              <div
                key={message.id}
                data-message-id={message.id}
                style={{ marginBottom: 20, paddingLeft: 2 }}
              >
                {/* Branch navigation for assistant messages */}
                {hasSiblings && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                      marginBottom: 6,
                      paddingLeft: 14,
                    }}
                  >
                    <button
                      onClick={() => {
                        if (siblingInfo.currentIndex > 0) {
                          const prev = siblingInfo.siblings[siblingInfo.currentIndex - 1];
                          switchBranch(message.parentId ?? "__root__", prev.id);
                        }
                      }}
                      disabled={siblingInfo.currentIndex <= 0}
                      style={{
                        width: 20, height: 20, display: "flex", alignItems: "center", justifyContent: "center",
                        borderRadius: "var(--radius-sm)", background: "rgba(255,255,255,0.06)",
                        border: "1px solid var(--border)",
                        color: siblingInfo.currentIndex > 0 ? "var(--text-secondary)" : "var(--text-muted)",
                        cursor: siblingInfo.currentIndex > 0 ? "pointer" : "default", fontSize: 10,
                        opacity: siblingInfo.currentIndex > 0 ? 1 : 0.4,
                      }}
                    >
                      <ChevronLeft size={11} />
                    </button>
                    <span style={{ fontSize: 10, color: "var(--text-muted)", fontFamily: "'Geist Mono', monospace", minWidth: 28, textAlign: "center" }}>
                      {siblingInfo.currentIndex + 1}/{siblingInfo.siblings.length}
                    </span>
                    <button
                      onClick={() => {
                        if (siblingInfo.currentIndex < siblingInfo.siblings.length - 1) {
                          const next = siblingInfo.siblings[siblingInfo.currentIndex + 1];
                          switchBranch(message.parentId ?? "__root__", next.id);
                        }
                      }}
                      disabled={siblingInfo.currentIndex >= siblingInfo.siblings.length - 1}
                      style={{
                        width: 20, height: 20, display: "flex", alignItems: "center", justifyContent: "center",
                        borderRadius: "var(--radius-sm)", background: "rgba(255,255,255,0.06)",
                        border: "1px solid var(--border)",
                        color: siblingInfo.currentIndex < siblingInfo.siblings.length - 1 ? "var(--text-secondary)" : "var(--text-muted)",
                        cursor: siblingInfo.currentIndex < siblingInfo.siblings.length - 1 ? "pointer" : "default", fontSize: 10,
                        opacity: siblingInfo.currentIndex < siblingInfo.siblings.length - 1 ? 1 : 0.4,
                      }}
                    >
                      <ChevronRight size={11} />
                    </button>
                  </div>
                )}

                {/* Header */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    marginBottom: 8,
                  }}
                >
                  <div
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      background: "linear-gradient(135deg, #7C6FE0, #9F6FE0)",
                      flexShrink: 0,
                    }}
                  />
                  <span
                    style={{
                      fontSize: 11,
                      color: "var(--text-muted)",
                      fontFamily: "inherit",
                    }}
                  >
                    {msgModelDef?.displayName ??
                      msgModelDef?.name ??
                      message.model ??
                      selectedModelId}
                  </span>
                </div>

                {/* Content */}
                {message.isSearching ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      height: 20,
                      paddingLeft: 14,
                      color: "var(--text-muted)",
                      fontSize: 12,
                    }}
                  >
                    <Globe size={13} style={{ color: "var(--accent)", flexShrink: 0 }} />
                    <span>Searching the web…</span>
                    <div style={{ display: "flex", gap: 3, marginLeft: 2 }}>
                      <div className="thinking-dot" />
                      <div className="thinking-dot" />
                      <div className="thinking-dot" />
                    </div>
                  </div>
                ) : message.isStreaming && message.content === "" ? (
                  <div
                    style={{
                      display: "flex",
                      gap: 4,
                      alignItems: "center",
                      height: 20,
                      paddingLeft: 14,
                    }}
                  >
                    <div className="thinking-dot" />
                    <div className="thinking-dot" />
                    <div className="thinking-dot" />
                  </div>
                ) : (
                  <>
                    <MessageContent
                      html={renderMarkdown(message.content)}
                      isStreaming={message.isStreaming}
                    />
                    {message.isStreaming && <LiveStreamingStats />}
                    {!message.isStreaming && message.stats && (
                      <CompletedMessageStats stats={message.stats} />
                    )}
                    {!message.isStreaming &&
                     message.role === 'assistant' &&
                     !message.isError &&
                     message.content.length > 150 && (
                      <InfographicGenerator content={message.content} />
                    )}
                    {message.sources && message.sources.length > 0 && (
                      <SourceCards sources={message.sources} />
                    )}
                  </>
                )}
              </div>
            );
          })}
          <div
            ref={messagesEndRef}
            style={{ height: 1 }}
          />
        </div>

        {/* Scroll pill */}
        <AnimatePresence>
          {showPill && (
            <motion.button
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.12 }}
              onClick={() => {
                setIsAtBottom(true);
                setShowPill(false);
                messagesEndRef.current?.scrollIntoView({
                  behavior: "smooth",
                });
              }}
              style={{
                position: "sticky",
                bottom: 12,
                left: "50%",
                transform: "translateX(-50%)",
                display: "flex",
                alignItems: "center",
                gap: 6,
                background: "linear-gradient(135deg, #7C6FE0, #9F6FE0)",
                color: "white",
                border: "none",
                borderRadius: 20,
                padding: "5px 14px",
                fontSize: 12,
                cursor: "default",
                boxShadow:
                  "0 4px 12px rgba(124,111,224,0.35)",
                zIndex: 10,
                whiteSpace: "nowrap",
                width: "fit-content",
                marginLeft: "auto",
                marginRight: "auto",
              }}
            >
              <ChevronDown size={12} />
              New message
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* ── INPUT AREA ── */}
      <div
        data-input-area=""
        style={{
          flexShrink: 0,
          padding: "12px 16px",
          background: "rgba(13,13,20,0.8)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          borderTop: "1px solid var(--border)",
        }}
      >
        <div
          data-input-box=""
          style={{
            background: "rgba(255,255,255,0.04)",
            border: `1px solid ${inputFocused ? "rgba(124,111,224,0.4)" : "var(--border)"}`,
            borderRadius: "var(--radius-xl)",
            boxShadow: inputFocused
              ? "0 0 0 3px rgba(124,111,224,0.08), 0 0 20px rgba(124,111,224,0.1)"
              : "none",
            transition:
              "border-color 120ms ease, box-shadow 120ms ease",
          }}
        >
          <AttachmentStrip attachments={attachments} onRemove={remove} />
          <TextareaAutosize
            ref={textareaRef}
            className="selectable"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            onPaste={(e) => {
              const items = e.clipboardData?.items;
              if (!items) return;
              const files: File[] = [];
              for (const item of Array.from(items)) {
                if (item.kind === "file") {
                  const file = item.getAsFile();
                  if (file) files.push(file);
                }
              }
              if (files.length > 0) addFiles(files);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
              if (e.key === "Escape" && isStreaming) {
                stopStreaming();
              }
            }}
            minRows={1}
            maxRows={8}
            placeholder="Message Neur…"
            style={{
              width: "100%",
              resize: "none",
              background: "transparent",
              border: "none",
              outline: "none",
              padding: "12px 16px 4px",
              fontSize: 13,
              fontFamily: "inherit",
              lineHeight: 1.6,
              color: "var(--text-primary)",
              display: "block",
            }}
          />

          {/* Input bottom row */}
          <div
            style={{
              padding: "4px 14px 10px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <button
                onClick={() => fileInputRef.current?.click()}
                style={{
                  width: 28,
                  height: 28,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: "var(--radius-sm)",
                  background: "transparent",
                  border: "none",
                  color: "var(--text-muted)",
                  cursor: "default",
                  transition: "background 60ms ease, color 60ms ease",
                  flexShrink: 0,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "rgba(124,111,224,0.08)";
                  e.currentTarget.style.color = "var(--accent)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "transparent";
                  e.currentTarget.style.color = "var(--text-muted)";
                }}
                title="Attach files"
              >
                <Paperclip size={14} />
              </button>
              <div
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background: "linear-gradient(135deg, #7C6FE0, #9F6FE0)",
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  fontSize: 11,
                  color: "var(--text-muted)",
                }}
              >
                {modelDef?.displayName ?? modelDef?.name ?? selectedModelId}
              </span>
            </div>

            {isStreaming ? (
              <button
                onClick={stopStreaming}
                style={{
                  height: 32,
                  padding: "0 14px",
                  borderRadius: 10,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 5,
                  background: "rgba(248,113,113,0.1)",
                  border: "1px solid rgba(248,113,113,0.25)",
                  color: "var(--danger)",
                  fontSize: 12,
                  cursor: "default",
                  transition: "background 60ms ease",
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.background =
                    "rgba(248,113,113,0.15)")
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.background =
                    "rgba(248,113,113,0.1)")
                }
              >
                <Square size={10} />
                Stop
              </button>
            ) : (
              <button
                onClick={send}
                disabled={!inputValue.trim() && attachments.length === 0}
                style={{
                  width: 32,
                  height: 32,
                  padding: 0,
                  borderRadius: "var(--radius-md)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background:
                    inputValue.trim() || attachments.length > 0
                      ? "linear-gradient(135deg, #7C6FE0, #9F6FE0)"
                      : "rgba(255,255,255,0.06)",
                  border: inputValue.trim() || attachments.length > 0
                    ? "none"
                    : "1px solid var(--border)",
                  color: inputValue.trim() || attachments.length > 0 ? "white" : "var(--text-muted)",
                  cursor: "default",
                  transition: "all 100ms ease",
                  boxShadow: inputValue.trim() || attachments.length > 0
                    ? "0 4px 12px rgba(124,111,224,0.35)"
                    : "none",
                  flexShrink: 0,
                }}
                onMouseEnter={(e) => {
                  if (inputValue.trim() || attachments.length > 0)
                    e.currentTarget.style.opacity = "0.85";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.opacity = "1";
                }}
              >
                <ArrowUp size={14} />
              </button>
            )}
          </div>
        </div>

        <p
          style={{
            marginTop: 8,
            textAlign: "center",
            fontSize: 11,
            color: "var(--text-muted)",
            userSelect: "none",
          }}
        >
          Neur runs fully locally — nothing leaves your Mac.
        </p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.txt,.md,.ts,.tsx,.js,.jsx,.json,.csv,.py,.rs,.go,.html,.css,.yaml,.yml,.env,.sh,.doc,.docx,.xls,.xlsx,.rtf,.xml,.log,.sql,.toml,.ini,.cfg"
        style={{ display: "none" }}
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
