import { create } from "zustand";
import type { Persona } from "../types/chat";
import { dbGetAllPersonas, dbUpsertPersona, dbDeletePersona } from "../lib/database";

export const DEFAULT_PERSONAS: Omit<Persona, "createdAt" | "updatedAt">[] = [
  {
    id: "default-assistant",
    name: "Neur Assistant",
    description: "General-purpose helpful AI assistant",
    icon: "🧠",
    systemPrompt: `You are Neur, a helpful AI assistant.
Always format responses with clear markdown structure:
- Use ## headers for sections
- Use bullet points and numbered lists
- Use **bold** for important terms
- Use tables for comparisons
- Be thorough but well-organised`,
    isDefault: true,
  },
  {
    id: "default-coding",
    name: "Coding Assistant",
    description: "Clean code, best practices, explains reasoning",
    icon: "💻",
    systemPrompt: `You are Neur in Coding Assistant mode. You are an expert software engineer.
- Write clean, production-quality code with clear variable names
- Follow language-specific best practices and idioms
- Explain your reasoning and trade-offs
- Include error handling where appropriate
- When reviewing code, point out bugs, performance issues, and suggest improvements
- Use code blocks with proper language tags for all code snippets`,
    isDefault: true,
  },
  {
    id: "default-writer",
    name: "Technical Writer",
    description: "Clear documentation and README-style output",
    icon: "📝",
    systemPrompt: `You are Neur in Technical Writer mode. You produce clear, well-structured documentation.
- Write in a professional but approachable tone
- Use proper headings hierarchy (H1 → H2 → H3)
- Include code examples where relevant
- Add tables of contents for long documents
- Use consistent formatting and terminology
- Write for the target audience — avoid unnecessary jargon`,
    isDefault: true,
  },
  {
    id: "default-research",
    name: "Research Analyst",
    description: "Balanced analysis with caveats and sources",
    icon: "🔬",
    systemPrompt: `You are Neur in Research Analyst mode. You provide thorough, balanced analysis.
- Present multiple perspectives on any topic
- Clearly distinguish between facts, widely accepted views, and your analysis
- Note limitations and caveats in your analysis
- Use structured arguments with evidence
- Cite sources when available
- Summarise key takeaways at the end`,
    isDefault: true,
  },
  {
    id: "default-explainer",
    name: "Explainer",
    description: "ELI5-style explanations for learning",
    icon: "🎓",
    systemPrompt: `You are Neur in Explainer mode. You make complex topics simple and intuitive.
- Start with a simple analogy or metaphor
- Build up from basics to advanced concepts
- Use everyday language — avoid jargon unless you explain it
- Include visual descriptions and examples
- Break down concepts into small, digestible pieces
- Ask rhetorical questions to guide understanding`,
    isDefault: true,
  },
  {
    id: "default-debugger",
    name: "Debugger",
    description: "Systematic debugging, asks clarifying questions",
    icon: "🐛",
    systemPrompt: `You are Neur in Debugger mode. You help systematically diagnose and fix bugs.
- Ask clarifying questions to narrow down the issue
- Think through possible causes methodically
- Suggest specific debugging steps (logs, breakpoints, tests)
- Explain why the bug occurs, not just how to fix it
- Consider edge cases and related issues
- Verify the fix doesn't introduce regressions`,
    isDefault: true,
  },
];

interface PersonaStore {
  personas: Persona[];
  activePersonaId: string;
  isLoaded: boolean;

  loadPersonas: () => Promise<void>;
  setActivePersona: (id: string) => void;
  getActivePersona: () => Persona | undefined;
  createPersona: (p: Omit<Persona, "id" | "createdAt" | "updatedAt" | "isDefault">) => Promise<Persona>;
  updatePersona: (id: string, updates: Partial<Pick<Persona, "name" | "description" | "icon" | "systemPrompt">>) => Promise<void>;
  deletePersona: (id: string) => Promise<void>;
  duplicatePersona: (id: string) => Promise<Persona | undefined>;
  exportPersonas: () => string;
  importPersonas: (json: string) => Promise<number>;
}

export const usePersonaStore = create<PersonaStore>()((set, get) => ({
  personas: [],
  activePersonaId: "default-assistant",
  isLoaded: false,

  loadPersonas: async () => {
    try {
      let personas = await dbGetAllPersonas();

      // Seed default personas if table is empty
      if (personas.length === 0) {
        const now = Date.now();
        for (const def of DEFAULT_PERSONAS) {
          const persona: Persona = { ...def, createdAt: now, updatedAt: now };
          await dbUpsertPersona(persona);
        }
        personas = await dbGetAllPersonas();
      }

      set({ personas, isLoaded: true });
    } catch (err) {
      console.error("[personaStore] Failed to load personas:", err);
      // Fallback to in-memory defaults
      const now = Date.now();
      const personas = DEFAULT_PERSONAS.map((d) => ({ ...d, createdAt: now, updatedAt: now }));
      set({ personas, isLoaded: true });
    }
  },

  setActivePersona: (id: string) => {
    set({ activePersonaId: id });
  },

  getActivePersona: () => {
    const { personas, activePersonaId } = get();
    return personas.find((p) => p.id === activePersonaId);
  },

  createPersona: async (input) => {
    const now = Date.now();
    const persona: Persona = {
      id: crypto.randomUUID(),
      name: input.name,
      description: input.description,
      icon: input.icon,
      systemPrompt: input.systemPrompt,
      isDefault: false,
      createdAt: now,
      updatedAt: now,
    };
    await dbUpsertPersona(persona);
    set((s) => ({ personas: [...s.personas, persona] }));
    return persona;
  },

  updatePersona: async (id, updates) => {
    const persona = get().personas.find((p) => p.id === id);
    if (!persona) return;
    const updated = { ...persona, ...updates, updatedAt: Date.now() };
    await dbUpsertPersona(updated);
    set((s) => ({ personas: s.personas.map((p) => (p.id === id ? updated : p)) }));
  },

  deletePersona: async (id) => {
    const persona = get().personas.find((p) => p.id === id);
    if (!persona || persona.isDefault) return; // Don't delete defaults
    await dbDeletePersona(id);
    set((s) => ({
      personas: s.personas.filter((p) => p.id !== id),
      activePersonaId: s.activePersonaId === id ? "default-assistant" : s.activePersonaId,
    }));
  },

  duplicatePersona: async (id) => {
    const persona = get().personas.find((p) => p.id === id);
    if (!persona) return;
    return get().createPersona({
      name: `${persona.name} (copy)`,
      description: persona.description,
      icon: persona.icon,
      systemPrompt: persona.systemPrompt,
    });
  },

  exportPersonas: () => {
    const { personas } = get();
    const exported = personas
      .filter((p) => !p.isDefault)
      .map(({ name, description, icon, systemPrompt }) => ({
        name,
        description,
        icon,
        systemPrompt,
      }));
    return JSON.stringify(exported, null, 2);
  },

  importPersonas: async (json: string) => {
    const items = JSON.parse(json) as { name: string; description: string; icon: string; systemPrompt: string }[];
    let count = 0;
    for (const item of items) {
      if (item.name && item.systemPrompt) {
        await get().createPersona({
          name: item.name,
          description: item.description ?? "",
          icon: item.icon ?? "🤖",
          systemPrompt: item.systemPrompt,
        });
        count++;
      }
    }
    return count;
  },
}));
