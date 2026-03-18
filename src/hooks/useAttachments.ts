import { useState, useCallback } from "react";
import type { Attachment } from "../types/chat";

const TEXT_EXTENSIONS = new Set([
  ".txt", ".md", ".ts", ".tsx", ".js", ".jsx", ".json", ".csv",
  ".py", ".rs", ".go", ".html", ".css", ".yaml", ".yml", ".env",
  ".sh", ".xml", ".log", ".sql", ".toml", ".ini", ".cfg", ".rtf",
]);

function isTextFile(filename: string, mimeType: string): boolean {
  const ext = filename.slice(filename.lastIndexOf(".")).toLowerCase();
  if (TEXT_EXTENSIONS.has(ext)) return true;
  if (mimeType.startsWith("text/")) return true;
  if (mimeType === "application/json") return true;
  if (mimeType === "application/xml") return true;
  return false;
}

export function useAttachments() {
  const [attachments, setAttachments] = useState<Attachment[]>([]);

  const addFiles = useCallback(async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    const results = await Promise.all(
      fileArray.map(
        async (file): Promise<Attachment> => {
          if (file.type.startsWith("image/")) {
            const data = await readAsBase64(file);
            return {
              id: crypto.randomUUID(),
              name: file.name,
              type: "image",
              mimeType: file.type,
              data,
              size: file.size,
            };
          }

          // For text-based files, read as text directly (avoids base64 decode issues)
          if (isTextFile(file.name, file.type)) {
            const text = await readAsText(file);
            // Store as base64 for consistency, but from clean text
            const data = btoa(unescape(encodeURIComponent(text)));
            return {
              id: crypto.randomUUID(),
              name: file.name,
              type: "file",
              mimeType: file.type || "text/plain",
              data,
              size: file.size,
            };
          }

          // Binary files (PDF, docx, etc.) — store as base64
          const data = await readAsBase64(file);
          return {
            id: crypto.randomUUID(),
            name: file.name,
            type: "file",
            mimeType: file.type,
            data,
            size: file.size,
          };
        }
      )
    );
    setAttachments((prev) => [...prev, ...results]);
  }, []);

  const remove = useCallback((id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const clear = useCallback(() => setAttachments([]), []);

  return { attachments, addFiles, remove, clear };
}

async function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(",")[1]); // strip data:mime;base64, prefix
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function readAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsText(file);
  });
}
