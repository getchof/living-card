// Private price guide for producers: how a product's price compares with the
// same category sold by OTHER producers on Dhafra Connect, normalised per kg/L.
// Shown only in the dashboard, and only when >= MIN_PEERS other producers sell
// that category, so no single competitor's price can be read off.

export const CATEGORIES = {
  "dates-khalas": { en: "Khalas dates", keywords: ["khalas", "خلاص"] },
  "dates-fard": { en: "Fard dates", keywords: ["fard", "فرض"] },
  "dates-medjool": { en: "Medjool dates", keywords: ["medjool", "majhool", "مجهول"] },
  "date-paste": { en: "Date paste / syrup", keywords: ["paste", "dibs", "syrup", "معجون", "دبس"] },
  "dates-other": { en: "Other dates", keywords: ["dates", "تمر"] },
  honey: { en: "Honey", keywords: ["honey", "عسل"] },
  ghee: { en: "Ghee / butter", keywords: ["ghee", "سمن"] },
  "camel-milk": { en: "Camel milk products", keywords: ["camel milk", "حليب الإبل"] },
  spices: { en: "Spices & herbs", keywords: ["spice", "saffron", "بهارات"] },
  "crafts-sadu": { en: "Sadu weaving", keywords: ["sadu", "سدو"] },
  "crafts-other": { en: "Other crafts", keywords: ["craft", "basket", "khoos", "خوص"] },
  other: { en: "Other", keywords: [] },
};

export const MIN_PEERS = 2;

/** Explicit category, or a best guess from the product name (order matters: specific first). */
export function categoryOf(product) {
  if (product.category && CATEGORIES[product.category]) return product.category;
  const name = `${product.name?.en ?? ""} ${product.name?.ar ?? ""}`.toLowerCase();
  for (const [key, c] of Object.entries(CATEGORIES)) {
    if (c.keywords.some((k) => name.includes(k))) return key;
  }
  return null;
}

/** Size in grams (or ml) from the size field, else from the name: "1 kg", "500 g", "750ml", "1.5 L". */
export function gramsOf(product) {
  const text = `${product.size ?? ""} ${product.name?.en ?? ""}`.toLowerCase();
  const m = text.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|gm|gram|grams|l|ltr|litre|liter|ml)\b/);
  if (!m) return null;
  const n = parseFloat(m[1].replace(",", "."));
  const unit = m[2];
  const grams = unit === "kg" || unit.startsWith("l") ? n * 1000 : n;
  return grams > 0 ? grams : null;
}

// Comparable unit price: per kg/L when a size is known, otherwise per item (crafts etc.).
const unitPrice = (p) => {
  if (!(p.price > 0)) return null;
  const g = gramsOf(p);
  return g ? { unit: "kg", value: (p.price / g) * 1000 } : { unit: "item", value: p.price };
};

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};
const round = (x) => Math.round(x * 100) / 100;

/**
 * @param {object[]} allProducts  every product on the platform
 * @param {string} producerId     whose products to assess
 * @returns {Record<string, object>} productId -> guide
 */
export function priceGuide(allProducts, producerId) {
  const out = {};
  for (const p of allProducts.filter((x) => x.producerId === producerId)) {
    const category = categoryOf(p);
    const u = unitPrice(p);
    const base = { category, categoryLabel: category ? CATEGORIES[category].en : null, unit: u?.unit ?? null, value: u ? round(u.value) : null };
    if (!category) { out[p.id] = { ...base, status: "no-category" }; continue; }
    if (!u) { out[p.id] = { ...base, status: "no-price" }; continue; }
    const mine = u.value;

    // One data point per other producer (their median for this category), so a
    // producer with many listings doesn't dominate the range.
    const byProducer = new Map();
    for (const q of allProducts) {
      if (q.producerId === producerId || categoryOf(q) !== category) continue;
      const v = unitPrice(q);
      if (!v || v.unit !== u.unit) continue; // only compare like units
      byProducer.set(q.producerId, [...(byProducer.get(q.producerId) ?? []), v.value]);
    }
    const peers = [...byProducer.values()].map(median);
    if (peers.length < MIN_PEERS) { out[p.id] = { ...base, status: "too-few", peerCount: peers.length }; continue; }

    const med = median(peers);
    const diff = (mine - med) / med;
    out[p.id] = {
      ...base,
      status: "ok",
      peerCount: peers.length,
      min: round(Math.min(...peers)),
      max: round(Math.max(...peers)),
      median: round(med),
      diffPct: Math.round(diff * 100),
      position: diff > 0.1 ? "above" : diff < -0.1 ? "below" : "typical",
    };
  }
  return out;
}
