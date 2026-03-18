import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Cpu,
  Brain,
  Code2,
  Zap,
  ChevronDown,
  Check,
  X,
} from "lucide-react";
import { useModelStore } from "../stores/modelStore";
import {
  CATEGORY_ORDER,
  CATEGORY_LABELS,
  getModelsByCategory,
  getModelDef,
  isModelDownloaded,
} from "../lib/models";
import type { ModelCategory, ModelDef } from "../lib/models";
import type { OllamaModel } from "../lib/llm-client";

const CATEGORY_ICONS: Record<ModelCategory, React.ElementType> = {
  reasoning: Brain,
  coding: Code2,
  fast: Zap,
};

const CATEGORY_COLORS: Record<ModelCategory, string> = {
  reasoning: "var(--accent)",
  coding: "var(--success)",
  fast: "var(--warning)",
};

export function ModelSelector() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  const {
    selectedModelId,
    downloadedModels,
    pullingModels,
    setSelectedModel,
    refreshModels,
    pullModel,
    cancelPull,
  } = useModelStore();

  const openDropdown = useCallback(() => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setPos({ top: rect.bottom + 4, left: rect.left });
    }
    setOpen(true);
    refreshModels();
  }, [refreshModels]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open]);

  const modelDef = getModelDef(selectedModelId);
  const displayName = modelDef?.displayName ?? modelDef?.name ?? selectedModelId;

  return (
    <>
      <button
        ref={triggerRef}
        data-model-selector=""
        onClick={() => (open ? setOpen(false) : openDropdown())}
        style={{
          height: 32,
          padding: "0 12px",
          borderRadius: "var(--radius-md)",
          display: "flex",
          alignItems: "center",
          gap: 8,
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
      >
        <Cpu size={13} style={{ color: "var(--accent)" }} />
        <span
          style={{
            fontSize: 12,
            color: "var(--text-primary)",
            fontWeight: 500,
            maxWidth: 140,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {displayName}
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
            <Dropdown
              pos={pos}
              selectedModelId={selectedModelId}
              downloadedModels={downloadedModels}
              pullingModels={pullingModels}
              onSelect={(id) => {
                setSelectedModel(id);
                setOpen(false);
              }}
              onPull={pullModel}
              onCancelPull={cancelPull}
              onClose={() => setOpen(false)}
            />,
            document.body
          )}
      </AnimatePresence>
    </>
  );
}

interface DropdownProps {
  pos: { top: number; left: number };
  selectedModelId: string;
  downloadedModels: OllamaModel[];
  pullingModels: Record<string, { percent: number }>;
  onSelect: (id: string) => void;
  onPull: (id: string) => Promise<void>;
  onCancelPull: (id: string) => void;
  onClose: () => void;
}

function Dropdown({
  pos,
  selectedModelId,
  downloadedModels,
  pullingModels,
  onSelect,
  onPull,
  onCancelPull,
  onClose,
}: DropdownProps) {
  return (
    <>
      {/* Overlay */}
      <div
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 100,
          background: "transparent",
        }}
      />

      {/* Panel */}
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
          width: 300,
          background: "rgba(18,18,28,0.95)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-xl)",
          boxShadow:
            "0 16px 48px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.04)",
          padding: 6,
          overflow: "hidden",
        }}
      >
        {CATEGORY_ORDER.map((cat, catIdx) => {
          const models = getModelsByCategory(cat);
          return (
            <div key={cat}>
              <div
                style={{
                  padding: "6px 10px",
                  marginTop: catIdx > 0 ? 4 : 0,
                  fontSize: 10,
                  fontWeight: 600,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "var(--text-muted)",
                }}
              >
                {CATEGORY_LABELS[cat]}
              </div>
              {models.map((model) => (
                <ModelRow
                  key={model.id}
                  model={model}
                  selected={model.id === selectedModelId}
                  downloaded={isModelDownloaded(model.id, downloadedModels)}
                  pulling={pullingModels[model.id]}
                  onSelect={() => onSelect(model.id)}
                  onPull={() => onPull(model.id)}
                  onCancelPull={() => onCancelPull(model.id)}
                />
              ))}
            </div>
          );
        })}
      </motion.div>
    </>
  );
}

interface ModelRowProps {
  model: ModelDef;
  selected: boolean;
  downloaded: boolean;
  pulling?: { percent: number };
  onSelect: () => void;
  onPull: () => void;
  onCancelPull: () => void;
}

function ModelRow({
  model,
  selected,
  downloaded,
  pulling,
  onSelect,
  onPull,
  onCancelPull,
}: ModelRowProps) {
  const Icon = CATEGORY_ICONS[model.category];
  const isActive = selected && downloaded;

  return (
    <div
      onClick={() => {
        if (downloaded) onSelect();
      }}
      style={{
        height: 48,
        padding: "0 10px",
        borderRadius: "var(--radius-md)",
        display: "flex",
        alignItems: "center",
        gap: 10,
        cursor: "default",
        background: isActive ? "rgba(124,111,224,0.12)" : "transparent",
        border: isActive ? "1px solid rgba(124,111,224,0.2)" : "1px solid transparent",
        opacity: !downloaded && !pulling ? 0.7 : 1,
        transition: "background 80ms ease",
      }}
      onMouseEnter={(e) => {
        if (!isActive)
          e.currentTarget.style.background = "rgba(255,255,255,0.04)";
      }}
      onMouseLeave={(e) => {
        if (!isActive)
          e.currentTarget.style.background = "transparent";
      }}
    >
      <Icon
        size={16}
        style={{
          color: isActive
            ? CATEGORY_COLORS[model.category]
            : "var(--text-muted)",
          flexShrink: 0,
        }}
      />

      <div style={{ flex: 1, overflow: "hidden", minWidth: 0 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <span
            style={{
              fontSize: 13,
              fontWeight: 500,
              color: "var(--text-primary)",
              whiteSpace: "nowrap",
            }}
          >
            {model.displayName ?? model.name}
          </span>
          {model.badge && (
            <span
              style={{
                fontSize: 10,
                color: "var(--accent)",
                backgroundColor: "var(--accent-subtle)",
                borderRadius: "var(--radius-xs)",
                padding: "1px 5px",
                lineHeight: 1.6,
                whiteSpace: "nowrap",
              }}
            >
              {model.badge}
            </span>
          )}
        </div>
        <div
          style={{
            fontSize: 11,
            color: "var(--text-muted)",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            marginTop: 1,
          }}
        >
          {model.description}
        </div>
      </div>

      <div
        style={{
          marginLeft: "auto",
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          gap: 6,
        }}
      >
        {pulling ? (
          <>
            <span style={{ fontSize: 10, color: "var(--text-muted)" }}>
              {pulling.percent}%
            </span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onCancelPull();
              }}
              style={{
                background: "none",
                border: "none",
                padding: 2,
                cursor: "default",
                display: "flex",
                alignItems: "center",
              }}
              onMouseEnter={(e) => {
                const svg = e.currentTarget.querySelector("svg") as SVGElement;
                if (svg) svg.style.color = "var(--danger)";
              }}
              onMouseLeave={(e) => {
                const svg = e.currentTarget.querySelector("svg") as SVGElement;
                if (svg) svg.style.color = "var(--text-muted)";
              }}
            >
              <X
                size={12}
                style={{
                  color: "var(--text-muted)",
                  transition: "color 80ms ease",
                }}
              />
            </button>
          </>
        ) : downloaded ? (
          <>
            <span style={{ fontSize: 10, color: "var(--text-muted)" }}>
              {model.sizeGb} GB
            </span>
            {selected && (
              <Check size={13} style={{ color: "var(--accent)" }} />
            )}
          </>
        ) : (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onPull();
            }}
            style={{
              fontSize: 11,
              padding: "2px 8px",
              height: 22,
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-xs)",
              background: "transparent",
              color: "var(--text-muted)",
              cursor: "default",
              transition: "all 80ms ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = "var(--accent)";
              e.currentTarget.style.color = "var(--accent)";
              e.currentTarget.style.backgroundColor = "var(--accent-subtle)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = "var(--border)";
              e.currentTarget.style.color = "var(--text-muted)";
              e.currentTarget.style.backgroundColor = "transparent";
            }}
          >
            Pull
          </button>
        )}
      </div>
    </div>
  );
}
