import { useState } from "react";

export default function SearchForm({ onSubmit, isRunning }) {
  const [query, setQuery] = useState("");
  const [maxReviews, setMaxReviews] = useState(200);
  const [includeOrganic, setIncludeOrganic] = useState(false);

  function handleSubmit(e) {
    e.preventDefault();
    if (!query.trim()) return;
    onSubmit({ query: query.trim(), maxReviews: Number(maxReviews), includeOrganic });
  }

  return (
    <div className="card">
      <div className="card-title">New Search</div>
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input
            type="text"
            placeholder='e.g. "bars and grills Toronto Ontario"'
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ flex: 1, minWidth: 260 }}
            disabled={isRunning}
          />
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#555", whiteSpace: "nowrap" }}>
            Max reviews
            <input type="number" value={maxReviews} min={1} max={99999} onChange={(e) => setMaxReviews(e.target.value)} style={{ width: 74 }} disabled={isRunning} />
          </label>
          <button className="btn-blue" type="submit" disabled={isRunning || !query.trim()}>
            {isRunning ? <><span className="spinner" style={{ marginRight: 5 }} />Running…</> : "Scrape ▶"}
          </button>
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, cursor: "pointer" }}>
          <input type="checkbox" checked={includeOrganic} onChange={(e) => setIncludeOrganic(e.target.checked)} disabled={isRunning} style={{ width: "auto", padding: 0, border: "none", boxShadow: "none" }} />
          Also search Google organic — finds businesses with websites but no GMB listing (slower)
        </label>
      </form>
    </div>
  );
}
