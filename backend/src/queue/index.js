import { Queue } from "bullmq";
import redis from "../db/redis.js";

export const scrapeQueue = new Queue("scrape", { connection: redis });

export async function enqueueScrapeJob(payload) {
  const job = await scrapeQueue.add("scrape", payload, {
    attempts: 2,
    backoff: { type: "exponential", delay: 3000 },
    removeOnComplete: { count: 50 },
    removeOnFail: { count: 20 },
  });
  return job.id;
}
