export function scoreLead(lead, areaContext = {}) {
  let score = 0;
  const tags = [];
  const reasons = [];
  const { areaAvgReviews = null, areaAvgRating = null } = areaContext;

  // === GMB Status ===
  if (lead.gmbStatus === "confirmed_no_gmb") {
    score += 40;
    tags.push("no_gmb");
    reasons.push("No Google Maps listing — strong local SEO opportunity");
  } else if (lead.gmbStatus === "possible_no_gmb") {
    score += 20;
    tags.push("possible_no_gmb");
    reasons.push("Likely no GMB listing — worth verifying manually");
  }

  if (!lead.website) {
    score += 20;
    tags.push("no_website");
    reasons.push("No website detected — needs full web presence");
  }

  // === Absolute review count ===
  if (lead.reviews !== null && lead.reviews !== undefined) {
    if (lead.reviews < 10) {
      score += 30;
      tags.push("very_few_reviews");
      reasons.push(`Only ${lead.reviews} Google reviews — very new or under-promoted business`);
    } else if (lead.reviews < 50) {
      score += 25;
      tags.push("few_reviews");
      reasons.push(`Only ${lead.reviews} reviews — still building online credibility`);
    } else if (lead.reviews < 100) {
      score += 15;
      tags.push("low_reviews");
      reasons.push(`${lead.reviews} reviews — under-represented vs. competitors`);
    } else if (lead.reviews < 200) {
      score += 8;
      tags.push("moderate_reviews");
    }

    // === Relative review scoring vs area average ===
    if (areaAvgReviews && areaAvgReviews > 0) {
      const ratio = lead.reviews / areaAvgReviews;
      if (ratio < 0.25) {
        score += 15;
        tags.push("far_below_area_avg_reviews");
        reasons.push(`${lead.reviews} reviews vs. area average of ${Math.round(areaAvgReviews)} — severely under-indexed`);
      } else if (ratio < 0.5) {
        score += 10;
        tags.push("below_area_avg_reviews");
        reasons.push(`${lead.reviews} reviews vs. area average of ${Math.round(areaAvgReviews)} — below local competitors`);
      }
    }
  } else if (lead.gmbStatus !== "has_gmb") {
    score += 15;
    tags.push("no_review_data");
    reasons.push("No review data — may not be indexed on Google yet");
  }

  // === Absolute rating ===
  if (lead.rating !== null && lead.rating !== undefined) {
    if (lead.rating < 3.5) {
      score += 12;
      tags.push("low_rating");
      reasons.push(`Rating ${lead.rating}/5 — reputation management opportunity`);
    } else if (lead.rating < 4.0) {
      score += 6;
      tags.push("below_avg_rating");
      reasons.push(`Rating ${lead.rating}/5 — below the 4.0 threshold most customers look for`);
    }

    // === Relative rating vs area ===
    if (areaAvgRating && areaAvgRating > 0) {
      const diff = areaAvgRating - lead.rating;
      if (diff >= 0.5) {
        score += 10;
        tags.push("below_area_avg_rating");
        reasons.push(`Rating ${lead.rating} vs. area average ${areaAvgRating.toFixed(1)} — losing customers to better-rated competitors`);
      }
    }
  }

  // === Website signals ===
  const signals = lead.websiteSignals || [];
  if (signals.includes("no_ssl")) {
    score += 15;
    tags.push("no_ssl");
    reasons.push("HTTP only — no SSL, flags as 'Not Secure' and hurts SEO");
  }
  if (signals.includes("slow_load")) {
    score += 10;
    tags.push("slow_website");
    const ms = lead.loadTimeMs;
    reasons.push(`Slow load${ms ? ` (${(ms / 1000).toFixed(1)}s)` : ""} — most mobile visitors leave within 3s`);
  }
  if (signals.includes("no_cta")) {
    score += 10;
    tags.push("no_cta");
    reasons.push("No clear call-to-action — visitors don't know what to do next");
  }
  if (signals.includes("no_contact_form")) {
    score += 5;
    tags.push("no_contact_form");
    reasons.push("No contact form — friction for inbound leads");
  }
  if (signals.includes("single_page")) {
    score += 8;
    tags.push("thin_website");
    reasons.push("Single-page or minimal website — limited SEO and credibility");
  }

  // === Social ===
  const socialCount = Object.keys(lead.socials || {}).length;
  if (socialCount === 0) {
    score += 10;
    tags.push("no_social");
    reasons.push("No social media presence");
  } else if (socialCount === 1) {
    score += 5;
    tags.push("weak_social");
    reasons.push("Only 1 social platform — limited audience reach");
  }

  // === Contact info ===
  if (lead.emails?.length) { score += 5; tags.push("has_email"); }
  else { tags.push("no_email"); }
  if (lead.phone) tags.push("has_phone");

  const finalScore = Math.min(score, 100);
  return {
    score: finalScore,
    priority: finalScore >= 60 ? "high" : finalScore >= 35 ? "medium" : "low",
    tags,
    reason: reasons.length
      ? reasons.join(". ") + "."
      : "Meets basic filter criteria.",
    areaAvgReviews: areaAvgReviews ? Math.round(areaAvgReviews) : null,
    areaAvgRating: areaAvgRating ? Math.round(areaAvgRating * 10) / 10 : null,
  };
}
