import { useEffect, useRef } from "react";

interface Props {
  html: string;
  isStreaming?: boolean;
}

export function MessageContent({ html, isStreaming }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;

    const handlers: Array<{
      btn: HTMLButtonElement;
      handler: () => void;
    }> = [];

    // Copy buttons
    const copyButtons =
      container.querySelectorAll<HTMLButtonElement>(".copy-btn");

    copyButtons.forEach((btn) => {
      const handler = () => {
        const rawCode = btn.dataset.code ?? "";
        const decoded = rawCode
          .replace(/&amp;/g, "&")
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">");
        navigator.clipboard.writeText(decoded).catch(() => {});
        btn.textContent = "Copied!";
        btn.classList.add("copied");
        setTimeout(() => {
          btn.textContent = "Copy";
          btn.classList.remove("copied");
        }, 1500);
      };
      btn.addEventListener("click", handler);
      handlers.push({ btn, handler });
    });

    // Download CSV buttons
    const csvButtons =
      container.querySelectorAll<HTMLButtonElement>(".download-csv-btn");

    csvButtons.forEach((btn) => {
      const handler = () => {
        const rawCsv = btn.dataset.csv ?? "";
        const decoded = rawCsv
          .replace(/&amp;/g, "&")
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">");
        const blob = new Blob([decoded], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `neur-export-${Date.now()}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        btn.textContent = "Downloaded!";
        setTimeout(() => {
          btn.textContent = "Download CSV";
        }, 1500);
      };
      btn.addEventListener("click", handler);
      handlers.push({ btn, handler });
    });

    return () => {
      handlers.forEach(({ btn, handler }) => {
        btn.removeEventListener("click", handler);
      });
    };
  }, [html]);

  return (
    <div style={{ position: "relative" }}>
      <div
        ref={ref}
        className="md-content selectable"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {isStreaming && <span className="streaming-cursor" />}
    </div>
  );
}
