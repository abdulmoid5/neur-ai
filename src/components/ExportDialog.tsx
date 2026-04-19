import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Download,
  FileText,
  Globe,
  FileSpreadsheet,
  FileType2,
  X,
  Archive,
} from "lucide-react";
import {
  type ExportFormat,
  type ExportOptions,
  DEFAULT_OPTIONS,
  exportAsMarkdown,
  exportAsHtml,
  exportAsCsv,
  exportAsPdf,
  batchExportZip,
  saveFile,
  sanitizeFilename,
  extensionFor,
  mimeTypeFor,
  selectMessages,
} from "../lib/export";
import { useChatStore } from "../stores/chatStore";
import { useUIStore } from "../stores/uiStore";
import type { Conversation } from "../types/chat";

export type ExportScope = "current" | "all";

interface ExportDialogProps {
  onClose: () => void;
  /** The conversation that was active when the dialog opened. */
  conversation: Conversation;
}

interface FormatDef {
  label: string;
  ext: string;
  description: string;
  icon: typeof FileText;
  supportsBatch: boolean;
}

const FORMATS: Record<ExportFormat, FormatDef> = {
  markdown: {
    label: "Markdown",
    ext: ".md",
    description: "Plain text with formatting — great for docs and sharing.",
    icon: FileText,
    supportsBatch: true,
  },
  html: {
    label: "HTML",
    ext: ".html",
    description: "Self-contained page with theme toggle. Opens in any browser.",
    icon: Globe,
    supportsBatch: true,
  },
  pdf: {
    label: "PDF",
    ext: ".pdf",
    description: "Styled, printable — opens the system Save-as-PDF dialog.",
    icon: FileType2,
    supportsBatch: false,
  },
  csv: {
    label: "CSV",
    ext: ".csv",
    description: "Tabular data — role, timestamp, content.",
    icon: FileSpreadsheet,
    supportsBatch: true,
  },
};

const FORMAT_ORDER: ExportFormat[] = ["markdown", "html", "pdf", "csv"];

export function ExportDialog({ onClose, conversation }: ExportDialogProps) {
  const conversations = useChatStore((s) => s.conversations);
  const addToast = useUIStore((s) => s.addToast);

  const [format, setFormat] = useState<ExportFormat>("markdown");
  const [scope, setScope] = useState<ExportScope>("current");
  const [options, setOptions] = useState<ExportOptions>(DEFAULT_OPTIONS);
  const [rangeStart, setRangeStart] = useState<number | "">("");
  const [rangeEnd, setRangeEnd] = useState<number | "">("");
  const [isExporting, setIsExporting] = useState(false);

  const formatDef = FORMATS[format];
  // Derived: PDF can't batch, so an "all" scope under PDF collapses to "current".
  const effectiveScope: ExportScope =
    scope === "all" && !formatDef.supportsBatch ? "current" : scope;

  const close = useCallback(() => {
    if (!isExporting) onClose();
  }, [isExporting, onClose]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close]);

  const visibleCount = useMemo(() => {
    return selectMessages(conversation, {
      ...options,
      rangeStart: undefined,
      rangeEnd: undefined,
    }).length;
  }, [conversation, options]);

  const effectiveRange = useMemo(() => {
    const rawStart =
      typeof rangeStart === "number" && rangeStart > 0 ? rangeStart : 1;
    const rawEnd =
      typeof rangeEnd === "number" && rangeEnd > 0 ? rangeEnd : visibleCount;
    const cap = Math.max(1, visibleCount);
    const start = Math.max(1, Math.min(rawStart, cap));
    const end = Math.max(start, Math.min(rawEnd, cap));
    return { start, end };
  }, [rangeStart, rangeEnd, visibleCount]);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const opts: ExportOptions = {
        ...options,
        rangeStart: effectiveScope === "current" ? effectiveRange.start : undefined,
        rangeEnd: effectiveScope === "current" ? effectiveRange.end : undefined,
      };

      if (effectiveScope === "all" && formatDef.supportsBatch) {
        const zipBytes = await batchExportZip(
          conversations,
          format as Exclude<ExportFormat, "pdf">,
          { ...opts, rangeStart: undefined, rangeEnd: undefined },
        );
        const filename = `neur-conversations-${new Date()
          .toISOString()
          .slice(0, 10)}.zip`;
        const result = await saveFile(zipBytes, filename, "application/zip");
        if (result === "saved") {
          addToast(`Exported ${conversations.length} conversations`, "success");
          onClose();
        }
        return;
      }

      if (format === "pdf") {
        await exportAsPdf(conversation, opts);
        addToast("Opened print dialog", "success");
        onClose();
        return;
      }

      let content: string;
      if (format === "markdown") content = exportAsMarkdown(conversation, opts);
      else if (format === "html") content = exportAsHtml(conversation, opts);
      else content = exportAsCsv(conversation, opts);

      const filename = `${sanitizeFilename(conversation.title)}.${extensionFor(format)}`;
      const result = await saveFile(content, filename, mimeTypeFor(format));
      if (result === "saved") {
        addToast("Exported successfully", "success");
        onClose();
      }
    } catch (err) {
      console.error("Export failed:", err);
      addToast("Export failed", "error");
    } finally {
      setIsExporting(false);
    }
  };

  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
        onClick={close}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.55)",
          backdropFilter: "blur(4px)",
          WebkitBackdropFilter: "blur(4px)",
          zIndex: 999,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 8 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          onClick={(e) => e.stopPropagation()}
          style={{
            width: "100%",
            maxWidth: 560,
            maxHeight: "calc(100vh - 48px)",
            background: "var(--bg-tertiary)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-lg)",
            boxShadow: "0 20px 60px rgba(0,0,0,0.6)",
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              padding: "14px 16px",
              borderBottom: "1px solid var(--border)",
              display: "flex",
              alignItems: "center",
              gap: 10,
            }}
          >
            <Download size={15} style={{ color: "var(--accent)" }} />
            <div style={{ flex: 1, fontSize: 14, fontWeight: 600 }}>
              Export conversation
            </div>
            <button
              onClick={close}
              aria-label="Close"
              style={iconButtonStyle}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "rgba(255,255,255,0.06)";
                e.currentTarget.style.color = "var(--text-primary)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "transparent";
                e.currentTarget.style.color = "var(--text-muted)";
              }}
            >
              <X size={14} />
            </button>
          </div>

          <div
            style={{
              padding: 16,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 18,
            }}
          >
            <section>
              <SectionLabel>Scope</SectionLabel>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <SelectableCard
                  active={effectiveScope === "current"}
                  onClick={() => setScope("current")}
                  title="This conversation"
                  subtitle={`${visibleCount} message${visibleCount === 1 ? "" : "s"}`}
                />
                <SelectableCard
                  active={effectiveScope === "all"}
                  disabled={!formatDef.supportsBatch || conversations.length === 0}
                  onClick={() => setScope("all")}
                  icon={Archive}
                  title="All conversations"
                  subtitle={
                    formatDef.supportsBatch
                      ? `${conversations.length} chat${conversations.length === 1 ? "" : "s"} → .zip`
                      : "Not available for PDF"
                  }
                />
              </div>
            </section>

            <section>
              <SectionLabel>Format</SectionLabel>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {FORMAT_ORDER.map((f) => {
                  const def = FORMATS[f];
                  return (
                    <SelectableCard
                      key={f}
                      active={format === f}
                      disabled={effectiveScope === "all" && !def.supportsBatch}
                      onClick={() => setFormat(f)}
                      icon={def.icon}
                      title={def.label}
                      subtitle={def.description}
                      trailing={def.ext}
                    />
                  );
                })}
              </div>
            </section>

            <section>
              <SectionLabel>Options</SectionLabel>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <OptionRow
                  checked={options.includeSystemPrompt}
                  onChange={(v) =>
                    setOptions((o) => ({ ...o, includeSystemPrompt: v }))
                  }
                  label="Include system prompt"
                />
                <OptionRow
                  checked={options.includeTimestamps}
                  onChange={(v) =>
                    setOptions((o) => ({ ...o, includeTimestamps: v }))
                  }
                  label="Include timestamps"
                />
                <OptionRow
                  checked={options.includeMetadata}
                  onChange={(v) =>
                    setOptions((o) => ({ ...o, includeMetadata: v }))
                  }
                  label="Include metadata (model, date, message count)"
                />
              </div>
            </section>

            {effectiveScope === "current" && visibleCount > 0 && (
              <section>
                <SectionLabel>Message range</SectionLabel>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    fontSize: 12,
                    color: "var(--text-muted)",
                  }}
                >
                  <RangeInput
                    value={rangeStart}
                    onChange={setRangeStart}
                    min={1}
                    max={visibleCount}
                    placeholder="1"
                  />
                  <span>to</span>
                  <RangeInput
                    value={rangeEnd}
                    onChange={setRangeEnd}
                    min={1}
                    max={visibleCount}
                    placeholder={String(visibleCount)}
                  />
                  <span style={{ marginLeft: "auto", fontSize: 11 }}>
                    of {visibleCount}
                  </span>
                </div>
                <div
                  style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}
                >
                  Leave blank to export all messages.
                </div>
              </section>
            )}
          </div>

          <div
            style={{
              padding: "12px 16px",
              borderTop: "1px solid var(--border)",
              display: "flex",
              alignItems: "center",
              gap: 10,
            }}
          >
            <div style={{ fontSize: 11, color: "var(--text-muted)", flex: 1 }}>
              {effectiveScope === "all"
                ? `Exporting ${conversations.length} chats as .zip`
                : `Exporting ${effectiveRange.end - effectiveRange.start + 1} of ${visibleCount} messages`}
            </div>
            <button
              onClick={close}
              disabled={isExporting}
              style={secondaryBtnStyle}
              onMouseEnter={(e) => {
                if (!isExporting)
                  e.currentTarget.style.background = "rgba(255,255,255,0.06)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "transparent";
              }}
            >
              Cancel
            </button>
            <button
              onClick={handleExport}
              disabled={isExporting || visibleCount === 0}
              style={{
                ...primaryBtnStyle,
                opacity: isExporting || visibleCount === 0 ? 0.6 : 1,
                cursor:
                  isExporting || visibleCount === 0 ? "not-allowed" : "default",
              }}
              onMouseEnter={(e) => {
                if (!isExporting && visibleCount > 0)
                  e.currentTarget.style.opacity = "0.9";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.opacity =
                  isExporting || visibleCount === 0 ? "0.6" : "1";
              }}
            >
              {isExporting
                ? "Exporting…"
                : format === "pdf" && effectiveScope === "current"
                  ? "Open print dialog"
                  : "Export"}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body,
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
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
      {children}
    </div>
  );
}

interface SelectableCardProps {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  title: string;
  subtitle: string;
  icon?: typeof Archive;
  trailing?: string;
}

function SelectableCard({
  active,
  disabled,
  onClick,
  title,
  subtitle,
  icon,
  trailing,
}: SelectableCardProps) {
  const Icon = icon;
  return (
    <button
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      style={{
        padding: "10px 12px",
        borderRadius: "var(--radius-md)",
        textAlign: "left",
        background: active ? "rgba(124,111,224,0.12)" : "transparent",
        border: active
          ? "1px solid rgba(124,111,224,0.4)"
          : "1px solid var(--border)",
        opacity: disabled ? 0.45 : 1,
        cursor: disabled ? "not-allowed" : "default",
        transition: "all 100ms ease",
        display: "flex",
        gap: 10,
        alignItems: "flex-start",
      }}
    >
      {Icon ? (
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
      ) : null}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: 12.5,
            fontWeight: 500,
            display: "flex",
            gap: 6,
            alignItems: "center",
          }}
        >
          {title}
          {trailing ? (
            <span style={{ fontSize: 10, color: "var(--text-muted)" }}>{trailing}</span>
          ) : null}
        </div>
        <div
          style={{
            fontSize: 11,
            color: "var(--text-muted)",
            marginTop: 2,
            lineHeight: 1.35,
          }}
        >
          {subtitle}
        </div>
      </div>
    </button>
  );
}

interface OptionRowProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}

function OptionRow({ checked, onChange, label }: OptionRowProps) {
  return (
    <label
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        fontSize: 12.5,
        cursor: "default",
        padding: "6px 0",
        userSelect: "none",
      }}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        style={{
          width: 14,
          height: 14,
          accentColor: "var(--accent)",
          cursor: "default",
        }}
      />
      <span>{label}</span>
    </label>
  );
}

interface RangeInputProps {
  value: number | "";
  onChange: (v: number | "") => void;
  min: number;
  max: number;
  placeholder: string;
}

function RangeInput({ value, onChange, min, max, placeholder }: RangeInputProps) {
  return (
    <input
      type="number"
      min={min}
      max={max}
      value={value}
      placeholder={placeholder}
      onChange={(e) => {
        const v = e.target.value;
        if (v === "") return onChange("");
        const n = Number(v);
        if (Number.isFinite(n)) onChange(n);
      }}
      style={{
        width: 72,
        padding: "6px 8px",
        fontSize: 12,
        fontFamily: "inherit",
        color: "var(--text-primary)",
        background: "var(--bg-secondary)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-sm)",
        outline: "none",
      }}
    />
  );
}

const iconButtonStyle: React.CSSProperties = {
  width: 26,
  height: 26,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  border: "none",
  background: "transparent",
  color: "var(--text-muted)",
  borderRadius: "var(--radius-sm)",
  cursor: "default",
};

const primaryBtnStyle: React.CSSProperties = {
  height: 32,
  padding: "0 14px",
  borderRadius: "var(--radius-md)",
  background: "linear-gradient(135deg, #7C6FE0, #9F6FE0)",
  border: "none",
  color: "white",
  fontSize: 12,
  fontWeight: 600,
  cursor: "default",
  transition: "opacity 100ms ease",
};

const secondaryBtnStyle: React.CSSProperties = {
  height: 32,
  padding: "0 12px",
  borderRadius: "var(--radius-md)",
  background: "transparent",
  border: "1px solid var(--border)",
  color: "var(--text-secondary)",
  fontSize: 12,
  fontWeight: 500,
  cursor: "default",
  transition: "background 100ms ease",
};
