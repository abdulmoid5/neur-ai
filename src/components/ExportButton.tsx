import { useState } from "react";
import { Download } from "lucide-react";
import { ExportDialog } from "./ExportDialog";
import type { Conversation } from "../types/chat";

interface ExportButtonProps {
  conversation: Conversation;
}

export function ExportButton({ conversation }: ExportButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        style={{
          width: 32,
          height: 32,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: "var(--radius-md)",
          background: "transparent",
          border: "1px solid transparent",
          color: "var(--text-muted)",
          cursor: "default",
          transition: "all 100ms ease",
          flexShrink: 0,
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = "rgba(124,111,224,0.08)";
          e.currentTarget.style.borderColor = "rgba(124,111,224,0.15)";
          e.currentTarget.style.color = "var(--text-secondary)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = "transparent";
          e.currentTarget.style.borderColor = "transparent";
          e.currentTarget.style.color = "var(--text-muted)";
        }}
        title="Export conversation"
        aria-label="Export conversation"
      >
        <Download size={14} />
      </button>

      {open && (
        <ExportDialog onClose={() => setOpen(false)} conversation={conversation} />
      )}
    </>
  );
}
