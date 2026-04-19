import { useState, useEffect, useRef, useMemo } from "react";
import {
  SquarePen,
  MessageSquare,
  Cpu,
  Settings2,
  UserCircle2,
  FileText,
  Download,
  X,
  GitBranch,
  FolderOpen,
  FolderClosed,
  Plus,
  Tag as TagIcon,
  ChevronRight,
  ChevronDown,
  Pencil,
  Trash2,
  Inbox,
  Filter,
  Check,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ExportDialog } from "../ExportDialog";
import type { Conversation, Folder, Tag } from "../../types/chat";
import type { AppView } from "../../types/app";
import { hasBranches } from "../../lib/branch-utils";
import { useOrganizationStore } from "../../stores/organizationStore";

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

// ── Tag Pill ──

function TagPill({ tag, small, onRemove }: { tag: Tag; small?: boolean; onRemove?: () => void }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 3,
        padding: small ? "0px 5px" : "1px 7px",
        borderRadius: 10,
        fontSize: small ? 9 : 10,
        fontWeight: 500,
        color: tag.color,
        background: `${tag.color}18`,
        border: `1px solid ${tag.color}30`,
        lineHeight: small ? "14px" : "16px",
        whiteSpace: "nowrap",
        maxWidth: 80,
        overflow: "hidden",
        textOverflow: "ellipsis",
      }}
    >
      {tag.name}
      {onRemove && (
        <X
          size={8}
          style={{ cursor: "pointer", flexShrink: 0 }}
          onClick={(e) => { e.stopPropagation(); onRemove(); }}
        />
      )}
    </span>
  );
}

// ── Tag Picker Popover ──

function TagPicker({ conversationId, convTags }: { conversationId: string; convTags: string[] }) {
  const [open, setOpen] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const { tags, createTag, addTagToConversation, removeTagFromConversation } = useOrganizationStore();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button
        onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
        style={{
          width: 18, height: 18, display: "flex", alignItems: "center", justifyContent: "center",
          borderRadius: "var(--radius-sm)", background: "transparent", border: "none",
          color: "var(--text-muted)", cursor: "pointer",
        }}
        onMouseEnter={(e) => { e.currentTarget.style.color = "var(--accent)"; }}
        onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text-muted)"; }}
      >
        <TagIcon size={10} />
      </button>
      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "absolute", top: "100%", right: 0, marginTop: 4,
            width: 180, background: "var(--bg-tertiary)", border: "1px solid var(--border)",
            borderRadius: "var(--radius-md)", padding: 6, zIndex: 100,
            boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
          }}
        >
          {tags.map((tag) => {
            const isActive = convTags.includes(tag.id);
            return (
              <button
                key={tag.id}
                onClick={() => isActive ? removeTagFromConversation(conversationId, tag.id) : addTagToConversation(conversationId, tag.id)}
                style={{
                  width: "100%", display: "flex", alignItems: "center", gap: 6,
                  padding: "4px 6px", borderRadius: "var(--radius-sm)",
                  background: "transparent", border: "none", cursor: "pointer",
                  color: "var(--text-secondary)", fontSize: 11,
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.06)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
              >
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: tag.color, flexShrink: 0 }} />
                <span style={{ flex: 1, textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{tag.name}</span>
                {isActive && <Check size={10} style={{ color: "var(--accent)", flexShrink: 0 }} />}
              </button>
            );
          })}
          {/* Create new tag */}
          <div style={{ borderTop: tags.length > 0 ? "1px solid var(--border)" : "none", marginTop: tags.length > 0 ? 4 : 0, paddingTop: tags.length > 0 ? 4 : 0 }}>
            <div style={{ display: "flex", gap: 4 }}>
              <input
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && newTagName.trim()) {
                    createTag(newTagName.trim()).then((tag) => {
                      addTagToConversation(conversationId, tag.id);
                      setNewTagName("");
                    });
                  }
                }}
                placeholder="New tag…"
                style={{
                  flex: 1, padding: "3px 6px", fontSize: 10, borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--border)", background: "rgba(255,255,255,0.04)",
                  color: "var(--text-primary)", outline: "none", minWidth: 0,
                }}
              />
              {newTagName.trim() && (
                <button
                  onClick={() => {
                    createTag(newTagName.trim()).then((tag) => {
                      addTagToConversation(conversationId, tag.id);
                      setNewTagName("");
                    });
                  }}
                  style={{
                    padding: "2px 6px", fontSize: 10, borderRadius: "var(--radius-sm)",
                    background: "var(--accent)", border: "none", color: "white", cursor: "pointer",
                  }}
                >
                  <Plus size={10} />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Conversation Item ──

interface ConversationItemProps {
  conversation: Conversation;
  active: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
}

function ConversationItem({
  conversation,
  active,
  onSelect,
  onDelete,
  onContextMenu,
}: ConversationItemProps) {
  const { tags: allTags } = useOrganizationStore();
  const convTags = (conversation.tags ?? []).map((id) => allTags.find((t) => t.id === id)).filter(Boolean) as Tag[];


  return (
    <button
      onClick={onSelect}
      onContextMenu={onContextMenu}
      className="group"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/conversation-id", conversation.id);
        e.dataTransfer.effectAllowed = "move";
      }}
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
      <MessageSquare size={13} style={{ color: "var(--text-muted)", flexShrink: 0, marginTop: 2 }} />
      <div style={{ flex: 1, textAlign: "left", overflow: "hidden", minWidth: 0 }}>
        <div style={{
          fontSize: 12.5, fontWeight: 500,
          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          color: active ? "var(--text-primary)" : "var(--text-secondary)",
          display: "flex", alignItems: "center", gap: 4,
        }}>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{conversation.title}</span>
          {hasBranches(conversation) && (
            <GitBranch size={10} style={{ color: "var(--accent)", flexShrink: 0, opacity: 0.7 }} />
          )}
        </div>
        {/* Tag pills */}
        {convTags.length > 0 && (
          <div style={{ display: "flex", gap: 3, marginTop: 3, flexWrap: "wrap" }}>
            {convTags.slice(0, 3).map((tag) => (
              <TagPill key={tag.id} tag={tag} small />
            ))}
            {convTags.length > 3 && (
              <span style={{ fontSize: 9, color: "var(--text-muted)" }}>+{convTags.length - 3}</span>
            )}
          </div>
        )}
        <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
          {formatDistanceToNow(conversation.updatedAt, { addSuffix: true })}
        </div>
      </div>
      <div className="opacity-0 group-hover:opacity-100" style={{ display: "flex", alignItems: "center", gap: 2, marginTop: 2, transition: "opacity 60ms ease" }}>
        <TagPicker conversationId={conversation.id} convTags={conversation.tags ?? []} />
        <span
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          onMouseEnter={(e) => { (e.currentTarget.firstChild as HTMLElement).style.color = "var(--danger)"; }}
          onMouseLeave={(e) => { (e.currentTarget.firstChild as HTMLElement).style.color = "var(--text-muted)"; }}
          style={{ display: "flex", alignItems: "center", padding: 2, cursor: "pointer" }}
        >
          <X size={12} style={{ color: "var(--text-muted)", transition: "color 60ms ease" }} />
        </span>
      </div>
    </button>
  );
}

// ── Folder Item ──

function FolderItem({
  folder,
  conversations,
  activeConversationId,
  onSelectConversation,
  onDeleteConversation,
  onConversationContextMenu,
  depth = 0,
  allFolders,
}: {
  folder: Folder;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onConversationContextMenu: (e: React.MouseEvent, conv: Conversation) => void;
  depth?: number;
  allFolders: Folder[];
}) {
  const { toggleFolderCollapse, renameFolder, deleteFolder, setConversationFolder } = useOrganizationStore();
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameName, setRenameName] = useState(folder.name);
  const [isDragOver, setIsDragOver] = useState(false);

  const folderConvs = conversations.filter((c) => c.folderId === folder.id);
  const childFolders = allFolders.filter((f) => f.parentId === folder.id);
  const totalCount = folderConvs.length + childFolders.reduce((sum, cf) =>
    sum + conversations.filter((c) => c.folderId === cf.id).length, 0);

  const FolderIcon = folder.isCollapsed ? FolderClosed : FolderOpen;
  const ChevronIcon = folder.isCollapsed ? ChevronRight : ChevronDown;

  return (
    <div>
      <div
        className="group"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 4,
          padding: "4px 8px 4px " + (12 + depth * 16) + "px",
          cursor: "default",
          borderRadius: "var(--radius-sm)",
          margin: "1px 8px",
          background: isDragOver ? "rgba(124,111,224,0.12)" : "transparent",
          border: isDragOver ? "1px dashed rgba(124,111,224,0.4)" : "1px solid transparent",
          transition: "background 100ms ease",
        }}
        onMouseEnter={(e) => { if (!isDragOver) e.currentTarget.style.background = "rgba(255,255,255,0.03)"; }}
        onMouseLeave={(e) => { if (!isDragOver) e.currentTarget.style.background = "transparent"; }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          const convId = e.dataTransfer.getData("text/conversation-id");
          if (convId) setConversationFolder(convId, folder.id);
        }}
      >
        <button
          onClick={() => toggleFolderCollapse(folder.id)}
          style={{ background: "none", border: "none", padding: 0, cursor: "pointer", display: "flex", color: "var(--text-muted)" }}
        >
          <ChevronIcon size={11} />
        </button>
        <FolderIcon
          size={13}
          style={{ color: folder.color ?? "var(--text-muted)", flexShrink: 0 }}
        />
        {isRenaming ? (
          <input
            autoFocus
            value={renameName}
            onChange={(e) => setRenameName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && renameName.trim()) {
                renameFolder(folder.id, renameName.trim());
                setIsRenaming(false);
              }
              if (e.key === "Escape") setIsRenaming(false);
            }}
            onBlur={() => {
              if (renameName.trim() && renameName.trim() !== folder.name) {
                renameFolder(folder.id, renameName.trim());
              }
              setIsRenaming(false);
            }}
            onClick={(e) => e.stopPropagation()}
            style={{
              flex: 1, padding: "1px 4px", fontSize: 11, fontWeight: 500,
              border: "1px solid var(--accent)", borderRadius: "var(--radius-sm)",
              background: "rgba(255,255,255,0.06)", color: "var(--text-primary)",
              outline: "none", minWidth: 0,
            }}
          />
        ) : (
          <span
            onDoubleClick={() => { setRenameName(folder.name); setIsRenaming(true); }}
            style={{
              flex: 1, fontSize: 11, fontWeight: 500, color: "var(--text-secondary)",
              overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
            }}
          >
            {folder.name}
          </span>
        )}
        <span style={{ fontSize: 9, color: "var(--text-muted)", flexShrink: 0 }}>{totalCount}</span>
        <div className="opacity-0 group-hover:opacity-100" style={{ display: "flex", gap: 2, transition: "opacity 60ms ease" }}>
          {depth < 1 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                const { createFolder } = useOrganizationStore.getState();
                createFolder("New Subfolder", folder.id);
              }}
              style={{ background: "none", border: "none", padding: 1, cursor: "pointer", color: "var(--text-muted)", display: "flex" }}
              onMouseEnter={(e) => { e.currentTarget.style.color = "var(--accent)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text-muted)"; }}
            >
              <Plus size={10} />
            </button>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              setRenameName(folder.name);
              setIsRenaming(true);
            }}
            style={{ background: "none", border: "none", padding: 1, cursor: "pointer", color: "var(--text-muted)", display: "flex" }}
            onMouseEnter={(e) => { e.currentTarget.style.color = "var(--accent)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text-muted)"; }}
          >
            <Pencil size={10} />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (confirm(`Delete folder "${folder.name}"? Conversations will be moved to Uncategorized.`)) {
                deleteFolder(folder.id);
              }
            }}
            style={{ background: "none", border: "none", padding: 1, cursor: "pointer", color: "var(--text-muted)", display: "flex" }}
            onMouseEnter={(e) => { e.currentTarget.style.color = "var(--danger)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text-muted)"; }}
          >
            <Trash2 size={10} />
          </button>
        </div>
      </div>

      {/* Folder contents */}
      {!folder.isCollapsed && (
        <>
          {childFolders.map((cf) => (
            <FolderItem
              key={cf.id}
              folder={cf}
              conversations={conversations}
              activeConversationId={activeConversationId}
              onSelectConversation={onSelectConversation}
              onDeleteConversation={onDeleteConversation}
              onConversationContextMenu={onConversationContextMenu}
              depth={depth + 1}
              allFolders={allFolders}
            />
          ))}
          {folderConvs.map((conv) => (
            <ConversationItem
              key={conv.id}
              conversation={conv}
              active={conv.id === activeConversationId}
              onSelect={() => onSelectConversation(conv.id)}
              onDelete={() => onDeleteConversation(conv.id)}
              onContextMenu={(e) => onConversationContextMenu(e, conv)}
            />
          ))}
        </>
      )}
    </div>
  );
}

// ── Main Sidebar ──

interface ContextMenuState {
  x: number;
  y: number;
  conversation: Conversation;
}

const CONTEXT_MENU_WIDTH = 200;
const CONTEXT_MENU_HEIGHT = 44;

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
  const { folders, tags, activeFilter, setFilter, createFolder, setConversationFolder } = useOrganizationStore();
  const [showTagFilter, setShowTagFilter] = useState(false);
  const tagFilterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showTagFilter) return;
    const handler = (e: MouseEvent) => {
      if (tagFilterRef.current && !tagFilterRef.current.contains(e.target as Node)) setShowTagFilter(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showTagFilter]);

  // Filter conversations
  const filteredConversations = useMemo(() => {
    let filtered = conversations;
    if (activeFilter.type === "folder" && activeFilter.id) {
      filtered = filtered.filter((c) => c.folderId === activeFilter.id);
    } else if (activeFilter.type === "tag" && activeFilter.id) {
      filtered = filtered.filter((c) => (c.tags ?? []).includes(activeFilter.id!));
    } else if (activeFilter.type === "uncategorized") {
      filtered = filtered.filter((c) => !c.folderId);
    }
    return filtered;
  }, [conversations, activeFilter]);

  const rootFolders = folders.filter((f) => !f.parentId);
  const uncategorized = conversations.filter((c) => !c.folderId);
  const showFolderTree = activeFilter.type === "all" || activeFilter.type === "uncategorized";

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  // Snapshot: hold onto the conversation so the dialog survives even if
  // the source conversation is deleted mid-export.
  const [exportingConversation, setExportingConversation] =
    useState<Conversation | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const handleContextMenu = (e: React.MouseEvent, conversation: Conversation) => {
    e.preventDefault();
    const x = Math.min(e.clientX, window.innerWidth - CONTEXT_MENU_WIDTH - 8);
    const y = Math.min(e.clientY, window.innerHeight - CONTEXT_MENU_HEIGHT - 8);
    setContextMenu({ x, y, conversation });
  };

  useEffect(() => {
    if (!contextMenu) return;
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setContextMenu(null);
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [contextMenu]);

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
        <svg width="28" height="28" viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
          <rect width="28" height="28" rx="7" fill="#0A0A0B"/>
          <rect width="28" height="28" rx="7" fill="none" stroke="rgba(124,111,224,0.3)" strokeWidth="1"/>
          <line x1="8" y1="8" x2="14" y2="14" stroke="#7C6FE0" strokeWidth="1" opacity="0.5"/>
          <line x1="20" y1="8" x2="14" y2="14" stroke="#7C6FE0" strokeWidth="1" opacity="0.5"/>
          <line x1="8" y1="20" x2="14" y2="14" stroke="#7C6FE0" strokeWidth="1" opacity="0.5"/>
          <line x1="20" y1="20" x2="14" y2="14" stroke="#7C6FE0" strokeWidth="1" opacity="0.5"/>
          <circle cx="8" cy="8" r="2.5" fill="#0A0A0B" stroke="#7C6FE0" strokeWidth="1.2"/>
          <circle cx="20" cy="8" r="2.5" fill="#0A0A0B" stroke="#7C6FE0" strokeWidth="1.2"/>
          <circle cx="8" cy="20" r="2.5" fill="#0A0A0B" stroke="#7C6FE0" strokeWidth="1.2"/>
          <circle cx="20" cy="20" r="2.5" fill="#0A0A0B" stroke="#7C6FE0" strokeWidth="1.2"/>
          <circle cx="14" cy="14" r="3.5" fill="#7C6FE0"/>
          <path d="M10 18 L10 10 L18 18 L18 10" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        <span style={{ fontSize: 15, fontWeight: 700, letterSpacing: -0.5, color: "var(--text-primary)", fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
          Neur
        </span>
        <span style={{ fontSize: 9, color: "var(--accent)", background: "rgba(124,111,224,0.12)", border: "1px solid rgba(124,111,224,0.2)", borderRadius: 4, padding: "1px 5px", lineHeight: "16px" }}>
          v0.1
        </span>
      </div>

      {/* Primary nav */}
      <div style={{ padding: "4px 0", flexShrink: 0 }}>
        <NavItem icon={SquarePen} label="New Chat" shortcut="⌘N" onClick={onNewChat} />
        <NavItem icon={MessageSquare} label="Chats" active={currentView === "chat"} onClick={() => onNavigate("chat")} />
        <NavItem icon={UserCircle2} label="Personas" active={currentView === "personas"} onClick={() => onNavigate("personas")} />
        <NavItem icon={FileText} label="Templates" active={currentView === "templates"} onClick={() => onNavigate("templates")} />
        <NavItem icon={Cpu} label="Models" active={currentView === "models"} onClick={() => onNavigate("models")} />
        <NavItem icon={Settings2} label="Settings" shortcut="⌘," active={currentView === "settings"} onClick={() => onNavigate("settings")} />
      </div>

      <div style={{ height: 1, backgroundColor: "var(--border-subtle)", margin: "8px 16px" }} />

      {/* Filter controls */}
      <div style={{ padding: "4px 16px 8px", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {/* Filter type tabs */}
          <button
            onClick={() => setFilter({ type: "all" })}
            style={{
              fontSize: 10, fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase",
              color: activeFilter.type === "all" ? "var(--accent)" : "var(--text-muted)",
              background: "none", border: "none", cursor: "pointer", padding: 0,
            }}
          >
            All
          </button>
          {/* Tag filter dropdown */}
          <div ref={tagFilterRef} style={{ position: "relative" }}>
            <button
              onClick={() => setShowTagFilter(!showTagFilter)}
              style={{
                display: "flex", alignItems: "center", gap: 3, fontSize: 10, fontWeight: 600,
                color: activeFilter.type === "tag" ? "var(--accent)" : "var(--text-muted)",
                background: "none", border: "none", cursor: "pointer", padding: 0,
              }}
            >
              <Filter size={9} />
              {activeFilter.type === "tag" ? tags.find((t) => t.id === activeFilter.id)?.name ?? "Tag" : "Tags"}
            </button>
            {showTagFilter && tags.length > 0 && (
              <div style={{
                position: "absolute", top: "100%", left: 0, marginTop: 4,
                width: 150, background: "var(--bg-tertiary)", border: "1px solid var(--border)",
                borderRadius: "var(--radius-md)", padding: 4, zIndex: 100,
                boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
              }}>
                {tags.map((tag) => (
                  <button
                    key={tag.id}
                    onClick={() => { setFilter({ type: "tag", id: tag.id }); setShowTagFilter(false); }}
                    style={{
                      width: "100%", display: "flex", alignItems: "center", gap: 6,
                      padding: "4px 6px", borderRadius: "var(--radius-sm)",
                      background: activeFilter.type === "tag" && activeFilter.id === tag.id ? "rgba(124,111,224,0.1)" : "transparent",
                      border: "none", cursor: "pointer", color: "var(--text-secondary)", fontSize: 11,
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.06)"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = activeFilter.type === "tag" && activeFilter.id === tag.id ? "rgba(124,111,224,0.1)" : "transparent"; }}
                  >
                    <div style={{ width: 8, height: 8, borderRadius: "50%", background: tag.color, flexShrink: 0 }} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{tag.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {conversations.length > 0 && (
            <span style={{ fontSize: 9, color: "var(--text-muted)" }}>
              {filteredConversations.length}
            </span>
          )}
          <button
            onClick={() => createFolder("New Folder")}
            style={{
              width: 18, height: 18, display: "flex", alignItems: "center", justifyContent: "center",
              borderRadius: "var(--radius-sm)", background: "transparent", border: "none",
              color: "var(--text-muted)", cursor: "pointer",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = "var(--accent)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text-muted)"; }}
          >
            <Plus size={11} />
          </button>
        </div>
      </div>

      {/* Conversations area */}
      <div style={{ flex: 1, overflowY: "auto" }}>
        {filteredConversations.length === 0 && conversations.length === 0 ? (
          <div style={{ padding: "8px 16px", fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>
            No conversations yet
          </div>
        ) : filteredConversations.length === 0 ? (
          <div style={{ padding: "8px 16px", fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>
            No matching conversations
          </div>
        ) : showFolderTree ? (
          <>
            {/* Folders */}
            {rootFolders.map((folder) => (
              <FolderItem
                key={folder.id}
                folder={folder}
                conversations={conversations}
                activeConversationId={activeConversationId}
                onSelectConversation={onSelectConversation}
                onDeleteConversation={onDeleteConversation}
                onConversationContextMenu={handleContextMenu}
                allFolders={folders}
              />
            ))}
            {/* Uncategorized section */}
            {uncategorized.length > 0 && rootFolders.length > 0 && (
              <div
                style={{
                  display: "flex", alignItems: "center", gap: 6,
                  padding: "6px 12px 4px", margin: "4px 8px 0",
                }}
                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }}
                onDrop={(e) => {
                  e.preventDefault();
                  const convId = e.dataTransfer.getData("text/conversation-id");
                  if (convId) setConversationFolder(convId, null);
                }}
              >
                <Inbox size={11} style={{ color: "var(--text-muted)" }} />
                <span style={{ fontSize: 10, fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", color: "var(--text-muted)" }}>
                  Uncategorized
                </span>
                <span style={{ fontSize: 9, color: "var(--text-muted)" }}>{uncategorized.length}</span>
              </div>
            )}
            {uncategorized.map((conv) => (
              <ConversationItem
                key={conv.id}
                conversation={conv}
                active={conv.id === activeConversationId}
                onSelect={() => onSelectConversation(conv.id)}
                onDelete={() => onDeleteConversation(conv.id)}
                onContextMenu={(e) => handleContextMenu(e, conv)}
              />
            ))}
            {/* Show all conversations if no folders exist */}
            {rootFolders.length === 0 && conversations.filter((c) => c.folderId).map((conv) => (
              <ConversationItem
                key={conv.id}
                conversation={conv}
                active={conv.id === activeConversationId}
                onSelect={() => onSelectConversation(conv.id)}
                onDelete={() => onDeleteConversation(conv.id)}
                onContextMenu={(e) => handleContextMenu(e, conv)}
              />
            ))}
          </>
        ) : (
          /* Tag-filtered flat list */
          filteredConversations.map((conv) => (
            <ConversationItem
              key={conv.id}
              conversation={conv}
              active={conv.id === activeConversationId}
              onSelect={() => onSelectConversation(conv.id)}
              onDelete={() => onDeleteConversation(conv.id)}
              onContextMenu={(e) => handleContextMenu(e, conv)}
            />
          ))
        )}
      </div>

      {/* Bottom user section */}
      <div
        style={{
          height: 56, padding: "0 16px", display: "flex", alignItems: "center", gap: 10,
          borderTop: "1px solid var(--border-subtle)", flexShrink: 0,
        }}
      >
        <div style={{
          width: 30, height: 30, borderRadius: "50%",
          background: "linear-gradient(135deg, #7C6FE0, #9F6FE0)",
          display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
        }}>
          <span style={{ fontSize: 13, color: "white", fontWeight: 600 }}>A</span>
        </div>
        <span style={{
          fontSize: 12, color: "var(--text-primary)", fontWeight: 500,
          flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
        }}>
          Abdul Moied
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{
            width: 6, height: 6, borderRadius: "50%", flexShrink: 0,
            backgroundColor:
              ollamaStatus === "connected" ? "var(--success)"
                : ollamaStatus === "starting" ? "var(--warning)"
                : ollamaStatus === "offline" ? "var(--danger)"
                : "var(--text-muted)",
          }} />
          <span style={{ fontSize: 10, color: "var(--text-muted)" }}>⌘K</span>
        </div>
      </div>

      {contextMenu && (
        <div
          ref={menuRef}
          style={{
            position: "fixed",
            top: contextMenu.y,
            left: contextMenu.x,
            minWidth: CONTEXT_MENU_WIDTH,
            background: "var(--bg-tertiary)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-md)",
            boxShadow: "0 10px 30px rgba(0,0,0,0.5)",
            padding: 4,
            zIndex: 1000,
          }}
        >
          <button
            onClick={() => {
              setExportingConversation(contextMenu.conversation);
              setContextMenu(null);
            }}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "8px 10px",
              background: "transparent",
              border: "none",
              borderRadius: "var(--radius-sm)",
              color: "var(--text-primary)",
              fontSize: 12.5,
              textAlign: "left",
              cursor: "default",
              transition: "background 60ms ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "rgba(124,111,224,0.08)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent";
            }}
          >
            <Download size={13} style={{ color: "var(--accent)" }} />
            <span>Export…</span>
          </button>
        </div>
      )}

      {exportingConversation && (
        <ExportDialog
          onClose={() => setExportingConversation(null)}
          conversation={exportingConversation}
        />
      )}
    </div>
  );
}
