import type { Message, Conversation } from "../types/chat";

/**
 * Returns the visible message thread by traversing the conversation tree.
 * For legacy flat conversations (no parentId fields), returns messages as-is.
 */
export function getVisibleMessages(conv: Conversation): Message[] {
  const msgs = conv.messages;
  if (!msgs.length) return [];

  const hasTree = msgs.some((m) => m.parentId !== undefined);
  if (!hasTree) return msgs;

  const activeBranches = conv.activeBranches ?? {};

  // Build children map: parentId -> children sorted by timestamp
  const childrenOf = new Map<string, Message[]>();
  const roots: Message[] = [];

  for (const m of msgs) {
    if (m.parentId === null || m.parentId === undefined) {
      roots.push(m);
    } else {
      const list = childrenOf.get(m.parentId) ?? [];
      list.push(m);
      childrenOf.set(m.parentId, list);
    }
  }

  // Sort each children list by timestamp
  for (const children of childrenOf.values()) {
    children.sort((a, b) => a.timestamp - b.timestamp);
  }
  roots.sort((a, b) => a.timestamp - b.timestamp);

  if (roots.length === 0) return msgs; // fallback

  // Pick active root
  const activeRootId = activeBranches["__root__"];
  let current: Message | undefined =
    (activeRootId ? roots.find((r) => r.id === activeRootId) : undefined) ??
    roots[0];

  const result: Message[] = [];
  while (current) {
    result.push(current);
    const children: Message[] = childrenOf.get(current.id) ?? [];
    if (children.length === 0) break;
    const activeChildId: string | undefined = activeBranches[current.id];
    const next: Message | undefined =
      (activeChildId
        ? children.find((c: Message) => c.id === activeChildId)
        : undefined) ?? children[0];
    current = next;
  }

  return result;
}

/**
 * Get sibling messages (same parentId) for a given message.
 * Returns siblings sorted by timestamp and the index of the current message.
 */
export function getMessageSiblings(
  allMessages: Message[],
  messageId: string
): { siblings: Message[]; currentIndex: number } {
  const msg = allMessages.find((m) => m.id === messageId);
  if (!msg || msg.parentId === undefined)
    return { siblings: [], currentIndex: -1 };

  const parentId = msg.parentId;
  const siblings = allMessages
    .filter((m) =>
      parentId === null
        ? m.parentId === null || m.parentId === undefined
        : m.parentId === parentId
    )
    .sort((a, b) => a.timestamp - b.timestamp);

  return {
    siblings,
    currentIndex: siblings.findIndex((m) => m.id === messageId),
  };
}

/**
 * Build conversation history by walking up the tree from a leaf message.
 * Used to assemble the correct context for LLM calls in a branched conversation.
 */
export function assembleBranchHistory(
  allMessages: Message[],
  leafId: string
): Message[] {
  const msgMap = new Map(allMessages.map((m) => [m.id, m]));
  const path: Message[] = [];
  let current = msgMap.get(leafId);
  while (current) {
    path.unshift(current);
    current = current.parentId ? msgMap.get(current.parentId) : undefined;
  }
  return path;
}

/**
 * Upgrade a flat message array to tree structure by assigning parentId chains.
 * Returns new message objects (does not mutate).
 */
export function upgradeToTree(messages: Message[]): Message[] {
  return messages.map((m, i) => ({
    ...m,
    parentId: i === 0 ? null : messages[i - 1].id,
  }));
}

/**
 * Find a message and all its descendants (for branch deletion).
 */
export function getDescendants(
  allMessages: Message[],
  messageId: string
): Set<string> {
  const result = new Set<string>();
  const queue = [messageId];
  while (queue.length > 0) {
    const id = queue.pop()!;
    result.add(id);
    for (const m of allMessages) {
      if (m.parentId === id && !result.has(m.id)) {
        queue.push(m.id);
      }
    }
  }
  return result;
}

/**
 * Check if a conversation has any branch points.
 */
export function hasBranches(conv: Conversation): boolean {
  return Object.keys(conv.activeBranches ?? {}).length > 0;
}
