import { Router } from "express";
import { leadsGetAll, leadsDeleteAll, leadGet, leadUpsert } from "../db/redis.js";
import { enrichWebsite, assessWebsiteQuality } from "../services/enrichmentService.js";
import { scoreLead } from "../services/scoringService.js";

const router = Router();

router.get("/", async (req, res) => {
  let leads = await leadsGetAll();

  if (req.query.priority) leads = leads.filter((l) => l.priority === req.query.priority);
  if (req.query.hasEmail === "true") leads = leads.filter((l) => l.emails?.length > 0);
  if (req.query.hasPhone === "true") leads = leads.filter((l) => !!l.phone);
  if (req.query.source) leads = leads.filter((l) => l.sources?.includes(req.query.source));
  if (req.query.tag) leads = leads.filter((l) => l.tags?.includes(req.query.tag));
  if (req.query.minScore) leads = leads.filter((l) => (l.score ?? 0) >= parseInt(req.query.minScore));
  if (req.query.maxReviews) leads = leads.filter((l) => l.reviews === null || l.reviews <= parseInt(req.query.maxReviews));
  if (req.query.noGmb === "true") leads = leads.filter((l) => l.gmbStatus !== "has_gmb");
  if (req.query.status) leads = leads.filter((l) => (l.status || "not_contacted") === req.query.status);
  if (req.query.niche) leads = leads.filter((l) => l.niche?.key === req.query.niche);
  if (req.query.freshness) {
    const now = Date.now();
    leads = leads.filter((l) => {
      const age = l.lastCheckedAt ? now - l.lastCheckedAt : Infinity;
      if (req.query.freshness === "new") return age < 86400000;
      if (req.query.freshness === "fresh") return age < 604800000;
      if (req.query.freshness === "stale") return age >= 604800000;
      return true;
    });
  }

  leads.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  res.json({ leads, total: leads.length });
});

// Update CRM status/notes + record timeline
router.patch("/:id", async (req, res) => {
  const lead = await leadGet(req.params.id);
  if (!lead) return res.status(404).json({ error: "not found" });

  const { status, notes } = req.body;
  if (!lead.timeline) lead.timeline = [];

  if (status !== undefined && status !== lead.status) {
    lead.timeline.push({ type: "status_changed", ts: Date.now(), detail: `${lead.status || "not_contacted"} → ${status}` });
    if (status === "contacted") lead.lastContactedAt = Date.now();
    lead.status = status;
  }
  if (notes !== undefined && notes !== lead.notes) {
    if (notes.trim()) lead.timeline.push({ type: "note_added", ts: Date.now(), detail: notes.trim() });
    lead.notes = notes;
  }

  await leadUpsert(lead);
  res.json(lead);
});

// Bulk status update
router.patch("/", async (req, res) => {
  const { ids, status } = req.body;
  if (!ids?.length || !status) return res.status(400).json({ error: "ids and status required" });

  const updated = [];
  for (const id of ids) {
    const lead = await leadGet(id);
    if (!lead) continue;
    if (!lead.timeline) lead.timeline = [];
    lead.timeline.push({ type: "status_changed", ts: Date.now(), detail: `Bulk update: ${lead.status || "not_contacted"} → ${status}` });
    if (status === "contacted") lead.lastContactedAt = Date.now();
    lead.status = status;
    await leadUpsert(lead);
    updated.push(id);
  }

  res.json({ updated: updated.length });
});

// Re-enrich a single lead
router.post("/:id/re-enrich", async (req, res) => {
  const lead = await leadGet(req.params.id);
  if (!lead) return res.status(404).json({ error: "not found" });
  if (!lead.website) return res.status(400).json({ error: "no website to enrich" });

  const enrichResult = await enrichWebsite(lead.website);
  const quality = assessWebsiteQuality(enrichResult);

  lead.emails = enrichResult.emails;
  lead.socials = enrichResult.socials;
  lead.hasSSL = enrichResult.hasSSL;
  lead.hasContactForm = enrichResult.hasContactForm;
  lead.hasCTA = enrichResult.hasCTA;
  lead.loadTimeMs = enrichResult.loadTimeMs;
  lead.websiteSignals = quality.signals;
  lead.websiteQualityScore = quality.qualityScore;
  lead.lastCheckedAt = Date.now();
  if (!lead.timeline) lead.timeline = [];
  lead.timeline.push({ type: "enriched", ts: Date.now(), detail: `Re-enriched, ${lead.emails.length} email(s) found` });

  const scoring = scoreLead(lead, { areaAvgReviews: lead.areaAvgReviews, areaAvgRating: lead.areaAvgRating });
  lead.score = scoring.score;
  lead.priority = scoring.priority;
  lead.tags = scoring.tags;
  lead.reason = scoring.reason;

  await leadUpsert(lead);
  res.json(lead);
});

router.delete("/", async (req, res) => {
  await leadsDeleteAll();
  res.json({ ok: true });
});

export default router;
