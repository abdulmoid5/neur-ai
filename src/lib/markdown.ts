import { Marked, Renderer, type Tokens } from "marked";
import hljs from "highlight.js";

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface MarkdownOptions {
  /** Render Copy (and CSV Download for csv blocks) buttons in the code header. */
  interactiveButtons?: boolean;
}

function buildMarked(options: MarkdownOptions): Marked {
  const renderer = new Renderer();

  renderer.code = function ({ text, lang }: Tokens.Code): string {
    const language = lang && hljs.getLanguage(lang) ? lang : "plaintext";
    let highlighted: string;
    try {
      highlighted = hljs.highlight(text, { language }).value;
    } catch {
      highlighted = escapeHtml(text);
    }
    const langLabel = lang ? lang.toLowerCase() : "text";

    let headerRight = "";
    if (options.interactiveButtons) {
      const escapedCode = escapeHtml(text);
      const csvBtn =
        langLabel === "csv"
          ? `<button class="download-csv-btn" data-csv="${escapedCode}">Download CSV</button>`
          : "";
      headerRight = `<div style="display:flex;gap:6px;align-items:center">${csvBtn}<button class="copy-btn" data-code="${escapedCode}">Copy</button></div>`;
    }

    return `<div class="code-block">
      <div class="code-header">
        <span class="code-lang">${escapeHtml(langLabel)}</span>
        ${headerRight}
      </div>
      <pre><code class="hljs language-${escapeHtml(language)}">${highlighted}</code></pre>
    </div>`;
  };

  renderer.codespan = function ({ text }: Tokens.Codespan): string {
    return `<code class="inline-code">${text}</code>`;
  };

  renderer.blockquote = function ({ tokens }: Tokens.Blockquote): string {
    const body = this.parser.parse(tokens);
    return `<blockquote class="md-blockquote">${body}</blockquote>`;
  };

  const instance = new Marked({ renderer, breaks: true, gfm: true });

  // Auto-link bare URLs that marked doesn't catch.
  instance.use({
    extensions: [
      {
        name: "autolink",
        level: "inline",
        start(src: string) {
          return src.match(/https?:\/\//)?.index;
        },
        tokenizer(src: string) {
          const match = src.match(
            /^(https?:\/\/[^\s<>\])"'`,;]+[^\s<>\])"'`,;.!?])/,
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
        renderer(token) {
          const href = (token as unknown as { href: string }).href;
          const escaped = escapeHtml(href);
          let label: string;
          try {
            label = new URL(href).hostname;
          } catch {
            label = href;
          }
          return `<a href="${escaped}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
        },
      },
    ],
  });

  return instance;
}

// Two singleton instances: one for the live app (with Copy / CSV buttons),
// one for static exports (buttons would be dead in an exported file).
const liveMarked = buildMarked({ interactiveButtons: true });
const staticMarked = buildMarked({ interactiveButtons: false });

export function renderMarkdown(content: string, options: MarkdownOptions = {}): string {
  const m = options.interactiveButtons ? liveMarked : staticMarked;
  try {
    return m.parse(content) as string;
  } catch {
    return escapeHtml(content);
  }
}
