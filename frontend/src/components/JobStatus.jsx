import { useEffect, useRef } from "react";

const STATE_COLORS = { active: "#0070f3", completed: "#2e7d32", failed: "#c62828", waiting: "#e65100" };

export default function JobStatus({ progress, state }) {
  const logRef = useRef(null);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [progress]);

  const logs = progress.filter((p) => p.type === "log");

  return (
    <div className="card">
      <div className="card-title" style={{ display: "flex", justifyContent: "space-between" }}>
        <span>Activity Log</span>
        {state && (
          <span style={{ color: STATE_COLORS[state] || "#aaa", fontWeight: 700, fontSize: 11 }}>
            {state === "active" && <span className="spinner" style={{ marginRight: 4 }} />}
            {state.toUpperCase()}
          </span>
        )}
      </div>
      <div ref={logRef} style={{ background: "#0d1117", color: "#58c8ff", fontFamily: "Menlo, monospace", fontSize: 11.5, padding: 13, borderRadius: 8, height: 168, overflowY: "auto", whiteSpace: "pre-wrap", lineHeight: 1.75 }}>
        {logs.length === 0 ? "Waiting to start..." : logs.map((p, i) => <div key={i}>{p.message}</div>)}
      </div>
    </div>
  );
}
