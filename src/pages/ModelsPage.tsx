import { useEffect, useState } from "react";
import {
  ChevronLeft,
  RotateCw,
  Brain,
  Code2,
  Zap,
  Download,
  Info,
  Trash2,
  X,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useModelStore } from "../stores/modelStore";
import {
  MODEL_REGISTRY,
  isModelDownloaded,
  getModelDef,
} from "../lib/models";
import type { ModelCategory } from "../lib/models";
import type { OllamaModel } from "../lib/llm-client";

const CATEGORY_ICONS: Record<ModelCategory, React.ElementType> = {
  reasoning: Brain,
  coding: Code2,
  fast: Zap,
};

interface DeleteButtonProps {
  onDelete: () => void;
}

function DeleteButton({ onDelete }: DeleteButtonProps) {
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <span style={{ fontSize: 11, color: "var(--text-muted)", marginRight: 2 }}>
          Delete?
        </span>
        <span
          onClick={() => setConfirming(false)}
          style={{
            fontSize: 11,
            color: "var(--text-muted)",
            textDecoration: "underline",
            cursor: "default",
            transition: "color 80ms ease",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = "var(--text-primary)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = "var(--text-muted)";
          }}
        >
          Cancel
        </span>
        <button
          onClick={onDelete}
          style={{
            fontSize: 11,
            color: "var(--danger)",
            marginLeft: 8,
            border: "1px solid rgba(229,83,75,0.3)",
            borderRadius: "var(--radius-xs)",
            padding: "2px 8px",
            background: "transparent",
            cursor: "default",
            transition: "background 80ms ease",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = "rgba(229,83,75,0.1)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = "transparent";
          }}
        >
          Delete
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={() => setConfirming(true)}
      style={{
        width: 24,
        height: 24,
        borderRadius: "var(--radius-xs)",
        border: "none",
        background: "transparent",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "default",
        transition: "all 80ms ease",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.backgroundColor = "rgba(229,83,75,0.08)";
        const svg = e.currentTarget.querySelector("svg") as SVGElement;
        if (svg) svg.style.color = "var(--danger)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.backgroundColor = "transparent";
        const svg = e.currentTarget.querySelector("svg") as SVGElement;
        if (svg) svg.style.color = "var(--text-muted)";
      }}
    >
      <Trash2
        size={13}
        style={{ color: "var(--text-muted)", transition: "color 80ms ease" }}
      />
    </button>
  );
}

function formatMLXModelName(name: string): string {
  // 'mlx-community/Mistral-7B-Instruct-v0.3-4bit' → 'Mistral 7B Instruct'
  const part = name.split("/").pop() ?? name;
  // Remove trailing quantization tags like -4bit, -8bit, -bf16
  const cleaned = part.replace(/[-_]\d+bit$/i, "").replace(/[-_]bf16$/i, "");
  // Remove version suffixes like -v0.3
  const noVersion = cleaned.replace(/[-_]v[\d.]+$/i, "");
  // Replace hyphens with spaces
  return noVersion.replace(/[-_]/g, " ");
}

export function ModelsPage() {
  const {
    selectedModelId,
    downloadedModels,
    pullingModels,
    isRefreshing,
    refreshModels,
    pullModel,
    cancelPull,
    deleteModel,
    setSelectedModel,
  } = useModelStore();

  useEffect(() => {
    refreshModels();
  }, [refreshModels]);

  const endpoint =
    localStorage.getItem("neur-ollama-endpoint") ?? "http://localhost:8080";
  const isMLX = endpoint.includes("8080") || endpoint.includes("/v1");

  const availableModels = MODEL_REGISTRY.filter(
    (m) => !isModelDownloaded(m.id, downloadedModels)
  );

  const hasNothing =
    downloadedModels.length === 0 &&
    (isMLX || availableModels.length === 0);

  return (
    <div
      style={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        backgroundColor: "var(--bg-primary)",
      }}
    >
      {/* Top bar */}
      <div
        style={{
          height: 40,
          borderBottom: "1px solid var(--border)",
          padding: "0 16px",
          display: "flex",
          alignItems: "center",
          backgroundColor: "var(--bg-secondary)",
          flexShrink: 0,
        }}
      >
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            height: 28,
            padding: "0 8px",
            borderRadius: "var(--radius-sm)",
            color: "var(--text-secondary)",
            cursor: "default",
            fontSize: 13,
            transition: "all 80ms ease",
          }}
        >
          <ChevronLeft size={14} />
          Models
        </span>

        <div style={{ flex: 1 }} />

        <button
          onClick={() => refreshModels()}
          style={{
            height: 28,
            width: 28,
            borderRadius: "var(--radius-sm)",
            border: "none",
            background: "transparent",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "default",
            transition: "all 80ms ease",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = "var(--bg-hover)";
            const svg = e.currentTarget.querySelector("svg") as SVGElement;
            if (svg) svg.style.color = "var(--text-primary)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = "transparent";
            const svg = e.currentTarget.querySelector("svg") as SVGElement;
            if (svg) svg.style.color = "var(--text-muted)";
          }}
        >
          <RotateCw
            size={14}
            style={{
              color: "var(--text-muted)",
              transition: "color 80ms ease",
              animation: isRefreshing
                ? "spin 800ms linear infinite"
                : undefined,
            }}
          />
        </button>
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: "auto", padding: "24px 32px" }}>
        {/* MLX info banner */}
        {isMLX && (
          <div style={{
            background: 'rgba(94,106,210,0.08)',
            border: '1px solid rgba(94,106,210,0.2)',
            borderRadius: 'var(--radius-md)',
            padding: '10px 14px',
            marginBottom: 20,
            display: 'flex',
            gap: 10,
            alignItems: 'flex-start',
          }}>
            <Info size={14} color="var(--accent)" style={{ flexShrink: 0, marginTop: 2 }} />
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              Neur runs on Apple MLX, using your M5 Max GPU directly for
              fast, private AI. All processing stays on your machine.
            </span>
          </div>
        )}

        {/* Info banner */}
        {!isMLX && downloadedModels.length === 0 && (
          <div style={{
            background: 'rgba(94,106,210,0.08)',
            border: '1px solid rgba(94,106,210,0.2)',
            borderRadius: 'var(--radius-md)',
            padding: '10px 14px',
            marginBottom: 20,
            display: 'flex',
            gap: 10,
            alignItems: 'flex-start',
          }}>
            <Info size={14} color="var(--accent)" style={{ flexShrink: 0, marginTop: 2 }} />
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              Your 32GB available RAM runs any model under 8GB smoothly
              in CPU mode. Start with <strong>Mistral 7B</strong> —
              pull it and you can chat immediately. For coding use
              <strong> Qwen 2.5 Coder 7B</strong>. For reasoning
              use <strong> DeepSeek R1 7B</strong>.
            </span>
          </div>
        )}

        {hasNothing ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
              gap: 8,
            }}
          >
            <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
              No models found
            </p>
            <p style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Check the AI server is running and try refreshing.
            </p>
          </div>
        ) : (
          <>
            {/* Installed section */}
            {downloadedModels.length > 0 && (
              <div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 12,
                  }}
                >
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      color: "var(--text-muted)",
                    }}
                  >
                    Installed
                  </span>
                  <span
                    style={{
                      fontSize: 10,
                      color: "var(--accent)",
                      backgroundColor: "var(--accent-subtle)",
                      borderRadius: "var(--radius-xs)",
                      padding: "1px 5px",
                      lineHeight: 1.6,
                    }}
                  >
                    {downloadedModels.length}
                  </span>
                </div>

                {downloadedModels.map((model) => (
                  <InstalledModelRow
                    key={model.digest}
                    model={model}
                    isSelected={model.name === selectedModelId}
                    onSelect={() => setSelectedModel(model.name)}
                    onDelete={() => deleteModel(model.name)}
                  />
                ))}
              </div>
            )}

            {/* Spacer between sections */}
            {!isMLX && downloadedModels.length > 0 && availableModels.length > 0 && (
              <div style={{ height: 24 }} />
            )}

            {/* Available section — hidden for MLX endpoints */}
            {!isMLX && availableModels.length > 0 && (
              <div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 12,
                  }}
                >
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      color: "var(--text-muted)",
                    }}
                  >
                    Available to Download
                  </span>
                </div>

                {availableModels.map((model) => (
                  <AvailableModelRow
                    key={model.id}
                    model={model}
                    pulling={pullingModels[model.id]}
                    onPull={() => pullModel(model.id)}
                    onCancelPull={() => cancelPull(model.id)}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}

interface InstalledModelRowProps {
  model: OllamaModel;
  isSelected: boolean;
  onSelect: () => void;
  onDelete: () => void;
}

function InstalledModelRow({
  model,
  isSelected,
  onSelect,
  onDelete,
}: InstalledModelRowProps) {
  return (
    <div
      onClick={onSelect}
      style={{
        padding: "12px 0",
        borderBottom: "1px solid var(--border-subtle)",
        display: "flex",
        alignItems: "center",
        gap: 12,
        cursor: "default",
      }}
    >
      <div
        style={{
          width: 6,
          height: 6,
          borderRadius: "50%",
          backgroundColor: isSelected ? "var(--accent)" : "var(--bg-tertiary)",
          border: isSelected ? "none" : "1px solid var(--border)",
          flexShrink: 0,
        }}
      />

      <div style={{ flex: 1 }}>
        <div style={{ display: "flex", alignItems: "baseline" }}>
          <span
            style={{
              fontSize: 13,
              fontWeight: 500,
              color: "var(--text-primary)",
            }}
          >
            {model.name.startsWith("mlx-community/")
              ? formatMLXModelName(model.name)
              : (getModelDef(model.name)?.displayName ?? model.name)}
          </span>
          <span
            style={{
              fontSize: 12,
              color: "var(--text-muted)",
              marginLeft: 8,
            }}
          >
            ({(model.size / 1e9).toFixed(1)} GB)
          </span>
        </div>
        <span
          style={{
            fontSize: 11,
            fontFamily: "'Geist Mono', monospace",
            color: "var(--text-muted)",
          }}
        >
          {model.name}
        </span>
      </div>

      <div
        style={{
          marginLeft: "auto",
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
          {formatDistanceToNow(new Date(model.modified_at), {
            addSuffix: true,
          })}
        </span>
        <DeleteButton onDelete={onDelete} />
      </div>
    </div>
  );
}

interface AvailableModelRowProps {
  model: (typeof MODEL_REGISTRY)[number];
  pulling?: { percent: number; status: string };
  onPull: () => void;
  onCancelPull: () => void;
}

function AvailableModelRow({
  model,
  pulling,
  onPull,
  onCancelPull,
}: AvailableModelRowProps) {
  const Icon = CATEGORY_ICONS[model.category];

  return (
    <div
      style={{
        padding: "12px 0",
        borderBottom: "1px solid var(--border-subtle)",
        display: "flex",
        alignItems: "center",
        gap: 12,
      }}
    >
      <Icon
        size={16}
        style={{ color: "var(--text-muted)", flexShrink: 0 }}
      />

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <span
            style={{
              fontSize: 13,
              color: "var(--text-primary)",
              fontWeight: 500,
            }}
          >
            {model.displayName}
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
                marginLeft: 8,
                whiteSpace: "nowrap",
              }}
            >
              {model.badge}
            </span>
          )}
        </div>
        <span
          style={{
            fontSize: 11,
            fontFamily: "'Geist Mono', monospace",
            color: "var(--text-muted)",
          }}
        >
          {model.id}
        </span>
        <div
          style={{
            fontSize: 12,
            color: "var(--text-muted)",
            marginTop: 1,
          }}
        >
          {model.description}
        </div>
      </div>

      <div
        style={{
          marginLeft: "auto",
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexShrink: 0,
        }}
      >
        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
          ~{model.sizeGb} GB
        </span>

        {pulling ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            {/* Progress bar */}
            <div
              style={{
                width: 80,
                height: 3,
                backgroundColor: "var(--bg-tertiary)",
                borderRadius: 2,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${pulling.percent}%`,
                  height: "100%",
                  backgroundColor: "var(--accent)",
                  borderRadius: 2,
                  transition: "width 300ms ease",
                }}
              />
            </div>
            <span style={{ fontSize: 10, color: "var(--text-muted)" }}>
              {pulling.percent}%
            </span>
            <button
              onClick={onCancelPull}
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
          </div>
        ) : (
          <button
            onClick={onPull}
            style={{
              height: 28,
              padding: "0 12px",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-sm)",
              background: "transparent",
              fontSize: 12,
              color: "var(--text-secondary)",
              cursor: "default",
              display: "flex",
              alignItems: "center",
              gap: 6,
              transition: "all 80ms ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = "var(--accent)";
              e.currentTarget.style.color = "var(--accent)";
              e.currentTarget.style.backgroundColor = "var(--accent-subtle)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = "var(--border)";
              e.currentTarget.style.color = "var(--text-secondary)";
              e.currentTarget.style.backgroundColor = "transparent";
            }}
          >
            <Download size={12} />
            Pull
          </button>
        )}
      </div>
    </div>
  );
}
