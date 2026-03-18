import { X, FileText } from "lucide-react";
import type { Attachment } from "../types/chat";

interface Props {
  attachments: Attachment[];
  onRemove: (id: string) => void;
}

export function AttachmentStrip({ attachments, onRemove }: Props) {
  if (attachments.length === 0) return null;

  const formatSize = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)}KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  };

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 6,
        padding: "8px 12px 0",
      }}
    >
      {attachments.map((att) => (
        <div
          key={att.id}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            height: 32,
            padding: "0 8px",
            background: "var(--bg-tertiary)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-md)",
            maxWidth: 200,
            position: "relative",
          }}
        >
          {att.type === "image" ? (
            <img
              src={`data:${att.mimeType};base64,${att.data}`}
              style={{
                width: 20,
                height: 20,
                objectFit: "cover",
                borderRadius: 3,
                flexShrink: 0,
              }}
            />
          ) : (
            <FileText
              size={14}
              color="var(--accent)"
              style={{ flexShrink: 0 }}
            />
          )}

          <span
            style={{
              fontSize: 12,
              color: "var(--text-secondary)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              flex: 1,
            }}
          >
            {att.name}
          </span>

          <span
            style={{
              fontSize: 10,
              color: "var(--text-muted)",
              flexShrink: 0,
            }}
          >
            {formatSize(att.size)}
          </span>

          <button
            onClick={() => onRemove(att.id)}
            style={{
              width: 14,
              height: 14,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "transparent",
              border: "none",
              color: "var(--text-muted)",
              cursor: "default",
              flexShrink: 0,
              padding: 0,
              transition: "color 80ms ease",
            }}
            onMouseEnter={(e) =>
              (e.currentTarget.style.color = "var(--danger)")
            }
            onMouseLeave={(e) =>
              (e.currentTarget.style.color = "var(--text-muted)")
            }
          >
            <X size={11} />
          </button>
        </div>
      ))}
    </div>
  );
}
