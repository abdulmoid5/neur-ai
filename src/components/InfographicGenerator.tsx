import { useState } from 'react'
import { BarChart2, RefreshCw } from 'lucide-react'
import { streamChat } from '../lib/llm-client'
import { useModelStore } from '../stores/modelStore'

interface Props {
  content: string
}

export function InfographicGenerator({ content }: Props) {
  const [loading, setLoading] = useState(false)
  const [svg, setSvg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { selectedModelId } = useModelStore()

  const generate = async () => {
    setLoading(true)
    setError(null)
    setSvg(null)

    let accumulated = ''

    const prompt = `Generate a clean SVG infographic. Output ONLY the SVG element with no other text.

Topic content to visualise:
${content.slice(0, 1500)}

SVG requirements:
- viewBox="0 0 760 520" width="760" height="520"
- xmlns="http://www.w3.org/2000/svg"
- Background: <rect width="760" height="520" fill="#0A0A0B"/>
- ALL text must have explicit x and y coordinates
- NO text wider than 680px — use short labels only
- Every text element needs:
  font-family="system-ui,sans-serif" fill="#E8E8EA"
- Section headers: font-size="14" font-weight="600" fill="#E8E8EA"
- Body text: font-size="12" fill="#9A9AAA"
- Accent boxes: fill="#5E6AD2" rx="4"
- Card boxes: fill="#111113" stroke="#222226" stroke-width="1" rx="6"
- Title at top: font-size="20" font-weight="700" fill="#E8E8EA"
  centered at x="380" y="40" text-anchor="middle"
- Subtitle: font-size="12" fill="#555560"
  centered at x="380" y="62" text-anchor="middle"
- Divide content into 3-4 clear sections
- Each section: a card rect + header + 2-3 short bullet points
- Bullet points as "• text" with font-size="11" fill="#9A9AAA"
- Keep ALL content within x=20 to x=740, y=20 to y=500
- DO NOT use foreignObject or HTML inside SVG
- DO NOT use clipPath
- Use text-anchor="middle" for headers
- Use text-anchor="start" for bullet points
- Maximum 8 words per text element — break into multiple lines using separate text elements with dy="16"

Output the SVG now, nothing else:`

    try {
      const ac = new AbortController()

      await streamChat(
        selectedModelId,
        [{ role: 'user', content: prompt }],
        (token) => { accumulated += token },
        ac.signal
      )

      // Extract SVG from response
      const svgMatch = accumulated.match(/<svg[\s\S]*?<\/svg>/)
      if (svgMatch) {
        const processedSvg = svgMatch[0].replace(
          '<svg',
          '<svg style="max-width:100%;height:auto"'
        )
        setSvg(processedSvg)
      } else {
        // Try to wrap partial content
        if (accumulated.includes('viewBox') || accumulated.includes('<rect')) {
          const wrapped = accumulated.includes('<svg')
            ? accumulated
            : `<svg viewBox="0 0 800 500" xmlns="http://www.w3.org/2000/svg">${accumulated}</svg>`
          setSvg(wrapped)
        } else {
          setError('Model did not generate valid SVG. Try again.')
        }
      }
    } catch (err) {
      setError('Generation failed. Try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ marginTop: 10 }}>
      {!svg && !loading && (
        <button
          onClick={generate}
          style={{
            display: 'flex', alignItems: 'center', gap: 6,
            fontSize: 11, padding: '4px 12px',
            border: '1px solid var(--border)',
            borderRadius: 20, background: 'transparent',
            color: 'var(--text-secondary)',
            cursor: 'default', transition: 'all 80ms ease',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.borderColor = 'var(--accent)'
            e.currentTarget.style.color = 'var(--accent)'
            e.currentTarget.style.background = 'var(--accent-subtle)'
          }}
          onMouseLeave={e => {
            e.currentTarget.style.borderColor = 'var(--border)'
            e.currentTarget.style.color = 'var(--text-secondary)'
            e.currentTarget.style.background = 'transparent'
          }}
        >
          <BarChart2 size={11} />
          ✦ Generate infographic
        </button>
      )}

      {loading && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          fontSize: 11, color: 'var(--text-muted)',
        }}>
          <div className="thinking-dot" />
          <div className="thinking-dot" />
          <div className="thinking-dot" />
          Generating infographic…
        </div>
      )}

      {svg && (
        <div style={{ marginTop: 12 }}>
          <div
            dangerouslySetInnerHTML={{ __html: svg }}
            style={{
              width: '100%',
              borderRadius: 8,
              border: '1px solid var(--border)',
              overflow: 'hidden',
              background: '#0A0A0B',
              display: 'flex',
              justifyContent: 'center',
            }}
          />
          <div style={{
            display: 'flex', gap: 8, marginTop: 6,
          }}>
            <button
              onClick={generate}
              style={{
                display: 'flex', alignItems: 'center', gap: 4,
                fontSize: 11, color: 'var(--text-muted)',
                background: 'transparent', border: 'none',
                cursor: 'default',
              }}
              onMouseEnter={e =>
                e.currentTarget.style.color = 'var(--text-primary)'
              }
              onMouseLeave={e =>
                e.currentTarget.style.color = 'var(--text-muted)'
              }
            >
              <RefreshCw size={10} />
              Regenerate
            </button>
            <button
              onClick={() => setSvg(null)}
              style={{
                fontSize: 11, color: 'var(--text-muted)',
                background: 'transparent', border: 'none',
                cursor: 'default',
              }}
              onMouseEnter={e =>
                e.currentTarget.style.color = 'var(--danger)'
              }
              onMouseLeave={e =>
                e.currentTarget.style.color = 'var(--text-muted)'
              }
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {error && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          marginTop: 4,
        }}>
          <span style={{ fontSize: 11, color: 'var(--danger)' }}>
            {error}
          </span>
          <button
            onClick={generate}
            style={{
              fontSize: 11, color: 'var(--accent)',
              background: 'transparent', border: 'none',
              cursor: 'default',
            }}
          >
            Try again
          </button>
        </div>
      )}
    </div>
  )
}
