export default function Analytics({ data }) {
  if (!data || data.total === 0) return null;

  const topStats = [
    { label: "Total Leads", val: data.total, color: "#1d1d1f" },
    { label: "No GMB", val: data.noGmb, pct: data.pct?.noGmb, color: "#c62828" },
    { label: "Confirmed No GMB", val: data.confirmedNoGmb, color: "#ad1457" },
    { label: "No Website", val: data.noWebsite, pct: data.pct?.noWebsite, color: "#e65100" },
    { label: "With Email", val: data.withEmail, pct: data.pct?.withEmail, color: "#1565c0" },
    { label: "With Phone", val: data.withPhone, color: "#2e7d32" },
    { label: "Low Reviews", val: data.lowReviews, pct: data.pct?.lowReviews, color: "#6a1b9a" },
    { label: "No SSL", val: data.noSSL, color: "#f57f17" },
    { label: "No CTA", val: data.noCTA, color: "#00838f" },
    { label: "Avg Rating", val: data.avgRating ?? "—", color: "#f5a623" },
    { label: "High Priority", val: data.highPriority, pct: data.pct?.highPriority, color: "#c62828" },
    { label: "New (24h)", val: data.newLeads, color: "#0070f3" },
    { label: "Stale (7d+)", val: data.staleLeads, color: "#aaa" },
  ];

  return (
    <div className="card">
      <div className="card-title">Opportunity Insights</div>

      <div className="analytics-grid" style={{ marginBottom: 20 }}>
        {topStats.map(({ label, val, pct }) => (
          <div className="analytics-stat" key={label}>
            <span className="val" style={{ color: topStats.find(s => s.label === label)?.color }}>{val}</span>
            <span className="label">{label}</span>
            {pct !== undefined && <span className="pct">{pct}% of total</span>}
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        {/* Top niches */}
        {data.topNiches?.length > 0 && (
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#aaa", marginBottom: 8 }}>TOP NICHES BY OPPORTUNITY</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              {data.topNiches.map((n) => (
                <div key={n.key} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ flex: 1, fontSize: 12 }}>{n.label}</div>
                  <span style={{ fontSize: 11, color: "#888" }}>{n.count} leads</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: n.noGmb > 0 ? "#c62828" : "#aaa" }}>
                    {n.noGmb} no GMB
                  </span>
                  <div style={{ width: 60, height: 6, background: "#f0f0f0", borderRadius: 3, overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${n.avgScore}%`, background: n.avgScore >= 60 ? "#c62828" : n.avgScore >= 35 ? "#e65100" : "#2e7d32", borderRadius: 3 }} />
                  </div>
                  <span style={{ fontSize: 11, color: "#555", minWidth: 24 }}>{n.avgScore}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Top cities */}
        {data.topCities?.length > 0 && (
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#aaa", marginBottom: 8 }}>TOP LOCATIONS</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              {data.topCities.map((c) => (
                <div key={c.city} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ flex: 1, fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.city}</div>
                  <span style={{ fontSize: 11, color: "#888" }}>{c.count} leads</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: c.noGmb > 0 ? "#c62828" : "#aaa" }}>
                    {c.noGmb} no GMB
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
