const BASE = "/api";

export async function startJob(query, maxReviews, includeOrganic) {
  const res = await fetch(`${BASE}/jobs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, maxReviews, includeOrganic }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getJobStatus(jobId) {
  const res = await fetch(`${BASE}/jobs/${jobId}/status`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getLeads(filters = {}) {
  const params = new URLSearchParams(
    Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== "" && v !== undefined && v !== false))
  );
  const res = await fetch(`${BASE}/leads?${params}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function patchLead(id, patch) {
  const res = await fetch(`${BASE}/leads/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function deleteLeads() {
  await fetch(`${BASE}/leads`, { method: "DELETE" });
}

export async function getAnalytics() {
  const res = await fetch(`${BASE}/analytics`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export function exportCsvUrl() {
  return `${BASE}/export/csv`;
}
