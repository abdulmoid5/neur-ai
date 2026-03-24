import { useState, useRef, useEffect, useCallback } from "react";
import { Download, FileText, Globe } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { exportAsMarkdown, exportAsHtml, saveFile } from "../lib/export";
import { useUIStore } from "../stores/uiStore";
import type { Conversation } from "../types/chat";

interface ExportMenuProps {
  conversation: Conversation;
}

interface ExportOption {
  label: string;
  description: string;
  icon: typeof FileText;
  format: "markdown" | "html";
}

const OPTIONS: ExportOption[] = [
  {
    label: "Export as Markdown",
    description: ".md — plain text, great for docs",
    icon: FileText,
    format: "markdown",
  },
  {
    label: "Export as HTML",
    description: ".html — styled, works offline",
    icon: Globe,
    format: "html",
  },
];

export function ExportMenu({ conversation }: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpen(false), []);

  // Close on click outside
  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        close();
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open, close]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, close]);

  const handleExport = async (format: "markdown" | "html") => {
    close();

    const sanitizedTitle = conversation.title
      .replace(/[^a-zA-Z0-9\s-_]/g, "")
      .replace(/\s+/g, "-")
      .substring(0, 60)
      .toLowerCase();

    let content: string;
    let filename: string;
    let mimeType: string;

    if (format === "markdown") {
      content = exportAsMarkdown(conversation);
      filename = `${sanitizedTitle}.md`;
      mimeType = "text/markdown;charset=utf-8";
    } else {
      content = exportAsHtml(conversation);
      filename = `${sanitizedTitle}.html`;
      mimeType = "text/html;charset=utf-8";
    }

    const saved = await saveFile(content, filename, mimeType);
    if (saved) {
      useUIStore.getState().addToast("Exported successfully", "success");
    }
  };

  return (
    <div ref={menuRef} style={{ position: "relative" }}>
      {/* Trigger button */}
      <button
        onClick={() => setOpen((prev) => !prev)}
        style={{
          width: 32,
          height: 32,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: "var(--radius-md)",
          background: open ? "rgba(124,111,224,0.12)" : "transparent",
          border: "1px solid transparent",
          color: open ? "var(--accent)" : "var(--text-muted)",
          cursor: "default",
          transition: "all 100ms ease",
          flexShrink: 0,
        }}
        onMouseEnter={(e) => {
          if (!open) {
            e.currentTarget.style.background = "rgba(124,111,224,0.08)";
            e.currentTarget.style.borderColor = "rgba(124,111,224,0.15)";
            e.currentTarget.style.color = "var(--text-secondary)";
          }
        }}
        onMouseLeave={(e) => {
          if (!open) {
            e.currentTarget.style.background = "transparent";
            e.currentTarget.style.borderColor = "transparent";
            e.currentTarget.style.color = "var(--text-muted)";
          }
        }}
        title="Export conversation"
      >
        <Download size={14} />
      </button>

      {/* Dropdown */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.12, ease: "easeOut" }}
            style={{
              position: "absolute",
              top: "calc(100% + 6px)",
              right: 0,
              width: 240,
              background: "var(--bg-tertiary)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-lg)",
              boxShadow: "0 8px 32px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.03)",
              zIndex: 100,
              overflow: "hidden",
              padding: 4,
            }}
          >
            {/* Header */}
            <div
              style={{
                padding: "8px 12px 6px",
                fontSize: 11,
                fontWeight: 600,
                color: "var(--text-muted)",
                textTransform: "uppercase",
                letterSpacing: "0.5px",
              }}
            >
              Export
            </div>

            {/* Options */}
            {OPTIONS.map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.format}
                  onClick={() => handleExport(opt.format)}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "8px 12px",
                    background: "transparent",
                    border: "none",
                    borderRadius: "var(--radius-md)",
                    cursor: "default",
                    textAlign: "left",
                    transition: "background 60ms ease",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "rgba(124,111,224,0.08)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "transparent";
                  }}
                >
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: "var(--radius-sm)",
                      background: "rgba(124,111,224,0.1)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <Icon size={13} style={{ color: "var(--accent)" }} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: 500,
                        color: "var(--text-primary)",
                        lineHeight: 1.3,
                      }}
                    >
                      {opt.label}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--text-muted)",
                        lineHeight: 1.3,
                        marginTop: 1,
                      }}
                    >
                      {opt.description}
                    </div>
                  </div>
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
