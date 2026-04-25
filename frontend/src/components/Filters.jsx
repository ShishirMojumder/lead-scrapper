export default function Filters({ filters, onChange }) {
  const set = (key, val) => onChange({ ...filters, [key]: val });

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>

      <label style={{ display: "flex", alignItems: "center", gap: 6, background: filters.noGmb === "true" ? "#fce4ec" : "#f5f5f5", borderRadius: 7, padding: "6px 12px", cursor: "pointer", fontWeight: 600, fontSize: 12, color: filters.noGmb === "true" ? "#c62828" : "#555", border: `1px solid ${filters.noGmb === "true" ? "#f5c6c6" : "#e5e5e5"}` }}>
        <input type="checkbox" checked={filters.noGmb === "true"} onChange={(e) => set("noGmb", e.target.checked ? "true" : "")} style={{ width: "auto", padding: 0, border: "none", boxShadow: "none" }} />
        No GMB Only
      </label>

      <label style={{ display: "flex", alignItems: "center", gap: 6, background: filters.hasEmail === "true" ? "#e3f2fd" : "#f5f5f5", borderRadius: 7, padding: "6px 12px", cursor: "pointer", fontWeight: 600, fontSize: 12, color: filters.hasEmail === "true" ? "#1565c0" : "#555", border: `1px solid ${filters.hasEmail === "true" ? "#bbdefb" : "#e5e5e5"}` }}>
        <input type="checkbox" checked={filters.hasEmail === "true"} onChange={(e) => set("hasEmail", e.target.checked ? "true" : "")} style={{ width: "auto", padding: 0, border: "none", boxShadow: "none" }} />
        Has Email
      </label>

      <label style={{ display: "flex", alignItems: "center", gap: 6, background: filters.hasPhone === "true" ? "#e8f5e9" : "#f5f5f5", borderRadius: 7, padding: "6px 12px", cursor: "pointer", fontWeight: 600, fontSize: 12, color: filters.hasPhone === "true" ? "#2e7d32" : "#555", border: `1px solid ${filters.hasPhone === "true" ? "#a5d6a7" : "#e5e5e5"}` }}>
        <input type="checkbox" checked={filters.hasPhone === "true"} onChange={(e) => set("hasPhone", e.target.checked ? "true" : "")} style={{ width: "auto", padding: 0, border: "none", boxShadow: "none" }} />
        Has Phone
      </label>

      <select value={filters.priority || ""} onChange={(e) => set("priority", e.target.value)} style={{ fontSize: 12 }}>
        <option value="">All Priorities</option>
        <option value="high">High Priority</option>
        <option value="medium">Medium Priority</option>
        <option value="low">Low Priority</option>
      </select>

      <select value={filters.status || ""} onChange={(e) => set("status", e.target.value)} style={{ fontSize: 12 }}>
        <option value="">All Statuses</option>
        <option value="not_contacted">Not Contacted</option>
        <option value="contacted">Contacted</option>
        <option value="closed">Closed / Won</option>
        <option value="lost">Lost</option>
      </select>

      <select value={filters.source || ""} onChange={(e) => set("source", e.target.value)} style={{ fontSize: 12 }}>
        <option value="">All Sources</option>
        <option value="maps">Google Maps</option>
        <option value="organic">Organic</option>
      </select>

      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ fontSize: 12, color: "#666", whiteSpace: "nowrap" }}>Max reviews</span>
        <input type="number" min={1} max={99999} value={filters.maxReviews || ""} onChange={(e) => set("maxReviews", e.target.value)} placeholder="any" style={{ width: 70, fontSize: 12 }} />
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ fontSize: 12, color: "#666", whiteSpace: "nowrap" }}>Min score</span>
        <input type="number" min={0} max={100} value={filters.minScore || ""} onChange={(e) => set("minScore", e.target.value)} placeholder="0" style={{ width: 55, fontSize: 12 }} />
      </div>

      {Object.values(filters).some(Boolean) && (
        <button className="btn-ghost" style={{ fontSize: 12, color: "#ff3b30" }} onClick={() => onChange({})}>
          Reset ×
        </button>
      )}
    </div>
  );
}
