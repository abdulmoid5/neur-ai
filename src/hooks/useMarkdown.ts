import { marked, Renderer, type Tokens } from "marked";
import hljs from "highlight.js";
import { useCallback } from "react";

// Configure once at module level
const renderer = new Renderer();

renderer.code = function ({
  text,
  lang,
}: Tokens.Code): string {
  const language =
    lang && hljs.getLanguage(lang) ? lang : "plaintext";
  let highlighted: string;
  try {
    highlighted = hljs.highlight(text, { language }).value;
  } catch {
    highlighted = text;
  }
  const langLabel = lang ? lang.toLowerCase() : "text";
  const escapedCode = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

  // CSV code blocks get an extra "Download CSV" button
  const isCsv = langLabel === "csv";
  const downloadBtn = isCsv
    ? `<button class="download-csv-btn" data-csv="${escapedCode}">Download CSV</button>`
    : "";

  return `<div class="code-block">
    <div class="code-header">
      <span class="code-lang">${langLabel}</span>
      <div style="display:flex;gap:6px;align-items:center">
        ${downloadBtn}
        <button class="copy-btn" data-code="${escapedCode}">Copy</button>
      </div>
    </div>
    <pre><code class="hljs language-${language}">${highlighted}</code></pre>
  </div>`;
};

renderer.codespan = function ({ text }: Tokens.Codespan): string {
  return `<code class="inline-code">${text}</code>`;
};

renderer.blockquote = function ({ tokens }: Tokens.Blockquote): string {
  const body = this.parser.parse(tokens);
  return `<blockquote class="md-blockquote">${body}</blockquote>`;
};

// Auto-link bare URLs that marked doesn't catch
const autoLinkExtension = {
  extensions: [
    {
      name: "autolink" as const,
      level: "inline" as const,
      start(src: string) {
        return src.match(/https?:\/\//)?.index;
      },
      tokenizer(src: string) {
        const match = src.match(
          /^(https?:\/\/[^\s<>\])"'`,;]+[^\s<>\])"'`,;.!?])/
        );
        if (match) {
          return {
            type: "autolink",
            raw: match[0],
            href: match[0],
          };
        }
        return undefined;
      },
      renderer(token: { href: string }) {
        const href = token.href
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#39;");
        let label: string;
        try {
          label = new URL(token.href).hostname;
        } catch {
          label = token.href;
        }
        // Escape label too
        label = label
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        return `<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;
      },
    },
  ],
};

marked.use(autoLinkExtension);
marked.use({ renderer, breaks: true, gfm: true });

export function useMarkdown() {
  const render = useCallback((content: string): string => {
    try {
      return marked.parse(content) as string;
    } catch {
      return content;
    }
  }, []);
  return render;
}
