import { fetch as tauriFetch } from "@tauri-apps/plugin-http";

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

const USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function stripHtml(s: string): string {
  return s.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, " ").trim();
}

// ── DuckDuckGo (free, no API key) ──────────────────────────────
async function searchDuckDuckGo(query: string): Promise<SearchSource[]> {
  const res = await tauriFetch("https://lite.duckduckgo.com/lite/", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": USER_AGENT,
    },
    body: `q=${encodeURIComponent(query)}`,
  });
  if (!res.ok) throw new Error(`DuckDuckGo search error: ${res.status}`);
  const html = await res.text();

  const results: SearchSource[] = [];

  // DuckDuckGo lite returns results in a table. Each result has:
  // - A link row with class "result-link" containing <a href="...">title</a>
  // - A snippet row with class "result-snippet" containing the description
  // Parse all hrefs and snippets from the HTML using flexible regex

  // Extract all links: look for <a> tags with an href that starts with http
  const linkRegex = /<a[^>]*\brel="nofollow"[^>]*\bhref="([^"]+)"[^>]*>([^<]*(?:<[^>]*>[^<]*)*)<\/a>/gi;
  const snippetRegex = /<td[^>]*class="result-snippet"[^>]*>([\s\S]*?)<\/td>/gi;

  const links: { url: string; title: string }[] = [];
  const snippets: string[] = [];
  let match;

  while ((match = linkRegex.exec(html)) !== null) {
    const url = match[1];
    const title = stripHtml(match[2]);
    // Skip DDG internal links and ad links
    if (url.startsWith("http") && title && !url.includes("duckduckgo.com")) {
      links.push({ url, title });
    }
  }

  while ((match = snippetRegex.exec(html)) !== null) {
    const snippet = stripHtml(match[1]);
    if (snippet) snippets.push(snippet);
  }

  // If lite parsing found nothing, try the full HTML endpoint as fallback
  if (links.length === 0) {
    return searchDuckDuckGoFull(query);
  }

  for (let i = 0; i < Math.min(links.length, 5); i++) {
    results.push({
      title: links[i].title,
      url: links[i].url,
      description: snippets[i] ?? "",
    });
  }

  return results.filter((r) => r.url);
}

// Fallback: parse the full DuckDuckGo HTML endpoint
async function searchDuckDuckGoFull(query: string): Promise<SearchSource[]> {
  const res = await tauriFetch("https://html.duckduckgo.com/html/", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": USER_AGENT,
    },
    body: `q=${encodeURIComponent(query)}`,
  });
  if (!res.ok) throw new Error(`DuckDuckGo search error: ${res.status}`);
  const html = await res.text();

  const results: SearchSource[] = [];

  // Flexible: find all <a> with "result__a" anywhere in class, href in any position
  const blockRegex = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;
  const hrefRegex = /href="([^"]*)"/i;
  const snippetRegex = /<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;

  const links: { url: string; title: string }[] = [];
  const snippets: string[] = [];
  let match;

  while ((match = blockRegex.exec(html)) !== null) {
    const fullTag = html.slice(match.index, match.index + html.slice(match.index).indexOf(">") + 1);
    const hrefMatch = hrefRegex.exec(fullTag);
    if (!hrefMatch) continue;

    let url = hrefMatch[1];
    const title = stripHtml(match[1]);

    // DDG wraps URLs through a redirect — extract the actual URL
    const uddgMatch = url.match(/[?&]uddg=([^&]+)/);
    if (uddgMatch) url = decodeURIComponent(uddgMatch[1]);

    if (url && title && url.startsWith("http")) {
      links.push({ url, title });
    }
  }

  while ((match = snippetRegex.exec(html)) !== null) {
    const snippet = stripHtml(match[1]);
    if (snippet) snippets.push(snippet);
  }

  for (let i = 0; i < Math.min(links.length, 5); i++) {
    results.push({
      title: links[i].title,
      url: links[i].url,
      description: snippets[i] ?? "",
    });
  }

  return results.filter((r) => r.url);
}

// ── Brave Search (requires API key) ───────────────────────────
async function searchBrave(
  query: string,
  apiKey: string
): Promise<SearchSource[]> {
  const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=5&safesearch=moderate`;
  const res = await tauriFetch(url, {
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

// ── SearXNG (self-hosted) ─────────────────────────────────────
async function searchSearXNG(
  query: string,
  endpoint: string
): Promise<SearchSource[]> {
  const base = endpoint.replace(/\/$/, "");
  const url = `${base}/search?q=${encodeURIComponent(query)}&format=json&engines=google,bing,duckduckgo`;
  const res = await tauriFetch(url, {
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

// ── Main entry point ──────────────────────────────────────────
export async function searchWeb(query: string): Promise<SearchSource[]> {
  const provider = (localStorage.getItem("neur-search-provider") ?? "duckduckgo") as SearchProvider;

  if (provider === "duckduckgo") {
    return searchDuckDuckGo(query);
  }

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
  return `The user's question may require current information. Here are recent web search results for "${query}":\n\n${snippets}\n\nUse these results to inform your answer. Cite sources by number (e.g. [1]) where relevant. Do NOT say you cannot access the web — the search results above are real and current.`;
}
