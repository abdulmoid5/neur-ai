import { invoke } from "@tauri-apps/api/core";

export interface SearchSource {
  title: string;
  url: string;
  description: string;
  page_content?: string;
}

export type SearchProvider = "duckduckgo" | "brave" | "searxng";

// Keywords that suggest live/current data is needed
const LIVE_DATA_KEYWORDS = [
  "latest", "recent", "current", "today", "now", "right now",
  "this week", "this month", "this year",
  "2024", "2025", "2026", "2027",
  "news", "update", "updated", "price", "weather", "forecast",
  "score", "standings", "trending", "happening",
  "just released", "announced", "launched",
  "stock", "crypto", "bitcoin", "ethereum",
];

export function needsWebSearch(query: string): boolean {
  const lower = query.toLowerCase();
  return LIVE_DATA_KEYWORDS.some((kw) => lower.includes(kw));
}

export async function searchWeb(query: string): Promise<SearchSource[]> {
  const provider = localStorage.getItem("neur-search-provider") ?? "duckduckgo";
  const apiKey = localStorage.getItem("neur-brave-api-key") ?? undefined;
  const endpoint = localStorage.getItem("neur-searxng-endpoint") ?? undefined;

  const results = await invoke<SearchSource[]>("web_search", {
    query,
    provider,
    apiKey,
    endpoint,
  });

  return results;
}

export function buildSearchContext(results: SearchSource[], query: string): string {
  if (results.length === 0) return "";

  const snippets = results
    .map((r, i) => {
      let entry = `[${i + 1}] ${r.title}\nURL: ${r.url}\nSnippet: ${r.description}`;
      if (r.page_content) {
        entry += `\nPage content:\n${r.page_content}`;
      }
      return entry;
    })
    .join("\n\n---\n\n");

  return `IMPORTANT: A live web search was just performed for the user's latest message. The actual page content from the top results has been fetched and is provided below. These are REAL, CURRENT sources.

Search query: "${query}"

${snippets}

RULES:
- Answer using ONLY facts explicitly stated in the sources above.
- Do NOT invent, guess, or hallucinate any names, numbers, dates, or details not found in the text above.
- If a specific detail the user asked about is clearly stated in the page content, quote it directly.
- If the sources do not contain enough information to fully answer, say what the sources DO say and provide the URLs for the user to check themselves.
- Cite sources by number (e.g. [1]).
- NEVER provide hypothetical or example data. Only real data from the sources.`;
}
