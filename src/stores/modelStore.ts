import { create } from "zustand";
import type { OllamaModel, PullProgress } from "../lib/llm-client";
import * as ollama from "../lib/llm-client";
import { MODEL_REGISTRY } from "../lib/models";

interface ModelStore {
  selectedModelId: string;
  downloadedModels: OllamaModel[];
  pullingModels: Record<string, PullProgress>;
  isRefreshing: boolean;
  _pullAbortControllers: Record<string, AbortController>;

  setSelectedModel: (id: string) => void;
  refreshModels: () => Promise<void>;
  pullModel: (id: string) => Promise<void>;
  cancelPull: (id: string) => void;
  deleteModel: (id: string) => Promise<void>;
}

export const useModelStore = create<ModelStore>((set, get) => ({
  selectedModelId: "qwen2.5:14b",
  downloadedModels: [],
  pullingModels: {},
  isRefreshing: false,
  _pullAbortControllers: {},

  setSelectedModel: (id: string) => {
    set({ selectedModelId: id });
  },

  refreshModels: async () => {
    set({ isRefreshing: true });
    try {
      const endpoint = localStorage.getItem('neur-ollama-endpoint') ?? 'http://localhost:8090';
      const isMLX = endpoint.includes('8080') || endpoint.includes('8090') || endpoint.includes('/v1');
      const models = await ollama.listModels();
      if (isMLX && models.length === 0) {
        const selectedId = get().selectedModelId;
        set({
          downloadedModels: [{
            name: selectedId,
            size: 0,
            modified_at: new Date().toISOString(),
            digest: 'mlx',
          }],
          isRefreshing: false,
        });
        return;
      }
      set({ downloadedModels: models, isRefreshing: false });
    } catch {
      const endpoint = localStorage.getItem('neur-ollama-endpoint') ?? 'http://localhost:8090';
      const isMLX = endpoint.includes('8080') || endpoint.includes('8090') || endpoint.includes('/v1');
      if (isMLX) {
        const selectedId = get().selectedModelId;
        set({
          downloadedModels: [{
            name: selectedId,
            size: 0,
            modified_at: new Date().toISOString(),
            digest: 'mlx',
          }],
          isRefreshing: false,
        });
      } else {
        set({ isRefreshing: false });
      }
    }
  },

  pullModel: async (id: string) => {
    const ac = new AbortController();
    set((s) => ({
      _pullAbortControllers: { ...s._pullAbortControllers, [id]: ac },
    }));

    try {
      await ollama.pullModel(
        id,
        (progress) => {
          set((s) => ({
            pullingModels: { ...s.pullingModels, [id]: progress },
          }));
        },
        ac.signal
      );
      await get().refreshModels();
    } finally {
      set((s) => {
        const { [id]: _p, ...restPulling } = s.pullingModels;
        const { [id]: _a, ...restControllers } = s._pullAbortControllers;
        return {
          pullingModels: restPulling,
          _pullAbortControllers: restControllers,
        };
      });
    }
  },

  cancelPull: (id: string) => {
    get()._pullAbortControllers[id]?.abort();
    set((s) => {
      const { [id]: _p, ...restPulling } = s.pullingModels;
      const { [id]: _a, ...restControllers } = s._pullAbortControllers;
      return {
        pullingModels: restPulling,
        _pullAbortControllers: restControllers,
      };
    });
  },

  deleteModel: async (id: string) => {
    await ollama.deleteModel(id);
    await get().refreshModels();
  },
}));

// Validate saved model on boot — reset if not in registry
const savedId = useModelStore.getState().selectedModelId;
const isValid = MODEL_REGISTRY.some((m) => m.id === savedId);
if (!isValid) {
  useModelStore.getState().setSelectedModel("qwen2.5:14b");
}
