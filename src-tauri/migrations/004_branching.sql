-- Conversation branching: tree-structured messages
-- Add parent_id to support message tree (null = root message)
ALTER TABLE messages ADD COLUMN parent_id TEXT;

-- Track which branch is active at each fork point
-- JSON object: { parentMessageId: activeChildMessageId }
ALTER TABLE conversations ADD COLUMN active_branches TEXT NOT NULL DEFAULT '{}';

-- Index for efficient tree traversal
CREATE INDEX IF NOT EXISTS idx_messages_parent ON messages(parent_id);
