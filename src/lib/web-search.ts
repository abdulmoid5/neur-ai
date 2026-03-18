export interface SearchSource {
  title: string;
  url: string;
  description: string;
}

export type SearchProvider = "brave" | "searxng";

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

async function searchBrave(
  query: string,
  apiKey: string
): Promise<SearchSource[]> {
  const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=5&safesearch=moderate`;
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      "Accept-Encoding": "gzip",
      "X-Subscription-Token": apiKey,
    },
  });
  if (!res.ok) throw new Error(`Brave Search error: ${res.status}`);
  const data = await res.json();
  const results: SearchSource[] = (data.web?.results ?? [])
    .slice(0, 5)
    .map((r: any) => ({
      title: r.title ?? "",
      url: r.url ?? "",
      description: r.description ?? r.extra_snippets?.[0] ?? "",
    }))
    .filter((r: SearchSource) => r.url && r.description);
  return results;
}

async function searchSearXNG(
  query: string,
  endpoint: string
): Promise<SearchSource[]> {
  const base = endpoint.replace(/\/$/, "");
  const url = `${base}/search?q=${encodeURIComponent(query)}&format=json&engines=google,bing,duckduckgo`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`SearXNG error: ${res.status}`);
  const data = await res.json();
  const results: SearchSource[] = (data.results ?? [])
    .slice(0, 5)
    .map((r: any) => ({
      title: r.title ?? "",
      url: r.url ?? "",
      description: r.content ?? r.description ?? "",
    }))
    .filter((r: SearchSource) => r.url && r.description);
  return results;
}

export async function searchWeb(query: string): Promise<SearchSource[]> {
  const provider = (localStorage.getItem("neur-search-provider") ?? "brave") as SearchProvider;

  if (provider === "brave") {
    const apiKey = localStorage.getItem("neur-brave-api-key") ?? "";
    if (!apiKey) throw new Error("Brave Search API key is not configured. Add it in Settings → Web Search.");
    return searchBrave(query, apiKey);
  }

  if (provider === "searxng") {
    const endpoint = localStorage.getItem("neur-searxng-endpoint") ?? "http://localhost:8888";
    return searchSearXNG(query, endpoint);
  }

  throw new Error(`Unknown search provider: ${provider}`);
}

export function buildSearchContext(results: SearchSource[], query: string): string {
  if (results.length === 0) return "";
  const snippets = results
    .map((r, i) => `[${i + 1}] ${r.title}\nURL: ${r.url}\n${r.description}`)
    .join("\n\n");
  return `The user's question may require current information. Here are recent web search results for "${query}":\n\n${snippets}\n\nUse these results to inform your answer. Cite sources by number (e.g. [1]) where relevant.`;
}
