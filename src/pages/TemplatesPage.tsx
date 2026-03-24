import { useState } from "react";
import {
  Plus,
  Trash2,
  Copy,
  Download,
  Upload,
  Pencil,
  X,
  Check,
  Star,
} from "lucide-react";
import { useTemplateStore } from "../stores/templateStore";
import { useUIStore } from "../stores/uiStore";
import type { Template, TemplateVariable } from "../types/chat";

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

interface EditorState {
  id?: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  template: string;
  variables: TemplateVariable[];
}

function TemplateCard({
  template,
  onEdit,
  onDuplicate,
  onDelete,
  onToggleFavorite,
}: {
  template: Template;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onToggleFavorite: () => void;
}) {
  return (
    <div
      style={{
        padding: 16,
        borderRadius: "var(--radius-lg)",
        background: "rgba(255,255,255,0.02)",
        border: "1px solid var(--border)",
        cursor: "default",
        transition: "all 100ms ease",
        display: "flex",
        flexDirection: "column",
        gap: 8,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = "rgba(124,111,224,0.15)";
        e.currentTarget.style.background = "rgba(255,255,255,0.04)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = "var(--border)";
        e.currentTarget.style.background = "rgba(255,255,255,0.02)";
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ fontSize: 24 }}>{template.icon}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 14,
              fontWeight: 600,
              color: "var(--text-primary)",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            {template.name}
            {template.isDefault && (
              <span
                style={{
                  fontSize: 10,
                  color: "var(--text-muted)",
                  background: "rgba(255,255,255,0.06)",
                  borderRadius: 4,
                  padding: "1px 6px",
                }}
              >
                Built-in
              </span>
            )}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
            {template.description}
          </div>
        </div>
        <span
          style={{
            fontSize: 10,
            color: "var(--accent)",
            background: "rgba(124,111,224,0.12)",
            borderRadius: 4,
            padding: "1px 6px",
            flexShrink: 0,
          }}
        >
          {template.category}
        </span>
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
        {template.template.slice(0, 150)}
        {template.template.length > 150 ? "…" : ""}
      </div>
      {template.variables.length > 0 && (
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          {template.variables.map((v) => (
            <span
              key={v.name}
              style={{
                fontSize: 10,
                color: "var(--text-muted)",
                background: "rgba(124,111,224,0.08)",
                borderRadius: 4,
                padding: "2px 6px",
              }}
            >
              {`{{${v.name}}}`}
            </span>
          ))}
        </div>
      )}
      <div style={{ display: "flex", gap: 4, marginTop: 2 }}>
        <button
          onClick={onToggleFavorite}
          style={{ ...actionBtnStyle }}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = "#FBBF24";
            e.currentTarget.style.background = "rgba(251,191,36,0.08)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = template.isFavorite ? "#FBBF24" : "var(--text-muted)";
            e.currentTarget.style.background = "transparent";
          }}
          title={template.isFavorite ? "Unfavorite" : "Favorite"}
        >
          <Star size={12} fill={template.isFavorite ? "#FBBF24" : "none"} color={template.isFavorite ? "#FBBF24" : undefined} />
        </button>
        <button
          onClick={onEdit}
          style={{ ...actionBtnStyle }}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = "var(--accent)";
            e.currentTarget.style.background = "rgba(124,111,224,0.08)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = "var(--text-muted)";
            e.currentTarget.style.background = "transparent";
          }}
          title="Edit"
        >
          <Pencil size={12} />
        </button>
        <button
          onClick={onDuplicate}
          style={{ ...actionBtnStyle }}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = "var(--accent)";
            e.currentTarget.style.background = "rgba(124,111,224,0.08)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = "var(--text-muted)";
            e.currentTarget.style.background = "transparent";
          }}
          title="Duplicate"
        >
          <Copy size={12} />
        </button>
        {!template.isDefault && (
          <button
            onClick={onDelete}
            style={{ ...actionBtnStyle }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = "var(--danger)";
              e.currentTarget.style.background = "rgba(248,113,113,0.08)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = "var(--text-muted)";
              e.currentTarget.style.background = "transparent";
            }}
            title="Delete"
          >
            <Trash2 size={12} />
          </button>
        )}
      </div>
    </div>
  );
}

function TemplateEditor({
  initial,
  onSave,
  onCancel,
}: {
  initial?: EditorState;
  onSave: (data: EditorState) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<EditorState>(
    initial ?? {
      name: "",
      description: "",
      category: "Custom",
      icon: "📝",
      template: "",
      variables: [],
    }
  );

  const ICON_OPTIONS = ["📝", "📋", "🌐", "✍️", "🔍", "💡", "🧪", "🐛", "⚖️", "🎯", "💭", "🧒"];
  const CATEGORY_OPTIONS = ["Writing", "Coding", "Analysis", "Creative", "Custom"];

  const parseVariables = (tpl: string): TemplateVariable[] => {
    const matches = tpl.match(/\{\{(\w+)\}\}/g);
    if (!matches) return [];
    const names = [...new Set(matches.map((m) => m.slice(2, -2)))];
    return names.map((name) => {
      const existing = form.variables.find((v) => v.name === name);
      return existing ?? { name, type: "text" as const, placeholder: `Enter ${name}…` };
    });
  };

  const handleTemplateChange = (value: string) => {
    const vars = parseVariables(value);
    setForm((f) => ({ ...f, template: value, variables: vars }));
  };

  return (
    <div
      style={{
        padding: 20,
        borderRadius: "var(--radius-lg)",
        background: "rgba(255,255,255,0.02)",
        border: "1px solid var(--border)",
      }}
    >
      <div
        style={{
          fontSize: 15,
          fontWeight: 600,
          color: "var(--text-primary)",
          marginBottom: 16,
        }}
      >
        {initial?.id ? "Edit Template" : "Create Template"}
      </div>

      {/* Icon picker */}
      <label style={labelStyle}>Icon</label>
      <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
        {ICON_OPTIONS.map((emoji) => (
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
              border:
                form.icon === emoji
                  ? "2px solid var(--accent)"
                  : "1px solid var(--border)",
              background:
                form.icon === emoji
                  ? "rgba(124,111,224,0.12)"
                  : "transparent",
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
        placeholder="e.g. Code Review"
        style={inputStyle}
      />

      <label style={labelStyle}>Description</label>
      <input
        value={form.description}
        onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
        placeholder="Short description of what this template does"
        style={inputStyle}
      />

      <label style={labelStyle}>Category</label>
      <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
        {CATEGORY_OPTIONS.map((cat) => (
          <button
            key={cat}
            onClick={() => setForm((f) => ({ ...f, category: cat }))}
            style={{
              padding: "4px 12px",
              fontSize: 12,
              borderRadius: 20,
              border:
                form.category === cat
                  ? "1px solid rgba(124,111,224,0.3)"
                  : "1px solid var(--border)",
              background:
                form.category === cat
                  ? "rgba(124,111,224,0.12)"
                  : "transparent",
              color:
                form.category === cat ? "var(--accent)" : "var(--text-secondary)",
              cursor: "default",
              transition: "all 60ms ease",
            }}
          >
            {cat}
          </button>
        ))}
      </div>

      <label style={labelStyle}>
        Template{" "}
        <span style={{ fontWeight: 400, color: "var(--text-muted)" }}>
          — use {"{{variableName}}"} for variables
        </span>
      </label>
      <textarea
        value={form.template}
        onChange={(e) => handleTemplateChange(e.target.value)}
        placeholder={"Summarize the following text:\n\n{{text}}"}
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

      {/* Variables config */}
      {form.variables.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <label style={labelStyle}>Variables</label>
          {form.variables.map((v, i) => (
            <div
              key={v.name}
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
                marginBottom: 6,
              }}
            >
              <span
                style={{
                  fontSize: 12,
                  color: "var(--accent)",
                  fontFamily: "'Geist Mono', monospace",
                  minWidth: 80,
                }}
              >
                {`{{${v.name}}}`}
              </span>
              <select
                value={v.type}
                onChange={(e) => {
                  const vars = [...form.variables];
                  vars[i] = { ...v, type: e.target.value as "text" | "textarea" };
                  setForm((f) => ({ ...f, variables: vars }));
                }}
                style={{
                  padding: "4px 8px",
                  fontSize: 12,
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--border)",
                  background: "rgba(0,0,0,0.2)",
                  color: "var(--text-primary)",
                  outline: "none",
                }}
              >
                <option value="text">Text</option>
                <option value="textarea">Textarea</option>
              </select>
              <input
                value={v.placeholder}
                onChange={(e) => {
                  const vars = [...form.variables];
                  vars[i] = { ...v, placeholder: e.target.value };
                  setForm((f) => ({ ...f, variables: vars }));
                }}
                placeholder="Placeholder text"
                style={{
                  flex: 1,
                  padding: "4px 8px",
                  fontSize: 12,
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--border)",
                  background: "rgba(0,0,0,0.2)",
                  color: "var(--text-primary)",
                  outline: "none",
                  fontFamily: "inherit",
                }}
              />
            </div>
          ))}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button onClick={onCancel} style={secondaryBtnStyle}>
          <X size={13} /> Cancel
        </button>
        <button
          onClick={() => onSave(form)}
          disabled={!form.name.trim() || !form.template.trim()}
          style={{
            ...primaryBtnStyle,
            opacity: form.name.trim() && form.template.trim() ? 1 : 0.5,
          }}
        >
          <Check size={13} /> {initial?.id ? "Save" : "Create"}
        </button>
      </div>
    </div>
  );
}

export function TemplatesPage() {
  const {
    templates,
    createTemplate,
    updateTemplate,
    deleteTemplate,
    duplicateTemplate,
    toggleFavorite,
    exportTemplates,
    importTemplates,
  } = useTemplateStore();
  const { addToast } = useUIStore();

  const [editing, setEditing] = useState<EditorState | null>(null);
  const [showEditor, setShowEditor] = useState(false);

  const handleSave = async (data: EditorState) => {
    if (data.id) {
      await updateTemplate(data.id, {
        name: data.name,
        description: data.description,
        category: data.category,
        icon: data.icon,
        template: data.template,
        variables: data.variables,
      });
      addToast("Template updated", "success");
    } else {
      await createTemplate({
        name: data.name,
        description: data.description,
        category: data.category,
        icon: data.icon,
        template: data.template,
        variables: data.variables,
        isFavorite: false,
      });
      addToast("Template created", "success");
    }
    setShowEditor(false);
    setEditing(null);
  };

  const handleExport = () => {
    const json = exportTemplates();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "neur-templates.json";
    a.click();
    URL.revokeObjectURL(url);
    addToast("Templates exported", "success");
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
        const count = await importTemplates(text);
        addToast(
          `Imported ${count} template${count !== 1 ? "s" : ""}`,
          "success"
        );
      } catch {
        addToast("Invalid templates file", "error");
      }
    };
    input.click();
  };

  return (
    <div
      style={{
        height: "100%",
        overflow: "auto",
        background: "var(--bg-primary)",
      }}
    >
      <div
        style={{ maxWidth: 700, margin: "0 auto", padding: "32px 24px" }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 24,
          }}
        >
          <div>
            <h1
              style={{
                fontSize: 22,
                fontWeight: 700,
                color: "var(--text-primary)",
                margin: 0,
              }}
            >
              Templates
            </h1>
            <p
              style={{
                fontSize: 13,
                color: "var(--text-muted)",
                margin: "4px 0 0",
              }}
            >
              Pre-built prompt templates for common tasks
            </p>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <button onClick={handleImport} style={secondaryBtnStyle} title="Import templates">
              <Upload size={13} /> Import
            </button>
            <button onClick={handleExport} style={secondaryBtnStyle} title="Export custom templates">
              <Download size={13} /> Export
            </button>
            <button
              onClick={() => {
                setEditing(null);
                setShowEditor(true);
              }}
              style={primaryBtnStyle}
            >
              <Plus size={13} /> New Template
            </button>
          </div>
        </div>

        {/* Editor */}
        {showEditor && (
          <div style={{ marginBottom: 20 }}>
            <TemplateEditor
              initial={editing ?? undefined}
              onSave={handleSave}
              onCancel={() => {
                setShowEditor(false);
                setEditing(null);
              }}
            />
          </div>
        )}

        {/* Grid */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 12,
          }}
        >
          {templates.map((t) => (
            <TemplateCard
              key={t.id}
              template={t}
              onEdit={() => {
                setEditing({
                  id: t.id,
                  name: t.name,
                  description: t.description,
                  category: t.category,
                  icon: t.icon,
                  template: t.template,
                  variables: [...t.variables],
                });
                setShowEditor(true);
              }}
              onDuplicate={async () => {
                await duplicateTemplate(t.id);
                addToast("Template duplicated", "success");
              }}
              onDelete={async () => {
                await deleteTemplate(t.id);
                addToast("Template deleted", "success");
              }}
              onToggleFavorite={() => toggleFavorite(t.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
