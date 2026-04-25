import { URL } from "url";

/**
 * Merges maps + organic leads, classifying each by GMB presence.
 *
 * gmbStatus:
 *   "has_gmb"          — found on Google Maps
 *   "confirmed_no_gmb" — organic only, domain/phone confirm no match in maps
 *   "possible_no_gmb"  — organic only, name similar to a maps result but unconfirmed
 */
export function matchAndClassify(mapsLeads, organicLeads) {
  // All maps leads have GMB by definition
  const result = mapsLeads.map((ml) => ({
    ...ml,
    gmbStatus: "has_gmb",
    gmbConfidence: 1,
    sources: ["maps"],
  }));

  for (const ol of organicLeads) {
    const match = findBestMatch(ol, result);

    if (match.confidence === "high") {
      // Merge organic data into the matching maps lead
      mergeLead(match.lead, ol);
      if (!match.lead.sources.includes("organic")) {
        match.lead.sources.push("organic");
      }
    } else if (match.confidence === "medium") {
      // Name-similar but unconfirmed — add as separate lead, possible no GMB
      result.push({
        ...ol,
        gmbStatus: "possible_no_gmb",
        gmbConfidence: 0.5,
        sources: ["organic"],
      });
    } else {
      // No match at all — confirmed no GMB
      result.push({
        ...ol,
        gmbStatus: "confirmed_no_gmb",
        gmbConfidence: 0,
        sources: ["organic"],
      });
    }
  }

  return result;
}

function findBestMatch(organicLead, mapsLeads) {
  const orgDomain = normalizeDomain(organicLead.website);
  const orgPhone = normalizePhone(organicLead.phone);
  const orgName = normalizeName(organicLead.title);

  let bestNameSim = 0;
  let bestNameMatch = null;

  for (const ml of mapsLeads) {
    const mlDomain = normalizeDomain(ml.website);
    const mlPhone = normalizePhone(ml.phone);
    const mlName = normalizeName(ml.title);

    // Phone match = strongest signal (exact digits, min 7 chars to avoid false positives)
    if (orgPhone && mlPhone && orgPhone.length >= 7 && orgPhone === mlPhone) {
      return { lead: ml, confidence: "high" };
    }

    // Domain match = strong signal
    if (orgDomain && mlDomain && orgDomain === mlDomain) {
      return { lead: ml, confidence: "high" };
    }

    // Name similarity = weak signal alone
    const sim = nameSimilarity(orgName, mlName);
    if (sim > bestNameSim) {
      bestNameSim = sim;
      bestNameMatch = ml;
    }
  }

  if (bestNameSim >= 0.85 && bestNameMatch) {
    return { lead: bestNameMatch, confidence: "medium" };
  }

  return { lead: null, confidence: "none" };
}

function mergeLead(target, source) {
  if (!target.website && source.website) target.website = source.website;
  if (!target.phone && source.phone) target.phone = source.phone;
  if (!target.address && source.address) target.address = source.address;
  if (!target.snippet && source.snippet) target.snippet = source.snippet;
}

export function normalizeDomain(url) {
  if (!url) return null;
  try {
    const u = new URL(url.startsWith("http") ? url : `https://${url}`);
    return u.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

export function normalizePhone(phone) {
  return (phone || "").replace(/\D/g, "");
}

export function normalizeName(name) {
  return (name || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function nameSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshtein(a, b) / maxLen;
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
