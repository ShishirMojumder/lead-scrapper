import axios from "axios";
import config from "../config.js";
import { cacheGet, cacheSet } from "../db/redis.js";

const MAX_PAGES = 3;

export async function searchGoogleOrganic(query, onProgress) {
  const results = [];

  for (let page = 0; page < MAX_PAGES; page++) {
    const params = { engine: "google", q: query, num: 10, start: page * 10 };

    let data;
    try {
      data = await fetchSerpApi(params);
    } catch (err) {
      onProgress?.({ type: "error", message: `Organic page ${page + 1} failed: ${err.message}` });
      break;
    }

    const organic = data.organic_results || [];
    if (!organic.length) break;

    for (const r of organic) {
      if (!r.link) continue;
      results.push({
        source: "organic",
        title: r.title || "",
        website: r.link || "",
        phone: "",
        address: "",
        rating: null,
        reviews: null,
        snippet: r.snippet || "",
        gmb: null,
        placeId: null,
      });
    }

    onProgress?.({ type: "organic_page", page: page + 1, total: organic.length });
    await delay(600);
  }

  return results;
}

async function fetchSerpApi(params) {
  const cacheKey = `serpapi:${JSON.stringify({ ...params, api_key: undefined })}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return cached;

  const resp = await axios.get(config.serpApiBase, {
    params: { ...params, api_key: config.serpApiKey },
    timeout: 15000,
  });

  await cacheSet(cacheKey, resp.data);
  return resp.data;
}

function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
