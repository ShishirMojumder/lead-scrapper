const NICHES = [
  { key: "bar_grill", label: "Bar & Grill", patterns: /bar|grill|pub|tavern|brewery|cocktail|lounge|nightclub/ },
  { key: "restaurant", label: "Restaurant", patterns: /restaurant|cafe|diner|bistro|eatery|pizz|sushi|thai|indian|chinese|italian|mexican|burger|bbq|steakhouse/ },
  { key: "beauty", label: "Beauty Salon", patterns: /salon|spa|beauty|hair|nail|barber|wax|lash|brow|makeup/ },
  { key: "fitness", label: "Fitness Studio", patterns: /gym|fitness|crossfit|yoga|pilates|boxing|martial|karate|jiu.jitsu|muay/ },
  { key: "dental", label: "Dental Practice", patterns: /dental|dentist|orthodon|endodontic|periodon/ },
  { key: "medical", label: "Medical Practice", patterns: /clinic|medical|doctor|physio|chiro|optom|naturo|acupunc/ },
  { key: "legal", label: "Law Firm", patterns: /law|attorney|lawyer|legal|solicitor/ },
  { key: "trades", label: "Trade Business", patterns: /plumb|electric|hvac|contractor|roofing|landscap|clean|paint|window/ },
  { key: "real_estate", label: "Real Estate", patterns: /real estate|realtor|property|mortgage|letting/ },
  { key: "hotel", label: "Hotel", patterns: /hotel|motel|inn|lodge|hostel|bnb|bed.and.breakfast/ },
  { key: "retail", label: "Retail", patterns: /shop|store|boutique|clothing|jewel|florist|gift|furniture/ },
  { key: "auto", label: "Auto Services", patterns: /auto|car|mechanic|tyre|tire|detailing|dealership/ },
  { key: "pet", label: "Pet Services", patterns: /vet|veterinar|pet|grooming|kennel|dog|cat/ },
  { key: "education", label: "Education", patterns: /school|tutor|academy|college|class|lesson|music|dance/ },
];

export function detectNiche(title = "", snippet = "") {
  const text = (title + " " + snippet).toLowerCase();
  for (const niche of NICHES) {
    if (niche.patterns.test(text)) return niche;
  }
  return { key: "other", label: "Local Business" };
}

export function extractCity(address = "") {
  const parts = address.split(",").map((s) => s.trim());
  // Typically: "123 Main St, City, Province"
  if (parts.length >= 2) return parts[parts.length - 2] || parts[0];
  return parts[0] || "Unknown";
}
