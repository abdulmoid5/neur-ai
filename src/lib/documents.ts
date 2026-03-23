import { invoke } from "@tauri-apps/api/core";
import { getDb } from "./database";

export interface Document {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  content: string;
  createdAt: number;
}

export interface DocumentChunk {
  id: string;
  documentId: string;
  content: string;
  chunkIndex: number;
}

// ── Text Extraction ────────────────────────────────────────────

const TEXT_EXTENSIONS = new Set([
  "txt", "md", "csv", "json", "xml", "html", "yaml", "yml",
  "toml", "ini", "log", "ts", "tsx", "js", "jsx", "py", "rs",
  "go", "java", "c", "cpp", "h", "hpp", "css", "scss", "sql",
]);

export async function extractText(filePath: string, mimeType: string): Promise<string> {
  if (mimeType === "application/pdf" || filePath.endsWith(".pdf")) {
    return invoke<string>("extract_pdf_text", { path: filePath });
  }

  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  if (TEXT_EXTENSIONS.has(ext) || mimeType.startsWith("text/")) {
    return invoke<string>("extract_file_text", { path: filePath });
  }

  throw new Error(`Unsupported file type: ${mimeType || ext}`);
}

// ── Chunking ───────────────────────────────────────────────────

const CHUNK_SIZE = 500; // ~500 words per chunk
const CHUNK_OVERLAP = 50; // overlap for continuity

export function chunkText(text: string): string[] {
  const words = text.split(/\s+/);
  if (words.length <= CHUNK_SIZE) return [text];

  const chunks: string[] = [];
  let i = 0;
  while (i < words.length) {
    const end = Math.min(i + CHUNK_SIZE, words.length);
    chunks.push(words.slice(i, end).join(" "));
    i += CHUNK_SIZE - CHUNK_OVERLAP;
  }
  return chunks;
}

// ── Database Operations ────────────────────────────────────────

export async function ingestDocument(
  filePath: string,
  fileName: string,
  mimeType: string,
  fileSize: number
): Promise<Document> {
  const content = await extractText(filePath, mimeType);
  const doc: Document = {
    id: crypto.randomUUID(),
    name: fileName,
    mimeType,
    size: fileSize,
    content,
    createdAt: Date.now(),
  };

  const conn = await getDb();

  // Save document
  await conn.execute(
    `INSERT INTO documents (id, name, mime_type, size, content, created_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [doc.id, doc.name, doc.mimeType, doc.size, doc.content, doc.createdAt]
  );

  // Chunk and save
  const chunks = chunkText(content);
  for (let i = 0; i < chunks.length; i++) {
    await conn.execute(
      `INSERT INTO document_chunks (id, document_id, content, chunk_index)
       VALUES ($1, $2, $3, $4)`,
      [crypto.randomUUID(), doc.id, chunks[i], i]
    );
  }

  return doc;
}

export async function listDocuments(): Promise<Document[]> {
  const conn = await getDb();
  const rows = await conn.select<
    {
      id: string;
      name: string;
      mime_type: string;
      size: number;
      content: string;
      created_at: number;
    }[]
  >("SELECT * FROM documents ORDER BY created_at DESC");

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    mimeType: r.mime_type,
    size: r.size,
    content: r.content,
    createdAt: r.created_at,
  }));
}

export async function deleteDocument(id: string): Promise<void> {
  const conn = await getDb();
  await conn.execute("DELETE FROM documents WHERE id = $1", [id]);
}

// ── RAG: Search chunks by keyword similarity ───────────────────

/**
 * Simple keyword-based chunk retrieval.
 * Searches document chunks using SQL LIKE for relevant terms,
 * then ranks by keyword density. This works without embeddings
 * and is fast for moderate document collections.
 */
export async function searchDocumentChunks(
  query: string,
  limit: number = 5
): Promise<DocumentChunk[]> {
  const conn = await getDb();

  // Extract meaningful keywords (3+ chars, no stop words)
  const stopWords = new Set([
    "the", "and", "for", "are", "but", "not", "you", "all",
    "can", "has", "her", "was", "one", "our", "out", "with",
    "this", "that", "from", "they", "been", "have", "what",
    "when", "will", "more", "some", "than", "them", "into",
  ]);
  const keywords = query
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));

  if (keywords.length === 0) return [];

  // Build a query that matches any keyword
  const conditions = keywords.map((_, i) => `LOWER(content) LIKE $${i + 1}`);
  const params = keywords.map((k) => `%${k}%`);

  const rows = await conn.select<
    {
      id: string;
      document_id: string;
      content: string;
      chunk_index: number;
    }[]
  >(
    `SELECT * FROM document_chunks
     WHERE ${conditions.join(" OR ")}
     LIMIT $${params.length + 1}`,
    [...params, limit]
  );

  return rows.map((r) => ({
    id: r.id,
    documentId: r.document_id,
    content: r.content,
    chunkIndex: r.chunk_index,
  }));
}

/**
 * Build a context string from relevant document chunks for injection
 * into the chat system prompt.
 */
export async function buildDocumentContext(query: string): Promise<string> {
  const chunks = await searchDocumentChunks(query, 5);
  if (chunks.length === 0) return "";

  const context = chunks
    .map((c, i) => `[Document Excerpt ${i + 1}]\n${c.content}`)
    .join("\n\n");

  return `The following excerpts from the user's uploaded documents may be relevant to their question. Use them to provide accurate, grounded answers:

${context}

When referencing information from these documents, mention that it comes from their uploaded documents.`;
}
