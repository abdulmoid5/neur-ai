import { useCallback } from "react";
import { renderMarkdown } from "../lib/markdown";

export function useMarkdown() {
  return useCallback(
    (content: string): string => renderMarkdown(content, { interactiveButtons: true }),
    [],
  );
}
