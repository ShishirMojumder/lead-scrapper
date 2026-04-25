export default function ScoreBadge({ score, priority }) {
  const colors = {
    high: { bg: "#ffeaea", color: "#c0392b", border: "#f5c6c6" },
    medium: { bg: "#fff3e0", color: "#e67e22", border: "#ffd9a0" },
    low: { bg: "#e8f5e9", color: "#27ae60", border: "#a8d5b5" },
  };
  const c = colors[priority] || colors.low;

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        background: c.bg,
        color: c.color,
        border: `1px solid ${c.border}`,
        borderRadius: 20,
        padding: "2px 10px",
        fontSize: 12,
        fontWeight: 700,
        whiteSpace: "nowrap",
      }}
    >
      {score}
      <span style={{ fontSize: 10, fontWeight: 500, opacity: 0.8 }}>
        {priority?.toUpperCase()}
      </span>
    </span>
  );
}
