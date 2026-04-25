import { useState, useEffect } from "react";

const BASE = "/api/saved-searches";

async function fetchSearches() {
  const r = await fetch(BASE);
  return r.json();
}

export default function SavedSearches({ currentQuery, currentMaxReviews, currentOrganic, onRun }) {
  const [searches, setSearches] = useState([]);
  const [saveName, setSaveName] = useState("");
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);

  async function load() {
    try { setSearches(await fetchSearches()); } catch {}
  }

  useEffect(() => { load(); }, []);

  async function save() {
    if (!saveName.trim() || !currentQuery.trim()) return;
    setSaving(true);
    try {
      await fetch(BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: saveName, query: currentQuery, maxReviews: currentMaxReviews, includeOrganic: currentOrganic }),
      });
      setSaveName("");
      await load();
    } finally { setSaving(false); }
  }

  async function run(search) {
    const r = await fetch(`${BASE}/${search.id}/run`, { method: "POST" });
    const { jobId } = await r.json();
    onRun(jobId, search.query, search.maxReviews);
  }

  async function del(id) {
    await fetch(`${BASE}/${id}`, { method: "DELETE" });
    await load();
  }

  return (
    <div className="card">
      <div className="card-title" style={{ display: "flex", justifyContent: "space-between", cursor: "pointer" }} onClick={() => setOpen((o) => !o)}>
        <span>Saved Searches {searches.length > 0 && `(${searches.length})`}</span>
        <span style={{ fontSize: 12, color: "#aaa" }}>{open ? "▲" : "▼"}</span>
      </div>

      {open && (
        <>
          {/* Save current */}
          {currentQuery && (
            <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
              <input
                type="text"
                placeholder={`Name for "${currentQuery}"`}
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && save()}
                style={{ flex: 1 }}
              />
              <button className="btn-blue" onClick={save} disabled={saving || !saveName.trim()}>
                {saving ? "Saving..." : "Save Search"}
              </button>
            </div>
          )}

          {searches.length === 0 ? (
            <p style={{ fontSize: 13, color: "#bbb" }}>No saved searches yet. Run a search above and save it.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {searches.map((s) => (
                <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 10, background: "#f8f8f8", borderRadius: 8, padding: "10px 13px" }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{s.name}</div>
                    <div style={{ fontSize: 11, color: "#888", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {s.query} · max {s.maxReviews} reviews{s.includeOrganic ? " · organic" : ""}
                    </div>
                    {s.lastRunAt && (
                      <div style={{ fontSize: 10, color: "#bbb", marginTop: 1 }}>
                        Last run: {new Date(s.lastRunAt).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                  <button className="btn-blue" style={{ fontSize: 12, whiteSpace: "nowrap" }} onClick={() => run(s)}>
                    ▶ Run
                  </button>
                  <button className="btn-ghost" style={{ fontSize: 18, color: "#ccc", padding: "2px 8px" }} onClick={() => del(s.id)}>
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
