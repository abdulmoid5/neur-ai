import type { OllamaModel } from "./llm-client";

export type ModelCategory = "reasoning" | "coding" | "fast";

export interface ModelDef {
  id: string;
  displayName: string;
  name: string;
  category: ModelCategory;
  contextWindow: number;
  sizeGb: number;
  description: string;
  badge?: string;
  recommended?: boolean;
}

export const MODEL_REGISTRY: ModelDef[] = [
  // ── GENERAL ─────────────────────────────────────────────────
  {
    id: "mistral:7b",
    displayName: "Neur General",
    name: "Neur General",
    category: "fast",
    contextWindow: 32768,
    sizeGb: 4.1,
    description: "Best all-round — fast, reliable, works now",
    badge: "Recommended",
    recommended: true,
  },
  {
    id: "llama3.1:8b",
    displayName: "Neur Plus",
    name: "Neur Plus",
    category: "fast",
    contextWindow: 131072,
    sizeGb: 4.7,
    description: "Meta latest, strong reasoning at this size",
  },
  {
    id: "gemma3:4b",
    displayName: "Neur Mini",
    name: "Neur Mini",
    category: "fast",
    contextWindow: 131072,
    sizeGb: 3.3,
    description: "Google model, excellent instruction following",
  },
  {
    id: "phi4:14b",
    displayName: "Neur Smart",
    name: "Neur Smart",
    category: "fast",
    contextWindow: 16384,
    sizeGb: 7.9,
    description: "Microsoft SLM, punches well above its weight",
    badge: "Smart",
  },

  {
    id: "qwen2.5:14b",
    displayName: "Neur Smart 14B",
    name: "Neur Smart 14B",
    category: "reasoning",
    contextWindow: 32768,
    sizeGb: 8.3,
    description: "Qwen 14B — excellent reasoning and infographics",
    badge: "Recommended",
    recommended: true,
  },

  // ── CODING ───────────────────────────────────────────────────
  {
    id: "qwen2.5-coder:7b",
    displayName: "Neur Coder",
    name: "Neur Coder",
    category: "coding",
    contextWindow: 32768,
    sizeGb: 4.7,
    description: "Best coding model at this size, great for TypeScript",
    badge: "Best for Code",
  },
  {
    id: "codellama:7b",
    displayName: "Neur Code Lite",
    name: "Neur Code Lite",
    category: "coding",
    contextWindow: 16384,
    sizeGb: 3.8,
    description: "Meta coding specialist, fast and reliable",
  },
  {
    id: "deepseek-coder:6.7b",
    displayName: "Neur Debug",
    name: "Neur Debug",
    category: "coding",
    contextWindow: 16384,
    sizeGb: 3.8,
    description: "Strong at code completion and debugging",
  },

  // ── REASONING ────────────────────────────────────────────────
  {
    id: "deepseek-r1:7b",
    displayName: "Neur Reason",
    name: "Neur Reason",
    category: "reasoning",
    contextWindow: 32768,
    sizeGb: 4.7,
    description: "Thinks step-by-step before answering, best for hard problems",
    badge: "Best Reasoning",
  },
  {
    id: "qwen3:8b",
    displayName: "Neur Think",
    name: "Neur Think",
    category: "reasoning",
    contextWindow: 32768,
    sizeGb: 5.2,
    description: "Alibaba latest, strong at reasoning and coding",
  },
  {
    id: "llama3.2:3b",
    displayName: "Neur Fast",
    name: "Neur Fast",
    category: "fast",
    contextWindow: 131072,
    sizeGb: 2.0,
    description: "Smallest and fastest — great for quick tasks",
    badge: "Fastest",
  },
  {
    id: "llava:7b",
    displayName: "Neur Vision",
    name: "Neur Vision",
    category: "fast",
    contextWindow: 4096,
    sizeGb: 4.7,
    description: "See and understand images and screenshots",
    badge: "Vision",
  },
];

export const CATEGORY_ORDER: ModelCategory[] = ["fast", "coding", "reasoning"];

export const CATEGORY_LABELS: Record<ModelCategory, string> = {
  fast: "General",
  coding: "Coding",
  reasoning: "Reasoning",
};

export function getModelDef(id: string): ModelDef | undefined {
  return MODEL_REGISTRY.find((m) => m.id === id);
}

export function getModelsByCategory(category: ModelCategory): ModelDef[] {
  return MODEL_REGISTRY.filter((m) => m.category === category);
}

export function isModelDownloaded(
  modelId: string,
  downloadedModels: OllamaModel[]
): boolean {
  return downloadedModels.some((m) => m.name === modelId);
}
