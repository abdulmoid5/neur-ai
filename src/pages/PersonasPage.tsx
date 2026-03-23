import { useState } from "react";
import { Plus, Trash2, Copy, Download, Upload, Pencil, X, Check } from "lucide-react";
import { usePersonaStore } from "../stores/personaStore";
import { useUIStore } from "../stores/uiStore";
import type { Persona } from "../types/chat";

function PersonaCard({
  persona,
  isActive,
  onSelect,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  persona: Persona;
  isActive: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      onClick={onSelect}
      style={{
        padding: 16,
        borderRadius: "var(--radius-lg)",
        background: isActive ? "rgba(124,111,224,0.08)" : "rgba(255,255,255,0.02)",
        border: isActive ? "1px solid rgba(124,111,224,0.25)" : "1px solid var(--border)",
        cursor: "default",
        transition: "all 100ms ease",
        display: "flex",
        flexDirection: "column",
        gap: 8,
      }}
      onMouseEnter={(e) => {
        if (!isActive) {
          e.currentTarget.style.borderColor = "rgba(124,111,224,0.15)";
          e.currentTarget.style.background = "rgba(255,255,255,0.04)";
        }
      }}
      onMouseLeave={(e) => {
        if (!isActive) {
          e.currentTarget.style.borderColor = "var(--border)";
          e.currentTarget.style.background = "rgba(255,255,255,0.02)";
        }
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ fontSize: 24 }}>{persona.icon}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 6 }}>
            {persona.name}
            {isActive && (
              <span style={{ fontSize: 10, color: "var(--accent)", background: "rgba(124,111,224,0.12)", borderRadius: 4, padding: "1px 6px" }}>
                Active
              </span>
            )}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>{persona.description}</div>
        </div>
      </div>
      <div
        style={{
          fontSize: 12,
          color: "var(--text-secondary)",
          background: "rgba(0,0,0,0.2)",
          borderRadius: "var(--radius-sm)",
          padding: "8px 10px",
          maxHeight: 60,
          overflow: "hidden",
          lineHeight: 1.5,
          whiteSpace: "pre-wrap",
          fontFamily: "'Geist Mono', monospace",
        }}
      >
        {persona.systemPrompt.slice(0, 150)}
        {persona.systemPrompt.length > 150 ? "…" : ""}
      </div>
      <div style={{ display: "flex", gap: 4, marginTop: 2 }}>
        <button
          onClick={(e) => { e.stopPropagation(); onEdit(); }}
          style={{ ...actionBtnStyle }}
          onMouseEnter={(e) => { e.currentTarget.style.color = "var(--accent)"; e.currentTarget.style.background = "rgba(124,111,224,0.08)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text-muted)"; e.currentTarget.style.background = "transparent"; }}
          title="Edit"
        >
          <Pencil size={12} />
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); onDuplicate(); }}
          style={{ ...actionBtnStyle }}
          onMouseEnter={(e) => { e.currentTarget.style.color = "var(--accent)"; e.currentTarget.style.background = "rgba(124,111,224,0.08)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text-muted)"; e.currentTarget.style.background = "transparent"; }}
          title="Duplicate"
        >
          <Copy size={12} />
        </button>
        {!persona.isDefault && (
          <button
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            style={{ ...actionBtnStyle }}
            onMouseEnter={(e) => { e.currentTarget.style.color = "var(--danger)"; e.currentTarget.style.background = "rgba(248,113,113,0.08)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = "var(--text-muted)"; e.currentTarget.style.background = "transparent"; }}
            title="Delete"
          >
            <Trash2 size={12} />
          </button>
        )}
      </div>
    </div>
  );
}

const actionBtnStyle: React.CSSProperties = {
  width: 28,
  height: 28,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  borderRadius: "var(--radius-sm)",
  background: "transparent",
  border: "none",
  color: "var(--text-muted)",
  cursor: "default",
  transition: "all 60ms ease",
};

interface EditorState {
  id?: string;
  name: string;
  description: string;
  icon: string;
  systemPrompt: string;
}

function PersonaEditor({
  initial,
  onSave,
  onCancel,
}: {
  initial?: EditorState;
  onSave: (data: EditorState) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<EditorState>(
    initial ?? { name: "", description: "", icon: "🤖", systemPrompt: "" }
  );

  const EMOJI_OPTIONS = ["🤖", "🧠", "💻", "📝", "🔬", "🎓", "🐛", "🎨", "📊", "🛡️", "🔧", "🌐"];

  return (
    <div
      style={{
        padding: 20,
        borderRadius: "var(--radius-lg)",
        background: "rgba(255,255,255,0.02)",
        border: "1px solid var(--border)",
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 600, color: "var(--text-primary)", marginBottom: 16 }}>
        {initial?.id ? "Edit Persona" : "Create Persona"}
      </div>

      {/* Icon picker */}
      <label style={labelStyle}>Icon</label>
      <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
        {EMOJI_OPTIONS.map((emoji) => (
          <button
            key={emoji}
            onClick={() => setForm((f) => ({ ...f, icon: emoji }))}
            style={{
              width: 36,
              height: 36,
              fontSize: 18,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "var(--radius-sm)",
              border: form.icon === emoji ? "2px solid var(--accent)" : "1px solid var(--border)",
              background: form.icon === emoji ? "rgba(124,111,224,0.12)" : "transparent",
              cursor: "default",
              transition: "all 60ms ease",
            }}
          >
            {emoji}
          </button>
        ))}
      </div>

      <label style={labelStyle}>Name</label>
      <input
        value={form.name}
        onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
        placeholder="e.g. Data Scientist"
        style={inputStyle}
      />

      <label style={labelStyle}>Description</label>
      <input
        value={form.description}
        onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
        placeholder="Short description of what this persona does"
        style={inputStyle}
      />

      <label style={labelStyle}>System Prompt</label>
      <textarea
        value={form.systemPrompt}
        onChange={(e) => setForm((f) => ({ ...f, systemPrompt: e.target.value }))}
        placeholder="You are..."
        rows={8}
        style={{
          ...inputStyle,
          resize: "vertical",
          minHeight: 120,
          fontFamily: "'Geist Mono', monospace",
          fontSize: 12,
          lineHeight: 1.6,
        }}
      />
      <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4, marginBottom: 12 }}>
        ~{Math.ceil((form.systemPrompt.length || 0) / 4)} tokens
      </div>

      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button onClick={onCancel} style={secondaryBtnStyle}>
          <X size={13} /> Cancel
        </button>
        <button
          onClick={() => onSave(form)}
          disabled={!form.name.trim() || !form.systemPrompt.trim()}
          style={{
            ...primaryBtnStyle,
            opacity: form.name.trim() && form.systemPrompt.trim() ? 1 : 0.5,
          }}
        >
          <Check size={13} /> {initial?.id ? "Save" : "Create"}
        </button>
      </div>
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 12,
  fontWeight: 600,
  color: "var(--text-secondary)",
  marginBottom: 6,
  marginTop: 4,
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px 12px",
  fontSize: 13,
  borderRadius: "var(--radius-md)",
  border: "1px solid var(--border)",
  background: "rgba(0,0,0,0.2)",
  color: "var(--text-primary)",
  outline: "none",
  fontFamily: "inherit",
  marginBottom: 12,
  boxSizing: "border-box",
};

const primaryBtnStyle: React.CSSProperties = {
  height: 32,
  padding: "0 14px",
  borderRadius: "var(--radius-md)",
  display: "flex",
  alignItems: "center",
  gap: 6,
  background: "linear-gradient(135deg, #7C6FE0, #9F6FE0)",
  border: "none",
  color: "white",
  fontSize: 12,
  fontWeight: 600,
  cursor: "default",
};

const secondaryBtnStyle: React.CSSProperties = {
  height: 32,
  padding: "0 14px",
  borderRadius: "var(--radius-md)",
  display: "flex",
  alignItems: "center",
  gap: 6,
  background: "transparent",
  border: "1px solid var(--border)",
  color: "var(--text-secondary)",
  fontSize: 12,
  fontWeight: 500,
  cursor: "default",
};

export function PersonasPage() {
  const { personas, activePersonaId, setActivePersona, createPersona, updatePersona, deletePersona, duplicatePersona, exportPersonas, importPersonas } = usePersonaStore();
  const { addToast } = useUIStore();

  const [editing, setEditing] = useState<EditorState | null>(null);
  const [showEditor, setShowEditor] = useState(false);

  const handleSave = async (data: EditorState) => {
    if (data.id) {
      await updatePersona(data.id, {
        name: data.name,
        description: data.description,
        icon: data.icon,
        systemPrompt: data.systemPrompt,
      });
      addToast("Persona updated", "success");
    } else {
      await createPersona({
        name: data.name,
        description: data.description,
        icon: data.icon,
        systemPrompt: data.systemPrompt,
      });
      addToast("Persona created", "success");
    }
    setShowEditor(false);
    setEditing(null);
  };

  const handleExport = () => {
    const json = exportPersonas();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "neur-personas.json";
    a.click();
    URL.revokeObjectURL(url);
    addToast("Personas exported", "success");
  };

  const handleImport = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const text = await file.text();
      try {
        const count = await importPersonas(text);
        addToast(`Imported ${count} persona${count !== 1 ? "s" : ""}`, "success");
      } catch {
        addToast("Invalid personas file", "error");
      }
    };
    input.click();
  };

  return (
    <div style={{ height: "100%", overflow: "auto", background: "var(--bg-primary)" }}>
      <div style={{ maxWidth: 700, margin: "0 auto", padding: "32px 24px" }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24 }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 700, color: "var(--text-primary)", margin: 0 }}>Personas</h1>
            <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "4px 0 0" }}>
              Custom AI personalities with tailored system prompts
            </p>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <button onClick={handleImport} style={secondaryBtnStyle} title="Import personas">
              <Upload size={13} /> Import
            </button>
            <button onClick={handleExport} style={secondaryBtnStyle} title="Export custom personas">
              <Download size={13} /> Export
            </button>
            <button
              onClick={() => { setEditing(null); setShowEditor(true); }}
              style={primaryBtnStyle}
            >
              <Plus size={13} /> New Persona
            </button>
          </div>
        </div>

        {/* Editor */}
        {showEditor && (
          <div style={{ marginBottom: 20 }}>
            <PersonaEditor
              initial={editing ?? undefined}
              onSave={handleSave}
              onCancel={() => { setShowEditor(false); setEditing(null); }}
            />
          </div>
        )}

        {/* Grid */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          {personas.map((p) => (
            <PersonaCard
              key={p.id}
              persona={p}
              isActive={p.id === activePersonaId}
              onSelect={() => setActivePersona(p.id)}
              onEdit={() => {
                setEditing({
                  id: p.id,
                  name: p.name,
                  description: p.description,
                  icon: p.icon,
                  systemPrompt: p.systemPrompt,
                });
                setShowEditor(true);
              }}
              onDuplicate={async () => {
                await duplicatePersona(p.id);
                addToast("Persona duplicated", "success");
              }}
              onDelete={async () => {
                await deletePersona(p.id);
                addToast("Persona deleted", "success");
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
