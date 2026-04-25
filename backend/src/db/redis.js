import Redis from "ioredis";
import config from "../config.js";

const redis = new Redis(config.redisUrl, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
});

redis.on("error", (err) => console.error("[Redis]", err.message));

export default redis;

export async function cacheGet(key) {
  const val = await redis.get(key);
  return val ? JSON.parse(val) : null;
}

export async function cacheSet(key, value, ttlSeconds = config.cacheExpirySeconds) {
  await redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
}

export async function leadsGetAll() {
  const keys = await redis.keys("lead:*");
  if (!keys.length) return [];
  const values = await redis.mget(...keys);
  return values.filter(Boolean).map((v) => JSON.parse(v));
}

export async function leadGet(id) {
  const val = await redis.get(`lead:${id}`);
  return val ? JSON.parse(val) : null;
}

export async function leadUpsert(lead) {
  await redis.set(`lead:${lead.id}`, JSON.stringify(lead));
}

export async function leadsDeleteAll() {
  const keys = await redis.keys("lead:*");
  if (keys.length) await redis.del(...keys);
}
