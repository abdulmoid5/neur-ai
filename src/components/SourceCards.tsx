import type { SearchSource } from "../types/chat";

function getFavicon(url: string): string {
  try {
    const { hostname } = new URL(url);
    return `https://www.google.com/s2/favicons?domain=${hostname}&sz=16`;
  } catch {
    return "";
  }
}

function getDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function SourceCards({ sources }: { sources: SearchSource[] }) {
  if (!sources || sources.length === 0) return null;

  return (
    <div
      style={{
        marginTop: 12,
        display: "flex",
        flexDirection: "column",
        gap: 6,
      }}
    >
      <div
        style={{
          fontSize: 11,
          color: "var(--text-muted)",
          fontWeight: 500,
          letterSpacing: 0.3,
          textTransform: "uppercase",
          marginBottom: 2,
        }}
      >
        Sources
      </div>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 6,
        }}
      >
        {sources.map((source, i) => (
          <a
            key={i}
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            title={source.title}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "5px 10px",
              background: "rgba(255,255,255,0.03)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              fontSize: 12,
              color: "var(--text-secondary)",
              textDecoration: "none",
              maxWidth: 220,
              overflow: "hidden",
              transition: "border-color 80ms ease, color 80ms ease, background 80ms ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = "rgba(124,111,224,0.3)";
              e.currentTarget.style.color = "var(--text-primary)";
              e.currentTarget.style.background = "rgba(124,111,224,0.06)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = "var(--border)";
              e.currentTarget.style.color = "var(--text-secondary)";
              e.currentTarget.style.background = "rgba(255,255,255,0.03)";
            }}
          >
            <span
              style={{
                fontSize: 11,
                color: "var(--text-muted)",
                flexShrink: 0,
                fontFamily: "Geist Mono, monospace",
              }}
            >
              [{i + 1}]
            </span>
            <img
              src={getFavicon(source.url)}
              width={12}
              height={12}
              style={{ flexShrink: 0, borderRadius: 2 }}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
            <span
              style={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {getDomain(source.url)}
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}
