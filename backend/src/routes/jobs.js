import { Router } from "express";
import { randomUUID } from "crypto";
import { enqueueScrapeJob } from "../queue/index.js";
import redis from "../db/redis.js";
import { scrapeQueue } from "../queue/index.js";

const router = Router();
const PROGRESS_KEY = (id) => `job:progress:${id}`;
const LEADS_KEY = (id) => `job:leads:${id}`;

router.post("/", async (req, res) => {
  const { query, maxReviews = 200, includeOrganic = false } = req.body;
  if (!query?.trim()) return res.status(400).json({ error: "query required" });

  const jobId = randomUUID();
  await enqueueScrapeJob({ query, maxReviews, includeOrganic, jobId });

  res.json({ jobId });
});

router.get("/:jobId/status", async (req, res) => {
  const { jobId } = req.params;

  const jobs = await scrapeQueue.getJobs(["active", "waiting", "completed", "failed"]);
  const match = jobs.find((j) => j.data?.jobId === jobId);

  if (!match) return res.status(404).json({ error: "job not found" });

  const state = await match.getState();
  const progress = await redis.lrange(PROGRESS_KEY(jobId), 0, -1);
  const leads = await redis.lrange(LEADS_KEY(jobId), 0, -1);

  res.json({
    jobId,
    state,
    result: match.returnvalue,
    failedReason: match.failedReason,
    progress: progress.map((p) => JSON.parse(p)),
    leads: leads.map((l) => JSON.parse(l)),
  });
});

router.delete("/:jobId", async (req, res) => {
  const { jobId } = req.params;
  await redis.del(PROGRESS_KEY(jobId), LEADS_KEY(jobId));
  res.json({ ok: true });
});

export default router;
