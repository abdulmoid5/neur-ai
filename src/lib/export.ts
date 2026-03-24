import type { Conversation, Message } from "../types/chat";

/* ────────────────────────────────────────────────────────────
 * Markdown Export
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

export function exportAsMarkdown(conversation: Conversation): string {
  const lines: string[] = [];

  // Metadata header
  lines.push(`# ${conversation.title}`);
  lines.push("");
  lines.push(`- **Date:** ${formatTimestamp(conversation.createdAt)}`);
  lines.push(`- **Model:** ${conversation.model}`);
  if (conversation.personaId) {
    lines.push(`- **Persona:** ${conversation.personaId}`);
  }
  lines.push(`- **Messages:** ${conversation.messages.filter((m) => !m.isError).length}`);
  lines.push("");
  lines.push("---");
  lines.push("");

  for (const msg of conversation.messages) {
    if (msg.isError) continue;

    const role = msg.role === "user" ? "You" : msg.role === "assistant" ? "Assistant" : "System";
    const time = formatTimestamp(msg.timestamp);

    lines.push(`### ${role}`);
    lines.push(`*${time}*`);
    lines.push("");
    lines.push(msg.content);
    lines.push("");
  }

  return lines.join("\n");
}

/* ────────────────────────────────────────────────────────────
 * HTML Export
 * ──────────────────────────────────────────────────────────── */

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Simple markdown-to-HTML for export (handles code blocks, inline code, bold, italic, links, lists) */
function simpleMarkdownToHtml(md: string): string {
  let html = escapeHtml(md);

  // Fenced code blocks: ```lang\n...\n```
  html = html.replace(
    /```(\w*)\n([\s\S]*?)```/g,
    (_match, lang, code) => {
      const langClass = lang ? ` class="language-${lang}"` : "";
      const langLabel = lang ? `<div class="code-lang">${lang}</div>` : "";
      return `<div class="code-block">${langLabel}<pre><code${langClass}>${code.trim()}</code></pre></div>`;
    }
  );

  // Inline code
  html = html.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');

  // Bold
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

  // Italic
  html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");

  // Links
  html = html.replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );

  // Line breaks → <br>, but skip inside <pre> blocks
  const parts = html.split(/(<div class="code-block">[\s\S]*?<\/div>)/g);
  html = parts
    .map((part) => {
      if (part.startsWith('<div class="code-block">')) return part;
      return part.replace(/\n/g, "<br>");
    })
    .join("");

  return html;
}

function renderMessageHtml(msg: Message): string {
  const isUser = msg.role === "user";
  const isSystem = msg.role === "system";
  const time = formatTimestamp(msg.timestamp);
  const content = simpleMarkdownToHtml(msg.content);

  if (isSystem) {
    return `
    <div class="message system-message">
      <div class="message-meta">System &middot; ${time}</div>
      <div class="message-content">${content}</div>
    </div>`;
  }

  const align = isUser ? "flex-end" : "flex-start";
  const bubbleClass = isUser ? "user-bubble" : "assistant-bubble";
  const label = isUser ? "You" : "Assistant";

  return `
    <div class="message" style="align-items:${align}">
      <div class="message-meta">${label} &middot; ${time}${msg.model ? ` &middot; ${escapeHtml(msg.model)}` : ""}</div>
      <div class="message-content ${bubbleClass}">${content}</div>
    </div>`;
}

export function exportAsHtml(conversation: Conversation): string {
  const title = escapeHtml(conversation.title);
  const date = formatTimestamp(conversation.createdAt);
  const model = escapeHtml(conversation.model);

  const messagesHtml = conversation.messages
    .filter((m) => !m.isError)
    .map(renderMessageHtml)
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title} — Neur</title>
<style>
  /* ── Reset & Base ── */
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Inter', Roboto, sans-serif;
    background: #0D0D14;
    color: #E2E0EC;
    line-height: 1.6;
    padding: 0;
    min-height: 100vh;
  }

  /* ── Header ── */
  .header {
    background: rgba(18, 18, 28, 0.95);
    border-bottom: 1px solid rgba(255,255,255,0.06);
    padding: 24px 32px;
    position: sticky;
    top: 0;
    z-index: 10;
    backdrop-filter: blur(20px);
  }
  .header h1 {
    font-size: 20px;
    font-weight: 600;
    color: #E2E0EC;
    margin-bottom: 6px;
  }
  .header .meta {
    font-size: 12px;
    color: rgba(255,255,255,0.4);
    display: flex;
    gap: 16px;
    flex-wrap: wrap;
  }
  .header .meta span {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .badge {
    display: inline-block;
    background: rgba(124,111,224,0.15);
    color: #7C6FE0;
    padding: 2px 8px;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 500;
  }

  /* ── Messages ── */
  .messages {
    max-width: 760px;
    margin: 0 auto;
    padding: 24px 20px 60px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .message {
    display: flex;
    flex-direction: column;
  }
  .message-meta {
    font-size: 11px;
    color: rgba(255,255,255,0.35);
    margin-bottom: 6px;
    padding: 0 4px;
  }
  .message-content {
    font-size: 14px;
    line-height: 1.65;
    border-radius: 16px;
    padding: 12px 18px;
    word-break: break-word;
    max-width: 85%;
  }

  /* User bubble */
  .user-bubble {
    background: linear-gradient(135deg, #7C6FE0, #9F6FE0);
    color: white;
    border-radius: 16px 16px 4px 16px;
    align-self: flex-end;
    box-shadow: 0 4px 20px rgba(124,111,224,0.25);
  }

  /* Assistant bubble */
  .assistant-bubble {
    background: rgba(255,255,255,0.04);
    border: 1px solid rgba(255,255,255,0.06);
    border-radius: 16px 16px 16px 4px;
    align-self: flex-start;
  }

  /* System message */
  .system-message .message-content {
    background: rgba(248,113,113,0.06);
    border: 1px solid rgba(248,113,113,0.12);
    font-size: 13px;
    color: rgba(255,255,255,0.6);
    align-self: center;
    max-width: 90%;
  }

  /* ── Code ── */
  .code-block {
    background: #16161E;
    border: 1px solid rgba(255,255,255,0.06);
    border-radius: 10px;
    margin: 10px 0;
    overflow: hidden;
  }
  .code-lang {
    padding: 6px 14px;
    font-size: 11px;
    color: rgba(255,255,255,0.35);
    border-bottom: 1px solid rgba(255,255,255,0.06);
    font-weight: 500;
    text-transform: lowercase;
  }
  .code-block pre {
    padding: 14px;
    overflow-x: auto;
    font-size: 13px;
    line-height: 1.5;
  }
  .code-block code {
    font-family: 'SF Mono', 'Fira Code', 'Cascadia Code', 'JetBrains Mono', monospace;
    color: #C8C3DC;
  }
  .inline-code {
    background: rgba(124,111,224,0.12);
    color: #B8B0F0;
    padding: 2px 6px;
    border-radius: 4px;
    font-family: 'SF Mono', 'Fira Code', 'Cascadia Code', monospace;
    font-size: 0.9em;
  }

  /* ── Links ── */
  a {
    color: #7C6FE0;
    text-decoration: none;
    border-bottom: 1px solid rgba(124,111,224,0.3);
  }
  a:hover {
    border-bottom-color: #7C6FE0;
  }

  /* ── Typography ── */
  strong { font-weight: 600; }
  em { font-style: italic; }

  /* ── Footer ── */
  .footer {
    text-align: center;
    padding: 24px;
    font-size: 11px;
    color: rgba(255,255,255,0.2);
    border-top: 1px solid rgba(255,255,255,0.04);
  }
</style>
</head>
<body>
  <div class="header">
    <h1>${title}</h1>
    <div class="meta">
      <span>${date}</span>
      <span><span class="badge">${model}</span></span>
      <span>${conversation.messages.filter((m) => !m.isError).length} messages</span>
    </div>
  </div>

  <div class="messages">
    ${messagesHtml}
  </div>

  <div class="footer">
    Exported from Neur — local AI assistant
  </div>
</body>
</html>`;
}

/* ────────────────────────────────────────────────────────────
 * File saving utility
 * ──────────────────────────────────────────────────────────── */

export async function saveFile(content: string, filename: string, mimeType: string): Promise<boolean> {
  try {
    // Try Tauri dialog + fs APIs first (optional deps — may not be installed)
    const dialogMod = "@tauri-apps/" + "plugin-dialog";
    const fsMod = "@tauri-apps/" + "plugin-fs";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dialog: any = await (Function("m", "return import(m)")(dialogMod));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fs: any = await (Function("m", "return import(m)")(fsMod));
    const ext = filename.split(".").pop() ?? "txt";
    const path = await dialog.save({
      defaultPath: filename,
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
    });
    if (!path) return false; // user cancelled
    await fs.writeTextFile(path, content);
    return true;
  } catch {
    // Fallback: browser download (works in dev mode and when Tauri plugins are absent)
    const blob = new Blob([content], { type: mimeType });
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
    return true;
  }
}
