export function scoreLead(lead) {
  let score = 0;
  const tags = [];

  // No GMB listing = highest priority
  if (!lead.gmb) {
    score += 40;
    tags.push("no_gmb");
  }

  // Review count scoring
  if (lead.reviews !== null) {
    if (lead.reviews < 10) {
      score += 30;
      tags.push("very_few_reviews");
    } else if (lead.reviews < 50) {
      score += 25;
      tags.push("few_reviews");
    } else if (lead.reviews < 100) {
      score += 15;
      tags.push("low_reviews");
    } else if (lead.reviews < 200) {
      score += 8;
      tags.push("moderate_reviews");
    }
  } else {
    // organic result with no reviews info
    score += 20;
    tags.push("no_review_data");
  }

  // Website quality signals
  const signals = lead.websiteSignals || [];
  if (signals.includes("no_ssl")) {
    score += 15;
    tags.push("poor_website");
  }
  if (signals.includes("single_page")) {
    score += 10;
    tags.push("minimal_website");
  }

  // Has contact info (lower priority = less urgent outreach need)
  if (lead.emails?.length) {
    score += 5;
    tags.push("has_email");
  } else {
    tags.push("no_email");
  }

  if (lead.phone) {
    tags.push("has_phone");
  }

  // Low rating = opportunity
  if (lead.rating !== null && lead.rating < 3.5) {
    score += 8;
    tags.push("low_rating");
  }

  // Social presence
  if (Object.keys(lead.socials || {}).length === 0) {
    score += 5;
    tags.push("no_social");
  }

  // No website = high opportunity if from organic/maps
  if (!lead.website) {
    score += 20;
    tags.push("no_website");
  }

  return {
    score: Math.min(score, 100),
    priority: score >= 60 ? "high" : score >= 35 ? "medium" : "low",
    tags,
  };
}
