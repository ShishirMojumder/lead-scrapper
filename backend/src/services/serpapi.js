import axios from "axios";
import config from "../config.js";
import { cacheGet, cacheSet } from "../db/redis.js";

const MAX_PAGES = 5;

async function fetchSerpApi(params) {
  const cacheKey = `serpapi:${JSON.stringify(params)}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return cached;

  const resp = await axios.get(config.serpApiBase, {
    params: { ...params, api_key: config.serpApiKey },
    timeout: 15000,
  });

  await cacheSet(cacheKey, resp.data);
  return resp.data;
}

export async function searchGoogleMaps(query, maxReviews, onProgress) {
  const results = [];
  let nextToken = null;

  for (let page = 0; page < MAX_PAGES; page++) {
    const params = { engine: "google_maps", q: query, type: "search" };
    if (nextToken) params.next_page_token = nextToken;

    let data;
    try {
      data = await fetchSerpApi(params);
    } catch (err) {
      onProgress?.({ type: "error", message: `Maps API error page ${page + 1}: ${err.message}` });
      break;
    }

    const places = data.local_results || [];
    if (!places.length) break;

    let matched = 0;
    for (const r of places) {
      const reviews = r.reviews ?? 9999;
      if (reviews <= maxReviews) {
        matched++;
        results.push(normalizeMapsResult(r));
      }
    }

    onProgress?.({
      type: "maps_page",
      page: page + 1,
      total: places.length,
      matched,
    });

    nextToken = data.serpapi_pagination?.next_page_token;
    if (!nextToken) break;
    await delay(800);
  }

  return results;
}

export async function searchGoogleOrganic(query, onProgress) {
  const results = [];

  for (let page = 0; page < 3; page++) {
    const params = {
      engine: "google",
      q: query,
      num: 10,
      start: page * 10,
    };

    let data;
    try {
      data = await fetchSerpApi(params);
    } catch (err) {
      onProgress?.({ type: "error", message: `Search API error page ${page + 1}: ${err.message}` });
      break;
    }

    const organic = data.organic_results || [];
    if (!organic.length) break;

    for (const r of organic) {
      results.push({
        source: "organic",
        title: r.title || "",
        website: r.link || "",
        snippet: r.snippet || "",
        gmb: null,
        address: "",
        phone: "",
        rating: null,
        reviews: null,
      });
    }

    onProgress?.({ type: "organic_page", page: page + 1, total: organic.length });
    await delay(600);
  }

  return results;
}

function normalizeMapsResult(r) {
  return {
    source: "maps",
    title: r.title || "",
    website: r.website || "",
    phone: r.phone || "",
    address: r.address || "",
    rating: r.rating || null,
    reviews: r.reviews ?? null,
    snippet: r.description || "",
    gmb: r.place_id
      ? `https://www.google.com/maps/place/?q=place_id:${r.place_id}`
      : null,
    placeId: r.place_id || null,
  };
}

function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
