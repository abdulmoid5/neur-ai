import { useState, useEffect } from "react";
import {
  SquarePen,
  MessageSquare,
  Cpu,
  Settings2,
  UserCircle2,
  FileText,
  X,
  GitBranch,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { Conversation } from "../../types/chat";
import type { AppView } from "../../types/app";
import { hasBranches } from "../../lib/branch-utils";

type OllamaStatus = "checking" | "starting" | "connected" | "offline";

function useOllamaStatus(): OllamaStatus {
  const [status, setStatus] = useState<OllamaStatus>("checking");

  useEffect(() => {
    const intervals: ReturnType<typeof setInterval>[] = [];

    const checkConnection = async (): Promise<boolean> => {
      try {
        await fetch("http://localhost:11434/api/tags", {
          signal: AbortSignal.timeout(2000),
        });
        return true;
      } catch {
        return false;
      }
    };

    let fastPollCount = 0;
    const fastPoll = setInterval(async () => {
      const ok = await checkConnection();
      if (ok) {
        setStatus("connected");
        clearInterval(fastPoll);
        // Switch to slow poll
        const slowPoll = setInterval(async () => {
          const ok = await checkConnection();
          setStatus(ok ? "connected" : "offline");
        }, 30000);
        intervals.push(slowPoll);
      } else {
        fastPollCount++;
        setStatus(fastPollCount < 5 ? "starting" : "offline");
        if (fastPollCount > 30) clearInterval(fastPoll);
      }
    }, 2000);
    intervals.push(fastPoll);

    return () => {
      intervals.forEach(clearInterval);
    };
  }, []);

  return status;
}

interface SidebarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onNewChat: () => void;
}

interface NavItemProps {
  icon: React.ElementType;
  label: string;
  shortcut?: string;
  active?: boolean;
  onClick: () => void;
}

function NavItem({ icon: Icon, label, shortcut, active, onClick }: NavItemProps) {
  return (
    <button
      onClick={onClick}
      className="sidebar-nav"
      style={{
        height: 36,
        padding: "0 10px",
        margin: "2px 8px",
        borderRadius: "var(--radius-md)",
        display: "flex",
        alignItems: "center",
        gap: 10,
        cursor: "default",
        border: active ? "1px solid rgba(124,111,224,0.2)" : "1px solid transparent",
        width: "calc(100% - 16px)",
        background: active
          ? "linear-gradient(135deg, rgba(124,111,224,0.18) 0%, rgba(159,111,224,0.08) 100%)"
          : "transparent",
        transition: "all 100ms ease",
      }}
      onMouseEnter={(e) => {
        if (!active) {
          e.currentTarget.style.background = "rgba(255,255,255,0.04)";
          const icon = e.currentTarget.querySelector("[data-nav-icon]") as HTMLElement;
          const text = e.currentTarget.querySelector("[data-nav-label]") as HTMLElement;
          if (icon) icon.style.color = "var(--text-primary)";
          if (text) text.style.color = "var(--text-primary)";
        }
      }}
      onMouseLeave={(e) => {
        if (!active) {
          e.currentTarget.style.background = "transparent";
          const icon = e.currentTarget.querySelector("[data-nav-icon]") as HTMLElement;
          const text = e.currentTarget.querySelector("[data-nav-label]") as HTMLElement;
          if (icon) icon.style.color = "var(--text-muted)";
          if (text) text.style.color = "var(--text-secondary)";
        }
      }}
    >
      <Icon
        data-nav-icon
        size={16}
        style={{
          color: active ? "var(--accent)" : "var(--text-muted)",
          flexShrink: 0,
          transition: "color 100ms ease",
        }}
      />
      <span
        data-nav-label
        style={{
          fontSize: 13,
          fontWeight: active ? 600 : 500,
          fontFamily: "'Plus Jakarta Sans', sans-serif",
          flex: 1,
          textAlign: "left",
          color: active ? "var(--accent)" : "var(--text-secondary)",
          transition: "color 100ms ease",
        }}
      >
        {label}
      </span>
      {shortcut && (
        <span
          style={{
            fontSize: 9,
            fontFamily: "'Geist Mono', monospace",
            color: "var(--text-muted)",
            marginLeft: "auto",
            opacity: 0.5,
          }}
        >
          {shortcut}
        </span>
      )}
    </button>
  );
}

interface ConversationItemProps {
  conversation: Conversation;
  active: boolean;
  onSelect: () => void;
  onDelete: () => void;
}

function ConversationItem({
  conversation,
  active,
  onSelect,
  onDelete,
}: ConversationItemProps) {
  return (
    <button
      onClick={onSelect}
      className="group"
      style={{
        minHeight: 44,
        padding: "8px 12px",
        margin: "1px 8px",
        borderRadius: "var(--radius-md)",
        display: "flex",
        alignItems: "flex-start",
        gap: 8,
        cursor: "default",
        border: "1px solid transparent",
        width: "calc(100% - 16px)",
        background: active ? "rgba(124,111,224,0.08)" : "transparent",
        boxShadow: active ? "inset 3px 0 0 var(--accent)" : "none",
        transition: "background 100ms ease, box-shadow 100ms ease",
      }}
      onMouseEnter={(e) => {
        if (!active) e.currentTarget.style.background = "rgba(255,255,255,0.04)";
      }}
      onMouseLeave={(e) => {
        if (!active) e.currentTarget.style.background = "transparent";
      }}
    >
      <MessageSquare
        size={13}
        style={{
          color: "var(--text-muted)",
          flexShrink: 0,
          marginTop: 2,
        }}
      />
      <div
        style={{
          flex: 1,
          textAlign: "left",
          overflow: "hidden",
          minWidth: 0,
        }}
      >
        <div
          style={{
            fontSize: 12.5,
            fontWeight: 500,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            color: active ? "var(--text-primary)" : "var(--text-secondary)",
            display: "flex",
            alignItems: "center",
            gap: 4,
          }}
        >
          <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{conversation.title}</span>
          {hasBranches(conversation) && (
            <GitBranch
              size={10}
              style={{ color: "var(--accent)", flexShrink: 0, opacity: 0.7 }}
            />
          )}
        </div>
        <div
          style={{
            fontSize: 10,
            color: "var(--text-muted)",
            marginTop: 2,
          }}
        >
          {formatDistanceToNow(conversation.updatedAt, { addSuffix: true })}
        </div>
      </div>
      <span
        className="opacity-0 group-hover:opacity-100"
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        onMouseEnter={(e) => {
          (e.currentTarget.firstChild as HTMLElement).style.color = "var(--danger)";
        }}
        onMouseLeave={(e) => {
          (e.currentTarget.firstChild as HTMLElement).style.color = "var(--text-muted)";
        }}
        style={{
          display: "flex",
          alignItems: "center",
          marginLeft: "auto",
          padding: 2,
          cursor: "pointer",
          transition: "opacity 60ms ease",
          marginTop: 2,
        }}
      >
        <X size={12} style={{ color: "var(--text-muted)", transition: "color 60ms ease" }} />
      </span>
    </button>
  );
}

export function Sidebar({
  currentView,
  onNavigate,
  conversations,
  activeConversationId,
  onSelectConversation,
  onDeleteConversation,
  onNewChat,
}: SidebarProps) {
  const ollamaStatus = useOllamaStatus();

  return (
    <div
      data-sidebar=""
      style={{
        width: "var(--sidebar-width)",
        height: "100%",
        background: "rgba(18,18,28,0.95)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        borderRight: "1px solid var(--border)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        flexShrink: 0,
      }}
    >
      {/* Workspace header */}
      <div
        className="workspace-header"
        style={{
          height: 56,
          padding: "0 16px",
          display: "flex",
          alignItems: "center",
          gap: 10,
          borderBottom: "1px solid var(--border-subtle)",
          flexShrink: 0,
        }}
      >
        {/* Logo mark */}
        <svg width="28" height="28" viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
          <rect width="28" height="28" rx="7" fill="#0A0A0B"/>
          <rect width="28" height="28" rx="7" fill="none" stroke="rgba(124,111,224,0.3)" strokeWidth="1"/>
          {/* Connection lines */}
          <line x1="8" y1="8" x2="14" y2="14" stroke="#7C6FE0" strokeWidth="1" opacity="0.5"/>
          <line x1="20" y1="8" x2="14" y2="14" stroke="#7C6FE0" strokeWidth="1" opacity="0.5"/>
          <line x1="8" y1="20" x2="14" y2="14" stroke="#7C6FE0" strokeWidth="1" opacity="0.5"/>
          <line x1="20" y1="20" x2="14" y2="14" stroke="#7C6FE0" strokeWidth="1" opacity="0.5"/>
          {/* Corner nodes */}
          <circle cx="8" cy="8" r="2.5" fill="#0A0A0B" stroke="#7C6FE0" strokeWidth="1.2"/>
          <circle cx="20" cy="8" r="2.5" fill="#0A0A0B" stroke="#7C6FE0" strokeWidth="1.2"/>
          <circle cx="8" cy="20" r="2.5" fill="#0A0A0B" stroke="#7C6FE0" strokeWidth="1.2"/>
          <circle cx="20" cy="20" r="2.5" fill="#0A0A0B" stroke="#7C6FE0" strokeWidth="1.2"/>
          {/* Centre node */}
          <circle cx="14" cy="14" r="3.5" fill="#7C6FE0"/>
          {/* N letterform */}
          <path d="M10 18 L10 10 L18 18 L18 10" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        <span
          style={{
            fontSize: 15,
            fontWeight: 700,
            letterSpacing: -0.5,
            color: "var(--text-primary)",
            fontFamily: "'Plus Jakarta Sans', sans-serif",
          }}
        >
          Neur
        </span>
        <span
          style={{
            fontSize: 9,
            color: "var(--accent)",
            background: "rgba(124,111,224,0.12)",
            border: "1px solid rgba(124,111,224,0.2)",
            borderRadius: 4,
            padding: "1px 5px",
            lineHeight: "16px",
          }}
        >
          v0.1
        </span>
      </div>

      {/* Primary nav */}
      <div style={{ padding: "4px 0", flexShrink: 0 }}>
        <NavItem icon={SquarePen} label="New Chat" shortcut="⌘N" onClick={onNewChat} />
        <NavItem
          icon={MessageSquare}
          label="Chats"
          active={currentView === "chat"}
          onClick={() => onNavigate("chat")}
        />
        <NavItem
          icon={UserCircle2}
          label="Personas"
          active={currentView === "personas"}
          onClick={() => onNavigate("personas")}
        />
        <NavItem
          icon={FileText}
          label="Templates"
          active={currentView === "templates"}
          onClick={() => onNavigate("templates")}
        />
        <NavItem
          icon={Cpu}
          label="Models"
          active={currentView === "models"}
          onClick={() => onNavigate("models")}
        />
        <NavItem
          icon={Settings2}
          label="Settings"
          shortcut="⌘,"
          active={currentView === "settings"}
          onClick={() => onNavigate("settings")}
        />
      </div>

      {/* Divider */}
      <div
        style={{
          height: 1,
          backgroundColor: "var(--border-subtle)",
          margin: "8px 16px",
        }}
      />

      {/* Recents */}
      <div style={{ flex: 1, overflow: "hidden", display: "flex", flexDirection: "column" }}>
        <div style={{ padding: "4px 16px 8px", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span
            style={{
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: "0.1em",
              color: "var(--text-muted)",
              textTransform: "uppercase",
            }}
          >
            Recents
          </span>
          {conversations.length > 0 && (
            <span style={{ fontSize: 9, color: "var(--text-muted)" }}>
              {conversations.length}
            </span>
          )}
        </div>

        <div style={{ flex: 1, overflowY: "auto" }}>
          {conversations.length === 0 ? (
            <div
              style={{
                padding: "8px 16px",
                fontSize: 12,
                color: "var(--text-muted)",
                fontStyle: "italic",
              }}
            >
              No conversations yet
            </div>
          ) : (
            conversations.map((conv) => (
              <ConversationItem
                key={conv.id}
                conversation={conv}
                active={conv.id === activeConversationId}
                onSelect={() => onSelectConversation(conv.id)}
                onDelete={() => onDeleteConversation(conv.id)}
              />
            ))
          )}
        </div>
      </div>

      {/* Bottom user section */}
      <div
        style={{
          height: 56,
          padding: "0 16px",
          display: "flex",
          alignItems: "center",
          gap: 10,
          borderTop: "1px solid var(--border-subtle)",
          flexShrink: 0,
        }}
      >
        <div
          style={{
            width: 30,
            height: 30,
            borderRadius: "50%",
            background: "linear-gradient(135deg, #7C6FE0, #9F6FE0)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: 13, color: "white", fontWeight: 600 }}>A</span>
        </div>
        <span style={{
          fontSize: 12,
          color: "var(--text-primary)",
          fontWeight: 500,
          flex: 1,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}>
          Abdul Moied
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div
            style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              backgroundColor:
                ollamaStatus === "connected"
                  ? "var(--success)"
                  : ollamaStatus === "starting"
                    ? "var(--warning)"
                    : ollamaStatus === "offline"
                      ? "var(--danger)"
                      : "var(--text-muted)",
              flexShrink: 0,
            }}
          />
          <span style={{ fontSize: 10, color: "var(--text-muted)" }}>
            ⌘K
          </span>
        </div>
      </div>
    </div>
  );
}
