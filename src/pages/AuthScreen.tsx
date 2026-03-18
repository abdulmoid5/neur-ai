import { useState, useEffect, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Fingerprint, Lock } from "lucide-react";

interface AuthScreenProps {
  onSuccess: () => void;
}

type AuthStatus = "idle" | "authenticating" | "success" | "failure";

const NOISE_SVG = `data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.03'/%3E%3C/svg%3E`;

export function AuthScreen({ onSuccess }: AuthScreenProps) {
  const [status, setStatus] = useState<AuthStatus>("idle");
  const [showButton, setShowButton] = useState(false);
  const [exiting, setExiting] = useState(false);
  const hasAutoTriggered = useRef(false);

  const handleSuccess = useCallback(async () => {
    setStatus("success");
    try {
      await invoke("mark_launched");
    } catch {
      // Non-critical — continue even if marking fails
    }
    setExiting(true);
    setTimeout(() => {
      onSuccess();
    }, 200);
  }, [onSuccess]);

  const authenticate = useCallback(async () => {
    if (status === "authenticating") return;
    setStatus("authenticating");
    setShowButton(false);

    try {
      const result = await invoke<boolean>("authenticate_biometric");
      if (result) {
        await handleSuccess();
      } else {
        setStatus("failure");
        setShowButton(true);
        setTimeout(() => {
          setStatus("idle");
        }, 600);
      }
    } catch {
      setStatus("failure");
      setShowButton(true);
      setTimeout(() => {
        setStatus("idle");
      }, 600);
    }
  }, [status, handleSuccess]);

  useEffect(() => {
    if (hasAutoTriggered.current) return;
    hasAutoTriggered.current = true;

    invoke<boolean>("check_first_launch").then(() => {
      const timer = setTimeout(() => {
        authenticate();
      }, 300);
      return () => clearTimeout(timer);
    });
  }, [authenticate]);

  const iconColor =
    status === "success"
      ? "#5E6AD2"
      : status === "failure"
        ? "#E5534B"
        : "#444450";

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center transition-all duration-200 ${
        exiting ? "scale-[0.98] opacity-0" : "scale-100 opacity-100"
      }`}
      style={{
        backgroundColor: "#0A0A0B",
        backgroundImage: `url("${NOISE_SVG}")`,
        backgroundRepeat: "repeat",
      }}
    >
      <div className="flex flex-col items-center gap-8">
        {/* Wordmark */}
        <div className="flex flex-col items-center gap-1.5">
          <h1
            style={{
              fontSize: "22px",
              fontWeight: 600,
              letterSpacing: "-0.5px",
              color: "#E8E8EA",
            }}
          >
            Neur
          </h1>
          <p style={{ fontSize: "13px", color: "#555560" }}>
            Local AI. Private by default.
          </p>
        </div>

        {/* Biometric icon */}
        <div
          className={`flex h-16 w-16 items-center justify-center rounded-full ${
            status === "failure" ? "animate-shake" : ""
          }`}
          style={{
            border: "1px solid #222226",
            backgroundColor: "#111113",
          }}
        >
          <Fingerprint
            size={28}
            color={iconColor}
            className={`transition-colors duration-200 ${
              status === "success"
                ? "scale-110"
                : status === "idle" || status === "authenticating"
                  ? "animate-pulse-subtle"
                  : ""
            }`}
            style={{
              transition: "color 200ms ease, transform 200ms ease",
            }}
          />
        </div>

        {/* Button and label */}
        <div className="flex flex-col items-center gap-3">
          {(showButton || status === "idle") && (
            <button
              onClick={authenticate}
              disabled={status === "authenticating"}
              className="auth-button"
              style={{
                width: "220px",
                height: "40px",
                backgroundColor: "#E8E8EA",
                color: "#0A0A0B",
                borderRadius: "8px",
                fontSize: "13px",
                fontWeight: 500,
                border: "none",
                cursor:
                  status === "authenticating" ? "not-allowed" : "pointer",
                opacity: status === "authenticating" ? 0.5 : 1,
                transition: "all 120ms ease",
              }}
              onMouseEnter={(e) => {
                if (status !== "authenticating") {
                  e.currentTarget.style.backgroundColor = "white";
                  e.currentTarget.style.transform = "scale(1.02)";
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = "#E8E8EA";
                e.currentTarget.style.transform = "scale(1)";
              }}
            >
              Unlock with Touch ID
            </button>
          )}

          {status === "authenticating" && !showButton && (
            <div
              style={{
                height: "40px",
                display: "flex",
                alignItems: "center",
                fontSize: "13px",
                color: "#555560",
              }}
            >
              Waiting for authentication...
            </div>
          )}

          <div
            className="flex items-center gap-1"
            style={{ fontSize: "11px", color: "#444450" }}
          >
            <Lock size={10} />
            <span>Secured on this device</span>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes pulse-subtle {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.6; }
        }
        .animate-pulse-subtle {
          animation: pulse-subtle 2s ease-in-out infinite;
        }
        @keyframes shake {
          0% { transform: translateX(0); }
          15% { transform: translateX(-6px); }
          30% { transform: translateX(6px); }
          45% { transform: translateX(-4px); }
          60% { transform: translateX(4px); }
          75% { transform: translateX(-2px); }
          90% { transform: translateX(2px); }
          100% { transform: translateX(0); }
        }
        .animate-shake {
          animation: shake 400ms ease-in-out;
        }
      `}</style>
    </div>
  );
}
