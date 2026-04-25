import { useState } from "react";
import { patchLead } from "../api/client.js";
import { generateColdEmail } from "../utils/emailGenerator.js";

const STATUS_OPTIONS = [
  { value: "not_contacted", label: "Not Contacted" },
  { value: "contacted", label: "Contacted" },
  { value: "closed", label: "Closed / Won" },
  { value: "lost", label: "Lost" },
];

const TIMELINE_ICONS = { found: "🔍", enriched: "🔄", status_changed: "📋", note_added: "📝" };

export default function LeadModal({ lead, onClose, onUpdate }) {
  const [status, setStatus] = useState(lead.status || "not_contacted");
  const [notes, setNotes] = useState(lead.notes || "");
  const [saving, setSaving] = useState(false);
  const [reenriching, setReenriching] = useState(false);
  const [tab, setTab] = useState("details");
  const [senderName, setSenderName] = useState(localStorage.getItem("senderName") || "");
  const [copied, setCopied] = useState("");

  const { subject, body } = generateColdEmail(lead, senderName || "[Your Name]");
  const whatsappUrl = lead.phone ? `https://wa.me/${lead.phone.replace(/\D/g, "")}` : null;

  function saveSenderName(val) {
    setSenderName(val);
    localStorage.setItem("senderName", val);
  }

  async function save() {
    setSaving(true);
    try {
      const updated = await patchLead(lead.id, { status, notes });
      onUpdate(updated);
      onClose();
    } catch (err) { alert(err.message); }
    finally { setSaving(false); }
  }

  async function reEnrich() {
    setReenriching(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}/re-enrich`, { method: "POST" });
      const updated = await res.json();
      onUpdate(updated);
    } catch {}
    finally { setReenriching(false); }
  }

  async function copy(text, key) {
    await navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(""), 1500);
  }

  const freshness = getFreshness(lead.lastCheckedAt);

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", marginBottom: 12 }}>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>{lead.title}</h2>
            {lead.address && <div style={{ fontSize: 12, color: "#888", marginTop: 2 }}>{lead.address}</div>}
            <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
              <span style={{ fontSize: 10, background: freshness.bg, color: freshness.color, padding: "2px 8px", borderRadius: 20, fontWeight: 600 }}>
                {freshness.label}
              </span>
              {lead.niche && (
                <span style={{ fontSize: 10, background: "#f0f0f0", color: "#555", padding: "2px 8px", borderRadius: 20 }}>
                  {lead.niche.label}
                </span>
              )}
            </div>
          </div>
          <button className="btn-ghost" onClick={onClose} style={{ fontSize: 20, lineHeight: 1, padding: "2px 8px" }}>×</button>
        </div>

        {/* Tabs */}
        <div style={{ display: "flex", gap: 0, borderBottom: "2px solid #f0f0f0", marginBottom: 16 }}>
          {[["details", "Details"], ["email", "✉️ Cold Email"], ["timeline", "📅 Timeline"], ["crm", "CRM"]].map(([key, label]) => (
            <button key={key} onClick={() => setTab(key)}
              style={{ background: "none", border: "none", borderBottom: tab === key ? "2px solid #0070f3" : "2px solid transparent", borderRadius: 0, padding: "7px 12px", fontWeight: tab === key ? 700 : 400, color: tab === key ? "#0070f3" : "#888", cursor: "pointer", fontSize: 12, marginBottom: -2 }}>
              {label}
            </button>
          ))}
        </div>

        {/* DETAILS TAB */}
        {tab === "details" && (
          <>
            {lead.reason && (
              <div style={{ background: "#f8f8f8", borderRadius: 8, padding: "10px 12px", marginBottom: 12, fontSize: 12, color: "#444", lineHeight: 1.65 }}>
                💡 {lead.reason}
              </div>
            )}

            {lead.areaAvgReviews && (
              <div style={{ background: "#fff3e0", borderRadius: 8, padding: "8px 12px", marginBottom: 12, fontSize: 12, color: "#e65100" }}>
                📊 Area avg: <strong>{lead.areaAvgReviews} reviews</strong> · <strong>{lead.areaAvgRating} ⭐ rating</strong>
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
              <Detail label="GMB Status" value={gmbLabel(lead.gmbStatus)} />
              <Detail label="Score" value={`${lead.score} (${lead.priority})`} />
              <Detail label="Reviews" value={`${lead.reviews ?? "—"}${lead.areaAvgReviews ? ` / avg ${lead.areaAvgReviews}` : ""}`} />
              <Detail label="Rating" value={`${lead.rating ? `${lead.rating} ⭐` : "—"}${lead.areaAvgRating ? ` / avg ${lead.areaAvgRating}` : ""}`} />
              <Detail label="SSL" value={lead.hasSSL ? "✅ Yes" : "❌ No"} />
              <Detail label="Contact Form" value={lead.hasContactForm ? "✅ Yes" : "❌ No"} />
              <Detail label="Load Time" value={lead.loadTimeMs ? `${(lead.loadTimeMs / 1000).toFixed(1)}s` : "—"} />
              <Detail label="Has CTA" value={lead.hasCTA ? "✅ Yes" : "❌ No"} />
            </div>

            {lead.emails?.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: "#aaa", marginBottom: 6 }}>EMAILS</div>
                {lead.emails.map((e) => (
                  <div key={e} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                    <a href={`mailto:${e}`} style={{ fontSize: 13 }}>{e}</a>
                    <CopyBtn text={e} />
                  </div>
                ))}
              </div>
            )}

            {lead.socials && Object.keys(lead.socials).length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: "#aaa", marginBottom: 6 }}>SOCIAL</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {Object.entries(lead.socials).map(([p, url]) => (
                    <a key={p} href={url} target="_blank" rel="noopener noreferrer"
                      style={{ fontSize: 12, background: "#f0f0f0", padding: "3px 10px", borderRadius: 20 }}>{p} ↗</a>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginBottom: 12 }}>
              {lead.website && <a href={lead.website} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, background: "#e3f2fd", color: "#1565c0", padding: "5px 11px", borderRadius: 6 }}>Website ↗</a>}
              {lead.gmb && <a href={lead.gmb} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, background: "#e8f5e9", color: "#2e7d32", padding: "5px 11px", borderRadius: 6 }}>Maps ↗</a>}
              {lead.phone && <a href={`tel:${lead.phone}`} style={{ fontSize: 12, background: "#f3e5f5", color: "#6a1b9a", padding: "5px 11px", borderRadius: 6 }}>{lead.phone}</a>}
              {whatsappUrl && (
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer"
                  style={{ fontSize: 12, background: "#e8f5e9", color: "#1b5e20", padding: "5px 11px", borderRadius: 6, fontWeight: 600 }}>
                  💬 WhatsApp
                </a>
              )}
            </div>

            {lead.website && (
              <button onClick={reEnrich} disabled={reenriching} className="btn-gray" style={{ fontSize: 12, width: "100%" }}>
                {reenriching ? "🔄 Re-enriching..." : "🔄 Re-enrich Website"}
              </button>
            )}
          </>
        )}

        {/* EMAIL TAB */}
        {tab === "email" && (
          <div>
            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 11, fontWeight: 700, color: "#aaa", display: "block", marginBottom: 5 }}>YOUR NAME</label>
              <input type="text" value={senderName} onChange={(e) => saveSenderName(e.target.value)} placeholder="e.g. Alex from Growth Media" style={{ width: "100%" }} />
            </div>

            <div style={{ marginBottom: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }}>
                <label style={{ fontSize: 11, fontWeight: 700, color: "#aaa" }}>SUBJECT</label>
                <button className="btn-ghost" style={{ fontSize: 11 }} onClick={() => copy(subject, "subject")}>
                  {copied === "subject" ? "✅" : "Copy"}
                </button>
              </div>
              <div style={{ background: "#f8f8f8", borderRadius: 7, padding: "9px 12px", fontSize: 13, fontWeight: 600 }}>{subject}</div>
            </div>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }}>
                <label style={{ fontSize: 11, fontWeight: 700, color: "#aaa" }}>EMAIL BODY</label>
                <div style={{ display: "flex", gap: 6 }}>
                  <button className="btn-ghost" style={{ fontSize: 11 }} onClick={() => copy(body, "body")}>{copied === "body" ? "✅" : "Copy Body"}</button>
                  <button className="btn-ghost" style={{ fontSize: 11 }} onClick={() => copy(`Subject: ${subject}\n\n${body}`, "all")}>{copied === "all" ? "✅" : "Copy All"}</button>
                </div>
              </div>
              <textarea readOnly value={body} style={{ width: "100%", minHeight: 240, fontSize: 13, lineHeight: 1.7, background: "#f8f8f8", border: "1px solid #e5e5e5" }} />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 7, marginTop: 12 }}>
              {lead.emails?.length > 0 && (
                <a href={`mailto:${lead.emails[0]}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}
                  style={{ display: "block", textAlign: "center", background: "#0070f3", color: "#fff", borderRadius: 8, padding: "10px", fontSize: 14, fontWeight: 600 }}>
                  Open in Mail App →
                </a>
              )}
              {whatsappUrl && (
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer"
                  style={{ display: "block", textAlign: "center", background: "#25d366", color: "#fff", borderRadius: 8, padding: "10px", fontSize: 14, fontWeight: 600 }}>
                  💬 Send on WhatsApp
                </a>
              )}
            </div>
          </div>
        )}

        {/* TIMELINE TAB */}
        {tab === "timeline" && (
          <div>
            {(!lead.timeline || lead.timeline.length === 0) ? (
              <p style={{ color: "#bbb", fontSize: 13 }}>No timeline events yet.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
                {[...lead.timeline].reverse().map((event, i) => (
                  <div key={i} style={{ display: "flex", gap: 12, paddingBottom: 14, position: "relative" }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", minWidth: 24 }}>
                      <div style={{ width: 24, height: 24, borderRadius: "50%", background: "#f0f0f0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, flexShrink: 0 }}>
                        {TIMELINE_ICONS[event.type] || "•"}
                      </div>
                      {i < lead.timeline.length - 1 && (
                        <div style={{ width: 2, flex: 1, background: "#f0f0f0", marginTop: 4 }} />
                      )}
                    </div>
                    <div style={{ paddingTop: 3 }}>
                      <div style={{ fontSize: 13, color: "#333", lineHeight: 1.4 }}>{event.detail}</div>
                      <div style={{ fontSize: 11, color: "#aaa", marginTop: 2 }}>{formatTime(event.ts)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* CRM TAB */}
        {tab === "crm" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: "#aaa", display: "block", marginBottom: 6 }}>STATUS</label>
              <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: "100%" }}>
                {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: "#aaa", display: "block", marginBottom: 6 }}>NOTES</label>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Add notes..." style={{ width: "100%", minHeight: 100 }} />
            </div>
            {lead.lastContactedAt && (
              <div style={{ fontSize: 12, color: "#888" }}>Last contacted: {formatTime(lead.lastContactedAt)}</div>
            )}
            <button className="btn-blue" onClick={save} disabled={saving}>{saving ? "Saving..." : "Save"}</button>
          </div>
        )}
      </div>
    </div>
  );
}

function Detail({ label, value }) {
  return (
    <div style={{ background: "#f8f8f8", borderRadius: 7, padding: "7px 10px" }}>
      <div style={{ fontSize: 10, color: "#aaa", fontWeight: 700, marginBottom: 2 }}>{label}</div>
      <div style={{ fontSize: 12 }}>{value}</div>
    </div>
  );
}

function CopyBtn({ text }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <button onClick={copy} className="btn-ghost" style={{ fontSize: 11, padding: "2px 8px" }}>
      {copied ? "✅" : "Copy"}
    </button>
  );
}

function gmbLabel(status) {
  return { has_gmb: "Has GMB ✓", confirmed_no_gmb: "❌ Confirmed No GMB", possible_no_gmb: "⚠️ Possible No GMB" }[status] || status;
}

function formatTime(ts) {
  if (!ts) return "—";
  return new Date(ts).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function getFreshness(lastCheckedAt) {
  if (!lastCheckedAt) return { label: "Unknown", bg: "#f5f5f5", color: "#aaa" };
  const age = Date.now() - lastCheckedAt;
  if (age < 86400000) return { label: "New (today)", bg: "#e3f2fd", color: "#1565c0" };
  if (age < 604800000) return { label: "Fresh (<7d)", bg: "#e8f5e9", color: "#2e7d32" };
  return { label: "Stale (7d+)", bg: "#fff3e0", color: "#e65100" };
}
