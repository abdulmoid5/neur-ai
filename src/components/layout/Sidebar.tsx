import { useState, useEffect, useRef } from "react";
import {
  SquarePen,
  MessageSquare,
  Cpu,
  Settings2,
  UserCircle2,
  FileText,
  X,
  ChevronRight,
  FolderIcon,
  FolderOpen,
  Plus,
  Pencil,
  Trash2,
  FolderInput,
  Check,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { Conversation, Folder } from "../../types/chat";
import type { AppView } from "../../types/app";
import { useFolderStore } from "../../stores/folderStore";
import { useChatStore } from "../../stores/chatStore";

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

// ── Folder item ────────────────────────────────────────────────

interface FolderItemProps {
  folder: Folder;
  children: Folder[];
  conversationCount: number;
  childCounts: Map<string, number>;
  active: boolean;
  onSelect: () => void;
  allConversations: Conversation[];
}

function FolderItem({
  folder,
  children,
  conversationCount,
  childCounts,
  active,
  onSelect,
  allConversations,
}: FolderItemProps) {
  const [expanded, setExpanded] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(folder.name);
  const renameRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const { renameFolder, deleteFolder, selectFolder } = useFolderStore();
  const selectedFolderId = useFolderStore((s) => s.selectedFolderId);

  const hasChildren = children.length > 0;

  useEffect(() => {
    if (renaming && renameRef.current) {
      renameRef.current.focus();
      renameRef.current.select();
    }
  }, [renaming]);

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen]);

  const handleRenameSubmit = async () => {
    const trimmed = renameValue.trim();
    if (trimmed && trimmed !== folder.name) {
      await renameFolder(folder.id, trimmed);
    }
    setRenaming(false);
  };

  return (
    <div>
      <div
        style={{ position: "relative" }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => { setHovered(false); if (!renaming) setMenuOpen(false); }}
      >
        <button
          onClick={() => {
            if (renaming) return;
            onSelect();
          }}
          style={{
            height: 32,
            padding: "0 10px",
            paddingLeft: folder.parentId ? 28 : 10,
            margin: "1px 8px",
            borderRadius: "var(--radius-md)",
            display: "flex",
            alignItems: "center",
            gap: 6,
            cursor: "default",
            border: active ? "1px solid rgba(124,111,224,0.2)" : "1px solid transparent",
            width: "calc(100% - 16px)",
            background: active
              ? "linear-gradient(135deg, rgba(124,111,224,0.18) 0%, rgba(159,111,224,0.08) 100%)"
              : hovered
                ? "rgba(255,255,255,0.04)"
                : "transparent",
            transition: "all 100ms ease",
          }}
        >
          {hasChildren && (
            <span
              onClick={(e) => { e.stopPropagation(); setExpanded(!expanded); }}
              style={{
                display: "flex",
                alignItems: "center",
                cursor: "pointer",
                transition: "transform 100ms ease",
                transform: expanded ? "rotate(90deg)" : "rotate(0deg)",
              }}
            >
              <ChevronRight size={12} style={{ color: "var(--text-muted)" }} />
            </span>
          )}
          {!hasChildren && !folder.parentId && <span style={{ width: 12 }} />}
          {active || (selectedFolderId === folder.id) ? (
            <FolderOpen size={14} style={{ color: "var(--accent)", flexShrink: 0 }} />
          ) : (
            <FolderIcon size={14} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
          )}
          {renaming ? (
            <input
              ref={renameRef}
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onBlur={handleRenameSubmit}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleRenameSubmit();
                if (e.key === "Escape") { setRenameValue(folder.name); setRenaming(false); }
              }}
              style={{
                flex: 1,
                fontSize: 12,
                fontWeight: 500,
                fontFamily: "'Plus Jakarta Sans', sans-serif",
                color: "var(--text-primary)",
                background: "rgba(255,255,255,0.06)",
                border: "1px solid var(--accent)",
                borderRadius: 4,
                padding: "1px 4px",
                outline: "none",
                minWidth: 0,
              }}
            />
          ) : (
            <span
              style={{
                fontSize: 12,
                fontWeight: active ? 600 : 500,
                fontFamily: "'Plus Jakarta Sans', sans-serif",
                flex: 1,
                textAlign: "left",
                color: active ? "var(--accent)" : "var(--text-secondary)",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                transition: "color 100ms ease",
              }}
            >
              {folder.name}
            </span>
          )}
          {!renaming && (
            <span
              style={{
                fontSize: 9,
                color: "var(--text-muted)",
                marginLeft: "auto",
                flexShrink: 0,
              }}
            >
              {conversationCount}
            </span>
          )}
        </button>

        {/* Hover actions */}
        {hovered && !renaming && (
          <div
            style={{
              position: "absolute",
              right: 14,
              top: "50%",
              transform: "translateY(-50%)",
              display: "flex",
              alignItems: "center",
              gap: 2,
            }}
          >
            <span
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(!menuOpen);
              }}
              style={{
                display: "flex",
                alignItems: "center",
                padding: 2,
                cursor: "pointer",
                borderRadius: 3,
                background: "rgba(255,255,255,0.06)",
              }}
            >
              <Pencil size={10} style={{ color: "var(--text-muted)" }} />
            </span>
          </div>
        )}

        {/* Context menu */}
        {menuOpen && (
          <div
            ref={menuRef}
            style={{
              position: "absolute",
              right: 14,
              top: "100%",
              zIndex: 100,
              background: "var(--bg-primary)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              padding: 4,
              minWidth: 120,
              boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
            }}
          >
            <button
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(false);
                setRenaming(true);
                setRenameValue(folder.name);
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.06)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                width: "100%",
                padding: "6px 8px",
                fontSize: 12,
                color: "var(--text-secondary)",
                background: "transparent",
                border: "none",
                borderRadius: 4,
                cursor: "pointer",
              }}
            >
              <Pencil size={12} /> Rename
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(false);
                deleteFolder(folder.id);
                // Move conversations in this folder to unfiled
                allConversations
                  .filter((c) => c.folderId === folder.id)
                  .forEach((c) => useChatStore.getState().moveToFolder(c.id, null));
                if (selectedFolderId === folder.id) selectFolder(null);
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.06)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                width: "100%",
                padding: "6px 8px",
                fontSize: 12,
                color: "var(--danger)",
                background: "transparent",
                border: "none",
                borderRadius: 4,
                cursor: "pointer",
              }}
            >
              <Trash2 size={12} /> Delete
            </button>
          </div>
        )}
      </div>

      {/* Child folders */}
      {expanded && children.map((child) => (
        <FolderItem
          key={child.id}
          folder={child}
          children={[]}
          conversationCount={childCounts.get(child.id) ?? 0}
          childCounts={childCounts}
          active={selectedFolderId === child.id}
          onSelect={() => selectFolder(selectedFolderId === child.id ? null : child.id)}
          allConversations={allConversations}
        />
      ))}
    </div>
  );
}

// ── Move-to-folder popover ─────────────────────────────────────

interface MoveToFolderPopoverProps {
  convId: string;
  currentFolderId?: string;
  onClose: () => void;
}

function MoveToFolderPopover({ convId, currentFolderId, onClose }: MoveToFolderPopoverProps) {
  const folders = useFolderStore((s) => s.folders);
  const { moveToFolder } = useChatStore();
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  const handleSelect = (folderId: string | null) => {
    moveToFolder(convId, folderId);
    onClose();
  };

  return (
    <div
      ref={popoverRef}
      style={{
        position: "absolute",
        right: 0,
        top: "100%",
        zIndex: 100,
        background: "var(--bg-primary)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-md)",
        padding: 4,
        minWidth: 150,
        maxHeight: 200,
        overflowY: "auto",
        boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
      }}
    >
      <button
        onClick={() => handleSelect(null)}
        onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.06)"; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          width: "100%",
          padding: "6px 8px",
          fontSize: 12,
          color: !currentFolderId ? "var(--accent)" : "var(--text-secondary)",
          fontWeight: !currentFolderId ? 600 : 400,
          background: "transparent",
          border: "none",
          borderRadius: 4,
          cursor: "pointer",
        }}
      >
        <MessageSquare size={12} />
        No folder
        {!currentFolderId && <Check size={10} style={{ marginLeft: "auto", color: "var(--accent)" }} />}
      </button>
      {folders.map((f) => (
        <button
          key={f.id}
          onClick={() => handleSelect(f.id)}
          onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.06)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            width: "100%",
            padding: "6px 8px",
            paddingLeft: f.parentId ? 20 : 8,
            fontSize: 12,
            color: currentFolderId === f.id ? "var(--accent)" : "var(--text-secondary)",
            fontWeight: currentFolderId === f.id ? 600 : 400,
            background: "transparent",
            border: "none",
            borderRadius: 4,
            cursor: "pointer",
          }}
        >
          <FolderIcon size={12} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, textAlign: "left" }}>
            {f.name}
          </span>
          {currentFolderId === f.id && <Check size={10} style={{ marginLeft: "auto", color: "var(--accent)" }} />}
        </button>
      ))}
    </div>
  );
}

// ── Conversation item ──────────────────────────────────────────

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
  const [movePopoverOpen, setMovePopoverOpen] = useState(false);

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
        position: "relative",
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
          }}
        >
          {conversation.title}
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
      <div
        className="opacity-0 group-hover:opacity-100"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 2,
          marginLeft: "auto",
          marginTop: 2,
          transition: "opacity 60ms ease",
        }}
      >
        <span
          onClick={(e) => {
            e.stopPropagation();
            setMovePopoverOpen(!movePopoverOpen);
          }}
          onMouseEnter={(e) => {
            (e.currentTarget.firstChild as HTMLElement).style.color = "var(--accent)";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget.firstChild as HTMLElement).style.color = "var(--text-muted)";
          }}
          style={{
            display: "flex",
            alignItems: "center",
            padding: 2,
            cursor: "pointer",
          }}
        >
          <FolderInput size={12} style={{ color: "var(--text-muted)", transition: "color 60ms ease" }} />
        </span>
        <span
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
            padding: 2,
            cursor: "pointer",
          }}
        >
          <X size={12} style={{ color: "var(--text-muted)", transition: "color 60ms ease" }} />
        </span>
      </div>
      {movePopoverOpen && (
        <MoveToFolderPopover
          convId={conversation.id}
          currentFolderId={conversation.folderId}
          onClose={() => setMovePopoverOpen(false)}
        />
      )}
    </button>
  );
}

// ── Sidebar ────────────────────────────────────────────────────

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
  const { folders, selectedFolderId, selectFolder, createFolder } = useFolderStore();
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const newFolderRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (creatingFolder && newFolderRef.current) {
      newFolderRef.current.focus();
    }
  }, [creatingFolder]);

  // Build folder tree (max 2 levels)
  const rootFolders = folders.filter((f) => !f.parentId);
  const childFoldersMap = new Map<string, Folder[]>();
  for (const f of folders) {
    if (f.parentId) {
      const children = childFoldersMap.get(f.parentId) ?? [];
      children.push(f);
      childFoldersMap.set(f.parentId, children);
    }
  }

  // Count conversations per folder (including child folders)
  const folderConvCounts = new Map<string, number>();
  for (const f of folders) {
    folderConvCounts.set(
      f.id,
      conversations.filter((c) => c.folderId === f.id).length
    );
  }

  // Filter conversations based on selected folder
  const filteredConversations = selectedFolderId
    ? conversations.filter((c) => {
        if (c.folderId === selectedFolderId) return true;
        // Also include conversations in child folders
        const children = childFoldersMap.get(selectedFolderId) ?? [];
        return children.some((child) => c.folderId === child.id);
      })
    : conversations;

  const handleCreateFolder = async () => {
    const trimmed = newFolderName.trim();
    if (trimmed) {
      await createFolder(trimmed);
    }
    setNewFolderName("");
    setCreatingFolder(false);
  };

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

      {/* Folders section */}
      <div style={{ flexShrink: 0 }}>
        <div style={{ padding: "4px 16px 4px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span
            style={{
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: "0.1em",
              color: "var(--text-muted)",
              textTransform: "uppercase",
            }}
          >
            Folders
          </span>
          <span
            onClick={() => setCreatingFolder(true)}
            style={{
              display: "flex",
              alignItems: "center",
              cursor: "pointer",
              padding: 2,
              borderRadius: 3,
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.06)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
          >
            <Plus size={12} style={{ color: "var(--text-muted)" }} />
          </span>
        </div>

        {/* "All Conversations" filter */}
        <button
          onClick={() => selectFolder(null)}
          style={{
            height: 30,
            padding: "0 10px",
            margin: "1px 8px",
            borderRadius: "var(--radius-md)",
            display: "flex",
            alignItems: "center",
            gap: 6,
            cursor: "default",
            border: !selectedFolderId ? "1px solid rgba(124,111,224,0.2)" : "1px solid transparent",
            width: "calc(100% - 16px)",
            background: !selectedFolderId
              ? "linear-gradient(135deg, rgba(124,111,224,0.18) 0%, rgba(159,111,224,0.08) 100%)"
              : "transparent",
            transition: "all 100ms ease",
            fontSize: 12,
            fontWeight: !selectedFolderId ? 600 : 500,
            fontFamily: "'Plus Jakarta Sans', sans-serif",
            color: !selectedFolderId ? "var(--accent)" : "var(--text-secondary)",
          }}
          onMouseEnter={(e) => {
            if (selectedFolderId) e.currentTarget.style.background = "rgba(255,255,255,0.04)";
          }}
          onMouseLeave={(e) => {
            if (selectedFolderId) e.currentTarget.style.background = "transparent";
          }}
        >
          <MessageSquare size={14} style={{ color: !selectedFolderId ? "var(--accent)" : "var(--text-muted)", flexShrink: 0 }} />
          All Conversations
          <span style={{ fontSize: 9, color: "var(--text-muted)", marginLeft: "auto" }}>
            {conversations.length}
          </span>
        </button>

        {/* Folder list */}
        {rootFolders.map((folder) => (
          <FolderItem
            key={folder.id}
            folder={folder}
            children={childFoldersMap.get(folder.id) ?? []}
            conversationCount={folderConvCounts.get(folder.id) ?? 0}
            childCounts={folderConvCounts}
            active={selectedFolderId === folder.id}
            onSelect={() => selectFolder(selectedFolderId === folder.id ? null : folder.id)}
            allConversations={conversations}
          />
        ))}

        {/* Inline new folder input */}
        {creatingFolder && (
          <div
            style={{
              height: 32,
              padding: "0 10px",
              margin: "1px 8px",
              display: "flex",
              alignItems: "center",
              gap: 6,
              width: "calc(100% - 16px)",
            }}
          >
            <span style={{ width: 12 }} />
            <FolderIcon size={14} style={{ color: "var(--accent)", flexShrink: 0 }} />
            <input
              ref={newFolderRef}
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onBlur={handleCreateFolder}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreateFolder();
                if (e.key === "Escape") { setNewFolderName(""); setCreatingFolder(false); }
              }}
              placeholder="Folder name..."
              style={{
                flex: 1,
                fontSize: 12,
                fontWeight: 500,
                fontFamily: "'Plus Jakarta Sans', sans-serif",
                color: "var(--text-primary)",
                background: "rgba(255,255,255,0.06)",
                border: "1px solid var(--accent)",
                borderRadius: 4,
                padding: "2px 6px",
                outline: "none",
                minWidth: 0,
              }}
            />
          </div>
        )}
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
            {selectedFolderId ? "Folder Chats" : "Recents"}
          </span>
          {filteredConversations.length > 0 && (
            <span style={{ fontSize: 9, color: "var(--text-muted)" }}>
              {filteredConversations.length}
            </span>
          )}
        </div>

        <div style={{ flex: 1, overflowY: "auto" }}>
          {filteredConversations.length === 0 ? (
            <div
              style={{
                padding: "8px 16px",
                fontSize: 12,
                color: "var(--text-muted)",
                fontStyle: "italic",
              }}
            >
              {selectedFolderId ? "No conversations in this folder" : "No conversations yet"}
            </div>
          ) : (
            filteredConversations.map((conv) => (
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
