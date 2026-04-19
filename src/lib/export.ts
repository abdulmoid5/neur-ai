import JSZip from "jszip";
import { renderMarkdown, escapeHtml } from "./markdown";
import type { Conversation, Message } from "../types/chat";

/* ────────────────────────────────────────────────────────────
 * Types
 * ──────────────────────────────────────────────────────────── */

export type ExportFormat = "markdown" | "html" | "pdf" | "csv";

export interface ExportOptions {
  includeSystemPrompt: boolean;
  includeTimestamps: boolean;
  includeMetadata: boolean;
  /** 1-indexed inclusive; undefined = all visible messages */
  rangeStart?: number;
  rangeEnd?: number;
}

export const DEFAULT_OPTIONS: ExportOptions = {
  includeSystemPrompt: false,
  includeTimestamps: true,
  includeMetadata: true,
};

/* ────────────────────────────────────────────────────────────
 * Shared helpers
 * ──────────────────────────────────────────────────────────── */

function formatTimestamp(ts: number): string {
  return new Date(ts).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function roleLabel(role: Message["role"]): string {
  return role === "user" ? "You" : role === "assistant" ? "Assistant" : "System";
}

/** Apply scope options — drop error messages, optionally drop system prompts, slice to range. */
export function selectMessages(
  conversation: Conversation,
  options: ExportOptions,
): Message[] {
  const visible = conversation.messages.filter((m) => {
    if (m.isError) return false;
    if (!options.includeSystemPrompt && m.role === "system") return false;
    return true;
  });
  const start = Math.max(1, options.rangeStart ?? 1) - 1;
  const end = Math.min(visible.length, options.rangeEnd ?? visible.length);
  return visible.slice(start, end);
}

/** Sanitize a conversation title for use as a filename. */
export function sanitizeFilename(title: string): string {
  const clean = title
    .replace(/[^a-zA-Z0-9\s\-_]/g, "")
    .replace(/\s+/g, "-")
    .substring(0, 60)
    .toLowerCase();
  return clean || "conversation";
}

/* ────────────────────────────────────────────────────────────
 * Markdown export
 * ──────────────────────────────────────────────────────────── */

export function exportAsMarkdown(
  conversation: Conversation,
  options: ExportOptions = DEFAULT_OPTIONS,
): string {
  const messages = selectMessages(conversation, options);
  const lines: string[] = [];

  if (options.includeMetadata) {
    lines.push(`# ${conversation.title}`);
    lines.push("");
    lines.push(`- **Date:** ${formatTimestamp(conversation.createdAt)}`);
    lines.push(`- **Model:** ${conversation.model}`);
    if (conversation.personaId) {
      lines.push(`- **Persona:** ${conversation.personaId}`);
    }
    lines.push(`- **Messages:** ${messages.length}`);
    lines.push("");
    lines.push("---");
    lines.push("");
  } else {
    lines.push(`# ${conversation.title}`);
    lines.push("");
  }

  for (const msg of messages) {
    lines.push(`## ${roleLabel(msg.role)}`);
    if (options.includeTimestamps) {
      lines.push(`*${formatTimestamp(msg.timestamp)}*`);
    }
    lines.push("");
    lines.push(msg.content);
    lines.push("");
  }

  return lines.join("\n");
}

/* ────────────────────────────────────────────────────────────
 * HTML export — self-contained snapshot
 * ──────────────────────────────────────────────────────────── */

function renderMessageHtml(msg: Message, options: ExportOptions): string {
  const role = msg.role;
  const label = roleLabel(role);
  const time = options.includeTimestamps ? formatTimestamp(msg.timestamp) : "";
  const content = renderMarkdown(msg.content);
  const modelBadge =
    role === "assistant" && msg.model
      ? `<span class="model-tag">${escapeHtml(msg.model)}</span>`
      : "";
  const metaSep = time ? ` &middot; ${time}` : "";

  if (role === "system") {
    return `<div class="message system-message">
      <div class="message-meta">${label}${metaSep}</div>
      <div class="message-content">${content}</div>
    </div>`;
  }

  return `<div class="message ${role}">
    <div class="message-meta">${label}${metaSep} ${modelBadge}</div>
    <div class="message-content ${role}-bubble">${content}</div>
  </div>`;
}

function buildSnapshotCss(): string {
  // Combined light + dark theme. The <body data-theme="…"> attribute toggles
  // between them via the tiny script at the bottom of the document.
  return `
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
html { -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Inter', Roboto, sans-serif;
  line-height: 1.6;
  min-height: 100vh;
  transition: background 160ms ease, color 160ms ease;
}
body[data-theme="dark"] { background: #0D0D14; color: #E2E0EC; }
body[data-theme="light"] { background: #FAFAFC; color: #1A1A24; }

.header {
  padding: 24px 32px;
  border-bottom: 1px solid transparent;
  position: sticky; top: 0; z-index: 10;
  backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px);
  display: flex; align-items: center; gap: 16px;
}
body[data-theme="dark"] .header { background: rgba(18,18,28,0.92); border-bottom-color: rgba(255,255,255,0.06); }
body[data-theme="light"] .header { background: rgba(250,250,252,0.92); border-bottom-color: rgba(0,0,0,0.06); }
.header .title { flex: 1; min-width: 0; }
.header h1 { font-size: 18px; font-weight: 600; margin-bottom: 4px; }
.header .meta {
  font-size: 12px; opacity: 0.55;
  display: flex; gap: 12px; flex-wrap: wrap;
}
.badge {
  display: inline-block;
  background: rgba(124,111,224,0.15);
  color: #7C6FE0;
  padding: 2px 8px; border-radius: 6px;
  font-size: 11px; font-weight: 500;
}
.theme-toggle {
  border: 1px solid transparent;
  background: rgba(124,111,224,0.12);
  color: #7C6FE0;
  padding: 6px 12px; border-radius: 8px;
  font: inherit; font-size: 12px; font-weight: 500;
  cursor: pointer;
  transition: background 120ms ease;
}
.theme-toggle:hover { background: rgba(124,111,224,0.2); }

.messages {
  max-width: 780px; margin: 0 auto;
  padding: 24px 20px 80px;
  display: flex; flex-direction: column; gap: 18px;
}
.message { display: flex; flex-direction: column; }
.message.user { align-items: flex-end; }
.message-meta { font-size: 11px; opacity: 0.4; margin-bottom: 6px; padding: 0 4px; }
.message-content {
  font-size: 14px; line-height: 1.65;
  border-radius: 16px; padding: 12px 18px;
  word-break: break-word; max-width: 88%;
}
.user-bubble {
  background: linear-gradient(135deg, #7C6FE0, #9F6FE0);
  color: white;
  border-radius: 16px 16px 4px 16px;
  box-shadow: 0 4px 20px rgba(124,111,224,0.25);
}
body[data-theme="dark"] .assistant-bubble {
  background: rgba(255,255,255,0.04);
  border: 1px solid rgba(255,255,255,0.06);
  border-radius: 16px 16px 16px 4px;
}
body[data-theme="light"] .assistant-bubble {
  background: #FFFFFF;
  border: 1px solid rgba(0,0,0,0.08);
  border-radius: 16px 16px 16px 4px;
  box-shadow: 0 1px 2px rgba(0,0,0,0.02);
}
.system-message .message-content {
  background: rgba(248,113,113,0.08);
  border: 1px solid rgba(248,113,113,0.14);
  font-size: 13px; opacity: 0.75; align-self: center; max-width: 92%;
}
.model-tag {
  display: inline-block; margin-left: 6px;
  background: rgba(124,111,224,0.12);
  color: #7C6FE0;
  padding: 1px 6px; border-radius: 4px;
  font-size: 10px;
}

.message-content p + p { margin-top: 10px; }
.message-content ul, .message-content ol { margin: 8px 0 8px 22px; }
.message-content li { margin: 2px 0; }
.message-content h1, .message-content h2, .message-content h3 {
  margin: 12px 0 6px; font-weight: 600;
}
.message-content h1 { font-size: 18px; }
.message-content h2 { font-size: 16px; }
.message-content h3 { font-size: 14px; }
.md-blockquote {
  margin: 8px 0;
  padding: 6px 14px;
  border-left: 3px solid rgba(124,111,224,0.4);
  opacity: 0.85;
}

.code-block {
  border-radius: 10px; margin: 10px 0;
  overflow: hidden; border: 1px solid transparent;
}
body[data-theme="dark"] .code-block { background: #16161E; border-color: rgba(255,255,255,0.06); }
body[data-theme="light"] .code-block { background: #F4F4F7; border-color: rgba(0,0,0,0.06); }
.code-header {
  padding: 6px 14px;
  font-size: 11px;
  font-weight: 500;
  text-transform: lowercase;
  border-bottom: 1px solid transparent;
}
body[data-theme="dark"] .code-header { opacity: 0.45; border-bottom-color: rgba(255,255,255,0.06); }
body[data-theme="light"] .code-header { opacity: 0.55; border-bottom-color: rgba(0,0,0,0.06); }
.code-block pre { padding: 12px 14px; overflow-x: auto; font-size: 13px; line-height: 1.5; }
.code-block code {
  font-family: 'SF Mono', 'Fira Code', 'Cascadia Code', 'JetBrains Mono', monospace;
}
.inline-code {
  padding: 2px 6px; border-radius: 4px;
  font-family: 'SF Mono', 'Fira Code', 'Cascadia Code', monospace;
  font-size: 0.9em;
}
body[data-theme="dark"] .inline-code { background: rgba(124,111,224,0.14); color: #B8B0F0; }
body[data-theme="light"] .inline-code { background: rgba(124,111,224,0.1); color: #5A4BC8; }

a { color: #7C6FE0; text-decoration: none; border-bottom: 1px solid rgba(124,111,224,0.3); }
a:hover { border-bottom-color: #7C6FE0; }

/* ── Syntax highlighting — trimmed highlight.js github + github-dark ── */
body[data-theme="dark"] .hljs { color: #c9d1d9; background: transparent; }
body[data-theme="dark"] .hljs-keyword,
body[data-theme="dark"] .hljs-selector-tag,
body[data-theme="dark"] .hljs-literal,
body[data-theme="dark"] .hljs-section,
body[data-theme="dark"] .hljs-link { color: #ff7b72; }
body[data-theme="dark"] .hljs-function .hljs-title,
body[data-theme="dark"] .hljs-title.function_ { color: #d2a8ff; }
body[data-theme="dark"] .hljs-string,
body[data-theme="dark"] .hljs-regexp,
body[data-theme="dark"] .hljs-addition { color: #a5d6ff; }
body[data-theme="dark"] .hljs-number,
body[data-theme="dark"] .hljs-variable,
body[data-theme="dark"] .hljs-template-variable,
body[data-theme="dark"] .hljs-meta { color: #79c0ff; }
body[data-theme="dark"] .hljs-comment,
body[data-theme="dark"] .hljs-quote { color: #8b949e; font-style: italic; }
body[data-theme="dark"] .hljs-attr,
body[data-theme="dark"] .hljs-attribute,
body[data-theme="dark"] .hljs-class .hljs-title { color: #7ee787; }

body[data-theme="light"] .hljs { color: #24292f; background: transparent; }
body[data-theme="light"] .hljs-keyword,
body[data-theme="light"] .hljs-selector-tag,
body[data-theme="light"] .hljs-literal,
body[data-theme="light"] .hljs-section,
body[data-theme="light"] .hljs-link { color: #cf222e; }
body[data-theme="light"] .hljs-function .hljs-title,
body[data-theme="light"] .hljs-title.function_ { color: #8250df; }
body[data-theme="light"] .hljs-string,
body[data-theme="light"] .hljs-regexp,
body[data-theme="light"] .hljs-addition { color: #0a3069; }
body[data-theme="light"] .hljs-number,
body[data-theme="light"] .hljs-variable,
body[data-theme="light"] .hljs-template-variable,
body[data-theme="light"] .hljs-meta { color: #0550ae; }
body[data-theme="light"] .hljs-comment,
body[data-theme="light"] .hljs-quote { color: #6e7781; font-style: italic; }
body[data-theme="light"] .hljs-attr,
body[data-theme="light"] .hljs-attribute,
body[data-theme="light"] .hljs-class .hljs-title { color: #116329; }

.footer {
  text-align: center; padding: 24px;
  font-size: 11px; opacity: 0.3;
  border-top: 1px solid rgba(128,128,128,0.1);
}

@media print {
  .header { position: static; backdrop-filter: none; -webkit-backdrop-filter: none; }
  .theme-toggle { display: none; }
  .messages { max-width: none; padding: 12px 0; }
  .message { page-break-inside: avoid; }
  .code-block { page-break-inside: avoid; }
  body[data-theme="dark"], body[data-theme="light"] {
    background: white; color: #111;
  }
  body[data-theme="dark"] .user-bubble, body[data-theme="light"] .user-bubble {
    box-shadow: none;
  }
}
  `.trim();
}

export function exportAsHtml(
  conversation: Conversation,
  options: ExportOptions = DEFAULT_OPTIONS,
): string {
  const title = escapeHtml(conversation.title);
  const date = formatTimestamp(conversation.createdAt);
  const model = escapeHtml(conversation.model);
  const messages = selectMessages(conversation, options);
  const messagesHtml = messages.map((m) => renderMessageHtml(m, options)).join("\n");

  const metaLine = options.includeMetadata
    ? `<div class="meta">
        <span>${date}</span>
        <span class="badge">${model}</span>
        <span>${messages.length} messages</span>
      </div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title} — Neur</title>
<style>${buildSnapshotCss()}</style>
</head>
<body data-theme="dark">
  <div class="header">
    <div class="title">
      <h1>${title}</h1>
      ${metaLine}
    </div>
    <button class="theme-toggle" type="button" aria-label="Toggle theme">Toggle theme</button>
  </div>
  <div class="messages">
    ${messagesHtml}
  </div>
  <div class="footer">Exported from Neur — local AI assistant</div>
  <script>
    (function () {
      var btn = document.querySelector('.theme-toggle');
      if (!btn) return;
      btn.addEventListener('click', function () {
        var cur = document.body.getAttribute('data-theme');
        document.body.setAttribute('data-theme', cur === 'dark' ? 'light' : 'dark');
      });
    })();
  </script>
</body>
</html>`;
}

/* ────────────────────────────────────────────────────────────
 * CSV export
 * ──────────────────────────────────────────────────────────── */

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportAsCsv(
  conversation: Conversation,
  options: ExportOptions = DEFAULT_OPTIONS,
): string {
  const messages = selectMessages(conversation, options);
  const headers = ["role"];
  if (options.includeTimestamps) headers.push("timestamp");
  headers.push("content");
  if (options.includeMetadata) headers.push("model");

  const rows = [headers.map(csvEscape).join(",")];
  for (const msg of messages) {
    const row: string[] = [msg.role];
    if (options.includeTimestamps) row.push(new Date(msg.timestamp).toISOString());
    row.push(msg.content);
    if (options.includeMetadata) row.push(msg.model ?? "");
    rows.push(row.map(csvEscape).join(","));
  }
  return rows.join("\n");
}

/* ────────────────────────────────────────────────────────────
 * PDF export — uses the browser print dialog ("Save as PDF")
 * ──────────────────────────────────────────────────────────── */

export async function exportAsPdf(
  conversation: Conversation,
  options: ExportOptions = DEFAULT_OPTIONS,
): Promise<void> {
  const html = exportAsHtml(conversation, options);
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  await new Promise<void>((resolve) => {
    iframe.addEventListener("load", () => resolve(), { once: true });
    iframe.srcdoc = html;
  });

  // Give the iframe a tick to paint so fonts settle before opening the dialog.
  await new Promise((r) => setTimeout(r, 120));

  const win = iframe.contentWindow;
  if (!win) {
    iframe.remove();
    throw new Error("iframe window unavailable");
  }

  // Clean up when the print dialog closes. `afterprint` fires on both
  // "Save as PDF" and "Cancel" paths. A long fallback handles browsers
  // that don't fire the event reliably.
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    iframe.remove();
  };
  win.addEventListener("afterprint", cleanup, { once: true });
  setTimeout(cleanup, 60_000);

  win.focus();
  win.print();
}

/* ────────────────────────────────────────────────────────────
 * Batch zip export
 * ──────────────────────────────────────────────────────────── */

export async function batchExportZip(
  conversations: Conversation[],
  format: Exclude<ExportFormat, "pdf">,
  options: ExportOptions = DEFAULT_OPTIONS,
): Promise<Uint8Array> {
  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const conv of conversations) {
    const base = sanitizeFilename(conv.title);
    let name = base;
    let counter = 2;
    while (usedNames.has(name)) {
      name = `${base}-${counter++}`;
    }
    usedNames.add(name);

    let content: string;
    let ext: string;
    if (format === "markdown") {
      content = exportAsMarkdown(conv, options);
      ext = "md";
    } else if (format === "html") {
      content = exportAsHtml(conv, options);
      ext = "html";
    } else {
      content = exportAsCsv(conv, options);
      ext = "csv";
    }
    zip.file(`${name}.${ext}`, content);
  }

  return zip.generateAsync({ type: "uint8array" });
}

/* ────────────────────────────────────────────────────────────
 * File saving — Tauri dialog → fs; falls back to browser download
 * ──────────────────────────────────────────────────────────── */

export type SaveResult = "saved" | "cancelled";

async function tauriSave(
  content: string | Uint8Array,
  filename: string,
): Promise<SaveResult> {
  const dialog = await import("@tauri-apps/plugin-dialog");
  const fs = await import("@tauri-apps/plugin-fs");
  const ext = filename.split(".").pop() ?? "txt";
  const path = await dialog.save({
    defaultPath: filename,
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
  });
  if (!path) return "cancelled";
  if (typeof content === "string") {
    await fs.writeTextFile(path, content);
  } else {
    await fs.writeFile(path, content);
  }
  return "saved";
}

function browserDownload(
  content: string | Uint8Array,
  filename: string,
  mimeType: string,
): void {
  const blob =
    typeof content === "string"
      ? new Blob([content], { type: mimeType })
      : new Blob([new Uint8Array(content)], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 100);
}

/**
 * Save content via Tauri dialog when available, or browser download otherwise.
 * Returns "cancelled" when the user closes the save dialog without picking a path.
 * Throws on real filesystem errors so callers can surface them.
 */
export async function saveFile(
  content: string | Uint8Array,
  filename: string,
  mimeType: string,
): Promise<SaveResult> {
  const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
  if (inTauri) {
    return tauriSave(content, filename);
  }
  browserDownload(content, filename, mimeType);
  return "saved";
}

/* ────────────────────────────────────────────────────────────
 * MIME helpers
 * ──────────────────────────────────────────────────────────── */

export function mimeTypeFor(format: ExportFormat): string {
  switch (format) {
    case "markdown":
      return "text/markdown;charset=utf-8";
    case "html":
      return "text/html;charset=utf-8";
    case "csv":
      return "text/csv;charset=utf-8";
    case "pdf":
      return "application/pdf";
  }
}

export function extensionFor(format: ExportFormat): string {
  switch (format) {
    case "markdown":
      return "md";
    case "html":
      return "html";
    case "csv":
      return "csv";
    case "pdf":
      return "pdf";
  }
}
