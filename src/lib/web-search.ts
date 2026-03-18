import { invoke } from "@tauri-apps/api/core";

export interface SearchSource {
  title: string;
  url: string;
  description: string;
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
    .map((r, i) => `[${i + 1}] ${r.title}\nURL: ${r.url}\n${r.description}`)
    .join("\n\n");
  return `IMPORTANT: A live web search was just performed for the user's latest message. These are REAL, CURRENT search results — use them to answer. Do NOT say you cannot access the web or provide hypothetical/example data. Extract and present the actual information from these results.

Search query: "${query}"

${snippets}

Instructions: Answer using ONLY the information from these search results. Cite sources by number (e.g. [1]). If the results contain specific data (temperatures, names, dates, prices), include those exact values in your answer.`;
}
