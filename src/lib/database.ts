import Database from "@tauri-apps/plugin-sql";
import type { Conversation, Message, Attachment, SearchSource, Persona, Template, TemplateVariable, Folder, Tag } from "../types/chat";

let db: Database | null = null;

export async function getDb(): Promise<Database> {
  if (!db) {
    db = await Database.load("sqlite:neur.db");
  }
  return db;
}

// ── Conversations ──────────────────────────────────────────────

export async function dbGetAllConversations(): Promise<Conversation[]> {
  const conn = await getDb();
  const rows = await conn.select<
    {
      id: string;
      title: string;
      model: string;
      persona_id: string | null;
      created_at: number;
      updated_at: number;
      active_branches: string | null;
      folder_id: string | null;
    }[]
  >("SELECT * FROM conversations ORDER BY updated_at DESC");

  // Load all conversation-tag mappings in one query
  const tagRows = await conn.select<{ conversation_id: string; tag_id: string }[]>(
    "SELECT conversation_id, tag_id FROM conversation_tags"
  );
  const tagMap = new Map<string, string[]>();
  for (const tr of tagRows) {
    const list = tagMap.get(tr.conversation_id) ?? [];
    list.push(tr.tag_id);
    tagMap.set(tr.conversation_id, list);
  }

  const conversations: Conversation[] = [];
  for (const row of rows) {
    const messages = await dbGetMessages(row.id);
    let activeBranches: Record<string, string> = {};
    if (row.active_branches) {
      try { activeBranches = JSON.parse(row.active_branches); } catch { /* ignore */ }
    }
    conversations.push({
      id: row.id,
      title: row.title,
      model: row.model,
      ...(row.persona_id ? { personaId: row.persona_id } : {}),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      messages,
      activeBranches,
      folderId: row.folder_id ?? null,
      tags: tagMap.get(row.id) ?? [],
    });
  }
  return conversations;
}

export async function dbUpsertConversation(conv: Conversation): Promise<void> {
  const conn = await getDb();
  await conn.execute(
    `INSERT INTO conversations (id, title, model, persona_id, created_at, updated_at, active_branches, folder_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT(id) DO UPDATE SET title=$2, model=$3, persona_id=$4, updated_at=$6, active_branches=$7, folder_id=$8`,
    [conv.id, conv.title, conv.model, conv.personaId ?? null, conv.createdAt, conv.updatedAt, JSON.stringify(conv.activeBranches ?? {}), conv.folderId ?? null]
  );
}

export async function dbDeleteConversation(id: string): Promise<void> {
  const conn = await getDb();
  await conn.execute("DELETE FROM conversations WHERE id = $1", [id]);
}

export async function dbClearAllConversations(): Promise<void> {
  const conn = await getDb();
  await conn.execute("DELETE FROM messages");
  await conn.execute("DELETE FROM conversations");
}

// ── Messages ───────────────────────────────────────────────────

export async function dbGetMessages(conversationId: string): Promise<Message[]> {
  const conn = await getDb();
  const rows = await conn.select<
    {
      id: string;
      conversation_id: string;
      role: "user" | "assistant" | "system";
      content: string;
      timestamp: number;
      model: string | null;
      is_error: number;
      attachments: string | null;
      sources: string | null;
      sort_order: number;
      parent_id: string | null;
    }[]
  >(
    "SELECT * FROM messages WHERE conversation_id = $1 ORDER BY sort_order ASC",
    [conversationId]
  );

  return rows.map((r) => {
    const msg: Message = {
      id: r.id,
      role: r.role,
      content: r.content,
      timestamp: r.timestamp,
    };
    if (r.model) msg.model = r.model;
    if (r.is_error) msg.isError = true;
    if (r.parent_id !== null && r.parent_id !== undefined) {
      msg.parentId = r.parent_id;
    } else if (r.parent_id === null) {
      // Explicitly set — this is a root message in a tree conversation
      // We leave parentId undefined for legacy messages (before branching migration)
    }
    if (r.attachments) {
      try {
        msg.attachments = JSON.parse(r.attachments) as Attachment[];
      } catch { /* ignore */ }
    }
    if (r.sources) {
      try {
        msg.sources = JSON.parse(r.sources) as SearchSource[];
      } catch { /* ignore */ }
    }
    return msg;
  });
}

export async function dbUpsertMessage(
  conversationId: string,
  msg: Message,
  sortOrder: number
): Promise<void> {
  const conn = await getDb();
  await conn.execute(
    `INSERT INTO messages (id, conversation_id, role, content, timestamp, model, is_error, attachments, sources, sort_order, parent_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT(id) DO UPDATE SET content=$4, model=$6, is_error=$7, attachments=$8, sources=$9, parent_id=$11`,
    [
      msg.id,
      conversationId,
      msg.role,
      msg.content,
      msg.timestamp,
      msg.model ?? null,
      msg.isError ? 1 : 0,
      msg.attachments ? JSON.stringify(msg.attachments) : null,
      msg.sources ? JSON.stringify(msg.sources) : null,
      sortOrder,
      msg.parentId ?? null,
    ]
  );
}

export async function dbDeleteMessages(conversationId: string): Promise<void> {
  const conn = await getDb();
  await conn.execute("DELETE FROM messages WHERE conversation_id = $1", [
    conversationId,
  ]);
}

export async function dbDeleteMessagesByIds(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const conn = await getDb();
  const placeholders = ids.map((_, i) => `$${i + 1}`).join(",");
  await conn.execute(
    `DELETE FROM messages WHERE id IN (${placeholders})`,
    ids
  );
}

// ── Settings ───────────────────────────────────────────────────

export async function dbGetSetting(key: string): Promise<string | null> {
  const conn = await getDb();
  const rows = await conn.select<{ value: string }[]>(
    "SELECT value FROM settings WHERE key = $1",
    [key]
  );
  return rows.length > 0 ? rows[0].value : null;
}

export async function dbSetSetting(key: string, value: string): Promise<void> {
  const conn = await getDb();
  await conn.execute(
    `INSERT INTO settings (key, value) VALUES ($1, $2)
     ON CONFLICT(key) DO UPDATE SET value=$2`,
    [key, value]
  );
}

// ── Full-text search across conversations ──────────────────────

export async function dbSearchMessages(query: string): Promise<
  { conversationId: string; conversationTitle: string; message: Message }[]
> {
  const conn = await getDb();
  const pattern = `%${query}%`;
  const rows = await conn.select<
    {
      id: string;
      conversation_id: string;
      role: "user" | "assistant" | "system";
      content: string;
      timestamp: number;
      model: string | null;
      is_error: number;
      attachments: string | null;
      sources: string | null;
      conv_title: string;
    }[]
  >(
    `SELECT m.*, c.title as conv_title
     FROM messages m
     JOIN conversations c ON c.id = m.conversation_id
     WHERE m.content LIKE $1 AND m.role != 'system'
     ORDER BY m.timestamp DESC
     LIMIT 50`,
    [pattern]
  );

  return rows.map((r) => ({
    conversationId: r.conversation_id,
    conversationTitle: r.conv_title,
    message: {
      id: r.id,
      role: r.role,
      content: r.content,
      timestamp: r.timestamp,
      ...(r.model ? { model: r.model } : {}),
      ...(r.is_error ? { isError: true } : {}),
    },
  }));
}

// ── Personas ──────────────────────────────────────────────────

export async function dbGetAllPersonas(): Promise<Persona[]> {
  const conn = await getDb();
  const rows = await conn.select<
    {
      id: string;
      name: string;
      description: string;
      icon: string;
      system_prompt: string;
      is_default: number;
      created_at: number;
      updated_at: number;
    }[]
  >("SELECT * FROM personas ORDER BY is_default DESC, name ASC");

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    icon: r.icon,
    systemPrompt: r.system_prompt,
    isDefault: r.is_default === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function dbUpsertPersona(p: Persona): Promise<void> {
  const conn = await getDb();
  await conn.execute(
    `INSERT INTO personas (id, name, description, icon, system_prompt, is_default, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT(id) DO UPDATE SET name=$2, description=$3, icon=$4, system_prompt=$5, is_default=$6, updated_at=$8`,
    [p.id, p.name, p.description, p.icon, p.systemPrompt, p.isDefault ? 1 : 0, p.createdAt, p.updatedAt]
  );
}

export async function dbDeletePersona(id: string): Promise<void> {
  const conn = await getDb();
  await conn.execute("DELETE FROM personas WHERE id = $1", [id]);
}

// ── Templates ─────────────────────────────────────────────────

export async function dbGetAllTemplates(): Promise<Template[]> {
  const conn = await getDb();
  const rows = await conn.select<
    {
      id: string;
      name: string;
      description: string;
      category: string;
      icon: string;
      template: string;
      variables: string;
      is_default: number;
      is_favorite: number;
      created_at: number;
      updated_at: number;
    }[]
  >("SELECT * FROM templates ORDER BY is_default DESC, category ASC, name ASC");

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    category: r.category,
    icon: r.icon,
    template: r.template,
    variables: JSON.parse(r.variables) as TemplateVariable[],
    isDefault: r.is_default === 1,
    isFavorite: r.is_favorite === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function dbUpsertTemplate(t: Template): Promise<void> {
  const conn = await getDb();
  await conn.execute(
    `INSERT INTO templates (id, name, description, category, icon, template, variables, is_default, is_favorite, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT(id) DO UPDATE SET name=$2, description=$3, category=$4, icon=$5, template=$6, variables=$7, is_default=$8, is_favorite=$9, updated_at=$11`,
    [t.id, t.name, t.description, t.category, t.icon, t.template, JSON.stringify(t.variables), t.isDefault ? 1 : 0, t.isFavorite ? 1 : 0, t.createdAt, t.updatedAt]
  );
}

export async function dbDeleteTemplate(id: string): Promise<void> {
  const conn = await getDb();
  await conn.execute("DELETE FROM templates WHERE id = $1", [id]);
}

// ── Migration from localStorage ────────────────────────────────

export async function migrateFromLocalStorage(): Promise<boolean> {
  // Check if we already migrated
  const migrated = await dbGetSetting("localStorage_migrated");
  if (migrated === "true") return false;

  // Read from localStorage
  const raw = localStorage.getItem("neur-chats-v1");
  if (!raw) {
    await dbSetSetting("localStorage_migrated", "true");
    return false;
  }

  try {
    const data = JSON.parse(raw);
    const conversations: Conversation[] = data?.state?.conversations ?? [];

    for (const conv of conversations) {
      await dbUpsertConversation(conv);
      for (let i = 0; i < conv.messages.length; i++) {
        await dbUpsertMessage(conv.id, conv.messages[i], i);
      }
    }

    // Migrate settings
    const settingsKeys = [
      "neur-ollama-endpoint",
      "neur-web-search-enabled",
      "neur-web-search-auto",
      "neur-web-search-always",
      "neur-search-provider",
      "neur-brave-api-key",
      "neur-searxng-endpoint",
      "neur-font-size",
      "neur-compact",
      "neur-theme",
    ];
    for (const key of settingsKeys) {
      const val = localStorage.getItem(key);
      if (val !== null) {
        await dbSetSetting(key, val);
      }
    }

    await dbSetSetting("localStorage_migrated", "true");
    // Clean up localStorage after successful migration
    localStorage.removeItem("neur-chats-v1");
    return true;
  } catch (err) {
    console.error("[db] Migration from localStorage failed:", err);
    return false;
  }
}

// ── Folders ──────────────────────────────────────────────────

export async function dbGetAllFolders(): Promise<Folder[]> {
  const conn = await getDb();
  const rows = await conn.select<
    {
      id: string;
      name: string;
      parent_id: string | null;
      color: string | null;
      sort_order: number;
      is_collapsed: number;
      created_at: number;
    }[]
  >("SELECT * FROM folders ORDER BY sort_order ASC, name ASC");

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    parentId: r.parent_id,
    ...(r.color ? { color: r.color } : {}),
    sortOrder: r.sort_order,
    isCollapsed: r.is_collapsed === 1,
    createdAt: r.created_at,
  }));
}

export async function dbUpsertFolder(f: Folder): Promise<void> {
  const conn = await getDb();
  await conn.execute(
    `INSERT INTO folders (id, name, parent_id, color, sort_order, is_collapsed, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT(id) DO UPDATE SET name=$2, parent_id=$3, color=$4, sort_order=$5, is_collapsed=$6`,
    [f.id, f.name, f.parentId ?? null, f.color ?? null, f.sortOrder, f.isCollapsed ? 1 : 0, f.createdAt]
  );
}

export async function dbDeleteFolder(id: string): Promise<void> {
  const conn = await getDb();
  // Move conversations in this folder to uncategorized
  await conn.execute("UPDATE conversations SET folder_id = NULL WHERE folder_id = $1", [id]);
  // Move child folders to parent
  const folder = (await conn.select<{ parent_id: string | null }[]>(
    "SELECT parent_id FROM folders WHERE id = $1", [id]
  ))[0];
  await conn.execute("UPDATE folders SET parent_id = $1 WHERE parent_id = $2", [folder?.parent_id ?? null, id]);
  await conn.execute("DELETE FROM folders WHERE id = $1", [id]);
}

// ── Tags ─────────────────────────────────────────────────────

export async function dbGetAllTags(): Promise<Tag[]> {
  const conn = await getDb();
  const rows = await conn.select<
    { id: string; name: string; color: string; created_at: number }[]
  >("SELECT * FROM tags ORDER BY name ASC");

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    color: r.color,
    createdAt: r.created_at,
  }));
}

export async function dbUpsertTag(t: Tag): Promise<void> {
  const conn = await getDb();
  await conn.execute(
    `INSERT INTO tags (id, name, color, created_at)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT(id) DO UPDATE SET name=$2, color=$3`,
    [t.id, t.name, t.color, t.createdAt]
  );
}

export async function dbDeleteTag(id: string): Promise<void> {
  const conn = await getDb();
  await conn.execute("DELETE FROM conversation_tags WHERE tag_id = $1", [id]);
  await conn.execute("DELETE FROM tags WHERE id = $1", [id]);
}

// ── Conversation–Tag links ───────────────────────────────────

export async function dbSetConversationTags(conversationId: string, tagIds: string[]): Promise<void> {
  const conn = await getDb();
  await conn.execute("DELETE FROM conversation_tags WHERE conversation_id = $1", [conversationId]);
  for (const tagId of tagIds) {
    await conn.execute(
      "INSERT OR IGNORE INTO conversation_tags (conversation_id, tag_id) VALUES ($1, $2)",
      [conversationId, tagId]
    );
  }
}

export async function dbSetConversationFolder(conversationId: string, folderId: string | null): Promise<void> {
  const conn = await getDb();
  await conn.execute("UPDATE conversations SET folder_id = $1 WHERE id = $2", [folderId, conversationId]);
}
