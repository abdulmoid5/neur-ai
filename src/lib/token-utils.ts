import { getModelDef } from "./models";

/**
 * Approximate token count using a simple heuristic:
 * ~4 characters per token for English text (GPT/LLM average).
 * This avoids pulling in a full tokenizer library.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  // Rough estimate: 1 token ≈ 4 chars for English, slightly less for code
  return Math.ceil(text.length / 4);
}

/** Estimate tokens for a chat message (role overhead + content) */
export function estimateMessageTokens(msg: { role: string; content: string }): number {
  // ~4 tokens overhead per message for role/formatting
  return 4 + estimateTokens(msg.content);
}

/**
 * Trim message history to fit within the model's context window.
 * Keeps the system prompt and the latest user message, then fills
 * from the most recent messages backwards.
 *
 * @param modelId - Model identifier to look up context window size
 * @param messages - Full message array [system, ...history, latest_user]
 * @param reserveForResponse - Tokens to reserve for the model's response
 * @returns Trimmed messages that fit within the context window
 */
export function trimToContextWindow(
  modelId: string,
  messages: { role: string; content: string }[],
  reserveForResponse: number = 2048
): { role: string; content: string }[] {
  const modelDef = getModelDef(modelId);
  const contextWindow = modelDef?.contextWindow ?? 32768;
  const maxInputTokens = contextWindow - reserveForResponse;

  if (messages.length === 0) return messages;

  // Always keep the system prompt (first message) and the latest user message (last)
  const systemMsg = messages[0]?.role === "system" ? messages[0] : null;
  const lastMsg = messages[messages.length - 1];
  const middle = systemMsg
    ? messages.slice(1, -1)
    : messages.slice(0, -1);

  let usedTokens = 0;
  if (systemMsg) usedTokens += estimateMessageTokens(systemMsg);
  usedTokens += estimateMessageTokens(lastMsg);

  if (usedTokens >= maxInputTokens) {
    // Even system + last message exceeds limit — send just those
    return systemMsg ? [systemMsg, lastMsg] : [lastMsg];
  }

  // Fill from most recent messages backwards
  const kept: { role: string; content: string }[] = [];
  for (let i = middle.length - 1; i >= 0; i--) {
    const tokens = estimateMessageTokens(middle[i]);
    if (usedTokens + tokens > maxInputTokens) break;
    usedTokens += tokens;
    kept.unshift(middle[i]);
  }

  const result: { role: string; content: string }[] = [];
  if (systemMsg) result.push(systemMsg);
  result.push(...kept);
  result.push(lastMsg);
  return result;
}
