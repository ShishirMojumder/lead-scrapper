import { useState } from "react";
import { generateBulkEmailSummary } from "../utils/emailGenerator.js";

const STATUS_OPTIONS = [
  { value: "not_contacted", label: "Not Contacted" },
  { value: "contacted", label: "Contacted" },
  { value: "closed", label: "Closed / Won" },
  { value: "lost", label: "Lost" },
];

export default function BulkActions({ selectedLeads, onBulkStatus, onClear }) {
  const [status, setStatus] = useState("contacted");
  const [applying, setApplying] = useState(false);
  const [copied, setCopied] = useState("");
  const [showEmails, setShowEmails] = useState(false);
  const senderName = localStorage.getItem("senderName") || "[Your Name]";

  const count = selectedLeads.length;
  const emails = selectedLeads.flatMap((l) => l.emails || []).filter(Boolean);

  async function applyStatus() {
    setApplying(true);
    await onBulkStatus(selectedLeads.map((l) => l.id), status);
    setApplying(false);
  }

  async function copyEmails() {
    await navigator.clipboard.writeText(emails.join(", "));
    setCopied("emails");
    setTimeout(() => setCopied(""), 1500);
  }

  async function copyAllEmails() {
    const bulk = generateBulkEmailSummary(selectedLeads, senderName);
    await navigator.clipboard.writeText(bulk);
    setCopied("bulk");
    setTimeout(() => setCopied(""), 1500);
  }

  return (
    <div style={{ background: "#0070f3", borderRadius: 10, padding: "12px 16px", marginBottom: 14, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <span style={{ color: "#fff", fontWeight: 700, fontSize: 13, whiteSpace: "nowrap" }}>
        {count} lead{count !== 1 ? "s" : ""} selected
      </span>

      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ fontSize: 12, padding: "5px 8px" }}>
          {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <button onClick={applyStatus} disabled={applying} style={{ background: "#fff", color: "#0070f3", fontSize: 12, fontWeight: 700, padding: "5px 12px", borderRadius: 6, border: "none", cursor: "pointer" }}>
          {applying ? "Applying..." : "Apply Status"}
        </button>
      </div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {emails.length > 0 && (
          <button onClick={copyEmails} style={{ background: "rgba(255,255,255,0.2)", color: "#fff", fontSize: 12, padding: "5px 12px", borderRadius: 6, border: "none", cursor: "pointer", fontWeight: 600 }}>
            {copied === "emails" ? "✅ Copied!" : `Copy ${emails.length} Email${emails.length !== 1 ? "s" : ""}`}
          </button>
        )}
        <button onClick={copyAllEmails} style={{ background: "rgba(255,255,255,0.2)", color: "#fff", fontSize: 12, padding: "5px 12px", borderRadius: 6, border: "none", cursor: "pointer", fontWeight: 600 }}>
          {copied === "bulk" ? "✅ Copied!" : "Copy All Cold Emails"}
        </button>
        <button onClick={() => setShowEmails((v) => !v)} style={{ background: "rgba(255,255,255,0.2)", color: "#fff", fontSize: 12, padding: "5px 12px", borderRadius: 6, border: "none", cursor: "pointer" }}>
          {showEmails ? "Hide Preview" : "Preview Emails"}
        </button>
      </div>

      <button onClick={onClear} style={{ marginLeft: "auto", background: "rgba(255,255,255,0.15)", color: "#fff", fontSize: 12, padding: "5px 10px", borderRadius: 6, border: "none", cursor: "pointer" }}>
        ✕ Clear
      </button>

      {showEmails && (
        <div style={{ width: "100%", marginTop: 8 }}>
          <textarea
            readOnly
            value={generateBulkEmailSummary(selectedLeads, senderName)}
            style={{ width: "100%", minHeight: 200, fontSize: 11, fontFamily: "Menlo, monospace", background: "#0d1117", color: "#58c8ff", border: "none", borderRadius: 8, padding: 12, lineHeight: 1.6 }}
          />
        </div>
      )}
    </div>
  );
}
