import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { createPortal } from "react-dom";
import {
  Search,
  Star,
  X,
  ArrowRight,
  ChevronLeft,
} from "lucide-react";
import { useTemplateStore } from "../stores/templateStore";
import { useUIStore } from "../stores/uiStore";
import type { Template } from "../types/chat";

interface TemplatePickerProps {
  onUseTemplate: (prompt: string) => void;
}

export function TemplatePicker({ onUseTemplate }: TemplatePickerProps) {
  const { templatePickerOpen, closeTemplatePicker } = useUIStore();
  const { templates, toggleFavorite } = useTemplateStore();

  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
  const [variableValues, setVariableValues] = useState<Record<string, string>>({});
  const inputRef = useRef<HTMLInputElement>(null);
  const firstVarRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);

  useEffect(() => {
    if (templatePickerOpen) {
      setQuery("");
      setActiveCategory(null);
      setSelectedTemplate(null);
      setVariableValues({});
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [templatePickerOpen]);

  useEffect(() => {
    if (selectedTemplate) {
      requestAnimationFrame(() => firstVarRef.current?.focus());
    }
  }, [selectedTemplate]);

  const categories = useMemo(() => {
    const cats = new Set(templates.map((t) => t.category));
    return Array.from(cats).sort();
  }, [templates]);

  const favorites = useMemo(
    () => templates.filter((t) => t.isFavorite),
    [templates]
  );

  const filtered = useMemo(() => {
    let list = templates;
    if (activeCategory) {
      list = list.filter((t) => t.category === activeCategory);
    }
    if (query) {
      const q = query.toLowerCase();
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
      );
    }
    return list;
  }, [templates, activeCategory, query]);

  const close = useCallback(() => {
    closeTemplatePicker();
  }, [closeTemplatePicker]);

  const assemblePrompt = (tpl: Template, values: Record<string, string>): string => {
    let result = tpl.template;
    for (const v of tpl.variables) {
      result = result.replaceAll(`{{${v.name}}}`, values[v.name] || v.placeholder);
    }
    return result;
  };

  const handleUse = () => {
    if (!selectedTemplate) return;
    const prompt = assemblePrompt(selectedTemplate, variableValues);
    onUseTemplate(prompt);
    close();
  };

  const allVarsFilled = selectedTemplate
    ? selectedTemplate.variables.every((v) => (variableValues[v.name] || "").trim())
    : false;

  const picker = (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.1 }}
        onClick={close}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 200,
          background: "rgba(0,0,0,0.7)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
        }}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: -6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: -6 }}
        transition={{ duration: 0.13, ease: [0.16, 1, 0.3, 1] }}
        style={{
          position: "fixed",
          top: "10vh",
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 201,
          width: "min(640px, calc(100vw - 40px))",
          maxHeight: "75vh",
          background: "rgba(18,18,28,0.97)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: "var(--radius-2xl)",
          overflow: "hidden",
          boxShadow:
            "0 24px 64px rgba(0,0,0,0.8), 0 0 0 1px rgba(124,111,224,0.1)",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "12px 16px",
            display: "flex",
            alignItems: "center",
            gap: 12,
            borderBottom: "1px solid var(--border)",
            flexShrink: 0,
          }}
        >
          {selectedTemplate ? (
            <>
              <button
                onClick={() => setSelectedTemplate(null)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  background: "none",
                  border: "none",
                  color: "var(--text-muted)",
                  cursor: "default",
                  fontSize: 12,
                  padding: "4px 0",
                }}
              >
                <ChevronLeft size={14} />
                Back
              </button>
              <span style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>
                {selectedTemplate.icon} {selectedTemplate.name}
              </span>
            </>
          ) : (
            <>
              <Search
                size={16}
                color="var(--text-muted)"
                style={{ flexShrink: 0 }}
              />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") close();
                }}
                placeholder="Search templates…"
                style={{
                  flex: 1,
                  background: "transparent",
                  border: "none",
                  outline: "none",
                  fontSize: 15,
                  color: "var(--text-primary)",
                  fontFamily: "inherit",
                }}
              />
            </>
          )}
          <button
            onClick={close}
            style={{
              marginLeft: "auto",
              background: "none",
              border: "none",
              color: "var(--text-muted)",
              cursor: "default",
              display: "flex",
              alignItems: "center",
              padding: 4,
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
          {selectedTemplate ? (
            /* ── Variable Form ── */
            <div style={{ padding: 20 }}>
              <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 16, marginTop: 0 }}>
                {selectedTemplate.description}
              </p>
              {selectedTemplate.variables.map((v, i) => (
                <div key={v.name} style={{ marginBottom: 14 }}>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      fontWeight: 600,
                      color: "var(--text-secondary)",
                      marginBottom: 6,
                      textTransform: "capitalize",
                    }}
                  >
                    {v.name.replace(/[_-]/g, " ")}
                  </label>
                  {v.type === "textarea" ? (
                    <textarea
                      ref={i === 0 ? (firstVarRef as React.RefObject<HTMLTextAreaElement>) : undefined}
                      value={variableValues[v.name] || ""}
                      onChange={(e) =>
                        setVariableValues((prev) => ({
                          ...prev,
                          [v.name]: e.target.value,
                        }))
                      }
                      placeholder={v.placeholder}
                      rows={4}
                      style={{
                        width: "100%",
                        padding: "8px 12px",
                        fontSize: 13,
                        borderRadius: "var(--radius-md)",
                        border: "1px solid var(--border)",
                        background: "rgba(0,0,0,0.2)",
                        color: "var(--text-primary)",
                        outline: "none",
                        fontFamily: "'Geist Mono', monospace",
                        resize: "vertical",
                        lineHeight: 1.6,
                        boxSizing: "border-box",
                      }}
                    />
                  ) : (
                    <input
                      ref={i === 0 ? (firstVarRef as React.RefObject<HTMLInputElement>) : undefined}
                      value={variableValues[v.name] || ""}
                      onChange={(e) =>
                        setVariableValues((prev) => ({
                          ...prev,
                          [v.name]: e.target.value,
                        }))
                      }
                      placeholder={v.placeholder}
                      style={{
                        width: "100%",
                        padding: "8px 12px",
                        fontSize: 13,
                        borderRadius: "var(--radius-md)",
                        border: "1px solid var(--border)",
                        background: "rgba(0,0,0,0.2)",
                        color: "var(--text-primary)",
                        outline: "none",
                        fontFamily: "inherit",
                        boxSizing: "border-box",
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && allVarsFilled) handleUse();
                      }}
                    />
                  )}
                </div>
              ))}

              {/* Preview */}
              <div style={{ marginTop: 8, marginBottom: 14 }}>
                <label
                  style={{
                    display: "block",
                    fontSize: 10,
                    fontWeight: 600,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    color: "var(--text-muted)",
                    marginBottom: 6,
                  }}
                >
                  Preview
                </label>
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: "var(--radius-md)",
                    background: "rgba(124,111,224,0.06)",
                    border: "1px solid rgba(124,111,224,0.15)",
                    fontSize: 12,
                    color: "var(--text-secondary)",
                    lineHeight: 1.6,
                    whiteSpace: "pre-wrap",
                    maxHeight: 120,
                    overflowY: "auto",
                    fontFamily: "'Geist Mono', monospace",
                  }}
                >
                  {assemblePrompt(selectedTemplate, variableValues)}
                </div>
              </div>

              <button
                onClick={handleUse}
                disabled={!allVarsFilled}
                style={{
                  width: "100%",
                  height: 36,
                  borderRadius: "var(--radius-md)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  background: allVarsFilled
                    ? "linear-gradient(135deg, #7C6FE0, #9F6FE0)"
                    : "rgba(255,255,255,0.06)",
                  border: allVarsFilled ? "none" : "1px solid var(--border)",
                  color: allVarsFilled ? "white" : "var(--text-muted)",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "default",
                  transition: "all 100ms ease",
                  boxShadow: allVarsFilled
                    ? "0 4px 12px rgba(124,111,224,0.35)"
                    : "none",
                }}
              >
                <ArrowRight size={14} />
                Use Template
              </button>
            </div>
          ) : (
            /* ── Template List ── */
            <>
              {/* Category pills */}
              {!query && (
                <div
                  style={{
                    padding: "10px 16px 4px",
                    display: "flex",
                    gap: 6,
                    flexWrap: "wrap",
                  }}
                >
                  <button
                    onClick={() => setActiveCategory(null)}
                    style={{
                      ...pillStyle,
                      ...(activeCategory === null ? pillActiveStyle : {}),
                    }}
                  >
                    All
                  </button>
                  {favorites.length > 0 && (
                    <button
                      onClick={() => setActiveCategory("__favorites__")}
                      style={{
                        ...pillStyle,
                        ...(activeCategory === "__favorites__" ? pillActiveStyle : {}),
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <Star size={10} />
                      Favorites
                    </button>
                  )}
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setActiveCategory(cat)}
                      style={{
                        ...pillStyle,
                        ...(activeCategory === cat ? pillActiveStyle : {}),
                      }}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}

              {/* Template items */}
              <div style={{ padding: "4px 8px 8px" }}>
                {(activeCategory === "__favorites__" ? favorites : filtered).length === 0 ? (
                  <div
                    style={{
                      padding: "32px 16px",
                      textAlign: "center",
                      fontSize: 13,
                      color: "var(--text-muted)",
                    }}
                  >
                    {activeCategory === "__favorites__"
                      ? "No favorites yet — star a template to pin it here"
                      : "No templates found"}
                  </div>
                ) : (
                  (activeCategory === "__favorites__" ? favorites : filtered).map(
                    (tpl) => (
                      <div
                        key={tpl.id}
                        onClick={() => {
                          setSelectedTemplate(tpl);
                          setVariableValues({});
                        }}
                        style={{
                          padding: "10px 12px",
                          borderRadius: "var(--radius-md)",
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          cursor: "default",
                          transition: "background 60ms ease",
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background =
                            "rgba(124,111,224,0.08)";
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = "transparent";
                        }}
                      >
                        <span style={{ fontSize: 18, flexShrink: 0 }}>
                          {tpl.icon}
                        </span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 600,
                              color: "var(--text-primary)",
                            }}
                          >
                            {tpl.name}
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: "var(--text-muted)",
                              marginTop: 1,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {tpl.description}
                          </div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite(tpl.id);
                          }}
                          style={{
                            background: "none",
                            border: "none",
                            cursor: "default",
                            color: tpl.isFavorite
                              ? "#FBBF24"
                              : "var(--text-muted)",
                            display: "flex",
                            alignItems: "center",
                            padding: 4,
                            transition: "color 60ms ease",
                          }}
                        >
                          <Star
                            size={13}
                            fill={tpl.isFavorite ? "#FBBF24" : "none"}
                          />
                        </button>
                        <span
                          style={{
                            fontSize: 10,
                            color: "var(--text-muted)",
                            flexShrink: 0,
                          }}
                        >
                          {tpl.category}
                        </span>
                      </div>
                    )
                  )
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        {!selectedTemplate && (
          <div
            style={{
              height: 32,
              padding: "0 16px",
              background: "rgba(255,255,255,0.02)",
              borderTop: "1px solid var(--border)",
              display: "flex",
              alignItems: "center",
              gap: 16,
              flexShrink: 0,
            }}
          >
            <span
              style={{
                fontSize: 10,
                color: "var(--text-muted)",
                display: "flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              <kbd>↵</kbd> select
            </span>
            <span
              style={{
                fontSize: 10,
                color: "var(--text-muted)",
                display: "flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              <kbd>esc</kbd> close
            </span>
            <span
              style={{
                fontSize: 10,
                color: "var(--text-muted)",
                marginLeft: "auto",
              }}
            >
              {filtered.length} template{filtered.length !== 1 ? "s" : ""}
            </span>
          </div>
        )}
      </motion.div>
    </>
  );

  return createPortal(
    <AnimatePresence>{templatePickerOpen && picker}</AnimatePresence>,
    document.body
  );
}

const pillStyle: React.CSSProperties = {
  padding: "4px 12px",
  fontSize: 11,
  fontWeight: 500,
  borderRadius: 20,
  border: "1px solid var(--border)",
  background: "transparent",
  color: "var(--text-secondary)",
  cursor: "default",
  transition: "all 60ms ease",
};

const pillActiveStyle: React.CSSProperties = {
  background: "rgba(124,111,224,0.12)",
  borderColor: "rgba(124,111,224,0.3)",
  color: "var(--accent)",
};
