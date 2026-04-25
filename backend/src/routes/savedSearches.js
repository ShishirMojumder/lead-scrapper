import { Router } from "express";
import { randomUUID } from "crypto";
import redis from "../db/redis.js";
import { enqueueScrapeJob } from "../queue/index.js";

const router = Router();
const KEY = (id) => `savedsearch:${id}`;

router.get("/", async (req, res) => {
  const keys = await redis.keys("savedsearch:*");
  if (!keys.length) return res.json([]);
  const values = await redis.mget(...keys);
  const searches = values.filter(Boolean).map((v) => JSON.parse(v));
  searches.sort((a, b) => b.createdAt - a.createdAt);
  res.json(searches);
});

router.post("/", async (req, res) => {
  const { name, query, maxReviews = 200, includeOrganic = false } = req.body;
  if (!name?.trim() || !query?.trim()) return res.status(400).json({ error: "name and query required" });

  const search = {
    id: randomUUID(),
    name: name.trim(),
    query: query.trim(),
    maxReviews,
    includeOrganic,
    createdAt: Date.now(),
    lastRunAt: null,
  };

  await redis.set(KEY(search.id), JSON.stringify(search));
  res.json(search);
});

router.post("/:id/run", async (req, res) => {
  const raw = await redis.get(KEY(req.params.id));
  if (!raw) return res.status(404).json({ error: "not found" });

  const search = JSON.parse(raw);
  const jobId = randomUUID();
  await enqueueScrapeJob({ query: search.query, maxReviews: search.maxReviews, includeOrganic: search.includeOrganic, jobId });

  search.lastRunAt = Date.now();
  await redis.set(KEY(search.id), JSON.stringify(search));

  res.json({ jobId });
});

router.delete("/:id", async (req, res) => {
  await redis.del(KEY(req.params.id));
  res.json({ ok: true });
});

export default router;
