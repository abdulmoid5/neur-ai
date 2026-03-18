import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useUIStore } from "../stores/uiStore";

export function ToastContainer() {
  const { toasts } = useUIStore();

  const borderColor = (type: string) =>
    type === "success"
      ? "var(--success)"
      : type === "error"
        ? "var(--danger)"
        : "var(--border)";

  return createPortal(
    <div
      style={{
        position: "fixed",
        bottom: 20,
        right: 20,
        zIndex: 500,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        gap: 8,
        pointerEvents: "none",
      }}
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.96 }}
            transition={{ duration: 0.14, ease: "easeOut" }}
            style={{
              background: "var(--bg-tertiary)",
              border: "1px solid var(--border)",
              borderLeft: `3px solid ${borderColor(toast.type)}`,
              borderRadius: "var(--radius-md)",
              padding: "8px 14px",
              fontSize: 12,
              color: "var(--text-primary)",
              boxShadow: "0 4px 16px rgba(0,0,0,0.45)",
              whiteSpace: "nowrap",
              userSelect: "none",
            }}
          >
            {toast.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>,
    document.body
  );
}
