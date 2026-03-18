export interface Attachment {
  id: string;
  name: string;
  type: "image" | "file";
  mimeType: string;
  data: string; // base64 encoded, no data: prefix
  size: number; // bytes
}

export interface Message {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: number;
  model?: string;
  isStreaming?: boolean;
  isError?: boolean;
  attachments?: Attachment[];
}

export interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  model: string;
  createdAt: number;
  updatedAt: number;
}
