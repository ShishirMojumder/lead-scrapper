import { normalizeDomain, normalizePhone, normalizeName } from "./matcherService.js";

export function deduplicateLeads(leads) {
  const byDomain = new Map();
  const byPhone = new Map();
  const result = [];

  for (const lead of leads) {
    const domain = normalizeDomain(lead.website);
    const phone = normalizePhone(lead.phone);
    const name = normalizeName(lead.title);

    let existing = null;

    // Domain is strongest dedup key
    if (domain) existing = byDomain.get(domain);

    // Phone as fallback
    if (!existing && phone && phone.length >= 7) existing = byPhone.get(phone);

    if (existing) {
      mergeInto(existing, lead);
      continue;
    }

    // Fuzzy name match against existing leads without domain/phone
    if (!existing) {
      for (const accepted of result) {
        if (normalizeDomain(accepted.website) || normalizePhone(accepted.phone)) continue;
        if (nameSimilarity(name, normalizeName(accepted.title)) >= 0.88) {
          existing = accepted;
          break;
        }
      }
    }

    if (existing) {
      mergeInto(existing, lead);
    } else {
      result.push(lead);
      if (domain) byDomain.set(domain, lead);
      if (phone && phone.length >= 7) byPhone.set(phone, lead);
    }
  }

  return result;
}

function mergeInto(target, source) {
  if (!target.website && source.website) target.website = source.website;
  if (!target.phone && source.phone) target.phone = source.phone;
  if (!target.address && source.address) target.address = source.address;
  if (!target.gmb && source.gmb) target.gmb = source.gmb;
  if (!target.placeId && source.placeId) target.placeId = source.placeId;
  if (target.rating === null && source.rating !== null) target.rating = source.rating;
  if (target.reviews === null && source.reviews !== null) target.reviews = source.reviews;
  if (!target.snippet && source.snippet) target.snippet = source.snippet;

  // Prefer higher-confidence GMB status
  const statusRank = { has_gmb: 0, possible_no_gmb: 1, confirmed_no_gmb: 2 };
  if ((statusRank[source.gmbStatus] ?? 3) < (statusRank[target.gmbStatus] ?? 3)) {
    target.gmbStatus = source.gmbStatus;
    target.gmbConfidence = source.gmbConfidence;
  }

  // Merge sources
  target.sources = [...new Set([...(target.sources || []), ...(source.sources || [])])];
}

function nameSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  return maxLen === 0 ? 1 : 1 - levenshtein(a, b) / maxLen;
}

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}
