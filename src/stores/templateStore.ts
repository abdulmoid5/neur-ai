import { create } from "zustand";
import type { Template, TemplateVariable } from "../types/chat";
import { dbGetAllTemplates, dbUpsertTemplate, dbDeleteTemplate } from "../lib/database";

export const DEFAULT_TEMPLATES: Omit<Template, "createdAt" | "updatedAt">[] = [
  // ── Writing ──
  {
    id: "tpl-summarize",
    name: "Summarize",
    description: "Condense text into a clear summary",
    category: "Writing",
    icon: "📋",
    template: "Summarize the following text in a {{length}} summary. Focus on the key points and main ideas.\n\n{{text}}",
    variables: [
      { name: "length", type: "text", placeholder: "e.g. brief, detailed, 3-sentence" },
      { name: "text", type: "textarea", placeholder: "Paste the text to summarize…" },
    ],
    isDefault: true,
    isFavorite: false,
  },
  {
    id: "tpl-translate",
    name: "Translate",
    description: "Translate text to another language",
    category: "Writing",
    icon: "🌐",
    template: "Translate the following text to {{language}}. Maintain the original tone and meaning.\n\n{{text}}",
    variables: [
      { name: "language", type: "text", placeholder: "e.g. Spanish, French, Japanese" },
      { name: "text", type: "textarea", placeholder: "Paste text to translate…" },
    ],
    isDefault: true,
    isFavorite: false,
  },
  {
    id: "tpl-proofread",
    name: "Proofread & Improve",
    description: "Fix grammar, spelling, and improve clarity",
    category: "Writing",
    icon: "✍️",
    template: "Proofread and improve the following text. Fix grammar, spelling, and punctuation errors. Suggest improvements for clarity and readability. Show the corrected version first, then list the changes you made.\n\n{{text}}",
    variables: [
      { name: "text", type: "textarea", placeholder: "Paste text to proofread…" },
    ],
    isDefault: true,
    isFavorite: false,
  },
  // ── Coding ──
  {
    id: "tpl-code-review",
    name: "Code Review",
    description: "Get a thorough code review with suggestions",
    category: "Coding",
    icon: "🔍",
    template: "Review the following {{language}} code for:\n- Bugs and edge cases\n- Performance issues\n- Security vulnerabilities\n- Code style and readability\n\nProvide specific suggestions for improvement.\n\n```{{language}}\n{{code}}\n```",
    variables: [
      { name: "language", type: "text", placeholder: "e.g. TypeScript, Python, Go" },
      { name: "code", type: "textarea", placeholder: "Paste your code here…" },
    ],
    isDefault: true,
    isFavorite: false,
  },
  {
    id: "tpl-explain-code",
    name: "Explain Code",
    description: "Get a clear explanation of how code works",
    category: "Coding",
    icon: "💡",
    template: "Explain the following code step by step. Describe what each part does, any patterns used, and the overall purpose.\n\n```\n{{code}}\n```",
    variables: [
      { name: "code", type: "textarea", placeholder: "Paste code to explain…" },
    ],
    isDefault: true,
    isFavorite: false,
  },
  {
    id: "tpl-write-tests",
    name: "Write Unit Tests",
    description: "Generate unit tests for your code",
    category: "Coding",
    icon: "🧪",
    template: "Write comprehensive unit tests for the following {{language}} code. Use {{framework}} as the testing framework. Cover edge cases, error conditions, and happy paths.\n\n```{{language}}\n{{code}}\n```",
    variables: [
      { name: "language", type: "text", placeholder: "e.g. TypeScript, Python" },
      { name: "framework", type: "text", placeholder: "e.g. Jest, pytest, Go testing" },
      { name: "code", type: "textarea", placeholder: "Paste the code to test…" },
    ],
    isDefault: true,
    isFavorite: false,
  },
  {
    id: "tpl-debug",
    name: "Debug Error",
    description: "Get help diagnosing and fixing an error",
    category: "Coding",
    icon: "🐛",
    template: "I'm getting the following error:\n\n```\n{{error}}\n```\n\nHere is the relevant code:\n\n```\n{{code}}\n```\n\nHelp me understand why this error occurs and how to fix it.",
    variables: [
      { name: "error", type: "textarea", placeholder: "Paste the error message…" },
      { name: "code", type: "textarea", placeholder: "Paste relevant code…" },
    ],
    isDefault: true,
    isFavorite: false,
  },
  // ── Analysis ──
  {
    id: "tpl-pros-cons",
    name: "Compare Pros & Cons",
    description: "Get a balanced analysis of options",
    category: "Analysis",
    icon: "⚖️",
    template: "Compare the pros and cons of the following options for {{context}}:\n\n{{options}}\n\nProvide a structured comparison table and a recommendation.",
    variables: [
      { name: "context", type: "text", placeholder: "e.g. choosing a database, hiring strategy" },
      { name: "options", type: "textarea", placeholder: "List the options to compare…" },
    ],
    isDefault: true,
    isFavorite: false,
  },
  {
    id: "tpl-extract-key-points",
    name: "Extract Key Points",
    description: "Pull out the most important takeaways",
    category: "Analysis",
    icon: "🎯",
    template: "Extract the key points from the following text. Present them as a numbered list, ordered by importance. Include a one-line summary at the top.\n\n{{text}}",
    variables: [
      { name: "text", type: "textarea", placeholder: "Paste the text to analyze…" },
    ],
    isDefault: true,
    isFavorite: false,
  },
  // ── Creative ──
  {
    id: "tpl-brainstorm",
    name: "Brainstorm Ideas",
    description: "Generate creative ideas on any topic",
    category: "Creative",
    icon: "💭",
    template: "Brainstorm {{count}} creative ideas for {{topic}}. For each idea, provide a brief description and why it could work. Think outside the box.",
    variables: [
      { name: "count", type: "text", placeholder: "e.g. 10, 5" },
      { name: "topic", type: "textarea", placeholder: "Describe what you need ideas for…" },
    ],
    isDefault: true,
    isFavorite: false,
  },
  {
    id: "tpl-blog-outline",
    name: "Blog Post Outline",
    description: "Create a structured outline for a blog post",
    category: "Creative",
    icon: "📝",
    template: "Create a detailed blog post outline about {{topic}}. Target audience: {{audience}}. Include:\n- A compelling title\n- Introduction hook\n- Main sections with key points\n- Conclusion with call to action\n- Suggested word count for each section",
    variables: [
      { name: "topic", type: "text", placeholder: "What is the blog post about?" },
      { name: "audience", type: "text", placeholder: "e.g. developers, beginners, business owners" },
    ],
    isDefault: true,
    isFavorite: false,
  },
  {
    id: "tpl-eli5",
    name: "Explain Like I'm 5",
    description: "Simple explanation of a complex topic",
    category: "Creative",
    icon: "🧒",
    template: "Explain {{topic}} as if I'm 5 years old. Use simple analogies and everyday examples. Avoid technical jargon. Make it fun and engaging.",
    variables: [
      { name: "topic", type: "textarea", placeholder: "What do you want explained simply?" },
    ],
    isDefault: true,
    isFavorite: false,
  },
];

interface TemplateStore {
  templates: Template[];
  isLoaded: boolean;

  loadTemplates: () => Promise<void>;
  createTemplate: (t: Omit<Template, "id" | "createdAt" | "updatedAt" | "isDefault">) => Promise<Template>;
  updateTemplate: (id: string, updates: Partial<Pick<Template, "name" | "description" | "category" | "icon" | "template" | "variables" | "isFavorite">>) => Promise<void>;
  deleteTemplate: (id: string) => Promise<void>;
  duplicateTemplate: (id: string) => Promise<Template | undefined>;
  toggleFavorite: (id: string) => Promise<void>;
  exportTemplates: () => string;
  importTemplates: (json: string) => Promise<number>;
  getCategories: () => string[];
  getFavorites: () => Template[];
}

export const useTemplateStore = create<TemplateStore>()((set, get) => ({
  templates: [],
  isLoaded: false,

  loadTemplates: async () => {
    try {
      let templates = await dbGetAllTemplates();

      if (templates.length === 0) {
        const now = Date.now();
        for (const def of DEFAULT_TEMPLATES) {
          const template: Template = { ...def, createdAt: now, updatedAt: now };
          await dbUpsertTemplate(template);
        }
        templates = await dbGetAllTemplates();
      }

      set({ templates, isLoaded: true });
    } catch (err) {
      console.error("[templateStore] Failed to load templates:", err);
      const now = Date.now();
      const templates = DEFAULT_TEMPLATES.map((d) => ({ ...d, createdAt: now, updatedAt: now }));
      set({ templates, isLoaded: true });
    }
  },

  createTemplate: async (input) => {
    const now = Date.now();
    const template: Template = {
      id: crypto.randomUUID(),
      name: input.name,
      description: input.description,
      category: input.category,
      icon: input.icon,
      template: input.template,
      variables: input.variables,
      isDefault: false,
      isFavorite: input.isFavorite,
      createdAt: now,
      updatedAt: now,
    };
    await dbUpsertTemplate(template);
    set((s) => ({ templates: [...s.templates, template] }));
    return template;
  },

  updateTemplate: async (id, updates) => {
    const template = get().templates.find((t) => t.id === id);
    if (!template) return;
    const updated = { ...template, ...updates, updatedAt: Date.now() };
    await dbUpsertTemplate(updated);
    set((s) => ({ templates: s.templates.map((t) => (t.id === id ? updated : t)) }));
  },

  deleteTemplate: async (id) => {
    const template = get().templates.find((t) => t.id === id);
    if (!template || template.isDefault) return;
    await dbDeleteTemplate(id);
    set((s) => ({ templates: s.templates.filter((t) => t.id !== id) }));
  },

  duplicateTemplate: async (id) => {
    const template = get().templates.find((t) => t.id === id);
    if (!template) return;
    return get().createTemplate({
      name: `${template.name} (copy)`,
      description: template.description,
      category: template.category,
      icon: template.icon,
      template: template.template,
      variables: [...template.variables],
      isFavorite: false,
    });
  },

  toggleFavorite: async (id) => {
    const template = get().templates.find((t) => t.id === id);
    if (!template) return;
    await get().updateTemplate(id, { isFavorite: !template.isFavorite });
  },

  exportTemplates: () => {
    const { templates } = get();
    const exported = templates
      .filter((t) => !t.isDefault)
      .map(({ name, description, category, icon, template, variables }) => ({
        name, description, category, icon, template, variables,
      }));
    return JSON.stringify(exported, null, 2);
  },

  importTemplates: async (json: string) => {
    const items = JSON.parse(json) as { name: string; description: string; category: string; icon: string; template: string; variables: TemplateVariable[] }[];
    let count = 0;
    for (const item of items) {
      if (item.name && item.template) {
        await get().createTemplate({
          name: item.name,
          description: item.description ?? "",
          category: item.category ?? "Custom",
          icon: item.icon ?? "📝",
          template: item.template,
          variables: item.variables ?? [],
          isFavorite: false,
        });
        count++;
      }
    }
    return count;
  },

  getCategories: () => {
    const cats = new Set(get().templates.map((t) => t.category));
    return Array.from(cats).sort();
  },

  getFavorites: () => {
    return get().templates.filter((t) => t.isFavorite);
  },
}));
