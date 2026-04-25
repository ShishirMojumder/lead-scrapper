import { Router } from "express";
import { leadsGetAll } from "../db/redis.js";
import { extractCity } from "../services/nicheDetector.js";

const router = Router();

router.get("/", async (req, res) => {
  const leads = await leadsGetAll();
  const total = leads.length;
  if (!total) return res.json({ total: 0 });

  const now = Date.now();
  const noGmb = leads.filter((l) => l.gmbStatus !== "has_gmb").length;
  const confirmedNoGmb = leads.filter((l) => l.gmbStatus === "confirmed_no_gmb").length;
  const noWebsite = leads.filter((l) => !l.website).length;
  const withEmail = leads.filter((l) => l.emails?.length).length;
  const withPhone = leads.filter((l) => !!l.phone).length;
  const lowReviews = leads.filter((l) => l.reviews !== null && l.reviews < 50).length;
  const noSSL = leads.filter((l) => l.websiteSignals?.includes("no_ssl")).length;
  const noCTA = leads.filter((l) => l.websiteSignals?.includes("no_cta")).length;
  const newLeads = leads.filter((l) => l.firstFoundAt && now - l.firstFoundAt < 86400000).length;
  const staleLeads = leads.filter((l) => !l.lastCheckedAt || now - l.lastCheckedAt >= 604800000).length;

  const rated = leads.filter((l) => l.rating !== null);
  const avgRating = rated.length
    ? Math.round((rated.reduce((s, l) => s + l.rating, 0) / rated.length) * 10) / 10
    : null;

  const highPriority = leads.filter((l) => l.priority === "high").length;
  const medPriority = leads.filter((l) => l.priority === "medium").length;

  // Niche breakdown
  const byNiche = {};
  for (const lead of leads) {
    const key = lead.niche?.key || "other";
    const label = lead.niche?.label || "Local Business";
    if (!byNiche[key]) byNiche[key] = { key, label, count: 0, totalScore: 0, noGmb: 0, withEmail: 0 };
    byNiche[key].count++;
    byNiche[key].totalScore += lead.score || 0;
    if (lead.gmbStatus !== "has_gmb") byNiche[key].noGmb++;
    if (lead.emails?.length) byNiche[key].withEmail++;
  }
  const topNiches = Object.values(byNiche)
    .map((n) => ({ ...n, avgScore: Math.round(n.totalScore / n.count) }))
    .sort((a, b) => b.avgScore - a.avgScore)
    .slice(0, 8);

  // Location breakdown
  const byCity = {};
  for (const lead of leads) {
    const city = extractCity(lead.address) || "Unknown";
    if (!byCity[city]) byCity[city] = { city, count: 0, noGmb: 0 };
    byCity[city].count++;
    if (lead.gmbStatus !== "has_gmb") byCity[city].noGmb++;
  }
  const topCities = Object.values(byCity).sort((a, b) => b.count - a.count).slice(0, 8);

  res.json({
    total, noGmb, confirmedNoGmb, noWebsite, withEmail, withPhone,
    lowReviews, noSSL, noCTA, avgRating, highPriority, medPriority,
    newLeads, staleLeads,
    topNiches, topCities,
    pct: {
      noGmb: pct(noGmb, total),
      noWebsite: pct(noWebsite, total),
      withEmail: pct(withEmail, total),
      lowReviews: pct(lowReviews, total),
      highPriority: pct(highPriority, total),
    },
  });
});

function pct(n, total) {
  return total ? Math.round((n / total) * 100) : 0;
}

export default router;
