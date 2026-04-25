import { Worker } from "bullmq";
import { randomUUID } from "crypto";
import redis from "../db/redis.js";
import { searchGoogleMaps } from "../services/mapsService.js";
import { searchGoogleOrganic } from "../services/searchService.js";
import { matchAndClassify } from "../services/matcherService.js";
import { enrichWebsite, assessWebsiteQuality } from "../services/enrichmentService.js";
import { scoreLead } from "../services/scoringService.js";
import { deduplicateLeads } from "../services/deduplicator.js";
import { detectNiche } from "../services/nicheDetector.js";
import { leadUpsert } from "../db/redis.js";
import config from "../config.js";

const PROGRESS_KEY = (id) => `job:progress:${id}`;
const LEADS_KEY = (id) => `job:leads:${id}`;

async function log(jobId, message) {
  await redis.rpush(PROGRESS_KEY(jobId), JSON.stringify({ type: "log", message, ts: Date.now() }));
  await redis.expire(PROGRESS_KEY(jobId), 86400);
  console.log(`[${jobId.slice(0, 8)}]`, message);
}

async function saveLead(jobId, lead) {
  await redis.rpush(LEADS_KEY(jobId), JSON.stringify(lead));
  await redis.expire(LEADS_KEY(jobId), 86400);
  await leadUpsert(lead);
}

function calcAreaContext(mapsLeads) {
  const withReviews = mapsLeads.filter((l) => l.reviews !== null && l.reviews !== undefined);
  const withRating = mapsLeads.filter((l) => l.rating !== null && l.rating !== undefined);
  return {
    areaAvgReviews: withReviews.length
      ? withReviews.reduce((s, l) => s + l.reviews, 0) / withReviews.length
      : null,
    areaAvgRating: withRating.length
      ? withRating.reduce((s, l) => s + l.rating, 0) / withRating.length
      : null,
  };
}

const worker = new Worker(
  "scrape",
  async (job) => {
    const { query, maxReviews, includeOrganic, jobId } = job.data;
    const now = Date.now();

    await log(jobId, `Starting: "${query}" | max reviews: ${maxReviews}`);

    // 1. Google Maps (fetch all pages, not just filtered, to get real area averages)
    await log(jobId, "Searching Google Maps...");
    const allMapsLeads = await searchGoogleMaps(query, 999999, async (evt) => {
      if (evt.type === "error") await log(jobId, `⚠️ ${evt.message}`);
    });

    const mapsLeads = allMapsLeads.filter((l) => (l.reviews ?? 9999) <= maxReviews);
    const areaContext = calcAreaContext(allMapsLeads);

    await log(jobId, `Maps: ${allMapsLeads.length} total (${mapsLeads.length} matched filter) | area avg reviews: ${areaContext.areaAvgReviews ? Math.round(areaContext.areaAvgReviews) : "n/a"} | avg rating: ${areaContext.areaAvgRating ? areaContext.areaAvgRating.toFixed(1) : "n/a"}`);

    // 2. Google Organic
    let organicLeads = [];
    if (includeOrganic) {
      await log(jobId, "Searching Google organic...");
      organicLeads = await searchGoogleOrganic(query, async (evt) => {
        if (evt.type === "organic_page") await log(jobId, `Organic page ${evt.page}: ${evt.total} results`);
        if (evt.type === "error") await log(jobId, `⚠️ ${evt.message}`);
      });
    }

    // 3. Match + classify GMB using ALL maps leads (not review-filtered)
    // so businesses with GMB but reviews > maxReviews aren't falsely marked "no GMB"
    await log(jobId, `Classifying GMB status...`);
    const allClassified = matchAndClassify(allMapsLeads, organicLeads);
    // Keep: has_gmb only if reviews <= maxReviews; always keep no-gmb leads
    const mapsIdSet = new Set(mapsLeads.map(l => l.placeId).filter(Boolean));
    const classifiedLeads = allClassified.filter(l => {
      if (l.gmbStatus !== "has_gmb") return true;          // no-gmb leads always kept
      if (!l.placeId) return (l.reviews ?? 9999) <= maxReviews;
      return mapsIdSet.has(l.placeId);                     // only maps leads that passed filter
    });

    // 4. Deduplicate
    const leads = deduplicateLeads(
      classifiedLeads.map((l) => ({
        ...l,
        id: randomUUID(),
        status: "not_contacted",
        notes: "",
        jobId,
        timeline: [{ type: "found", ts: now, detail: `Found via ${l.source} search` }],
        firstFoundAt: now,
        lastCheckedAt: null,
        niche: detectNiche(l.title, l.snippet),
        areaAvgReviews: areaContext.areaAvgReviews,
        areaAvgRating: areaContext.areaAvgRating,
      }))
    );

    const noGmb = leads.filter((l) => l.gmbStatus !== "has_gmb").length;
    await log(jobId, `${leads.length} unique leads (${noGmb} without GMB). Enriching...`);

    // 5. Enrich + score
    for (let i = 0; i < leads.length; i++) {
      const lead = leads[i];
      await log(jobId, `[${i + 1}/${leads.length}] ${lead.title} [${lead.gmbStatus}]`);

      if (lead.website) {
        const enrichResult = await enrichWebsite(lead.website, async (evt) => {
          if (evt.type === "scanning") {
            await redis.rpush(PROGRESS_KEY(jobId), JSON.stringify({ type: "scanning", url: evt.url, ts: Date.now() }));
          }
        });

        const quality = assessWebsiteQuality(enrichResult);
        lead.emails = enrichResult.emails;
        lead.socials = enrichResult.socials;
        lead.hasSSL = enrichResult.hasSSL;
        lead.hasContactForm = enrichResult.hasContactForm;
        lead.hasCTA = enrichResult.hasCTA;
        lead.loadTimeMs = enrichResult.loadTimeMs;
        lead.usedPlaywright = enrichResult.usedPlaywright;
        lead.websiteSignals = quality.signals;
        lead.websiteQualityScore = quality.qualityScore;

        if (enrichResult.emails.length) {
          await log(jobId, `   📧 ${enrichResult.emails.join(", ")}`);
        } else {
          await log(jobId, `   — no email found${enrichResult.usedPlaywright ? " (used Playwright)" : ""}`);
        }
      } else {
        lead.emails = [];
        lead.socials = {};
        lead.hasSSL = false;
        lead.hasContactForm = false;
        lead.hasCTA = false;
        lead.loadTimeMs = null;
        lead.usedPlaywright = false;
        lead.websiteSignals = ["no_website"];
        lead.websiteQualityScore = 0;
      }

      lead.lastCheckedAt = Date.now();
      lead.timeline.push({ type: "enriched", ts: Date.now(), detail: `Website scanned, ${lead.emails.length} email(s) found` });

      const scoring = scoreLead(lead, { areaAvgReviews: areaContext.areaAvgReviews, areaAvgRating: areaContext.areaAvgRating });
      lead.score = scoring.score;
      lead.priority = scoring.priority;
      lead.tags = scoring.tags;
      lead.reason = scoring.reason;

      await saveLead(jobId, lead);

      if (i < leads.length - 1) {
        await new Promise((r) => setTimeout(r, config.scrapeDelayMs));
      }
    }

    const withEmail = leads.filter((l) => l.emails?.length).length;
    const withPhone = leads.filter((l) => l.phone).length;
    const confirmed = leads.filter((l) => l.gmbStatus === "confirmed_no_gmb").length;
    const possible = leads.filter((l) => l.gmbStatus === "possible_no_gmb").length;

    await log(jobId, `✅ Done! ${leads.length} leads | ${withEmail} with email | ${withPhone} with phone`);
    await log(jobId, `🎯 No GMB: ${confirmed} confirmed, ${possible} possible`);

    return { total: leads.length, withEmail, withPhone, confirmed, possible };
  },
  { connection: redis, concurrency: 1 }
);

worker.on("completed", (job) => console.log(`[Worker] Job ${job.id} done`));
worker.on("failed", (job, err) => console.error(`[Worker] Job ${job?.id} failed:`, err.message));

console.log("[Worker] Listening for scrape jobs...");
