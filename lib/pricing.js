// Private price guide for producers: how a product's price compares with the
// same category sold by OTHER producers on Dhafra Connect, normalised per kg/L.
// Shown only in the dashboard, and only when >= MIN_PEERS other producers sell
// that category, so no single competitor's price can be read off.

export const CATEGORIES = {
  "dates-khalas": { en: "Khalas dates", ar: "تمر خلاص", keywords: ["khalas", "خلاص"] },
  "dates-fard": { en: "Fard dates", ar: "تمر فرض", keywords: ["fard", "فرض"] },
  "dates-medjool": { en: "Medjool dates", ar: "تمر مجهول", keywords: ["medjool", "majhool", "مجهول"] },
  "date-paste": { en: "Date paste / syrup", ar: "معجون ودبس التمر", keywords: ["paste", "dibs", "syrup", "معجون", "دبس"] },
  "dates-other": { en: "Other dates", ar: "تمور أخرى", keywords: ["dates", "تمر"] },
  honey: { en: "Honey", ar: "عسل", keywords: ["honey", "عسل"] },
  ghee: { en: "Ghee / butter", ar: "سمن وزبدة", keywords: ["ghee", "سمن"] },
  "camel-milk": { en: "Camel milk products", ar: "منتجات حليب الإبل", keywords: ["camel milk", "حليب الإبل"] },
  spices: { en: "Spices & herbs", ar: "بهارات وأعشاب", keywords: ["spice", "saffron", "بهارات"] },
  "crafts-sadu": { en: "Sadu weaving", ar: "نسيج السدو", keywords: ["sadu", "سدو"] },
  "crafts-other": { en: "Other crafts", ar: "حرف أخرى", keywords: ["craft", "basket", "khoos", "خوص"] },
  other: { en: "Other", ar: "أخرى", keywords: [] },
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

/** Arabic-Indic / Persian digits → 0-9, Arabic decimal separator → "." */
export const latinDigits = (s) =>
  String(s ?? "")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/٫/g, ".");

// Grams (or ml) per unit word, English and Arabic.
const UNIT = {
  kg: 1000, kgs: 1000, "كيلو": 1000, "كيلوغرام": 1000, "كيلوجرام": 1000, "كغ": 1000, "كجم": 1000,
  g: 1, gm: 1, gram: 1, grams: 1, "غرام": 1, "جرام": 1, "غ": 1, "جم": 1,
  l: 1000, ltr: 1000, litre: 1000, liter: 1000, "لتر": 1000, ml: 1, "مل": 1,
};
// Longest unit first so "kg" wins over "g"; the unit must not run into more letters
// (Arabic letters only, U+0621–U+064A, so punctuation like "،" may follow).
const UNIT_RE = new RegExp(
  `(\\d+(?:[.,]\\d+)?)\\s*(${Object.keys(UNIT).sort((a, b) => b.length - a.length).join("|")})(?![a-z\\u0621-\\u064A])`,
  "i",
);

/** Size in grams (or ml) from the size field, else the name: "1 kg", "500 g", "750ml", "١ كيلو", "٥٠٠ غرام". */
// Common spoken sizes (Speak & Snap transcripts) → "<n> <unit>".
const SPOKEN_SIZES = [
  [/(half a|half|نص|نصف)\s*(kilo|kg|كيلو)/gi, "500 g"],
  [/(quarter|ربع)\s*(of a\s*)?(kilo|kg|كيلو)/gi, "250 g"],
  [/(a|one|1)\s*(kilo)\b|كيلو\s*واحد|(واحد|1)\s*كيلو/gi, "1 kg"],
  [/(two|2)\s*kilos?|كيلوين|(اثنين|2)\s*كيلو/gi, "2 kg"],
  [/(half a|half|نص|نصف)\s*(litre|liter|لتر)/gi, "500 ml"],
];

export function gramsOf(product) {
  let text = latinDigits(`${product.size ?? ""} ${product.name?.en ?? ""} ${product.name?.ar ?? ""}`).toLowerCase();
  for (const [re, size] of SPOKEN_SIZES) text = text.replace(re, ` ${size} `);
  const m = text.match(UNIT_RE);
  if (!m) return null;
  const grams = parseFloat(m[1].replace(",", ".")) * UNIT[m[2].toLowerCase()];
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

/**
 * Typical market price for a NEW product (Speak & Snap price suggestion):
 * other producers' unit prices for this category, scaled to this product's size.
 * Same privacy rule: null unless >= MIN_PEERS other producers sell it.
 */
export function marketRange(allProducts, { category, size, name }, excludeProducerId) {
  if (!CATEGORIES[category]) return null;
  const probe = { size, name: { en: name ?? "" }, price: 1 };
  const grams = gramsOf(probe);
  const unit = grams ? "kg" : "item";
  const byProducer = new Map();
  for (const q of allProducts) {
    if (q.producerId === excludeProducerId || categoryOf(q) !== category) continue;
    const v = unitPrice(q);
    if (!v || v.unit !== unit) continue;
    byProducer.set(q.producerId, [...(byProducer.get(q.producerId) ?? []), v.value]);
  }
  const peers = [...byProducer.values()].map(median);
  if (peers.length < MIN_PEERS) return null;
  const scale = unit === "kg" ? grams / 1000 : 1;
  return {
    peerCount: peers.length,
    min: round(Math.min(...peers) * scale),
    median: round(median(peers) * scale),
    max: round(Math.max(...peers) * scale),
  };
}
