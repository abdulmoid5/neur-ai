import { formatDistanceToNow } from 'date-fns'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Copy,
  Cpu,
  FileText,
  MessageSquare,
  Search,
  Settings2,
  Square,
  SquarePen,
  Trash2,
  UserCircle2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useChatStore } from '../stores/chatStore'
import { usePersonaStore } from '../stores/personaStore'
import { useUIStore } from '../stores/uiStore'

interface CommandItem {
  id: string
  label: string
  Icon: React.FC<{ size?: number; color?: string }>
  shortcut?: string[]
  action: () => void
}

export function CommandPalette() {
  const { commandPaletteOpen, closeCommandPalette, setView, addToast } =
    useUIStore()

  const {
    conversations,
    activeConversationId,
    newConversation,
    stopStreaming,
    clearConversation,
    activeConversation,
    selectConversation,
  } = useChatStore()

  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const selectedRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('')
      setSelectedIndex(0)
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [commandPaletteOpen])

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' })
  }, [selectedIndex])

  const close = useCallback(() => closeCommandPalette(), [closeCommandPalette])

  const commands: CommandItem[] = useMemo(
    () => [
      {
        id: 'new-chat',
        label: 'New Chat',
        Icon: SquarePen,
        shortcut: ['\u2318', 'N'],
        action: () => {
          newConversation()
          setView('chat')
          close()
        },
      },
      {
        id: 'settings',
        label: 'Open Settings',
        Icon: Settings2,
        shortcut: ['\u2318', ','],
        action: () => {
          setView('settings')
          close()
        },
      },
      {
        id: 'models',
        label: 'Manage Models',
        Icon: Cpu,
        action: () => {
          setView('models')
          close()
        },
      },
      {
        id: 'stop',
        label: 'Stop Generation',
        Icon: Square,
        shortcut: ['Esc'],
        action: () => {
          stopStreaming()
          close()
        },
      },
      {
        id: 'clear',
        label: 'Clear Conversation',
        Icon: Trash2,
        action: () => {
          clearConversation()
          close()
        },
      },
      {
        id: 'copy-last',
        label: 'Copy Last Response',
        Icon: Copy,
        action: () => {
          const conv = activeConversation()
          const last = [...(conv?.messages ?? [])]
            .reverse()
            .find((m) => m.role === 'assistant' && !m.isError && m.content)
          if (last) {
            navigator.clipboard.writeText(last.content).catch(() => {})
            addToast('Copied to clipboard', 'success')
          }
          close()
        },
      },
      {
        id: 'personas',
        label: 'Manage Personas',
        Icon: UserCircle2,
        action: () => {
          setView('personas')
          close()
        },
      },
      {
        id: 'templates',
        label: 'Templates',
        Icon: FileText,
        shortcut: ['\u2318', 'T'],
        action: () => {
          close()
          useUIStore.getState().openTemplatePicker()
        },
      },
      {
        id: 'manage-templates',
        label: 'Manage Templates',
        Icon: FileText,
        action: () => {
          setView('templates')
          close()
        },
      },
    ],
    [
      newConversation,
      setView,
      close,
      stopStreaming,
      clearConversation,
      activeConversation,
      addToast,
    ]
  )

  const { personas, activePersonaId, setActivePersona } = usePersonaStore()
  const { setConversationPersona } = useChatStore()

  const filteredPersonas = useMemo(() => {
    if (!query) return []
    return personas.filter((p) =>
      p.name.toLowerCase().includes(query.toLowerCase())
    )
  }, [personas, query])

  const filteredCommands = useMemo(
    () =>
      query
        ? commands.filter((c) =>
            c.label.toLowerCase().includes(query.toLowerCase())
          )
        : commands,
    [commands, query]
  )

  const recentConvs = useMemo(() => {
    const list = query
      ? conversations.filter((c) =>
          c.title.toLowerCase().includes(query.toLowerCase())
        )
      : conversations
    return [...list].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5)
  }, [conversations, query])

  const totalItems = filteredCommands.length + filteredPersonas.length + recentConvs.length

  const executeAt = useCallback(
    (idx: number) => {
      if (idx < filteredCommands.length) {
        filteredCommands[idx].action()
      } else if (idx < filteredCommands.length + filteredPersonas.length) {
        const persona = filteredPersonas[idx - filteredCommands.length]
        if (persona) {
          setActivePersona(persona.id)
          const conv = activeConversation()
          if (conv) setConversationPersona(conv.id, persona.id)
          addToast(`Switched to ${persona.name}`, 'success')
          close()
        }
      } else {
        const conv = recentConvs[idx - filteredCommands.length - filteredPersonas.length]
        if (conv) {
          selectConversation(conv.id)
          setView('chat')
          close()
        }
      }
    },
    [filteredCommands, filteredPersonas, recentConvs, selectConversation, setView, close, setActivePersona, activeConversation, setConversationPersona, addToast]
  )

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((i) => (i + 1) % Math.max(totalItems, 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex(
        (i) => (i - 1 + Math.max(totalItems, 1)) % Math.max(totalItems, 1)
      )
    } else if (e.key === 'Enter') {
      e.preventDefault()
      executeAt(selectedIndex)
    } else if (e.key === 'Escape') {
      close()
    }
  }

  const renderRow = (
    key: string,
    icon: React.ReactNode,
    label: React.ReactNode,
    right: React.ReactNode,
    globalIdx: number,
    onClick: () => void
  ) => {
    const isSelected = globalIdx === selectedIndex
    return (
      <div
        key={key}
        ref={isSelected ? selectedRef : undefined}
        onClick={onClick}
        onMouseEnter={() => setSelectedIndex(globalIdx)}
        style={{
          height: 40,
          padding: '0 12px',
          paddingLeft: isSelected ? 10 : 12,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          cursor: 'default',
          background: isSelected ? 'rgba(124,111,224,0.12)' : 'transparent',
          borderLeft: `2px solid ${isSelected ? 'var(--accent)' : 'transparent'}`,
          transition: 'background 60ms ease, border-color 60ms ease',
        }}
      >
        {icon}
        <span
          style={{
            flex: 1,
            fontSize: 13,
            color: 'var(--text-primary)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {label}
        </span>
        {right}
      </div>
    )
  }

  const sectionLabel = (text: string) => (
    <div
      style={{
        padding: '8px 12px 3px',
        fontSize: 10,
        fontWeight: 600,
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        color: 'var(--text-muted)',
      }}
    >
      {text}
    </div>
  )

  const palette = (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.1 }}
        onClick={close}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 200,
          background: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
        }}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: -6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: -6 }}
        transition={{
          duration: 0.13,
          ease: [0.16, 1, 0.3, 1],
        }}
        data-command-palette=""
        style={{
          position: 'fixed',
          top: '15vh',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 201,
          width: 'min(600px, calc(100vw - 40px))',
          background: 'rgba(18,18,28,0.97)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: 'var(--radius-2xl)',
          overflow: 'hidden',
          boxShadow:
            '0 24px 64px rgba(0,0,0,0.8), 0 0 0 1px rgba(124,111,224,0.1)',
        }}
      >
        <div
          style={{
            height: 52,
            padding: '0 16px',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            borderBottom: '1px solid var(--border)',
          }}
        >
          <Search
            size={16}
            color="var(--text-muted)"
            style={{ flexShrink: 0 }}
          />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSelectedIndex(0)
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search commands\u2026"
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              fontSize: 15,
              color: 'var(--text-primary)',
              fontFamily: 'inherit',
            }}
          />
        </div>

        <div style={{ maxHeight: 320, overflowY: 'auto' }}>
          {totalItems === 0 && (
            <div
              style={{
                padding: '32px 16px',
                textAlign: 'center',
                fontSize: 13,
                color: 'var(--text-muted)',
              }}
            >
              No results
            </div>
          )}

          {filteredCommands.length > 0 && (
            <>
              {sectionLabel('Actions')}
              {filteredCommands.map((cmd, i) =>
                renderRow(
                  cmd.id,
                  <cmd.Icon size={15} color="var(--text-muted)" />,
                  cmd.label,
                  cmd.shortcut ? (
                    <div
                      style={{
                        display: 'flex',
                        gap: 4,
                        flexShrink: 0,
                      }}
                    >
                      {cmd.shortcut.map((k, ki) => (
                        <kbd key={ki}>{k}</kbd>
                      ))}
                    </div>
                  ) : null,
                  i,
                  cmd.action
                )
              )}
            </>
          )}

          {filteredPersonas.length > 0 && (
            <>
              {sectionLabel('Switch Persona')}
              {filteredPersonas.map((persona, i) => {
                const globalIdx = filteredCommands.length + i
                const isActive = persona.id === activePersonaId
                return renderRow(
                  `persona-${persona.id}`,
                  <span style={{ fontSize: 14 }}>{persona.icon}</span>,
                  <span style={{ color: isActive ? 'var(--accent)' : undefined }}>
                    {persona.name}
                  </span>,
                  isActive ? (
                    <span style={{ fontSize: 10, color: 'var(--accent)' }}>Active</span>
                  ) : null,
                  globalIdx,
                  () => executeAt(globalIdx)
                )
              })}
            </>
          )}

          {recentConvs.length > 0 && (
            <>
              {sectionLabel('Recent Chats')}
              {recentConvs.map((conv, i) => {
                const globalIdx = filteredCommands.length + filteredPersonas.length + i
                const isActive = conv.id === activeConversationId
                return renderRow(
                  conv.id,
                  <MessageSquare
                    size={15}
                    color={isActive ? 'var(--accent)' : 'var(--text-muted)'}
                  />,
                  <span
                    style={{
                      color: isActive ? 'var(--accent)' : undefined,
                    }}
                  >
                    {conv.title}
                  </span>,
                  <span
                    style={{
                      fontSize: 10,
                      color: 'var(--text-muted)',
                      flexShrink: 0,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {formatDistanceToNow(conv.updatedAt, {
                      addSuffix: true,
                    })}
                  </span>,
                  globalIdx,
                  () => {
                    selectConversation(conv.id)
                    setView('chat')
                    close()
                  }
                )
              })}
            </>
          )}
        </div>

        <div
          style={{
            height: 32,
            padding: '0 16px',
            background: 'rgba(255,255,255,0.02)',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            gap: 16,
          }}
        >
          <span
            style={{
              fontSize: 10,
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <kbd>↑↓</kbd> navigate
          </span>
          <span
            style={{
              fontSize: 10,
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <kbd>↵</kbd> select
          </span>
          <span
            style={{
              fontSize: 10,
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <kbd>esc</kbd> close
          </span>
        </div>
      </motion.div>
    </>
  )

  return createPortal(
    <AnimatePresence>{commandPaletteOpen && palette}</AnimatePresence>,
    document.body
  )
}
