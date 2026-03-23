import { streamChat } from "./llm-client";
import { useModelStore } from "../stores/modelStore";

export interface SpotlightChatOptions {
  query: string;
  onToken: (token: string) => void;
  signal: AbortSignal;
}

export async function spotlightChat({
  query,
  onToken,
  signal,
}: SpotlightChatOptions): Promise<void> {
  const modelId =
    useModelStore.getState().selectedModelId || "qwen2.5:14b";

  const messages = [
    {
      role: "system" as const,
      content:
        "You are Neur, a helpful AI assistant responding via a quick-access overlay. " +
        "Keep answers concise and direct — aim for 1-3 short paragraphs. " +
        "Use markdown formatting when helpful. " +
        "If a question requires a very long answer, say so briefly and suggest the user open it in the full app.",
    },
    {
      role: "user" as const,
      content: query,
    },
  ];

  await streamChat(modelId, messages, onToken, signal);
}
