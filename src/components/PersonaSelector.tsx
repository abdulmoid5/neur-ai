import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, Check } from "lucide-react";
import { usePersonaStore } from "../stores/personaStore";
import { useChatStore } from "../stores/chatStore";

export function PersonaSelector() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  const { personas, activePersonaId, setActivePersona } = usePersonaStore();
  const { activeConversation, setConversationPersona } = useChatStore();

  const conv = activeConversation();
  const currentPersonaId = conv?.personaId ?? activePersonaId;
  const currentPersona = personas.find((p) => p.id === currentPersonaId);

  const openDropdown = useCallback(() => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setPos({ top: rect.bottom + 4, left: rect.left });
    }
    setOpen(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open]);

  const handleSelect = (id: string) => {
    setActivePersona(id);
    if (conv) {
      setConversationPersona(conv.id, id);
    }
    setOpen(false);
  };

  return (
    <>
      <button
        ref={triggerRef}
        onClick={() => (open ? setOpen(false) : openDropdown())}
        style={{
          height: 32,
          padding: "0 10px",
          borderRadius: "var(--radius-md)",
          display: "flex",
          alignItems: "center",
          gap: 6,
          cursor: "default",
          border: "1px solid var(--border)",
          backgroundColor: open ? "var(--bg-active)" : "rgba(255,255,255,0.04)",
          transition: "all 100ms ease",
        }}
        onMouseEnter={(e) => {
          if (!open) {
            e.currentTarget.style.backgroundColor = "rgba(124,111,224,0.1)";
            e.currentTarget.style.borderColor = "rgba(124,111,224,0.3)";
          }
        }}
        onMouseLeave={(e) => {
          if (!open) {
            e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.04)";
            e.currentTarget.style.borderColor = "var(--border)";
          }
        }}
        title="Switch persona"
      >
        <span style={{ fontSize: 14, lineHeight: 1 }}>{currentPersona?.icon ?? "🧠"}</span>
        <span
          style={{
            fontSize: 12,
            color: "var(--text-primary)",
            fontWeight: 500,
            maxWidth: 120,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {currentPersona?.name ?? "Assistant"}
        </span>
        <ChevronDown
          size={10}
          style={{
            color: "var(--text-muted)",
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 120ms ease",
          }}
        />
      </button>

      <AnimatePresence>
        {open &&
          createPortal(
            <>
              <div
                onClick={() => setOpen(false)}
                style={{ position: "fixed", inset: 0, zIndex: 100, background: "transparent" }}
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: -4 }}
                transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
                style={{
                  position: "fixed",
                  top: pos.top,
                  left: pos.left,
                  zIndex: 101,
                  width: 280,
                  maxHeight: 360,
                  overflowY: "auto",
                  background: "rgba(18,18,28,0.95)",
                  backdropFilter: "blur(20px)",
                  WebkitBackdropFilter: "blur(20px)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-xl)",
                  boxShadow: "0 16px 48px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.04)",
                  padding: 6,
                }}
              >
                {personas.map((persona) => {
                  const isActive = persona.id === currentPersonaId;
                  return (
                    <div
                      key={persona.id}
                      onClick={() => handleSelect(persona.id)}
                      style={{
                        padding: "8px 10px",
                        borderRadius: "var(--radius-md)",
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        cursor: "default",
                        background: isActive ? "rgba(124,111,224,0.12)" : "transparent",
                        border: isActive ? "1px solid rgba(124,111,224,0.2)" : "1px solid transparent",
                        transition: "background 80ms ease",
                      }}
                      onMouseEnter={(e) => {
                        if (!isActive) e.currentTarget.style.background = "rgba(255,255,255,0.04)";
                      }}
                      onMouseLeave={(e) => {
                        if (!isActive) e.currentTarget.style.background = "transparent";
                      }}
                    >
                      <span style={{ fontSize: 18, lineHeight: 1, flexShrink: 0 }}>{persona.icon}</span>
                      <div style={{ flex: 1, overflow: "hidden", minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--text-primary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {persona.name}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginTop: 1 }}>
                          {persona.description}
                        </div>
                      </div>
                      {isActive && <Check size={13} style={{ color: "var(--accent)", flexShrink: 0 }} />}
                    </div>
                  );
                })}
              </motion.div>
            </>,
            document.body
          )}
      </AnimatePresence>
    </>
  );
}
