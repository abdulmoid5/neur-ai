const STORAGE_KEY = "neur-spotlight-history";
const MAX_ENTRIES = 50;

export function getHistory(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function pushQuery(query: string): void {
  const trimmed = query.trim();
  if (!trimmed) return;
  const history = getHistory().filter((q) => q !== trimmed);
  history.unshift(trimmed);
  if (history.length > MAX_ENTRIES) history.length = MAX_ENTRIES;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
}

export function clearHistory(): void {
  localStorage.removeItem(STORAGE_KEY);
}
