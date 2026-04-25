import { useState, useEffect, useRef, useCallback } from "react";
import { startJob, getJobStatus, getLeads, patchLead, getAnalytics } from "./api/client.js";
import { generateColdEmail, generateBulkEmailSummary } from "./utils/emailGenerator.js";
import LeadModal from "./components/LeadModal.jsx";

/* ─── Bulk status API (not in client.js) ─── */
async function bulkUpdateLeads(ids, status) {
  const r = await fetch("/api/leads", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids, status }),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

async function deleteAllLeads() {
  await fetch("/api/leads", { method: "DELETE" });
}

/* ─── Saved searches API ─── */
async function apiSavedSearches() {
  const r = await fetch("/api/saved-searches");
  return r.ok ? r.json() : [];
}
async function apiCreateSearch(data) {
  const r = await fetch("/api/saved-searches", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  return r.json();
}
async function apiDeleteSearch(id) { await fetch(`/api/saved-searches/${id}`, { method: "DELETE" }); }
async function apiRunSearch(id) {
  const r = await fetch(`/api/saved-searches/${id}/run`, { method: "POST" });
  return r.json(); // { jobId, query, maxReviews, includeOrganic }
}

/* ─── Helpers ─── */
function scoreClass(s) { return s > 70 ? "score-green" : s > 40 ? "score-amber" : "score-red"; }
function tagCssClass(t) {
  if (!t) return "tag-website";
  if (t.includes("gmb")) return "tag-gmb";
  if (t.includes("review") || t.includes("rating")) return "tag-reviews";
  return "tag-website";
}
function tagLabel(t) {
  const map = {
    confirmed_no_gmb: "No GMB", possible_no_gmb: "Unverified GMB",
    very_few_reviews: "Very Few Reviews", few_reviews: "Low Reviews",
    no_ssl: "No SSL", slow_website: "Slow Site", no_cta: "No CTA",
    low_rating: "Low Rating", below_area_avg_rating: "Below Avg Rating",
    no_social: "No Social",
  };
  return map[t] || t.replace(/_/g, " ");
}
function gmbLabel(s) {
  return { has_gmb: "Has GMB ✓", confirmed_no_gmb: "❌ No GMB", possible_no_gmb: "⚠️ Unverified" }[s] || (s ? s.replace(/_/g, " ") : "—");
}
function fmtTime(ts) {
  if (!ts) return "—";
  return new Date(ts).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
function downloadBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ═══════════════════════════════════════════
   SIDEBAR
═══════════════════════════════════════════ */
function Sidebar({ screen, setScreen, isDark, setIsDark }) {
  const items = [
    { id: "dashboard", title: "Dashboard", icon: <svg viewBox="0 0 18 18" fill="none"><rect x="2" y="2" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.4"/><rect x="10" y="2" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.4"/><rect x="2" y="10" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.4"/><rect x="10" y="10" width="6" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.4"/></svg> },
    { id: "scraper",   title: "Scraper",   icon: <svg viewBox="0 0 18 18" fill="none"><circle cx="9" cy="9" r="6.5" stroke="currentColor" strokeWidth="1.4"/><circle cx="9" cy="9" r="3.5" stroke="currentColor" strokeWidth="1.4"/><circle cx="9" cy="9" r="1" fill="currentColor"/><path d="M9 1v2M9 15v2M1 9h2M15 9h2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg> },
    { id: "leads",     title: "Lead Finder", icon: <svg viewBox="0 0 18 18" fill="none"><circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.5"/><path d="M12.5 12.5L16 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg> },
    { id: "searches",  title: "Saved Searches", icon: <svg viewBox="0 0 18 18" fill="none"><path d="M3 5h12M3 9h8M3 13h10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg> },
    { id: "outreach",  title: "Outreach Center", icon: <svg viewBox="0 0 18 18" fill="none"><rect x="2" y="4" width="14" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.4"/><path d="M2 6.5L9 10.5L16 6.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg> },
  ];
  return (
    <nav id="sidebar">
      <div className="sb-logo">
        <svg viewBox="0 0 18 18" fill="none"><path d="M9 2L11.5 7H16L12.5 10.5L14 15L9 12L4 15L5.5 10.5L2 7H6.5L9 2Z" fill="white"/></svg>
      </div>
      {items.map(({ id, title, icon }) => (
        <button key={id} className={`sb-icon${screen === id ? " active" : ""}`} title={title} onClick={() => setScreen(id)}>
          {icon}
        </button>
      ))}
      <div className="sb-sep" />
      <button className={`sb-icon${screen === "email" ? " active" : ""}`} title="Email Accounts" onClick={() => setScreen("email")}>
        <svg viewBox="0 0 18 18" fill="none"><path d="M3 3h12a1 1 0 011 1v10a1 1 0 01-1 1H3a1 1 0 01-1-1V4a1 1 0 011-1z" stroke="currentColor" strokeWidth="1.4"/><path d="M2 5l7 5 7-5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>
      </button>
      <button className={`sb-icon${screen === "settings" ? " active" : ""}`} title="Settings" style={{ marginTop: "auto" }} onClick={() => setScreen("settings")}>
        <svg viewBox="0 0 18 18" fill="none"><circle cx="9" cy="9" r="2.5" stroke="currentColor" strokeWidth="1.4"/><path d="M9 2v1.5M9 14.5V16M2 9h1.5M14.5 9H16M3.6 3.6l1 1M13.4 13.4l1 1M3.6 14.4l1-1M13.4 4.6l1-1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg>
      </button>
      <button id="theme-toggle" title="Toggle dark mode" onClick={() => setIsDark(d => !d)}>
        {isDark
          ? <svg viewBox="0 0 18 18" fill="none" width="18" height="18"><circle cx="9" cy="9" r="3" stroke="currentColor" strokeWidth="1.4"/><path d="M9 1v2M9 15v2M1 9h2M15 9h2M3.2 3.2l1.4 1.4M13.4 13.4l1.4 1.4M3.2 14.8l1.4-1.4M13.4 4.6l1.4-1.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg>
          : <svg viewBox="0 0 18 18" fill="none" width="18" height="18"><path d="M14.5 10.5A6.5 6.5 0 017.5 3.5a6.5 6.5 0 100 11 6.5 6.5 0 007-4z" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>
        }
      </button>
    </nav>
  );
}

/* ═══════════════════════════════════════════
   SCRAPER SCREEN
   Job polling: st.progress = [{type,message}]
   st.leads = real-time lead array
   st.state = "waiting"|"active"|"completed"|"failed"
═══════════════════════════════════════════ */
const PRESETS = ["dentist Dhaka", "gym Dubai", "plumber Houston TX", "salon London", "chiropractor Austin", "restaurant Karachi"];

function ScraperScreen({ externalJob, onJobComplete }) {
  // externalJob = {jobId, query} passed when a saved search triggers a run
  const [query, setQuery]             = useState("");
  const [maxReviews, setMaxReviews]   = useState(200);
  const [includeOrganic, setIncludeOrganic] = useState(false);
  const [noGmbOnly, setNoGmbOnly]     = useState(false);

  const [scraping, setScraping]       = useState(false);
  const [jobState, setJobState]       = useState(null);   // "waiting"|"active"|"completed"|"failed"
  const [logs, setLogs]               = useState([]);     // [{type,message,ts}]
  const [results, setResults]         = useState([]);     // leads from st.leads
  const [selected, setSelected]       = useState(new Set());
  const [statusText, setStatusText]   = useState("Ready");

  const logRef  = useRef(null);
  const pollRef = useRef(null);

  // Accept external job from saved search run
  useEffect(() => {
    if (externalJob?.jobId) {
      setQuery(externalJob.query || "");
      setScraping(true);
      setLogs([]);
      setResults([]);
      setSelected(new Set());
      setStatusText("Starting…");
      startPolling(externalJob.jobId);
    }
    return () => clearInterval(pollRef.current);
  }, [externalJob]);

  function scrollLog() {
    setTimeout(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, 50);
  }

  function startPolling(jobId) {
    clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        const st = await getJobStatus(jobId);
        setJobState(st.state);

        // progress is [{type:"log"|"scanning", message}]
        if (st.progress?.length) {
          setLogs(st.progress);
          scrollLog();
        }

        // real-time leads accumulate in st.leads
        if (st.leads?.length) {
          setResults(st.leads);
          setSelected(new Set(st.leads.map(l => l.id)));
        }

        const done = st.state === "completed" || st.state === "failed";
        if (done) {
          clearInterval(pollRef.current);
          setScraping(false);
          setStatusText(st.state === "completed"
            ? `Done · ${st.leads?.length ?? 0} leads found`
            : `Failed: ${st.failedReason || "unknown error"}`
          );
          if (st.state === "completed") onJobComplete?.();
        } else {
          const logCount = st.progress?.length ?? 0;
          setStatusText(`Scanning… (${logCount} events)`);
        }
      } catch { /* swallow polling errors */ }
    }, 1500);
  }

  async function handleStart() {
    if (!query.trim() || scraping) return;
    clearInterval(pollRef.current);
    setScraping(true);
    setLogs([]);
    setResults([]);
    setSelected(new Set());
    setJobState(null);
    setStatusText("Starting…");

    try {
      const { jobId } = await startJob(query.trim(), Number(maxReviews), includeOrganic);
      startPolling(jobId);
    } catch (err) {
      setScraping(false);
      setStatusText(`Error: ${err.message}`);
    }
  }

  function toggleAll(checked) {
    setSelected(checked ? new Set(results.map(r => r.id)) : new Set());
  }
  function toggleRow(id) {
    setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }
  function getSelectedRows() { return results.filter(r => selected.has(r.id)); }

  function exportCSV() {
    const data = getSelectedRows();
    if (!data.length) return;
    const cols = ["title","address","niche","score","priority","gmbStatus","reviews","rating","emails","website","tags"];
    const headers = ["Name","Address","Niche","Score","Priority","GMB Status","Reviews","Rating","Emails","Website","Tags"];
    const rows = data.map(r => [
      r.title, r.address, r.niche?.label || "", r.score ?? "", r.priority ?? "",
      r.gmbStatus ?? "", r.reviews ?? "", r.rating ?? "",
      (r.emails || []).join("; "), r.website || "",
      (r.tags || []).map(tagLabel).join("; ")
    ]);
    const csv = [headers, ...rows].map(row => row.map(v => `"${String(v ?? "").replace(/"/g,'""')}"`).join(",")).join("\n");
    downloadBlob(new Blob([csv], { type: "text/csv" }), "leads_export.csv");
  }

  function exportXLSX() {
    if (typeof XLSX === "undefined") { alert("XLSX library not loaded — check internet connection"); return; }
    const data = getSelectedRows();
    if (!data.length) return;
    const ws_data = [
      ["Name","Address","Niche","Score","Priority","GMB Status","Reviews","Rating","Emails","Website","Tags"],
      ...data.map(r => [r.title, r.address, r.niche?.label || "", r.score ?? "", r.priority ?? "", r.gmbStatus ?? "", r.reviews ?? "", r.rating ?? "", (r.emails||[]).join("; "), r.website || "", (r.tags||[]).map(tagLabel).join("; ")])
    ];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(ws_data);
    ws["!cols"] = [22,26,12,8,10,16,10,8,30,28,30].map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, "Leads");
    XLSX.writeFile(wb, "leads_export.xlsx");
  }

  const hasResults = results.length > 0;
  const isActive   = scraping || jobState === "active" || jobState === "waiting";

  return (
    <div className="screen active" id="screen-scraper">
      {/* Left: controls */}
      <div className="scraper-left">
        <div>
          <div style={{ fontFamily:"var(--font-head)", fontSize:18, fontWeight:800, color:"var(--text)", marginBottom:3 }}>Lead Scraper</div>
          <div style={{ fontSize:12, color:"var(--text3)" }}>Find businesses missing GMB, reviews, or website</div>
        </div>

        <div>
          <div className="form-label">Search Keyword</div>
          <input className="form-input" type="text" value={query} onChange={e => setQuery(e.target.value)}
            placeholder={`"dentist Dubai" or "plumber Houston"`}
            disabled={scraping}
            onKeyDown={e => e.key === "Enter" && handleStart()} />
          <div style={{ marginTop:8 }}>
            <div className="form-label" style={{ marginBottom:5 }}>Quick Presets</div>
            <div className="preset-row">
              {PRESETS.map(p => <span key={p} className="preset-chip" onClick={() => !scraping && setQuery(p)}>{p}</span>)}
            </div>
          </div>
        </div>

        <div>
          <div className="form-label">Filters</div>
          <div className="form-row" style={{ marginBottom:10 }}>
            <div>
              <div style={{ fontSize:11, color:"var(--text3)", marginBottom:4 }}>Max Reviews</div>
              <input className="form-input" type="number" value={maxReviews} min="1" max="99999"
                disabled={scraping} onChange={e => setMaxReviews(e.target.value)} style={{ padding:"8px 10px" }} />
            </div>
          </div>
        </div>

        <div>
          <div className="form-label">Options</div>
          {[
            { label:"Include Organic Results", sub:"Also scrape non-Maps listings", val:includeOrganic, set:setIncludeOrganic },
            { label:"Only No-GMB Leads",       sub:"Skip businesses with GMB",          val:noGmbOnly,     set:setNoGmbOnly },
          ].map(({ label, sub, val, set }) => (
            <div key={label} className="filter-toggle-row">
              <div>
                <div className="filter-toggle-label">{label}</div>
                <div className="filter-toggle-sub">{sub}</div>
              </div>
              <label className="toggle">
                <input type="checkbox" checked={val} disabled={scraping} onChange={e => set(e.target.checked)} />
                <span className="toggle-slider" />
              </label>
            </div>
          ))}
        </div>

        <button className="start-btn" disabled={scraping || !query.trim()} onClick={handleStart}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6.5" stroke="white" strokeWidth="1.4"/><circle cx="8" cy="8" r="3" stroke="white" strokeWidth="1.4"/><circle cx="8" cy="8" r="1" fill="white"/></svg>
          {scraping ? "Scraping…" : "Start Scraping"}
        </button>
      </div>

      {/* Right: progress + results */}
      <div className="scraper-right">
        <div className="scraper-top-bar">
          <div className="progress-track">
            <div className="progress-fill" style={{
              width: jobState === "completed" ? "100%" : isActive ? "60%" : "0%",
              transition: isActive ? "width 2s ease" : "width 0.4s ease",
            }} />
          </div>
          <div className="progress-label">{statusText}</div>
          <div className="export-btns">
            <button className="export-btn csv" disabled={!hasResults} onClick={exportCSV}>Export CSV</button>
            <button className="export-btn xlsx" disabled={!hasResults} onClick={exportXLSX}>Export XLSX</button>
          </div>
        </div>

        {/* Activity log */}
        <div id="scraper-log" ref={logRef}>
          {logs.length === 0
            ? <div style={{ color:"var(--text3)" }}>Run a search to see live progress here…</div>
            : logs.map((l, i) => {
                const msg = l.message || "";
                const cls = msg.includes("✓") || msg.includes("Found") || msg.includes("Complete")
                  ? "log-ok"
                  : msg.includes("skip") || msg.includes("warn") || msg.includes("Slow")
                  ? "log-warn"
                  : msg.includes("Error") || msg.includes("fail") ? "log-err" : "log-find";
                const ts = l.ts ? new Date(l.ts).toLocaleTimeString([], { hour:"2-digit", minute:"2-digit", second:"2-digit" }) : "";
                return (
                  <div key={i} className="log-line">
                    {ts && <span className="log-time">{ts}</span>}
                    <span className={cls}>{msg}</span>
                  </div>
                );
              })
          }
        </div>

        {/* Results */}
        <div id="scraper-results">
          {!hasResults ? (
            <div className="scraper-empty">
              <div className="scraper-empty-icon">
                <svg width="26" height="26" viewBox="0 0 26 26" fill="none"><circle cx="13" cy="13" r="10" stroke="#9090b0" strokeWidth="1.5"/><circle cx="13" cy="13" r="5" stroke="#9090b0" strokeWidth="1.5"/><circle cx="13" cy="13" r="1.5" fill="#9090b0"/><path d="M13 1v4M13 21v4M1 13h4M21 13h4" stroke="#9090b0" strokeWidth="1.4" strokeLinecap="round"/></svg>
              </div>
              <div style={{ fontSize:14, fontWeight:700, color:"var(--text2)" }}>No results yet</div>
              <div style={{ fontSize:12, color:"var(--text3)", textAlign:"center", maxWidth:280, lineHeight:1.6 }}>
                Enter a keyword like <strong style={{ color:"var(--accent)" }}>"dentist Dubai"</strong> and hit Start Scraping.
              </div>
            </div>
          ) : (
            <table className="results-table">
              <thead>
                <tr>
                  <th style={{ width:30 }}>
                    <input type="checkbox" className="row-checkbox"
                      checked={selected.size === results.length && results.length > 0}
                      onChange={e => toggleAll(e.target.checked)} />
                  </th>
                  <th>Business</th>
                  <th>Score</th>
                  <th>GMB</th>
                  <th>Reviews</th>
                  <th>Email</th>
                  <th>Website</th>
                  <th>Tags</th>
                </tr>
              </thead>
              <tbody>
                {results.map(r => {
                  const sc = r.score ?? 0;
                  const scColor = sc >= 75 ? "var(--hot)" : sc >= 50 ? "var(--amber)" : "var(--success)";
                  const gColor  = r.gmbStatus === "confirmed_no_gmb" ? "var(--hot)" : r.gmbStatus === "possible_no_gmb" ? "var(--amber)" : "var(--success)";
                  return (
                    <tr key={r.id}>
                      <td><input type="checkbox" className="row-checkbox" checked={selected.has(r.id)} onChange={() => toggleRow(r.id)} /></td>
                      <td>
                        <div className="result-name">{r.title}</div>
                        <div className="result-loc">{r.address}</div>
                      </td>
                      <td><span style={{ fontWeight:800, fontSize:13, color:scColor }}>{sc}</span></td>
                      <td><span style={{ fontSize:11, fontWeight:600, color:gColor }}>{gmbLabel(r.gmbStatus)}</span></td>
                      <td style={{ fontSize:12, color:"var(--text2)" }}>{r.reviews ?? "—"}</td>
                      <td>{r.emails?.[0] ? <span className="email-chip">{r.emails[0]}</span> : <span className="no-email">—</span>}</td>
                      <td style={{ fontSize:11, color:r.website ? "var(--success)" : "var(--text3)" }}>{r.website ? "Yes" : "No"}</td>
                      <td>
                        <div style={{ display:"flex", flexWrap:"wrap", gap:3 }}>
                          {(r.tags || []).slice(0,2).map(t => (
                            <span key={t} className={`tag ${tagCssClass(t)}`}>{tagLabel(t)}</span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════
   LEADS SCREEN
   - Server-side filters via getLeads(filters)
   - Multi-select + BulkActions
   - Inline 3-panel detail view
   - Full LeadModal via "Full View"
═══════════════════════════════════════════ */
const EMPTY_FILTERS = { noGmb:"", hasEmail:"", hasPhone:"", priority:"", status:"", maxReviews:"", minScore:"" };

function LeadsScreen() {
  const [leads, setLeads]           = useState([]);
  const [total, setTotal]           = useState(0);
  const [loading, setLoading]       = useState(true);
  const [filters, setFilters]       = useState(EMPTY_FILTERS);
  const [searchQ, setSearchQ]       = useState("");
  const [quickChips, setQuickChips] = useState(new Set());
  const [selected, setSelected]     = useState(null);       // selected lead for detail panel
  const [checkedIds, setCheckedIds] = useState(new Set());  // multi-select
  const [detailTab, setDetailTab]   = useState("details");
  const [contacted, setContacted]   = useState(new Set());
  const [copied, setCopied]         = useState("");
  const [crmStatus, setCrmStatus]   = useState("");
  const [crmNotes, setCrmNotes]     = useState("");
  const [crmSaving, setCrmSaving]   = useState(false);
  const [modalLead, setModalLead]   = useState(null);
  const [showFilters, setShowFilters] = useState(false);
  const [deleting, setDeleting]     = useState(false);
  const [senderName, setSenderName] = useState(() => localStorage.getItem("senderName") || "");
  const [showBulkEmails, setShowBulkEmails] = useState(false);

  const loadLeads = useCallback(async (f = filters) => {
    setLoading(true);
    try {
      // Build server-side filters
      const serverFilters = {};
      if (f.noGmb === "true")    serverFilters.noGmb    = "true";
      if (f.hasEmail === "true") serverFilters.hasEmail  = "true";
      if (f.hasPhone === "true") serverFilters.hasPhone  = "true";
      if (f.priority)            serverFilters.priority  = f.priority;
      if (f.status)              serverFilters.status    = f.status;
      if (f.maxReviews)          serverFilters.maxReviews = f.maxReviews;
      if (f.minScore)            serverFilters.minScore   = f.minScore;
      // Quick chips map to server filters
      if (quickChips.has("nogmb"))   serverFilters.noGmb   = "true";
      if (quickChips.has("email"))   serverFilters.hasEmail = "true";

      const data = await getLeads(serverFilters);
      // getLeads returns { leads: [...], total: N }
      const leadsArr = Array.isArray(data) ? data : (data.leads ?? []);
      setLeads(leadsArr);
      setTotal(Array.isArray(data) ? leadsArr.length : (data.total ?? leadsArr.length));
    } catch {}
    setLoading(false);
  }, [filters, quickChips]);

  useEffect(() => { loadLeads(); }, []);

  // Reload when filters/chips change
  useEffect(() => { loadLeads(filters); }, [filters, quickChips]);

  function setFilter(key, val) { setFilters(f => ({ ...f, [key]: val })); }
  function resetFilters() { setFilters(EMPTY_FILTERS); setQuickChips(new Set()); }

  function toggleChip(f) {
    setQuickChips(prev => { const n = new Set(prev); n.has(f) ? n.delete(f) : n.add(f); return n; });
  }

  // Client-side search within already-filtered leads
  const displayed = leads.filter(l => {
    if (!searchQ) return true;
    const q = searchQ.toLowerCase();
    return l.title?.toLowerCase().includes(q) || l.address?.toLowerCase().includes(q) || l.niche?.label?.toLowerCase().includes(q);
  }).filter(l => {
    if (quickChips.has("hot") && (l.score ?? 0) <= 75) return false;
    if (quickChips.has("lowrev") && !l.tags?.some(t => t.includes("review"))) return false;
    return true;
  });

  function selectLead(l) {
    setSelected(l);
    setDetailTab("details");
    setCrmStatus(l.status || "not_contacted");
    setCrmNotes(l.notes || "");
  }

  function toggleCheck(id, e) {
    e.stopPropagation();
    setCheckedIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }
  function toggleCheckAll() {
    if (checkedIds.size === displayed.length) { setCheckedIds(new Set()); }
    else { setCheckedIds(new Set(displayed.map(l => l.id))); }
  }
  const checkedLeads = leads.filter(l => checkedIds.has(l.id));

  async function applyBulkStatus(status) {
    if (!checkedIds.size) return;
    await bulkUpdateLeads([...checkedIds], status);
    setCheckedIds(new Set());
    loadLeads();
  }

  async function handleDeleteAll() {
    if (!confirm("Delete ALL leads? This cannot be undone.")) return;
    setDeleting(true);
    await deleteAllLeads();
    setLeads([]);
    setTotal(0);
    setSelected(null);
    setCheckedIds(new Set());
    setDeleting(false);
  }

  async function saveCrm() {
    if (!selected) return;
    setCrmSaving(true);
    try {
      const updated = await patchLead(selected.id, { status: crmStatus, notes: crmNotes });
      setLeads(prev => prev.map(l => l.id === updated.id ? updated : l));
      setSelected(updated);
    } catch {}
    setCrmSaving(false);
  }

  function flash(key) { setCopied(key); setTimeout(() => setCopied(""), 1500); }
  function copyText(text, key) { navigator.clipboard.writeText(text).catch(() => {}); flash(key); }
  function toggleContacted(id) {
    setContacted(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }
  function saveSenderName(v) { setSenderName(v); localStorage.setItem("senderName", v); }

  const l = selected;
  const { subject, body } = l ? generateColdEmail(l, senderName || "[Your Name]") : { subject: "", body: "" };
  const hasActiveFilters = Object.values(filters).some(Boolean) || quickChips.has("nogmb") || quickChips.has("email");

  return (
    <div className="screen active" id="screen-leads">
      {/* ── Lead list panel ── */}
      <div id="lead-list-panel">
        <div className="lp-header">
          <div className="lp-title-row">
            <span className="lp-title">Lead Finder</span>
            <span className="lp-count">{displayed.length}{total !== displayed.length ? `/${total}` : ""}</span>
            <button title="Filters" style={{ marginLeft:"auto", background:"none", border:"none", cursor:"pointer", color: showFilters || hasActiveFilters ? "var(--accent)" : "var(--text3)", padding:"2px 4px" }}
              onClick={() => setShowFilters(v => !v)}>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M1 3h12M3 7h8M5 11h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>
            </button>
            <button title="Delete all leads" style={{ background:"none", border:"none", cursor:"pointer", color:"var(--text3)", padding:"2px 4px" }}
              onClick={handleDeleteAll} disabled={deleting}>
              <svg width="13" height="13" viewBox="0 0 13 13" fill="none"><path d="M2 4h9M5 4V3h3v1M4 4l.5 6.5h4L9 4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </button>
          </div>

          {/* Quick chip filters */}
          <div className="filter-chips" style={{ marginBottom:8 }}>
            {[["hot","🔥 Hot"],["email","✉ Email"],["nogmb","No GMB"],["lowrev","Low Rev"]].map(([f,label]) => (
              <span key={f} className={`chip${quickChips.has(f) ? " on" : ""}`} onClick={() => toggleChip(f)}>{label}</span>
            ))}
          </div>

          {/* Search */}
          <div className="search-wrap">
            <span className="ico">
              <svg width="13" height="13" viewBox="0 0 13 13" fill="none"><circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.4"/><path d="M9.5 9.5L12 12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>
            </span>
            <input type="text" value={searchQ} onChange={e => setSearchQ(e.target.value)} placeholder="Search name, city, niche…" />
          </div>

          {/* Advanced filters panel */}
          {showFilters && (
            <div style={{ display:"flex", flexDirection:"column", gap:7, marginTop:8, padding:"10px 0", borderTop:"1px solid rgba(255,255,255,0.3)" }}>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:6 }}>
                <select className="form-select" style={{ fontSize:11, padding:"5px 8px" }} value={filters.priority} onChange={e => setFilter("priority", e.target.value)}>
                  <option value="">All Priorities</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
                <select className="form-select" style={{ fontSize:11, padding:"5px 8px" }} value={filters.status} onChange={e => setFilter("status", e.target.value)}>
                  <option value="">All Statuses</option>
                  <option value="not_contacted">Not Contacted</option>
                  <option value="contacted">Contacted</option>
                  <option value="closed">Closed / Won</option>
                  <option value="lost">Lost</option>
                </select>
              </div>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:6 }}>
                <input className="form-input" type="number" placeholder="Max reviews" style={{ fontSize:11, padding:"5px 8px" }}
                  value={filters.maxReviews} onChange={e => setFilter("maxReviews", e.target.value)} />
                <input className="form-input" type="number" placeholder="Min score" style={{ fontSize:11, padding:"5px 8px" }}
                  value={filters.minScore} onChange={e => setFilter("minScore", e.target.value)} />
              </div>
              <div style={{ display:"flex", gap:6 }}>
                {[["hasPhone","Has Phone"]].map(([k,label]) => (
                  <label key={k} style={{ display:"flex", alignItems:"center", gap:4, fontSize:11, cursor:"pointer", color:"var(--text2)" }}>
                    <input type="checkbox" checked={filters[k] === "true"} onChange={e => setFilter(k, e.target.checked ? "true" : "")} style={{ width:"auto", padding:0 }} />
                    {label}
                  </label>
                ))}
                {hasActiveFilters && (
                  <button onClick={resetFilters} style={{ marginLeft:"auto", fontSize:11, color:"var(--hot)", background:"none", border:"none", cursor:"pointer" }}>Reset ×</button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bulk actions bar */}
        {checkedIds.size > 0 && (
          <div style={{ padding:"8px 10px", background:"var(--accent)", display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
            <span style={{ color:"#fff", fontWeight:700, fontSize:12, whiteSpace:"nowrap" }}>{checkedIds.size} selected</span>
            <select style={{ fontSize:11, padding:"3px 6px", borderRadius:5, border:"none" }}
              onChange={e => e.target.value && applyBulkStatus(e.target.value)}
              defaultValue="">
              <option value="" disabled>Set status…</option>
              <option value="not_contacted">Not Contacted</option>
              <option value="contacted">Contacted</option>
              <option value="closed">Closed / Won</option>
              <option value="lost">Lost</option>
            </select>
            <button style={{ background:"rgba(255,255,255,0.2)", color:"#fff", border:"none", borderRadius:5, fontSize:11, padding:"3px 9px", cursor:"pointer", fontWeight:600 }}
              onClick={() => { copyText(checkedLeads.flatMap(l => l.emails||[]).join(", "), "bulk-emails"); }}>
              {copied === "bulk-emails" ? "✅ Copied!" : `Copy ${checkedLeads.flatMap(l=>l.emails||[]).length} Emails`}
            </button>
            <button style={{ background:"rgba(255,255,255,0.2)", color:"#fff", border:"none", borderRadius:5, fontSize:11, padding:"3px 9px", cursor:"pointer", fontWeight:600 }}
              onClick={() => { copyText(generateBulkEmailSummary(checkedLeads, senderName||"[Your Name]"), "bulk-msgs"); }}>
              {copied === "bulk-msgs" ? "✅ Copied!" : "Copy Cold Emails"}
            </button>
            <button style={{ marginLeft:"auto", background:"rgba(255,255,255,0.15)", color:"#fff", border:"none", borderRadius:5, fontSize:11, padding:"3px 8px", cursor:"pointer" }}
              onClick={() => setCheckedIds(new Set())}>✕</button>
          </div>
        )}

        {/* Lead list */}
        <div id="lead-list">
          {/* Select-all row */}
          {displayed.length > 0 && (
            <div style={{ padding:"6px 14px", borderBottom:"1px solid rgba(255,255,255,0.2)", display:"flex", alignItems:"center", gap:8 }}>
              <input type="checkbox" className="row-checkbox"
                checked={checkedIds.size === displayed.length && displayed.length > 0}
                onChange={toggleCheckAll} />
              <span style={{ fontSize:10, color:"var(--text3)", fontWeight:600 }}>SELECT ALL</span>
            </div>
          )}

          {loading && <div style={{ padding:24, textAlign:"center", color:"var(--text3)", fontSize:12 }}>Loading leads…</div>}
          {!loading && displayed.length === 0 && (
            <div style={{ padding:32, textAlign:"center", color:"var(--text3)", fontSize:12, lineHeight:1.6 }}>
              {leads.length === 0 ? "No leads yet — run a scrape first." : "No leads match your filters."}
            </div>
          )}

          {displayed.map(lead => {
            const isHot    = (lead.score ?? 0) > 75;
            const isActive = selected?.id === lead.id;
            const isChecked = checkedIds.has(lead.id);
            return (
              <div key={lead.id}
                className={`lead-row${isActive ? " active" : ""}${isHot ? " hot" : ""}`}
                onClick={() => selectLead(lead)}
                style={{ paddingLeft:8 }}>
                <div style={{ display:"flex", alignItems:"flex-start", gap:8 }}>
                  <input type="checkbox" className="row-checkbox" checked={isChecked}
                    onChange={e => toggleCheck(lead.id, e)} onClick={e => e.stopPropagation()} style={{ marginTop:3, flexShrink:0 }} />
                  <div style={{ flex:1, minWidth:0 }}>
                    <div className="lead-row-top">
                      <div className="lead-name">{lead.title}</div>
                      <div style={{ display:"flex", alignItems:"center", gap:5 }}>
                        {isHot && <span className="hot-badge">HOT</span>}
                        <span className={`score-pill ${scoreClass(lead.score ?? 0)}`}>{lead.score ?? 0}</span>
                      </div>
                    </div>
                    <div className="lead-loc">{lead.address}</div>
                    <div className="lead-bottom">
                      <div className="lead-tags">
                        {lead.gmbStatus && lead.gmbStatus !== "has_gmb" && (
                          <span className="tag tag-gmb">{gmbLabel(lead.gmbStatus)}</span>
                        )}
                        {(lead.tags || []).slice(0,2).map(t => (
                          <span key={t} className={`tag ${tagCssClass(t)}`}>{tagLabel(t)}</span>
                        ))}
                      </div>
                      <div className="email-dot">
                        <div className={`dot dot-${lead.emails?.length ? "green" : "gray"}`} />
                        <span style={{ color: lead.emails?.length ? "var(--success)" : "var(--text3)" }}>
                          {lead.emails?.length ? "Email" : "No email"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Detail panel ── */}
      <div id="detail-panel">
        {!l ? (
          <div id="detail-empty">
            <div className="empty-icon">
              <svg width="22" height="22" viewBox="0 0 22 22" fill="none"><rect x="3" y="6" width="16" height="13" rx="2.5" stroke="#9a9aac" strokeWidth="1.5"/><path d="M8 6V5a3 3 0 016 0v1" stroke="#9a9aac" strokeWidth="1.5" strokeLinecap="round"/><path d="M8 11h6M8 14h4" stroke="#9a9aac" strokeWidth="1.4" strokeLinecap="round"/></svg>
            </div>
            <div style={{ fontSize:14, fontWeight:600, color:"#9a9aac" }}>Select a lead</div>
            <div style={{ fontSize:12, color:"#c0c0d0", textAlign:"center", lineHeight:1.6 }}>Click any row to view details<br/>and start outreach</div>
          </div>
        ) : (
          <>
            <div className="detail-tabs">
              {[["details","Details"],["email","✉️ Cold Email"],["crm","CRM"]].map(([k,label]) => (
                <button key={k} className={`detail-tab${detailTab === k ? " active" : ""}`} onClick={() => setDetailTab(k)}>{label}</button>
              ))}
              <button style={{ marginLeft:"auto", fontSize:11, color:"var(--accent)", background:"none", border:"none", cursor:"pointer", padding:"0 6px" }}
                onClick={() => setModalLead(l)}>Full View →</button>
            </div>

            <div id="detail-scroll">
              {/* ── DETAILS TAB ── */}
              {detailTab === "details" && (
                <>
                  <div className="card">
                    <div className="d-top">
                      <div style={{ flex:1, minWidth:0 }}>
                        <div className="d-biz-name">{l.title}</div>
                        {l.address && <div style={{ fontSize:12, color:"var(--text3)", marginTop:2 }}>{l.address}</div>}
                        <div className="d-tags" style={{ marginTop:8 }}>
                          {l.gmbStatus && <span className={`tag ${l.gmbStatus !== "has_gmb" ? "tag-gmb" : "tag-website"}`}>{gmbLabel(l.gmbStatus)}</span>}
                          {(l.tags || []).map(t => <span key={t} className={`tag ${tagCssClass(t)}`}>{tagLabel(t)}</span>)}
                        </div>
                      </div>
                      <div className={`d-score-big ${scoreClass(l.score ?? 0)}`}>{l.score ?? 0}</div>
                    </div>
                    {l.reason && (
                      <div style={{ fontSize:12, color:"var(--text2)", lineHeight:1.65, background:"rgba(124,58,237,0.05)", borderRadius:8, padding:"8px 12px", marginTop:8 }}>
                        💡 {l.reason}
                      </div>
                    )}
                    {l.areaAvgReviews && (
                      <div style={{ fontSize:11, color:"#e65100", background:"#fff3e0", borderRadius:7, padding:"6px 10px", marginTop:8 }}>
                        📊 Area avg: <strong>{l.areaAvgReviews} reviews</strong> · <strong>{l.areaAvgRating}⭐</strong>
                      </div>
                    )}
                  </div>

                  <div className="card">
                    <div className="card-title">Contact Info</div>
                    {l.emails?.length > 0 && (
                      <div className="contact-row">
                        <div className="contact-icon">
                          <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><rect x="1" y="3" width="12" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.3"/><path d="M1 4.5L7 8.5L13 4.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg>
                        </div>
                        <div style={{ flex:1, minWidth:0 }}>
                          <div className="contact-label">Email</div>
                          <div className="contact-val" style={{ overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{l.emails[0]}</div>
                        </div>
                        <button className={`copy-btn${copied==="email"?" copied":""}`} onClick={() => copyText(l.emails[0],"email")}>
                          {copied==="email" ? "✅" : "Copy"}
                        </button>
                      </div>
                    )}
                    {l.phone && (
                      <div className="contact-row">
                        <div className="contact-icon">📞</div>
                        <div>
                          <div className="contact-label">Phone</div>
                          <div className="contact-val">{l.phone}</div>
                        </div>
                        <button className={`copy-btn${copied==="phone"?" copied":""}`} onClick={() => copyText(l.phone,"phone")}>
                          {copied==="phone" ? "✅" : "Copy"}
                        </button>
                      </div>
                    )}
                    <div className="contact-row" style={{ gap:8, paddingTop:10, borderBottom:"none", flexWrap:"wrap" }}>
                      {l.website && <a className="link-btn" href={l.website} target="_blank" rel="noopener noreferrer">Website ↗</a>}
                      {l.gmb && <a className="link-btn" href={l.gmb} target="_blank" rel="noopener noreferrer">Maps ↗</a>}
                      {l.phone && <a className="link-btn" href={`https://wa.me/${l.phone.replace(/\D/g,"")}`} target="_blank" rel="noopener noreferrer">💬 WhatsApp</a>}
                    </div>
                    {l.socials && Object.keys(l.socials).length > 0 && (
                      <div style={{ paddingTop:10, display:"flex", flexWrap:"wrap", gap:6 }}>
                        {Object.entries(l.socials).map(([p,url]) => (
                          <a key={p} href={url} target="_blank" rel="noopener noreferrer" className="link-btn" style={{ fontSize:11 }}>{p} ↗</a>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="card ai-card">
                    <div className="ai-heading">
                      <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 2L9.8 5.8L14 6.5L11 9.4L11.6 13.5L8 11.5L4.4 13.5L5 9.4L2 6.5L6.2 5.8L8 2Z" fill="var(--accent)"/></svg>
                      <span>Why this lead?</span>
                    </div>
                    <div className="ai-text">{l.reason || "Run enrichment to get AI insights for this lead."}</div>
                    {[
                      { label:"GMB Presence",    pct: l.gmbStatus==="has_gmb" ? 80 : l.gmbStatus==="possible_no_gmb" ? 30 : 5, color: l.gmbStatus==="has_gmb" ? "#16a34a" : "#E8380D" },
                      { label:"Review Score",    pct: l.reviews ? Math.min(100, Math.round((l.reviews/(l.areaAvgReviews||50))*60)) : 10, color: (l.reviews||0) > 20 ? "#16a34a" : (l.reviews||0) > 5 ? "#B86200" : "#E8380D" },
                      { label:"Website Quality", pct: l.hasSSL ? (l.hasCTA ? 70 : 50) : l.website ? 30 : 5, color: l.hasSSL ? "#16a34a" : "#B86200" },
                    ].map(w => (
                      <div key={w.label} className="weakness-bar-row">
                        <div className="wb-top"><span className="wb-label">{w.label}</span><span className="wb-pct">{w.pct}%</span></div>
                        <div className="wb-track"><div className="wb-fill" style={{ width:`${w.pct}%`, background:w.color }} /></div>
                      </div>
                    ))}
                  </div>

                  <div className="card">
                    <div className="card-title">Details</div>
                    <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
                      {[
                        ["Reviews", `${l.reviews??-"—"}${l.areaAvgReviews?` / avg ${l.areaAvgReviews}`:""}`],
                        ["Rating",  `${l.rating ? `${l.rating}⭐` : "—"}${l.areaAvgRating ? ` / avg ${l.areaAvgRating}` : ""}`],
                        ["SSL",     l.hasSSL ? "✅ Yes" : "❌ No"],
                        ["CTA",     l.hasCTA ? "✅ Yes" : "❌ No"],
                        ["Load",    l.loadTimeMs ? `${(l.loadTimeMs/1000).toFixed(1)}s` : "—"],
                        ["Source",  l.sources?.[0] ?? "—"],
                        ["Status",  l.status || "not_contacted"],
                        ["Found",   fmtTime(l.firstFoundAt)],
                      ].map(([k,v]) => (
                        <div key={k} style={{ background:"rgba(255,255,255,0.5)", borderRadius:8, padding:"7px 10px" }}>
                          <div style={{ fontSize:10, color:"var(--text3)", fontWeight:700, marginBottom:2 }}>{k.toUpperCase()}</div>
                          <div style={{ fontSize:12 }}>{v}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* ── EMAIL TAB ── */}
              {detailTab === "email" && (
                <div className="card">
                  <div className="card-title">Cold Email</div>
                  <div style={{ marginBottom:12 }}>
                    <label style={{ fontSize:11, fontWeight:700, color:"var(--text3)", display:"block", marginBottom:5 }}>YOUR NAME</label>
                    <input type="text" className="form-input" value={senderName}
                      onChange={e => saveSenderName(e.target.value)} placeholder="e.g. Alex from Growth Media" />
                  </div>
                  <div style={{ marginBottom:10 }}>
                    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:5 }}>
                      <label style={{ fontSize:11, fontWeight:700, color:"var(--text3)" }}>SUBJECT</label>
                      <button className={`copy-btn${copied==="subj"?" copied":""}`} onClick={() => copyText(subject,"subj")}>
                        {copied==="subj" ? "✅" : "Copy"}
                      </button>
                    </div>
                    <div style={{ background:"rgba(255,255,255,0.5)", borderRadius:7, padding:"9px 12px", fontSize:13, fontWeight:600 }}>{subject}</div>
                  </div>
                  <div>
                    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:5 }}>
                      <label style={{ fontSize:11, fontWeight:700, color:"var(--text3)" }}>EMAIL BODY</label>
                      <div style={{ display:"flex", gap:6 }}>
                        <button className={`copy-btn${copied==="body"?" copied":""}`} onClick={() => copyText(body,"body")}>{copied==="body" ? "✅" : "Copy Body"}</button>
                        <button className={`copy-btn${copied==="all"?" copied":""}`} onClick={() => copyText(`Subject: ${subject}\n\n${body}`,"all")}>{copied==="all" ? "✅" : "Copy All"}</button>
                      </div>
                    </div>
                    <textarea readOnly value={body} style={{ width:"100%", minHeight:200, fontSize:12, lineHeight:1.7, background:"rgba(255,255,255,0.5)", border:"var(--glass-border)", borderRadius:9, padding:"10px 12px", resize:"vertical" }} />
                  </div>
                  <div style={{ display:"flex", flexDirection:"column", gap:7, marginTop:12 }}>
                    {l.emails?.[0] && (
                      <a href={`mailto:${l.emails[0]}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}
                        style={{ display:"block", textAlign:"center", background:"var(--accent)", color:"#fff", borderRadius:8, padding:10, fontSize:13, fontWeight:700 }}>
                        Open in Mail App →
                      </a>
                    )}
                    {l.phone && (
                      <a href={`https://wa.me/${l.phone.replace(/\D/g,"")}?text=${encodeURIComponent(body)}`} target="_blank" rel="noopener noreferrer"
                        style={{ display:"block", textAlign:"center", background:"#25d366", color:"#fff", borderRadius:8, padding:10, fontSize:13, fontWeight:700 }}>
                        💬 Send on WhatsApp
                      </a>
                    )}
                  </div>
                </div>
              )}

              {/* ── CRM TAB ── */}
              {detailTab === "crm" && (
                <div className="card">
                  <div className="card-title">CRM Status</div>
                  <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
                    <div className="crm-field">
                      <label className="crm-label">Status</label>
                      <select className="crm-select" value={crmStatus} onChange={e => setCrmStatus(e.target.value)}>
                        <option value="not_contacted">Not Contacted</option>
                        <option value="contacted">Contacted</option>
                        <option value="closed">Closed / Won</option>
                        <option value="lost">Lost</option>
                      </select>
                    </div>
                    <div className="crm-field">
                      <label className="crm-label">Notes</label>
                      <textarea className="crm-textarea" value={crmNotes} onChange={e => setCrmNotes(e.target.value)} placeholder="Add notes…" />
                    </div>
                    {l.lastContactedAt && <div style={{ fontSize:12, color:"var(--text3)" }}>Last contacted: {fmtTime(l.lastContactedAt)}</div>}
                    <button className="crm-save" onClick={saveCrm} disabled={crmSaving}>{crmSaving ? "Saving…" : "Save"}</button>
                  </div>
                </div>
              )}
            </div>

            {/* Action bar */}
            <div id="action-bar">
              <button className="btn-primary"
                style={!l.emails?.[0] ? { opacity:0.4, pointerEvents:"none" } : {}}
                onClick={() => l.emails?.[0] && window.open(`mailto:${l.emails[0]}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`)}>
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><rect x="1" y="3" width="12" height="8" rx="1.5" stroke="white" strokeWidth="1.3"/><path d="M1 4.5L7 8.5L13 4.5" stroke="white" strokeWidth="1.3" strokeLinecap="round"/></svg>
                Send Email
              </button>
              <button className="btn-secondary" onClick={() => l.emails?.[0] && copyText(l.emails[0],"act-email")}>
                {copied==="act-email" ? "✅ Copied" : "Copy Email"}
              </button>
              <button className="btn-secondary" onClick={() => copyText(`Subject: ${subject}\n\n${body}`,"act-msg")}>
                {copied==="act-msg" ? "✅ Copied" : "Copy Message"}
              </button>
              <button className={`btn-secondary${contacted.has(l.id) ? " btn-contacted" : ""}`}
                onClick={() => toggleContacted(l.id)}>
                {contacted.has(l.id) ? "✓ Contacted" : "Mark Contacted"}
              </button>
              <div style={{ marginLeft:"auto" }}>
                <button className="btn-icon" title="Open Website"
                  style={!l.website ? { opacity:0.3, pointerEvents:"none" } : {}}
                  onClick={() => window.open(l.website)}>
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M6 2H3a1 1 0 00-1 1v8a1 1 0 001 1h8a1 1 0 001-1V8M9 1h4v4M13 1L7 7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/></svg>
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Full LeadModal overlay */}
      {modalLead && (
        <LeadModal lead={modalLead} onClose={() => setModalLead(null)}
          onUpdate={updated => {
            setLeads(prev => prev.map(x => x.id === updated.id ? updated : x));
            setSelected(updated);
            setModalLead(null);
          }} />
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════
   DASHBOARD SCREEN
═══════════════════════════════════════════ */
const DREAM_CYCLE = { watching:"contacted", contacted:"landed", landed:"watching" };
const DREAM_LABELS = { watching:"Watching", contacted:"Contacted", landed:"Landed ✓" };
const DREAM_CSS    = { watching:"ds-watching", contacted:"ds-contacted", landed:"ds-landed" };

function DashboardScreen({ onGoOutreach, onGoLeads }) {
  const [analytics, setAnalytics]   = useState(null);
  const [dreamStates, setDreamStates] = useState({0:"watching",1:"watching",2:"landed",3:"contacted"});
  const DAILY_TARGET = 20;
  const emailsSent   = 11;
  const pct = Math.min(emailsSent / DAILY_TARGET, 1);
  const ringOffset = 226.2 * (1 - pct);

  useEffect(() => { getAnalytics().then(setAnalytics).catch(() => {}); }, []);

  const today = new Date().toLocaleDateString("en-US", { weekday:"long", month:"long", day:"numeric" });
  const aTotal    = analytics?.total        ?? 0;
  const aHot      = analytics?.highPriority ?? 0;
  const aWithEmail = analytics?.withEmail   ?? 0;
  const aNew      = analytics?.newLeads     ?? 0;

  return (
    <div className="screen active" id="screen-dashboard">
      {/* Mission hero */}
      <div className="mission-hero">
        <div className="mission-ring-wrap">
          <svg width="90" height="90" viewBox="0 0 90 90">
            <circle className="ring-track" cx="45" cy="45" r="36" strokeWidth="7"/>
            <circle className="ring-fill" cx="45" cy="45" r="36" strokeWidth="7"
              strokeDasharray="226.2" strokeDashoffset={ringOffset}/>
          </svg>
          <div className="ring-center">
            <div className="ring-num">{emailsSent}</div>
            <div className="ring-label">of {DAILY_TARGET}</div>
          </div>
        </div>
        <div className="mission-text">
          <div className="mission-greeting">Good morning 👋 — {today}</div>
          <div className="mission-headline">
            {emailsSent >= DAILY_TARGET
              ? <>🎉 Daily goal smashed!<br/>Keep the momentum going.</>
              : <>Send <strong>{DAILY_TARGET - emailsSent}</strong> more emails today.<br/>Close your next client.</>
            }
          </div>
          <button className="mission-cta" onClick={onGoOutreach}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><rect x="1" y="3" width="12" height="8" rx="1.5" stroke="white" strokeWidth="1.3"/><path d="M1 4.5L7 8.5L13 4.5" stroke="white" strokeWidth="1.3" strokeLinecap="round"/></svg>
            Go to Outreach
          </button>
        </div>
        <div className="mission-streak">
          <div className="streak-fire">🔥</div>
          <div className="streak-num">7</div>
          <div className="streak-label">Day<br/>Streak</div>
        </div>
      </div>

      {emailsSent < DAILY_TARGET && (
        <div className="nudge-bar">
          <svg width="15" height="15" viewBox="0 0 15 15" fill="none"><path d="M7.5 1.5v7M7.5 11.5v1" stroke="#E8380D" strokeWidth="1.8" strokeLinecap="round"/></svg>
          <span>You're <strong>{DAILY_TARGET - emailsSent} emails short</strong> of your daily target — your best leads are waiting.</span>
          <button className="nudge-send" onClick={onGoLeads}>Find Leads →</button>
        </div>
      )}

      <div className="dash-grid">
        <div className="dash-left">
          {/* Stats from real analytics */}
          <div className="stat-grid">
            <div className="stat-card"><div className="stat-num">{aTotal}</div><div className="stat-label">Leads Found</div><div className="stat-delta">in database</div></div>
            <div className="stat-card"><div className="stat-num">{aWithEmail}</div><div className="stat-label">Emails Found</div><div className="stat-delta">{aTotal ? Math.round(aWithEmail/aTotal*100) : 0}% discovery rate</div></div>
            <div className="stat-card"><div className="stat-num" style={{ color:"var(--accent)" }}>{emailsSent}</div><div className="stat-label">Emails Sent</div><div className="stat-delta" style={{ color:"var(--accent)" }}>today</div></div>
            <div className="stat-card"><div className="stat-num" style={{ color:"var(--hot)" }}>{aHot}</div><div className="stat-label">Hot Leads</div><div className="stat-delta" style={{ color:"var(--hot)" }}>Score &gt; 75</div></div>
          </div>

          {/* Analytics breakdown */}
          {analytics && analytics.topNiches?.length > 0 && (
            <div className="card">
              <div className="dash-section-label">Top Niches by Opportunity</div>
              {analytics.topNiches.map(n => (
                <div key={n.key} style={{ display:"flex", alignItems:"center", gap:8, marginBottom:7 }}>
                  <div style={{ flex:1, fontSize:12 }}>{n.label}</div>
                  <span style={{ fontSize:11, color:"var(--text3)" }}>{n.count} leads</span>
                  <span style={{ fontSize:11, fontWeight:700, color:n.noGmb > 0 ? "var(--hot)" : "var(--text3)" }}>{n.noGmb} no GMB</span>
                  <div style={{ width:60, height:5, background:"rgba(255,255,255,0.3)", borderRadius:3, overflow:"hidden" }}>
                    <div style={{ height:"100%", width:`${n.avgScore}%`, background: n.avgScore >= 60 ? "var(--hot)" : n.avgScore >= 35 ? "var(--amber)" : "var(--success)", borderRadius:3 }} />
                  </div>
                  <span style={{ fontSize:10, color:"var(--text2)", minWidth:22 }}>{n.avgScore}</span>
                </div>
              ))}
            </div>
          )}

          {/* Dream Prospects */}
          <div className="card">
            <div className="dash-section-label">🏆 Dream Prospects — land one of these</div>
            <div className="dream-grid">
              {[
                {logo:"🦷",name:"SmileCo Dental Chain",type:"Dental · 12 locations",revenue:"~$4,800/mo potential"},
                {logo:"💪",name:"MaxFit Gym Group",type:"Fitness · 8 branches",revenue:"~$3,200/mo potential"},
                {logo:"🌿",name:"GreenLeaf Clinics",type:"Healthcare · 5 locations",revenue:"$2,100/mo · Active client"},
                {logo:"✂️",name:"ClipKing Barbers",type:"Barber · 6 shops",revenue:"~$1,800/mo potential"},
              ].map((d,i) => {
                const state = dreamStates[i] || "watching";
                return (
                  <div key={i} className={`dream-card${state==="landed"?" landed":""}`}
                    onClick={() => setDreamStates(p => ({ ...p, [i]:DREAM_CYCLE[state] }))}>
                    <div className="dream-logo">{d.logo}</div>
                    <div className={`dream-status ${DREAM_CSS[state]}`}>{DREAM_LABELS[state]}</div>
                    <div className="dream-name">{d.name}</div>
                    <div className="dream-type">{d.type}</div>
                    <div className="dream-revenue">{d.revenue}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="dash-right">
          {/* Activity */}
          <div className="card" style={{ flex:1 }}>
            <div className="dash-section-label">Recent Activity</div>
            <div className="activity-list">
              {[
                {name:"Harbor Dental Clinic",action:"Email sent",time:"2 min ago",color:"var(--accent)"},
                {name:"Bloom Beauty Studio",action:"Marked contacted",time:"18 min",color:"var(--success)"},
                {name:"Peak Gym Dubai",action:"New hot lead · 91",time:"34 min",color:"var(--hot)"},
                {name:"Vitality Chiro",action:"Email sent",time:"1 hr",color:"var(--accent)"},
                {name:"Rustic Fork",action:"Enrichment done",time:"2 hr",color:"var(--amber)"},
              ].map((a,i) => (
                <div key={i} className="act-row">
                  <div className="act-dot" style={{ background:a.color }} />
                  <div><div className="act-name">{a.name}</div><div className="act-action">{a.action}</div></div>
                  <div className="act-time">{a.time}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Weekly chart */}
          <div className="card">
            <div className="dash-section-label">This Week</div>
            <div style={{ display:"flex", alignItems:"flex-end", gap:6, height:56 }}>
              {[["90%","M",false],["60%","T",false],["100%","W",false],["75%","T",false],["55%","F",true],["0%","S",false],["0%","S",false]].map(([h,d,isToday],i) => (
                <div key={i} style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", gap:3 }}>
                  <div style={{ height:h, width:"100%", borderRadius:4, background:isToday?"rgba(124,58,237,0.35)":"var(--accent)", border:isToday?"1.5px dashed var(--accent)":"none", opacity:isToday?1:0.8 }} />
                  <div style={{ fontSize:9, color:isToday?"var(--accent)":"var(--text3)", fontWeight:isToday?700:400 }}>{d}</div>
                </div>
              ))}
            </div>
            <div style={{ marginTop:10, fontSize:11, color:"var(--text3)", textAlign:"right" }}>76 emails this week · Goal: 100</div>
          </div>

          {/* Location breakdown */}
          {analytics?.topCities?.length > 0 && (
            <div className="card">
              <div className="dash-section-label">Top Locations</div>
              {analytics.topCities.slice(0,5).map(c => (
                <div key={c.city} style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6 }}>
                  <div style={{ flex:1, fontSize:12, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{c.city}</div>
                  <span style={{ fontSize:11, color:"var(--text3)" }}>{c.count}</span>
                  <span style={{ fontSize:11, fontWeight:700, color:c.noGmb>0?"var(--hot)":"var(--text3)" }}>{c.noGmb} no GMB</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════
   SAVED SEARCHES SCREEN
   Connects to /api/saved-searches
   "Run Now" → starts a real job → switches to scraper
═══════════════════════════════════════════ */
function SearchesScreen({ onRunJob }) {
  const [searches, setSearches]   = useState([]);
  const [running, setRunning]     = useState(null);
  const [newName, setNewName]     = useState("");
  const [newQuery, setNewQuery]   = useState("");
  const [newMax, setNewMax]       = useState(200);
  const [saving, setSaving]       = useState(false);
  const [showForm, setShowForm]   = useState(false);

  useEffect(() => {
    apiSavedSearches().then(setSearches).catch(() => {});
  }, []);

  async function runSearch(s) {
    setRunning(s.id);
    try {
      const { jobId, query, maxReviews } = await apiRunSearch(s.id);
      onRunJob({ jobId, query: query || s.query, maxReviews });
    } catch (err) {
      alert("Failed to start search: " + err.message);
    }
    setRunning(null);
  }

  async function deleteSearch(id) {
    await apiDeleteSearch(id);
    setSearches(prev => prev.filter(s => s.id !== id));
  }

  async function saveSearch() {
    if (!newName.trim() || !newQuery.trim()) return;
    setSaving(true);
    try {
      const created = await apiCreateSearch({ name: newName, query: newQuery, maxReviews: Number(newMax), includeOrganic: false });
      setSearches(prev => [...prev, created]);
      setNewName(""); setNewQuery(""); setNewMax(200); setShowForm(false);
    } catch {}
    setSaving(false);
  }

  return (
    <div className="screen active" id="screen-searches">
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
        <div>
          <div style={{ fontFamily:"var(--font-head)", fontSize:22, fontWeight:700 }}>Saved Searches</div>
          <div style={{ fontSize:12, color:"var(--text3)", marginTop:2 }}>{searches.length} saved · Run anytime for fresh leads</div>
        </div>
        <button className="btn-primary" style={{ fontSize:13, padding:"9px 18px" }} onClick={() => setShowForm(v => !v)}>
          {showForm ? "✕ Cancel" : "+ New Search"}
        </button>
      </div>

      {showForm && (
        <div className="card" style={{ display:"flex", flexDirection:"column", gap:10 }}>
          <div className="card-title">Save a New Search</div>
          <div className="form-row">
            <div>
              <div className="form-label">Name</div>
              <input className="form-input" type="text" placeholder="e.g. Dubai Gyms" value={newName} onChange={e => setNewName(e.target.value)} />
            </div>
            <div>
              <div className="form-label">Max Reviews</div>
              <input className="form-input" type="number" value={newMax} onChange={e => setNewMax(e.target.value)} />
            </div>
          </div>
          <div>
            <div className="form-label">Keyword</div>
            <input className="form-input" type="text" placeholder={`"gym Dubai" or "dentist Houston"`} value={newQuery} onChange={e => setNewQuery(e.target.value)} onKeyDown={e => e.key === "Enter" && saveSearch()} />
          </div>
          <button className="btn-primary" disabled={saving || !newName.trim() || !newQuery.trim()} onClick={saveSearch}>
            {saving ? "Saving…" : "Save Search"}
          </button>
        </div>
      )}

      <div className="search-grid">
        {searches.length === 0 && !showForm && (
          <div style={{ gridColumn:"1/-1", textAlign:"center", padding:"48px 0", color:"var(--text3)" }}>
            <svg width="36" height="36" viewBox="0 0 36 36" fill="none" style={{ margin:"0 auto 12px", display:"block" }}><path d="M6 12h24M6 18h16M6 24h20" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
            <div style={{ fontSize:14, fontWeight:600, color:"var(--text2)", marginBottom:6 }}>No saved searches yet</div>
            <div style={{ fontSize:12, lineHeight:1.6 }}>Click "+ New Search" to save a keyword.<br/>Run it anytime for fresh leads.</div>
          </div>
        )}
        {searches.map((s) => {
          const lastRun = s.lastRunAt ? fmtTime(s.lastRunAt) : "—";
          const count   = s.count || 0;
          return (
            <div key={s.id} className="search-card">
              <div className="search-kw">{s.name || s.query}</div>
              {s.name && s.query && <div style={{ fontSize:11, color:"var(--text3)", marginBottom:6 }}>{s.query} · max {s.maxReviews} reviews</div>}
              <div className="search-meta">Last run: {lastRun}</div>
              <div className="search-count">{count}</div>
              <div className="search-count-label">leads found</div>
              <div className="search-actions">
                <button className="run-btn" disabled={running === s.id} onClick={() => runSearch(s)}>
                  {running === s.id ? "Running…" : "▶ Run Now"}
                </button>
                <button className="icon-btn" title="Delete" style={{ color:"var(--hot)" }} onClick={() => deleteSearch(s.id)}>
                  <svg width="13" height="13" viewBox="0 0 13 13" fill="none"><path d="M2 4h9M5 4V3h3v1M4 4l.5 6.5h4L9 4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                </button>
              </div>
            </div>
          );
        })}
        <div className="search-card new-card" onClick={() => setShowForm(true)}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="round"/></svg>
          <div style={{ fontSize:13, fontWeight:600, color:"var(--accent)" }}>New Search</div>
          <div style={{ fontSize:11, color:"var(--text3)" }}>Add keyword + filters</div>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════
   OUTREACH CENTER
═══════════════════════════════════════════ */
function OutreachScreen() {
  const [qTab, setQTab] = useState("queued");
  const [throttle, setThrottle] = useState(3);
  const [accounts, setAccounts] = useState(() => {
    try { return JSON.parse(localStorage.getItem("emailAccounts") || "[]"); } catch { return []; }
  });

  function saveAccounts(next) { setAccounts(next); localStorage.setItem("emailAccounts", JSON.stringify(next)); }
  function removeAccount(email) { saveAccounts(accounts.filter(a => a.email !== email)); }
  function toggleAccount(email) { saveAccounts(accounts.map(a => a.email === email ? { ...a, active: !a.active } : a)); }

  return (
    <div className="screen active" id="screen-outreach">
      <div className="out-col">
        <div>
          <div className="section-title">Email Accounts</div>
          <div style={{ fontSize:12, color:"var(--text3)", marginTop:-4 }}>{accounts.filter(a=>a.active).length} active · manage in Email Accounts tab</div>
        </div>
        {accounts.length === 0 ? (
          <div style={{ padding:"24px 0", textAlign:"center", color:"var(--text3)", fontSize:12, lineHeight:1.7 }}>
            No accounts yet.<br/>Go to <strong>Email Accounts</strong> tab to add yours.
          </div>
        ) : accounts.map(a => {
          const fill = Math.round((a.sent || 0) / (a.limit || 50) * 100);
          const cls  = fill >= 100 ? "full" : fill >= 70 ? "warn" : "";
          return (
            <div key={a.email} className="acct-card">
              <div className="acct-top">
                <div>
                  <div className="acct-email">{a.email}</div>
                  <div className="acct-limit">{a.limit} emails/day · {a.sent || 0} sent today</div>
                </div>
                <label className="toggle">
                  <input type="checkbox" checked={!!a.active} onChange={() => toggleAccount(a.email)} />
                  <span className="toggle-slider"/>
                </label>
              </div>
              <div className="usage-track"><div className={`usage-fill ${cls}`} style={{ width:`${Math.min(fill,100)}%` }} /></div>
              <div style={{ fontSize:10, color:cls==="full"?"var(--hot)":"var(--text3)" }}>
                {a.sent||0}/{a.limit}{cls==="full" ? " — Limit reached" : " used"}
              </div>
            </div>
          );
        })}
      </div>
      <div className="out-col">
        <div className="section-title">Sending Queue</div>
        <div className="tab-row">
          {[["queued","Queued",0],["sent","Sent",0],["failed","Failed",0]].map(([id,label,count]) => (
            <button key={id} className={`tab-btn${qTab===id?" active":""}`} onClick={() => setQTab(id)}>
              {label} <span style={{ fontSize:10, marginLeft:3, opacity:0.7 }}>{count}</span>
            </button>
          ))}
        </div>
        <div style={{ padding:"32px 0", textAlign:"center", color:"var(--text3)", fontSize:12, lineHeight:1.7 }}>
          Queue integration coming soon.<br/>Use <strong>Lead Finder → Cold Email tab</strong> to send emails now.
        </div>
        <div className="bulk-bar">
          <div className="throttle-row">
            <label>Throttle:</label>
            <input type="range" min="1" max="10" value={throttle} onChange={e => setThrottle(e.target.value)} />
            <span className="throttle-val">{throttle}/hr</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════
   EMAIL ACCOUNTS SCREEN
═══════════════════════════════════════════ */
function EmailAccountsScreen() {
  const [accounts, setAccounts] = useState(() => {
    try { return JSON.parse(localStorage.getItem("emailAccounts") || "[]"); } catch { return []; }
  });
  const [newEmail, setNewEmail] = useState("");
  const [newLimit, setNewLimit] = useState(50);
  const [adding, setAdding]     = useState(false);

  function saveAccounts(next) { setAccounts(next); localStorage.setItem("emailAccounts", JSON.stringify(next)); }

  function addAccount() {
    const email = newEmail.trim().toLowerCase();
    if (!email || !email.includes("@")) return;
    if (accounts.find(a => a.email === email)) return;
    saveAccounts([...accounts, { email, limit: Number(newLimit), sent: 0, active: true }]);
    setNewEmail(""); setNewLimit(50); setAdding(false);
  }

  function removeAccount(email) { saveAccounts(accounts.filter(a => a.email !== email)); }
  function updateLimit(email, limit) { saveAccounts(accounts.map(a => a.email === email ? { ...a, limit: Number(limit) } : a)); }
  function toggleAccount(email) { saveAccounts(accounts.map(a => a.email === email ? { ...a, active: !a.active } : a)); }

  return (
    <div className="screen active" id="screen-email">
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
        <div>
          <div style={{ fontFamily:"var(--font-head)", fontSize:22, fontWeight:700 }}>Email Accounts</div>
          <div style={{ fontSize:12, color:"var(--text3)", marginTop:2 }}>Manage your sending accounts for cold outreach</div>
        </div>
        <button className="btn-primary" style={{ fontSize:13, padding:"9px 18px" }} onClick={() => setAdding(v => !v)}>
          {adding ? "✕ Cancel" : "+ Add Account"}
        </button>
      </div>

      {adding && (
        <div className="card" style={{ display:"flex", gap:10, alignItems:"flex-end", flexWrap:"wrap" }}>
          <div style={{ flex:2, minWidth:200 }}>
            <div className="form-label">Email Address</div>
            <input className="form-input" type="email" placeholder="yourname@gmail.com" value={newEmail}
              onChange={e => setNewEmail(e.target.value)} onKeyDown={e => e.key === "Enter" && addAccount()} />
          </div>
          <div style={{ flex:1, minWidth:120 }}>
            <div className="form-label">Daily Limit</div>
            <input className="form-input" type="number" min="1" max="500" value={newLimit}
              onChange={e => setNewLimit(e.target.value)} />
          </div>
          <button className="btn-primary" style={{ padding:"10px 20px", whiteSpace:"nowrap" }} onClick={addAccount}
            disabled={!newEmail.trim() || !newEmail.includes("@")}>
            Add Account
          </button>
        </div>
      )}

      {accounts.length === 0 ? (
        <div className="card" style={{ textAlign:"center", padding:"48px 0", color:"var(--text3)" }}>
          <svg width="36" height="36" viewBox="0 0 36 36" fill="none" style={{ margin:"0 auto 12px", display:"block" }}><rect x="3" y="8" width="30" height="21" rx="3" stroke="currentColor" strokeWidth="1.6"/><path d="M3 13l15 10L33 13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
          <div style={{ fontSize:14, fontWeight:600, color:"var(--text2)", marginBottom:6 }}>No email accounts yet</div>
          <div style={{ fontSize:12, lineHeight:1.6 }}>Click "+ Add Account" to add your Gmail or any email address.</div>
        </div>
      ) : (
        <div className="email-table">
          <div className="et-head">
            {["Account","Daily Limit","Sent Today","Active","Remove"].map(h => (
              <div key={h} className="et-hcell">{h}</div>
            ))}
          </div>
          {accounts.map(a => {
            const sentColor = (a.sent||0) >= a.limit ? "var(--hot)" : (a.sent||0) >= a.limit*0.7 ? "var(--amber)" : "var(--success)";
            return (
              <div key={a.email} className="et-row">
                <div className="et-cell et-email">{a.email}</div>
                <div className="et-cell">
                  <input className="et-limit-input" type="number" defaultValue={a.limit} min="1" max="500"
                    onBlur={e => updateLimit(a.email, e.target.value)} />
                </div>
                <div className="et-cell" style={{ fontWeight:600, color:sentColor }}>{a.sent || 0}</div>
                <div className="et-cell">
                  <label className="toggle">
                    <input type="checkbox" checked={!!a.active} onChange={() => toggleAccount(a.email)} />
                    <span className="toggle-slider"/>
                  </label>
                </div>
                <div className="et-cell">
                  <button className="remove-btn" onClick={() => removeAccount(a.email)}>Remove</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="card" style={{ fontSize:12, color:"var(--text2)", lineHeight:1.7 }}>
        <div className="card-title">Tips</div>
        <strong>Warm up new accounts</strong> before sending at full capacity — start at 5–10/day for 2 weeks. Auto-rotate sending across active accounts to maximize deliverability.
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════
   APP ROOT
═══════════════════════════════════════════ */
export default function App() {
  const [screen, setScreen] = useState("scraper");
  const [isDark, setIsDark] = useState(false);
  // Passed from SavedSearches → ScraperScreen
  const [pendingJob, setPendingJob] = useState(null);

  useEffect(() => {
    document.body.classList.toggle("dark", isDark);
  }, [isDark]);

  function handleRunJob(jobData) {
    setPendingJob(jobData);
    setScreen("scraper");
  }

  return (
    <div id="app">
      <Sidebar screen={screen} setScreen={setScreen} isDark={isDark} setIsDark={setIsDark} />
      <div id="main">
        {screen === "scraper"  && <ScraperScreen externalJob={pendingJob} onJobComplete={() => setPendingJob(null)} />}
        {screen === "leads"    && <LeadsScreen />}
        {screen === "dashboard"&& <DashboardScreen onGoOutreach={() => setScreen("outreach")} onGoLeads={() => setScreen("leads")} />}
        {screen === "outreach" && <OutreachScreen />}
        {screen === "searches" && <SearchesScreen onRunJob={handleRunJob} />}
        {screen === "email"    && <EmailAccountsScreen />}
        {screen === "settings" && (
          <div className="screen active" style={{ alignItems:"center", justifyContent:"center", flexDirection:"column", gap:12, color:"var(--text3)" }}>
            <svg width="40" height="40" viewBox="0 0 40 40" fill="none"><circle cx="20" cy="20" r="6" stroke="#c0c0d0" strokeWidth="2"/><path d="M20 4v4M20 32v4M4 20h4M32 20h4M7.5 7.5l3 3M29.5 29.5l3 3M7.5 32.5l3-3M29.5 10.5l3-3" stroke="#c0c0d0" strokeWidth="2" strokeLinecap="round"/></svg>
            <div style={{ fontSize:15, fontWeight:600 }}>Settings</div>
            <div style={{ fontSize:12 }}>Coming soon</div>
          </div>
        )}
      </div>
    </div>
  );
}
