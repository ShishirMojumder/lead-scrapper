const NICHES = [
  { key: "bar_grill", label: "bar & grill", patterns: /bar|grill|pub|tavern|brewery|cocktail|lounge/ },
  { key: "restaurant", label: "restaurant", patterns: /restaurant|cafe|diner|bistro|eatery|pizz|sushi|thai|indian|chinese|italian|mexican|burger|bbq/ },
  { key: "beauty", label: "beauty salon", patterns: /salon|spa|beauty|hair|nail|barber|wax|lash/ },
  { key: "fitness", label: "fitness studio", patterns: /gym|fitness|crossfit|yoga|pilates|boxing|martial/ },
  { key: "dental", label: "dental practice", patterns: /dental|dentist|orthodon/ },
  { key: "medical", label: "medical practice", patterns: /clinic|medical|doctor|physio|chiro/ },
  { key: "legal", label: "law firm", patterns: /law|attorney|lawyer|legal/ },
  { key: "trades", label: "trade business", patterns: /plumb|electric|hvac|contractor|roofing|landscap/ },
];

export function detectNiche(title = "", snippet = "") {
  const text = (title + " " + snippet).toLowerCase();
  for (const n of NICHES) {
    if (n.patterns.test(text)) return n.label;
  }
  return "local business";
}

export function detectArea(address = "") {
  const parts = address.split(",").map((s) => s.trim());
  return parts.length >= 2 ? parts[parts.length - 2] : parts[0] || "your area";
}

// Short, punchy pain-point lines (2 sentences max per signal)
const PAIN_LINES = {
  confirmed_no_gmb: (b, area) =>
    `${b} doesn't show up on Google Maps. Every day, customers in ${area} search and find your competitors instead.`,
  possible_no_gmb: (b, area) =>
    `${b}'s Google Maps presence is almost invisible. Customers searching nearby can't easily find you.`,
  no_ssl: () =>
    `Your site shows as "Not Secure" in Chrome — that alone turns away most first-time visitors.`,
  slow_website: (_, __, ms) =>
    `Your website takes ${ms ? `${(ms / 1000).toFixed(1)}s` : "too long"} to load. Most mobile users leave after 3 seconds.`,
  no_cta: () =>
    `There's no clear next step on your website — visitors land and don't know how to reach you.`,
  very_few_reviews: (_, __, ___, reviews, areaAvg) =>
    areaAvg
      ? `You have ${reviews} Google reviews. Similar businesses in your area average ${Math.round(areaAvg)}+ — you're being filtered out.`
      : `You only have ${reviews} Google reviews — that's a credibility gap that costs you customers daily.`,
  few_reviews: (_, __, ___, reviews, areaAvg) =>
    areaAvg
      ? `With ${reviews} reviews vs. an area average of ${Math.round(areaAvg)}, you're losing trust comparisons.`
      : `${reviews} Google reviews puts you well behind competitors in your area.`,
  low_rating: (_a, _b, _c, _d, _e, rating) =>
    `A ${rating}/5 rating on Google puts you below the threshold most customers use to filter results.`,
  below_area_avg_rating: (_a, _b, _c, _d, _e, rating, areaAvg) =>
    `Your ${rating} rating is below the area average of ${areaAvg} — customers choose higher-rated options first.`,
  no_social: () =>
    `No social media presence means you're missing the channel where most local customers discover businesses.`,
};

export function generateColdEmail(lead, senderName = "[Your Name]") {
  const niche = lead.niche?.label || detectNiche(lead.title, lead.snippet);
  const area = detectArea(lead.address);
  const business = lead.title || "your business";

  // Pick top 2 pain points
  const painOrder = [
    lead.gmbStatus === "confirmed_no_gmb" ? "confirmed_no_gmb" : null,
    lead.gmbStatus === "possible_no_gmb" ? "possible_no_gmb" : null,
    lead.tags?.includes("very_few_reviews") ? "very_few_reviews" : null,
    lead.tags?.includes("few_reviews") ? "few_reviews" : null,
    lead.tags?.includes("no_ssl") ? "no_ssl" : null,
    lead.tags?.includes("slow_website") ? "slow_website" : null,
    lead.tags?.includes("no_cta") ? "no_cta" : null,
    lead.tags?.includes("low_rating") ? "low_rating" : null,
    lead.tags?.includes("below_area_avg_rating") ? "below_area_avg_rating" : null,
    lead.tags?.includes("no_social") ? "no_social" : null,
  ].filter(Boolean).slice(0, 2);

  const painLines = painOrder.map((key) => {
    const fn = PAIN_LINES[key];
    if (!fn) return "";
    return fn(business, area, lead.loadTimeMs, lead.reviews, lead.areaAvgReviews, lead.rating, lead.areaAvgRating);
  }).filter(Boolean);

  // Subject: specific to top pain
  const subjects = {
    confirmed_no_gmb: `${business} isn't on Google Maps`,
    possible_no_gmb: `Found you online — but not on Google Maps`,
    very_few_reviews: `${business} has ${lead.reviews} reviews — competitors have ${lead.areaAvgReviews ? Math.round(lead.areaAvgReviews) : "far more"}`,
    few_reviews: `Quick question about ${business}'s Google presence`,
    no_ssl: `${business}'s website is showing as "Not Secure"`,
    slow_website: `${business}'s website might be losing customers`,
    no_cta: `Noticed something on ${business}'s website`,
    default: `Quick question about ${business}'s online presence`,
  };
  const subject = subjects[painOrder[0]] || subjects.default;

  const body = `Hi ${business} team,

${painLines.join("\n\n")}

I help ${niche}s in ${area} fix this — more Google visibility, better first impressions, more calls and bookings.

Worth a 10-minute call this week?

${senderName}`;

  return { subject, body };
}

export function generateBulkEmailSummary(leads, senderName = "[Your Name]") {
  return leads.map((lead) => {
    const { subject, body } = generateColdEmail(lead, senderName);
    const email = lead.emails?.[0] || "no email";
    return `=== ${lead.title} (${email}) ===\nSubject: ${subject}\n\n${body}\n`;
  }).join("\n" + "─".repeat(60) + "\n\n");
}
