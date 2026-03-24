export interface Attachment {
  id: string;
  name: string;
  type: "image" | "file";
  mimeType: string;
  data: string; // base64 encoded, no data: prefix
  size: number; // bytes
}

export interface SearchSource {
  title: string;
  url: string;
  description: string;
  page_content?: string;
}

export interface MessageStats {
  tokensPerSecond: number;
  totalTokens: number;
  totalTime: number;
  ttft: number;
}

export interface Message {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: number;
  model?: string;
  isStreaming?: boolean;
  isSearching?: boolean;
  isError?: boolean;
  attachments?: Attachment[];
  sources?: SearchSource[];
  stats?: MessageStats;
  /** Parent message ID for tree structure. null = root, undefined = legacy flat message. */
  parentId?: string | null;
}

export interface Persona {
  id: string;
  name: string;
  description: string;
  icon: string;
  systemPrompt: string;
  isDefault: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface TemplateVariable {
  name: string;
  type: "text" | "textarea";
  placeholder: string;
}

export interface Template {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  template: string;
  variables: TemplateVariable[];
  isDefault: boolean;
  isFavorite: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  color?: string;
  sortOrder: number;
  isCollapsed: boolean;
  createdAt: number;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
  createdAt: number;
}

export interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  model: string;
  personaId?: string;
  createdAt: number;
  updatedAt: number;
  /** Maps parent message ID (or "__root__") to the active child message ID at each branch point. */
  activeBranches?: Record<string, string>;
  folderId?: string | null;
  tags?: string[]; // tag IDs
}
