import ScoreBadge from "./ScoreBadge.jsx";

const STARS = (n) => "★".repeat(Math.round(n || 0));

export default function LeadsTable({ leads }) {
  if (!leads.length) {
    return (
      <tr>
        <td colSpan={8} style={{ textAlign: "center", color: "#bbb", padding: 32 }}>
          No results yet — run a search above
        </td>
      </tr>
    );
  }

  return leads.map((lead) => (
    <tr key={lead.id}>
      <td>
        <div style={{ fontWeight: 600, maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={lead.title}>
          {lead.title || "—"}
        </div>
        <div style={{ marginTop: 3, display: "flex", flexWrap: "wrap", gap: 2 }}>
          {(lead.tags || []).slice(0, 3).map((t) => (
            <span key={t} className="tag">{t}</span>
          ))}
        </div>
      </td>
      <td>
        <ScoreBadge score={lead.score} priority={lead.priority} />
      </td>
      <td style={{ color: "#0070f3", fontSize: 12, maxWidth: 180 }}>
        {lead.emails?.length ? (
          lead.emails.map((e) => (
            <div key={e} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={e}>
              <a href={`mailto:${e}`}>{e}</a>
            </div>
          ))
        ) : (
          <span style={{ color: "#ccc" }}>—</span>
        )}
      </td>
      <td style={{ color: "#00a65a", fontWeight: 500, whiteSpace: "nowrap" }}>
        {lead.phone || <span style={{ color: "#ccc" }}>—</span>}
      </td>
      <td style={{ whiteSpace: "nowrap" }}>
        {lead.rating ? (
          <span>
            <span style={{ color: "#f5a623" }}>{STARS(lead.rating)}</span>{" "}
            <span style={{ fontSize: 12 }}>{lead.rating}</span>
          </span>
        ) : (
          <span style={{ color: "#ccc" }}>—</span>
        )}
      </td>
      <td>
        {lead.reviews !== null && lead.reviews !== undefined ? (
          <span className="tag">{lead.reviews}</span>
        ) : (
          <span style={{ color: "#ccc" }}>—</span>
        )}
      </td>
      <td style={{ fontSize: 12, maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={lead.address}>
        {lead.address || <span style={{ color: "#ccc" }}>—</span>}
      </td>
      <td style={{ whiteSpace: "nowrap" }}>
        {lead.website ? (
          <a href={lead.website} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12 }}>
            Website ↗
          </a>
        ) : (
          <span style={{ color: "#ccc" }}>—</span>
        )}
        {lead.gmb && (
          <>
            {" · "}
            <a href={lead.gmb} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: "#34a853" }}>
              GMB ↗
            </a>
          </>
        )}
      </td>
    </tr>
  ));
}
