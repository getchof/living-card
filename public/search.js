// Forgiving search for the home page: small typos, plurals, Arabic spelling
// variants, and words that mean the same thing in English and Arabic.
// No server and no AI, so it is instant and works the same every time.

// Groups of words that mean the same thing. Searching any word finds the others.
const SYNONYMS = [
  ["date", "dates", "tamr", "tamar", "tmr", "تمر", "تمور", "رطب", "rutab", "ratab"],
  ["khalas", "khlas", "khalass", "خلاص"],
  ["fard", "فرض"],
  ["medjool", "majhool", "mejdool", "مجهول", "مجدول"],
  ["sukkari", "sukari", "سكري"],
  ["paste", "dibs", "syrup", "molasses", "معجون", "دبس"],
  ["honey", "asal", "عسل"],
  ["sidr", "سدر"],
  ["samar", "سمر"],
  ["sadu", "al sadu", "سدو", "السدو", "weaving", "woven", "weave", "نسيج"],
  ["cushion", "pillow", "وسادة", "مخدة"],
  ["bag", "handbag", "حقيبة", "شنطة"],
  ["rug", "carpet", "mat", "سجادة", "بساط"],
  ["basket", "khoos", "khoos", "palm leaf", "خوص", "سلة"],
  ["embroidery", "talli", "تلي", "تطريز"],
  ["craft", "crafts", "handmade", "handicraft", "حرف", "حرفة", "يدوي"],
  ["oud", "agarwood", "عود"],
  ["bukhoor", "bakhoor", "incense", "بخور"],
  ["perfume", "attar", "عطر", "عطور"],
  ["ghee", "samn", "سمن"],
  ["butter", "زبدة"],
  ["milk", "حليب", "laban", "لبن"],
  ["camel", "ناقة", "إبل", "ابل", "جمل"],
  ["cheese", "جبن", "جبنة"],
  ["spice", "spices", "bharat", "بهارات", "توابل"],
  ["saffron", "زعفران"],
  ["cardamom", "هيل", "حبهان"],
  ["coffee", "gahwa", "qahwa", "kahwa", "قهوة"],
  ["tea", "chai", "شاي"],
  ["bread", "khubz", "خبز", "regag", "رقاق"],
  ["luqaimat", "lugaimat", "لقيمات"],
  ["sweet", "sweets", "dessert", "حلويات", "حلو"],
  ["mango", "mangoes", "mangos", "مانجو", "منجا", "مانجا"],
  ["lemon", "lime", "ليمون", "لومي"],
  ["vegetable", "vegetables", "veg", "خضار", "خضروات"],
  ["fruit", "fruits", "فاكهة", "فواكه"],
  ["fresh", "طازج", "طازجة"],
  ["farm", "مزرعة", "عزبة"],
  ["liwa", "ليوا"],
  ["madinat zayed", "zayed city", "مدينة زايد"],
  ["ghayathi", "غياثي"],
  ["ruwais", "الرويس", "رويس"],
  ["mirfa", "المرفأ", "مرفأ"],
  ["dhafra", "al dhafra", "الظفرة", "ظفرة"],
];

/** Lower case, no Arabic diacritics or tatweel, one spelling for alef/ya/ta marbuta, Arabic digits as 0–9. */
export function normalize(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
}

// Reduce a word to a common form: "dates" → "date", "التمر" → "تمر", "berries" → "berry".
function stem(w) {
  if (/[؀-ۿ]/.test(w)) return w.length > 4 && /^(وال|بال|فال|كال|ال)/.test(w) ? w.replace(/^(وال|بال|فال|كال|ال)/, "") : w;
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(ches|shes|oes|xes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

export const words = (text) => normalize(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(stem);

// Each word → every word it can stand for (itself plus its synonym group).
// Two-word entries ("al dhafra") stay whole, so "al" alone never stands for anything.
const GROUP = new Map();
for (const group of SYNONYMS) {
  const all = [...new Set(group.map((s) => words(s).join(" ")))];
  for (const w of all) GROUP.set(w, [...new Set([...(GROUP.get(w) ?? []), ...all])]);
}
const PHRASES = [...GROUP.keys()].filter((k) => k.includes(" "));
// Does the producer's text contain this word or phrase?
const has = (idx, w) => (w.includes(" ") ? idx.joined.includes(` ${w} `) : idx.set.has(w));

/** How far apart two words are: insertions, deletions, substitutions and swapped neighbours. */
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1);
      cur.push(d);
      best = Math.min(best, d);
    }
    if (best > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}
// Short words must be exact; longer words may have one or two mistakes.
const allowed = (w) => (w.length <= 3 ? 0 : w.length <= 6 ? 1 : 2);

/** Searchable words of one producer: names, tagline, place, products. */
export function indexOf(p) {
  const text = [p.name?.en, p.name?.ar, p.tagline?.en, p.tagline?.ar, p.location,
    ...(p.products ?? []).flatMap((x) => [x.name?.en, x.name?.ar, x.description?.en, x.description?.ar, x.category?.replace(/-/g, " ")])].join(" ");
  const list = words(text);
  return { set: new Set(list), list: [...new Set(list)], joined: ` ${list.join(" ")} ` };
}

// How well one query word matches: 3 exact, 2 synonym or start of a word, 1 close spelling, 0 no match.
function wordScore(q, idx) {
  if (idx.set.has(q)) return 3;
  const alts = GROUP.get(q) ?? [];
  if (alts.some((a) => has(idx, a))) return 2;
  if (q.length >= 3 && idx.list.some((w) => w.startsWith(q))) return 2;
  const max = allowed(q);
  if (!max) return 0;
  // A typo of the word itself, or of one of its synonyms ("khals" → khalas, "hony" → honey).
  for (const w of idx.list) {
    if (distance(q, w, max) <= max) return 1;
  }
  for (const [key, group] of GROUP) {
    if (!key.includes(" ") && distance(q, key, max) <= max && group.some((a) => has(idx, a))) return 1;
  }
  return 0;
}

/**
 * Score of a producer for a query: 0 when any word is missing, higher is better.
 * Every word has to match something (exactly, by meaning, or with a small typo).
 */
export function score(query, idx) {
  let qs = words(query);
  if (!qs.length) return 1;
  let total = 0;
  // Known phrases first, so "madinat zayed" counts as one idea.
  const q = ` ${qs.join(" ")} `;
  for (const ph of PHRASES) {
    if (!q.includes(` ${ph} `)) continue;
    const hit = GROUP.get(ph).some((a) => has(idx, a));
    if (!hit) return 0;
    total += 3;
    const parts = ph.split(" ");
    qs = qs.filter((w) => !parts.includes(w));
  }
  for (const w of qs) {
    const s = wordScore(w, idx);
    if (!s) return 0;
    total += s;
  }
  return total;
}
