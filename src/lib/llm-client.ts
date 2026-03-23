function getBase(): string {
  return (
    localStorage.getItem("neur-ollama-endpoint") ?? "http://localhost:8090"
  );
}

function isOpenAICompat(base: string): boolean {
  return base.includes("8080") || base.includes("8090") || base.includes("/v1");
}

export interface OllamaModel {
  name: string;
  size: number;
  modified_at: string;
  digest: string;
}

export interface PullProgress {
  status: string;
  completed?: number;
  total?: number;
  percent: number;
}

export interface OllamaChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

export async function checkConnection(): Promise<boolean> {
  const base = getBase();
  try {
    const res = await fetch(`${base}/api/tags`, {
      signal: AbortSignal.timeout(2000),
    });
    if (res.ok) return true;
  } catch {
    // Not available, try OpenAI-compatible endpoint
  }
  try {
    const res = await fetch(`${base}/v1/models`, {
      signal: AbortSignal.timeout(2000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function listModels(): Promise<OllamaModel[]> {
  const base = getBase();

  if (isOpenAICompat(base)) {
    const res = await fetch(`${base}/v1/models`);
    if (!res.ok) {
      throw new Error(`Failed to list models: ${res.status} ${res.statusText}`);
    }
    const data = await res.json();
    const models: OllamaModel[] = (data.data ?? []).map(
      (m: { id: string; created?: number }) => ({
        name: m.id,
        size: 0,
        modified_at: m.created
          ? new Date(m.created * 1000).toISOString()
          : new Date().toISOString(),
        digest: "",
      })
    );
    return models;
  }

  const res = await fetch(`${base}/api/tags`);
  if (!res.ok) {
    throw new Error(`Failed to list models: ${res.status} ${res.statusText}`);
  }
  const data = await res.json();
  const models: OllamaModel[] = data.models ?? [];
  models.sort(
    (a, b) =>
      new Date(b.modified_at).getTime() - new Date(a.modified_at).getTime()
  );
  return models;
}

export async function pullModel(
  name: string,
  onProgress: (p: PullProgress) => void,
  signal?: AbortSignal
): Promise<void> {
  const base = getBase();
  const res = await fetch(`${base}/api/pull`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, stream: true }),
    signal,
  });

  if (!res.ok) {
    throw new Error(`Failed to pull model: ${res.status} ${res.statusText}`);
  }

  const reader = res.body?.getReader();
  if (!reader) return;

  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const parsed = JSON.parse(trimmed);
          const percent =
            parsed.total > 0
              ? Math.round((parsed.completed / parsed.total) * 100)
              : 0;
          onProgress({ ...parsed, percent });
        } catch {
          // skip malformed lines
        }
      }
    }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return;
    }
    throw err;
  }
}

export async function deleteModel(name: string): Promise<void> {
  const base = getBase();
  const res = await fetch(`${base}/api/delete`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) {
    throw new Error(`Failed to delete model: ${res.status} ${res.statusText}`);
  }
}

export async function streamChat(
  model: string,
  messages: OllamaChatMessage[],
  onToken: (token: string) => void,
  signal: AbortSignal
): Promise<void> {
  const base = getBase();

  if (isOpenAICompat(base)) {
    return streamChatOpenAI(base, model, messages, onToken, signal);
  }

  return streamChatOllama(base, model, messages, onToken, signal);
}

function toMLXModelName(modelId: string): string {
  const map: Record<string, string> = {
    'mistral:7b':         'mlx-community/Mistral-7B-Instruct-v0.3-4bit',
    'llama3.1:8b':        'mlx-community/Meta-Llama-3.1-8B-Instruct-4bit',
    'qwen2.5-coder:7b':   'mlx-community/Qwen2.5-Coder-7B-Instruct-4bit',
    'deepseek-r1:7b':     'mlx-community/DeepSeek-R1-Distill-Qwen-7B-4bit',
    'llava:7b':           'mlx-community/llava-1.5-7b-4bit',
    'gemma3:4b':          'mlx-community/gemma-3-4b-it-4bit',
    'phi4:14b':           'mlx-community/phi-4-4bit',
    'qwen2.5:14b':        'mlx-community/Qwen2.5-14B-Instruct-4bit',
  };
  return map[modelId] ?? modelId;
}

async function streamChatOpenAI(
  base: string,
  model: string,
  messages: OllamaChatMessage[],
  onToken: (token: string) => void,
  signal: AbortSignal
): Promise<void> {
  const res = await fetch(`${base}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: toMLXModelName(model), messages, stream: true, max_tokens: 4096 }),
    signal,
  });

  if (!res.ok) {
    throw new Error(`Chat request failed: ${res.status} ${res.statusText}`);
  }

  const reader = res.body?.getReader();
  if (!reader) return;

  const decoder = new TextDecoder();
  let buffer = "";
  let pendingTokens = '';
  let lastFlush = Date.now();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        if (trimmed === "data: [DONE]") {
          if (pendingTokens) {
            onToken(pendingTokens);
          }
          return;
        }
        if (!trimmed.startsWith("data: ")) continue;
        try {
          const parsed = JSON.parse(trimmed.slice(6));
          const content = parsed.choices?.[0]?.delta?.content;
          if (content) {
            pendingTokens += content;
            const now = Date.now();
            if (now - lastFlush >= 16) {
              onToken(pendingTokens);
              pendingTokens = '';
              lastFlush = now;
              await new Promise(r => setTimeout(r, 0));
            }
          }
        } catch {
          // skip malformed lines
        }
      }
    }
    if (pendingTokens) {
      onToken(pendingTokens);
    }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return;
    }
    throw new Error(
      err instanceof Error ? err.message : "Stream chat failed"
    );
  }
}

async function streamChatOllama(
  base: string,
  model: string,
  messages: OllamaChatMessage[],
  onToken: (token: string) => void,
  signal: AbortSignal
): Promise<void> {
  const res = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages, stream: true }),
    signal,
  });

  if (!res.ok) {
    throw new Error(`Chat request failed: ${res.status} ${res.statusText}`);
  }

  const reader = res.body?.getReader();
  if (!reader) return;

  const decoder = new TextDecoder();
  let buffer = "";
  let pendingTokens = '';
  let lastFlush = Date.now();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const parsed = JSON.parse(trimmed);
          if (parsed.message?.content) {
            pendingTokens += parsed.message.content;
            const now = Date.now();
            if (now - lastFlush >= 16) {
              onToken(pendingTokens);
              pendingTokens = '';
              lastFlush = now;
              await new Promise(r => setTimeout(r, 0));
            }
          }
          if (parsed.done === true) {
            if (pendingTokens) {
              onToken(pendingTokens);
            }
            return;
          }
        } catch {
          // skip malformed lines
        }
      }
    }
    if (pendingTokens) {
      onToken(pendingTokens);
    }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return;
    }
    throw new Error(
      err instanceof Error ? err.message : "Stream chat failed"
    );
  }
}
