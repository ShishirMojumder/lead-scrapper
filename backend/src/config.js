import "dotenv/config";

export default {
  port: process.env.PORT || 3001,
  redisUrl: process.env.REDIS_URL || "redis://localhost:6379",
  serpApiKey: process.env.SERPAPI_KEY || "",
  requestTimeout: 8000,
  maxContactPages: 12,
  maxConcurrentFetches: 4,
  scrapeDelayMs: 1000,
  cacheExpirySeconds: 3600,
  maxReviewThreshold: 200,
  serpApiBase: "https://serpapi.com/search",
};
