import axios from "axios";
import * as cheerio from "cheerio";
import pLimit from "p-limit";
import { URL } from "url";
import config from "../config.js";

const EMAIL_RE = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g;
const SOCIAL_PATTERNS = {
  linkedin: /linkedin\.com\/(company|in)\/([^"'\s/<>?]+)/i,
  twitter: /(?:twitter|x)\.com\/([^"'\s/<>?]+)/i,
  facebook: /facebook\.com\/([^"'\s/<>?]+)/i,
  instagram: /instagram\.com\/([^"'\s/<>?]+)/i,
};
const BAD_EMAIL_FRAGMENTS = [
  "@sentry", "@example", "@domain", "noreply", "no-reply",
  "wordpress", "woocommerce", "@facebook", "@twitter", "@linkedin",
  ".png", ".jpg", ".svg", ".gif", "privacy@", "legal@",
];
const BAD_EXTENSIONS = /\.(jpg|jpeg|png|gif|svg|pdf|doc|docx|zip|js|css|xml|rss|json|ico)$/i;
const CTA_KEYWORDS = [
  "book now", "order now", "reserve a table", "make a reservation",
  "call us", "get a quote", "request a quote", "buy now", "shop now",
  "sign up", "get started", "schedule", "free consultation",
];
const CONTACT_HINTS = [
  "contact", "about", "team", "reach", "get-in-touch", "support",
  "info", "connect", "email", "help", "service", "customer",
  "location", "careers", "enquiry", "inquiry", "directory",
];

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
};

const JS_HEAVY_THRESHOLD = 800; // chars of visible text below this = likely JS-rendered

function getPathPriority(pathname) {
  const p = pathname.toLowerCase();
  if (p === "/" || p === "") return 0;
  if (/contact/.test(p)) return 1;
  if (/about|team/.test(p)) return 2;
  if (/support|help|service|reach|info/.test(p)) return 3;
  if (/location|directory|enquiry|inquiry/.test(p)) return 4;
  return 10;
}

async function fetchWithAxios(url) {
  const start = Date.now();
  const resp = await axios.get(url, {
    headers: HEADERS,
    timeout: config.requestTimeout,
    maxRedirects: 5,
  });
  const elapsed = Date.now() - start;
  const ct = resp.headers["content-type"] || "";
  if (!ct.includes("html")) return { html: null, elapsed };
  return { html: resp.data, elapsed };
}

async function fetchWithPlaywright(url) {
  try {
    const { chromium } = await import("playwright");
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: "networkidle", timeout: 12000 });
    const html = await page.content();
    await browser.close();
    return html;
  } catch {
    return null;
  }
}

async function fetchPage(url, isHomepage = false) {
  const start = Date.now();
  try {
    const { html, elapsed } = await fetchWithAxios(url);
    if (!html) return { html: null, elapsed: null };

    const $ = cheerio.load(html);
    const visibleText = $("body").text().replace(/\s+/g, " ").trim();

    // Fallback to Playwright if page appears JS-heavy (minimal visible text)
    if (isHomepage && visibleText.length < JS_HEAVY_THRESHOLD) {
      const pwHtml = await fetchWithPlaywright(url);
      if (pwHtml) {
        return { html: pwHtml, elapsed, usedPlaywright: true };
      }
    }

    return { html, elapsed: Date.now() - start };
  } catch {
    return { html: null, elapsed: null };
  }
}

export async function enrichWebsite(websiteUrl, onProgress) {
  if (!websiteUrl) {
    return empty();
  }

  let baseUrl;
  try {
    baseUrl = new URL(websiteUrl);
  } catch {
    return empty();
  }

  const hasSSL = baseUrl.protocol === "https:";
  const baseHost = baseUrl.hostname.toLowerCase();
  const visited = new Set();
  const emails = new Set();
  const socials = {};
  let hasContactForm = false;
  let hasCTA = false;
  let loadTimeMs = null;
  let usedPlaywright = false;

  const queue = [[0, websiteUrl, true]]; // [priority, url, isHomepage]
  const limit = pLimit(config.maxConcurrentFetches);

  while (queue.length && visited.size < config.maxContactPages) {
    queue.sort((a, b) => a[0] - b[0]);
    const batch = [];
    while (queue.length && batch.length < config.maxConcurrentFetches && visited.size + batch.length < config.maxContactPages) {
      const item = queue.shift();
      if (visited.has(item[1])) continue;
      batch.push(item);
    }
    if (!batch.length) break;

    const tasks = batch.map(([, url, isHomepage]) =>
      limit(async () => {
        visited.add(url);
        onProgress?.({ type: "scanning", url });
        const { html, elapsed, usedPlaywright: pw } = await fetchPage(url, isHomepage);
        if (isHomepage && elapsed !== null) loadTimeMs = elapsed;
        if (pw) usedPlaywright = true;
        return { url, html };
      })
    );

    const pages = await Promise.all(tasks);

    for (const { url, html } of pages) {
      if (!html) continue;
      const $ = cheerio.load(html);
      const bodyText = $("body").text();

      // Emails from mailto
      $("a[href]").each((_, el) => {
        const href = $(el).attr("href") || "";
        if (href.toLowerCase().startsWith("mailto:")) {
          const email = href.slice(7).split("?")[0].trim().toLowerCase();
          if (isValidEmail(email)) emails.add(email);
        }
      });

      // Emails from raw text
      for (const e of html.match(EMAIL_RE) || []) {
        if (isValidEmail(e.toLowerCase())) emails.add(e.toLowerCase());
      }

      // Social links
      for (const [platform, pattern] of Object.entries(SOCIAL_PATTERNS)) {
        if (!socials[platform]) {
          const match = html.match(pattern);
          if (match) socials[platform] = `https://${match[0]}`;
        }
      }

      // Contact form
      if (!hasContactForm) {
        $("form").each((_, form) => {
          const $f = $(form);
          const hasEmailInput = $f.find('input[type="email"], input[name*="email"], textarea').length > 0;
          const hasSubmit = $f.find('input[type="submit"], button[type="submit"], button').length > 0;
          if (hasEmailInput && hasSubmit) hasContactForm = true;
        });
      }

      // CTA
      if (!hasCTA) {
        hasCTA = CTA_KEYWORDS.some((k) => bodyText.toLowerCase().includes(k));
      }

      // Discover links
      $("a[href]").each((_, el) => {
        const href = ($(el).attr("href") || "").trim();
        if (!href || /^(mailto:|tel:|javascript:)/.test(href)) return;
        if (BAD_EXTENSIONS.test(href)) return;

        let resolved;
        try { resolved = new URL(href, url).href.split("#")[0]; } catch { return; }

        const parsed = new URL(resolved);
        if (parsed.hostname.toLowerCase() !== baseHost) return;
        if (visited.has(resolved) || queue.some(([, u]) => u === resolved)) return;

        const linkText = $(el).text().toLowerCase();
        const path = parsed.pathname.toLowerCase();
        const isContact =
          CONTACT_HINTS.some((h) => href.toLowerCase().includes(h)) ||
          CONTACT_HINTS.some((h) => path.includes(h)) ||
          CONTACT_HINTS.some((h) => linkText.includes(h));

        if (isContact || visited.size + queue.length < config.maxContactPages) {
          queue.push([getPathPriority(parsed.pathname), resolved, false]);
        }
      });

      // Footer links (extra priority)
      $("footer a[href]").each((_, el) => {
        const href = ($(el).attr("href") || "").trim();
        if (!href) return;
        let resolved;
        try { resolved = new URL(href, url).href.split("#")[0]; } catch { return; }
        try {
          const parsed = new URL(resolved);
          if (parsed.hostname.toLowerCase() !== baseHost) return;
          if (!visited.has(resolved) && !queue.some(([, u]) => u === resolved)) {
            queue.push([5, resolved, false]);
          }
        } catch {}
      });

      // Early stop: found emails + visited contact page
      const visitedContact = [...visited].some((u) => /contact/i.test(u));
      if (emails.size > 0 && visitedContact) break;
    }
  }

  return {
    emails: [...emails],
    socials,
    hasSSL,
    hasContactForm,
    hasCTA,
    loadTimeMs,
    usedPlaywright,
    pageCount: visited.size,
  };
}

export function assessWebsiteQuality(enrichResult) {
  const signals = [];
  if (!enrichResult.hasSSL) signals.push("no_ssl");
  if (enrichResult.pageCount <= 1) signals.push("single_page");
  if (!enrichResult.emails.length) signals.push("no_contact_email");
  if (!Object.keys(enrichResult.socials).length) signals.push("no_social");
  if (!enrichResult.hasContactForm) signals.push("no_contact_form");
  if (!enrichResult.hasCTA) signals.push("no_cta");
  if (enrichResult.loadTimeMs !== null && enrichResult.loadTimeMs > 3000) signals.push("slow_load");

  const qualityScore = Math.max(0, 100
    - (signals.includes("no_ssl") ? 25 : 0)
    - (signals.includes("single_page") ? 20 : 0)
    - (signals.includes("no_contact_email") ? 15 : 0)
    - (signals.includes("no_contact_form") ? 10 : 0)
    - (signals.includes("no_cta") ? 10 : 0)
    - (signals.includes("slow_load") ? 10 : 0)
    - (signals.includes("no_social") ? 10 : 0)
  );

  return { qualityScore, signals };
}

function isValidEmail(email) {
  EMAIL_RE.lastIndex = 0;
  if (!EMAIL_RE.test(email)) return false;
  EMAIL_RE.lastIndex = 0;
  return !BAD_EMAIL_FRAGMENTS.some((f) => email.includes(f));
}

function empty() {
  return { emails: [], socials: {}, hasSSL: false, hasContactForm: false, hasCTA: false, loadTimeMs: null, usedPlaywright: false, pageCount: 0 };
}
