import { useState, useEffect, useRef } from "react";
import { Zap } from "lucide-react";
import { useChatStore } from "../stores/chatStore";
import type { MessageStats } from "../types/chat";

function speedColor(tps: number): string {
  if (tps >= 20) return "#4ADE80";
  if (tps >= 10) return "#FBBF24";
  return "#F87171";
}

function formatTime(seconds: number): string {
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${secs.toFixed(0)}s`;
}

/** Live indicator shown while streaming is in progress */
export function LiveStreamingStats() {
  const streamingStats = useChatStore((s) => s.streamingStats);
  const [display, setDisplay] = useState<{ tps: number; tokens: number } | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);

    if (!streamingStats || streamingStats.tokenCount === 0) {
      setDisplay(null);
      return;
    }

    const update = () => {
      const ss = useChatStore.getState().streamingStats;
      if (!ss || ss.tokenCount === 0) {
        setDisplay(null);
        return;
      }
      const elapsed = (Date.now() - ss.startTime) / 1000;
      const tps = elapsed > 0 ? ss.tokenCount / elapsed : 0;
      setDisplay({ tps: Math.round(tps * 10) / 10, tokens: ss.tokenCount });
    };

    update();
    intervalRef.current = setInterval(update, 500);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [streamingStats?.tokenCount ?? 0]);

  if (!display) return null;

  const color = speedColor(display.tps);

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        paddingLeft: 14,
        marginTop: 4,
        fontSize: 11,
        color: "var(--text-muted)",
        userSelect: "none",
      }}
    >
      <Zap size={10} style={{ color, flexShrink: 0 }} />
      <span style={{ color, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
        {display.tps.toFixed(1)}
      </span>
      <span style={{ opacity: 0.7 }}>tok/s</span>
    </div>
  );
}

/** Final stats shown after a completed message */
export function CompletedMessageStats({ stats }: { stats: MessageStats }) {
  const [showTooltip, setShowTooltip] = useState(false);
  const color = speedColor(stats.tokensPerSecond);

  return (
    <div
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        paddingLeft: 14,
        marginTop: 4,
        fontSize: 11,
        color: "var(--text-muted)",
        userSelect: "none",
        cursor: "default",
      }}
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
    >
      <Zap size={10} style={{ color, flexShrink: 0 }} />
      <span style={{ color, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
        {stats.tokensPerSecond.toFixed(1)}
      </span>
      <span style={{ opacity: 0.7 }}>tok/s</span>
      <span style={{ opacity: 0.35, margin: "0 2px" }}>&middot;</span>
      <span style={{ fontVariantNumeric: "tabular-nums" }}>
        {stats.totalTokens.toLocaleString()} tokens
      </span>
      <span style={{ opacity: 0.35, margin: "0 2px" }}>&middot;</span>
      <span style={{ fontVariantNumeric: "tabular-nums" }}>
        {formatTime(stats.totalTime)}
      </span>

      {/* Tooltip */}
      {showTooltip && (
        <div
          style={{
            position: "absolute",
            bottom: "calc(100% + 6px)",
            left: 14,
            background: "var(--bg-tertiary, #1e1e2e)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-sm)",
            padding: "8px 12px",
            fontSize: 11,
            color: "var(--text-secondary)",
            whiteSpace: "nowrap",
            zIndex: 50,
            pointerEvents: "none",
            display: "flex",
            flexDirection: "column",
            gap: 4,
            boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
            <span style={{ opacity: 0.6 }}>Speed</span>
            <span style={{ color, fontWeight: 600 }}>{stats.tokensPerSecond.toFixed(1)} tok/s</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
            <span style={{ opacity: 0.6 }}>Tokens</span>
            <span>{stats.totalTokens.toLocaleString()}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
            <span style={{ opacity: 0.6 }}>Total time</span>
            <span>{formatTime(stats.totalTime)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
            <span style={{ opacity: 0.6 }}>Time to first token</span>
            <span>{(stats.ttft * 1000).toFixed(0)}ms</span>
          </div>
        </div>
      )}
    </div>
  );
}
