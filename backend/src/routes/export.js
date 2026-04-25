import { Router } from "express";
import { format } from "fast-csv";
import { leadsGetAll } from "../db/redis.js";

const router = Router();

router.get("/csv", async (req, res) => {
  const leads = await leadsGetAll();
  if (!leads.length) return res.status(204).end();

  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", 'attachment; filename="gmb_leads.csv"');

  const csvStream = format({ headers: true });
  csvStream.pipe(res);

  for (const l of leads) {
    csvStream.write({
      title: l.title,
      score: l.score,
      priority: l.priority,
      reason: l.reason,
      gmb_status: l.gmbStatus,
      status: l.status || "not_contacted",
      notes: l.notes || "",
      tags: (l.tags || []).join("|"),
      emails: (l.emails || []).join("|"),
      phone: l.phone,
      rating: l.rating,
      reviews: l.reviews,
      address: l.address,
      website: l.website,
      gmb_link: l.gmb,
      has_ssl: l.hasSSL,
      has_contact_form: l.hasContactForm,
      has_cta: l.hasCTA,
      load_time_ms: l.loadTimeMs,
      website_quality_score: l.websiteQualityScore,
      linkedin: l.socials?.linkedin || "",
      twitter: l.socials?.twitter || "",
      facebook: l.socials?.facebook || "",
      instagram: l.socials?.instagram || "",
      sources: (l.sources || []).join("|"),
      snippet: l.snippet,
    });
  }

  csvStream.end();
});

export default router;
