/**
 * Tool Use / Function Calling Framework
 *
 * Since local models (Ollama/MLX) don't consistently support native
 * function calling, we use a prompt-injection approach:
 * 1. Tools are described in the system prompt
 * 2. The model outputs <tool_call>...</tool_call> blocks
 * 3. We parse and execute them, then feed results back
 */

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    name: string;
    type: string;
    description: string;
    required?: boolean;
  }[];
  execute: (params: Record<string, string>) => Promise<string>;
}

// ── Built-in Tools ─────────────────────────────────────────────

const calculatorTool: ToolDefinition = {
  name: "calculator",
  description: "Evaluate a mathematical expression. Supports basic arithmetic, percentages, and common math functions.",
  parameters: [
    { name: "expression", type: "string", description: "The math expression to evaluate, e.g. '(15 * 3) + 7'", required: true },
  ],
  execute: async (params) => {
    try {
      // Safe math evaluation — only allows numbers, operators, parens, and Math functions
      const expr = params.expression;
      if (!/^[\d\s+\-*/().,%^]+$/.test(expr.replace(/Math\.\w+/g, ""))) {
        return `Error: Expression contains invalid characters`;
      }
      const sanitized = expr
        .replace(/\^/g, "**")
        .replace(/(\d+)%/g, "($1/100)");
      // eslint-disable-next-line no-new-func
      const result = new Function(`"use strict"; return (${sanitized})`)();
      return `${result}`;
    } catch (err) {
      return `Error: ${(err as Error).message}`;
    }
  },
};

const dateTimeTool: ToolDefinition = {
  name: "datetime",
  description: "Get the current date, time, or timezone information.",
  parameters: [
    { name: "format", type: "string", description: "What to return: 'date', 'time', 'datetime', 'timestamp', or 'timezone'", required: true },
  ],
  execute: async (params) => {
    const now = new Date();
    switch (params.format) {
      case "date":
        return now.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
      case "time":
        return now.toLocaleTimeString("en-US", { hour12: true });
      case "timestamp":
        return now.toISOString();
      case "timezone":
        return Intl.DateTimeFormat().resolvedOptions().timeZone;
      case "datetime":
      default:
        return now.toLocaleString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
    }
  },
};

const unitConverterTool: ToolDefinition = {
  name: "convert",
  description: "Convert between common units (temperature, distance, weight, data size).",
  parameters: [
    { name: "value", type: "number", description: "The numeric value to convert", required: true },
    { name: "from", type: "string", description: "Source unit (e.g. 'celsius', 'km', 'kg', 'GB')", required: true },
    { name: "to", type: "string", description: "Target unit (e.g. 'fahrenheit', 'miles', 'lbs', 'MB')", required: true },
  ],
  execute: async (params) => {
    const val = parseFloat(params.value);
    const from = params.from.toLowerCase();
    const to = params.to.toLowerCase();

    const conversions: Record<string, Record<string, (v: number) => number>> = {
      celsius: { fahrenheit: (v) => v * 9 / 5 + 32, kelvin: (v) => v + 273.15 },
      fahrenheit: { celsius: (v) => (v - 32) * 5 / 9, kelvin: (v) => (v - 32) * 5 / 9 + 273.15 },
      km: { miles: (v) => v * 0.621371, m: (v) => v * 1000, ft: (v) => v * 3280.84 },
      miles: { km: (v) => v * 1.60934, m: (v) => v * 1609.34, ft: (v) => v * 5280 },
      kg: { lbs: (v) => v * 2.20462, g: (v) => v * 1000, oz: (v) => v * 35.274 },
      lbs: { kg: (v) => v * 0.453592, g: (v) => v * 453.592, oz: (v) => v * 16 },
      gb: { mb: (v) => v * 1024, tb: (v) => v / 1024, kb: (v) => v * 1048576 },
      mb: { gb: (v) => v / 1024, kb: (v) => v * 1024, tb: (v) => v / 1048576 },
    };

    const fn = conversions[from]?.[to];
    if (!fn) return `Error: Cannot convert from ${from} to ${to}`;
    const result = fn(val);
    return `${val} ${from} = ${Number(result.toFixed(6))} ${to}`;
  },
};

const randomTool: ToolDefinition = {
  name: "random",
  description: "Generate a random number, UUID, or pick from a list.",
  parameters: [
    { name: "type", type: "string", description: "'number' (min/max range), 'uuid', or 'pick' (from comma-separated items)", required: true },
    { name: "min", type: "number", description: "Minimum value (for type=number)", required: false },
    { name: "max", type: "number", description: "Maximum value (for type=number)", required: false },
    { name: "items", type: "string", description: "Comma-separated list (for type=pick)", required: false },
  ],
  execute: async (params) => {
    switch (params.type) {
      case "number": {
        const min = parseFloat(params.min ?? "1");
        const max = parseFloat(params.max ?? "100");
        return `${Math.floor(Math.random() * (max - min + 1)) + min}`;
      }
      case "uuid":
        return crypto.randomUUID();
      case "pick": {
        const items = (params.items ?? "").split(",").map((s) => s.trim()).filter(Boolean);
        if (items.length === 0) return "Error: No items provided";
        return items[Math.floor(Math.random() * items.length)];
      }
      default:
        return "Error: Unknown type. Use 'number', 'uuid', or 'pick'.";
    }
  },
};

// ── Tool Registry ──────────────────────────────────────────────

export const BUILT_IN_TOOLS: ToolDefinition[] = [
  calculatorTool,
  dateTimeTool,
  unitConverterTool,
  randomTool,
];

export function getToolByName(name: string): ToolDefinition | undefined {
  return BUILT_IN_TOOLS.find((t) => t.name === name);
}

// ── System Prompt Injection ────────────────────────────────────

export function buildToolSystemPrompt(): string {
  const toolDescs = BUILT_IN_TOOLS.map((t) => {
    const params = t.parameters
      .map((p) => `  - ${p.name} (${p.type}${p.required ? ", required" : ""}): ${p.description}`)
      .join("\n");
    return `### ${t.name}\n${t.description}\nParameters:\n${params}`;
  }).join("\n\n");

  return `You have access to the following tools. To use a tool, output a tool call block in this exact format:

<tool_call>
{"name": "tool_name", "parameters": {"param1": "value1"}}
</tool_call>

You may use multiple tool calls in one response. After each tool call, the result will be provided in a <tool_result> block.

Available tools:

${toolDescs}

Only use tools when they would genuinely help answer the user's question. For simple questions that don't need tools, just answer directly.`;
}

// ── Tool Call Parsing & Execution ──────────────────────────────

interface ToolCall {
  name: string;
  parameters: Record<string, string>;
}

export function parseToolCalls(content: string): ToolCall[] {
  const calls: ToolCall[] = [];
  const regex = /<tool_call>\s*(\{[\s\S]*?\})\s*<\/tool_call>/g;
  let match;
  while ((match = regex.exec(content)) !== null) {
    try {
      const parsed = JSON.parse(match[1]);
      if (parsed.name && typeof parsed.parameters === "object") {
        calls.push(parsed as ToolCall);
      }
    } catch { /* skip malformed */ }
  }
  return calls;
}

export function hasToolCalls(content: string): boolean {
  return /<tool_call>/.test(content);
}

export async function executeToolCalls(calls: ToolCall[]): Promise<string> {
  const results: string[] = [];
  for (const call of calls) {
    const tool = getToolByName(call.name);
    if (!tool) {
      results.push(`<tool_result>\nError: Unknown tool "${call.name}"\n</tool_result>`);
      continue;
    }
    try {
      const result = await tool.execute(call.parameters);
      results.push(`<tool_result>\n${result}\n</tool_result>`);
    } catch (err) {
      results.push(`<tool_result>\nError: ${(err as Error).message}\n</tool_result>`);
    }
  }
  return results.join("\n");
}
