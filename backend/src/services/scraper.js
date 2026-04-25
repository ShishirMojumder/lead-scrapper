import axios from "axios";
import * as cheerio from "cheerio";
import pLimit from "p-limit";
import { URL } from "url";
import config from "../config.js";

const EMAIL_RE = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g;
const SOCIAL_PATTERNS = {
  linkedin: /linkedin\.com\/(company|in)\/[^"'\s/]+/i,
  twitter: /(?:twitter|x)\.com\/[^"'\s/]+/i,
  facebook: /facebook\.com\/[^"'\s/]+/i,
  instagram: /instagram\.com\/[^"'\s/]+/i,
};
const CONTACT_HINTS = [
  "contact", "about", "team", "reach", "get-in-touch", "support",
  "info", "connect", "email", "help", "service", "customer", "location",
  "careers", "enquiry", "inquiry", "directory",
];
const BAD_EXTENSIONS = /\.(jpg|jpeg|png|gif|svg|pdf|doc|docx|zip|js|css|xml|rss|json)$/i;
const BAD_EMAIL_FRAGMENTS = [
  "@sentry", "@example", "@domain", "noreply", "no-reply",
  "wordpress", "woocommerce", "@facebook", "@twitter", "@linkedin",
  ".png", ".jpg", ".svg", ".gif",
];

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
};

export async function scrapeWebsite(websiteUrl, onProgress) {
  if (!websiteUrl) return { emails: [], socials: {}, hasSSL: false, pageCount: 0 };

  let baseUrl;
  try {
    baseUrl = new URL(websiteUrl);
  } catch {
    return { emails: [], socials: {}, hasSSL: false, pageCount: 0 };
  }

  const hasSSL = baseUrl.protocol === "https:";
  const baseHost = baseUrl.hostname.toLowerCase();
  const visited = new Set();
  const toVisit = [websiteUrl];
  const emails = new Set();
  const socials = {};
  const limit = pLimit(config.maxConcurrentFetches);

  while (toVisit.length && visited.size < config.maxContactPages) {
    const batch = [];
    while (toVisit.length && batch.length < config.maxConcurrentFetches && visited.size + batch.length < config.maxContactPages) {
      const next = toVisit.shift();
      if (!next || visited.has(next)) continue;
      batch.push(next);
    }
    if (!batch.length) break;

    const tasks = batch.map((url) =>
      limit(async () => {
        visited.add(url);
        onProgress?.({ type: "scanning", url });
        try {
          const resp = await axios.get(url, {
            headers: HEADERS,
            timeout: config.requestTimeout,
            maxRedirects: 5,
          });
          const ct = resp.headers["content-type"] || "";
          if (!ct.includes("html")) return { url, html: null };
          return { url, html: resp.data };
        } catch {
          return { url, html: null };
        }
      })
    );

    const pages = await Promise.all(tasks);

    for (const { url, html } of pages) {
      if (!html) continue;
      const $ = cheerio.load(html);

      // Extract emails from mailto links
      $("a[href]").each((_, el) => {
        const href = $(el).attr("href") || "";
        if (href.toLowerCase().startsWith("mailto:")) {
          const email = href.slice(7).split("?")[0].trim().toLowerCase();
          if (isValidEmail(email)) emails.add(email);
        }
      });

      // Extract emails from raw text
      const rawEmails = html.match(EMAIL_RE) || [];
      for (const e of rawEmails) {
        if (isValidEmail(e.toLowerCase())) emails.add(e.toLowerCase());
      }

      // Extract social links
      for (const [platform, pattern] of Object.entries(SOCIAL_PATTERNS)) {
        if (!socials[platform]) {
          const match = html.match(pattern);
          if (match) socials[platform] = `https://${match[0]}`;
        }
      }

      // Collect contact-page links
      $("a[href]").each((_, el) => {
        const href = ($(el).attr("href") || "").trim();
        if (!href || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) return;
        if (BAD_EXTENSIONS.test(href)) return;

        let resolved;
        try {
          resolved = new URL(href, url).href;
        } catch {
          return;
        }

        const parsed = new URL(resolved);
        if (parsed.hostname.toLowerCase() !== baseHost) return;

        const normalized = resolved.split("#")[0];
        if (visited.has(normalized) || toVisit.includes(normalized)) return;

        const linkText = $(el).text().toLowerCase();
        const path = parsed.pathname.toLowerCase();
        const isContact =
          CONTACT_HINTS.some((h) => href.toLowerCase().includes(h)) ||
          CONTACT_HINTS.some((h) => path.includes(h)) ||
          CONTACT_HINTS.some((h) => linkText.includes(h));

        if (isContact || visited.size + toVisit.length < config.maxContactPages) {
          toVisit.push(normalized);
        }
      });
    }
  }

  return {
    emails: [...emails],
    socials,
    hasSSL,
    pageCount: visited.size,
  };
}

export function detectWebsiteQuality(scrapeResult) {
  const signals = [];
  let qualityScore = 100;

  if (!scrapeResult.hasSSL) {
    signals.push("no_ssl");
    qualityScore -= 30;
  }
  if (scrapeResult.pageCount <= 1) {
    signals.push("single_page");
    qualityScore -= 20;
  }
  if (!scrapeResult.emails.length) {
    signals.push("no_contact_email");
    qualityScore -= 15;
  }
  if (!Object.keys(scrapeResult.socials).length) {
    signals.push("no_social");
    qualityScore -= 10;
  }

  return { qualityScore: Math.max(0, qualityScore), signals };
}

function isValidEmail(email) {
  if (!EMAIL_RE.test(email)) return false;
  EMAIL_RE.lastIndex = 0;
  return !BAD_EMAIL_FRAGMENTS.some((f) => email.includes(f));
}
