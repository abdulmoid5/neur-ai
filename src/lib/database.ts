import Database from "@tauri-apps/plugin-sql";
import type { Conversation, Message, Attachment, SearchSource, Persona, Template, TemplateVariable, Folder } from "../types/chat";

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
      folder_id: string | null;
      created_at: number;
      updated_at: number;
    }[]
  >("SELECT * FROM conversations ORDER BY updated_at DESC");

  const conversations: Conversation[] = [];
  for (const row of rows) {
    const messages = await dbGetMessages(row.id);
    conversations.push({
      id: row.id,
      title: row.title,
      model: row.model,
      ...(row.persona_id ? { personaId: row.persona_id } : {}),
      ...(row.folder_id ? { folderId: row.folder_id } : {}),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      messages,
    });
  }
  return conversations;
}

export async function dbUpsertConversation(conv: Conversation): Promise<void> {
  const conn = await getDb();
  await conn.execute(
    `INSERT INTO conversations (id, title, model, persona_id, folder_id, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT(id) DO UPDATE SET title=$2, model=$3, persona_id=$4, folder_id=$5, updated_at=$7`,
    [conv.id, conv.title, conv.model, conv.personaId ?? null, conv.folderId ?? null, conv.createdAt, conv.updatedAt]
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
    `INSERT INTO messages (id, conversation_id, role, content, timestamp, model, is_error, attachments, sources, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT(id) DO UPDATE SET content=$4, model=$6, is_error=$7, attachments=$8, sources=$9`,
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
    ]
  );
}

export async function dbDeleteMessages(conversationId: string): Promise<void> {
  const conn = await getDb();
  await conn.execute("DELETE FROM messages WHERE conversation_id = $1", [
    conversationId,
  ]);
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

// ── Folders ───────────────────────────────────────────────────

export async function dbGetAllFolders(): Promise<Folder[]> {
  const conn = await getDb();
  const rows = await conn.select<
    {
      id: string;
      name: string;
      parent_id: string | null;
      icon: string;
      sort_order: number;
      created_at: number;
      updated_at: number;
    }[]
  >("SELECT * FROM folders ORDER BY sort_order ASC, name ASC");

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    parentId: r.parent_id,
    icon: r.icon,
    sortOrder: r.sort_order,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function dbUpsertFolder(f: Folder): Promise<void> {
  const conn = await getDb();
  await conn.execute(
    `INSERT INTO folders (id, name, parent_id, icon, sort_order, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT(id) DO UPDATE SET name=$2, parent_id=$3, icon=$4, sort_order=$5, updated_at=$7`,
    [f.id, f.name, f.parentId, f.icon, f.sortOrder, f.createdAt, f.updatedAt]
  );
}

export async function dbDeleteFolder(id: string): Promise<void> {
  const conn = await getDb();
  await conn.execute("DELETE FROM folders WHERE id = $1", [id]);
}

export async function dbMoveConversation(convId: string, folderId: string | null): Promise<void> {
  const conn = await getDb();
  await conn.execute(
    "UPDATE conversations SET folder_id = $1, updated_at = $2 WHERE id = $3",
    [folderId, Date.now(), convId]
  );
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
