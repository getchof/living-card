// Helpers: AI agents that work alongside the producer and the Community Connector.
// They never act on their own. Each one prepares something (a message, a story,
// an answer, a warning) and a person approves it; approvals go into an activity log.
import { geminiConfigured, geminiGenerate } from "./gemini.js";
import { priceGuide } from "./pricing.js";

const DAY = 24 * 60 * 60 * 1000;
const en = (o) => o?.en || o?.ar || "";
const ar = (o) => o?.ar || o?.en || "";
const inStock = (p) => p && (p.availability === "in_stock" || p.availability === "low");

/** Harvest messenger: a personal, one-tap message for one reservation whose product is back. */
export function harvestMessage(sub, producer, product, base) {
  const link = product ? `${base}/p/${producer.slug}?order=${encodeURIComponent(product.id)}&src=link` : `${base}/p/${producer.slug}?src=link`;
  const qty = sub.quantity ? `${sub.quantity} × ` : "";
  if (sub.lang === "ar") {
    const what = product ? `${qty}${ar(product.name)}` : "منتجاتنا";
    return `مرحباً! معك ${ar(producer.name)}. ${what} جاهز الآن كما طلبت. اطلب بضغطة واحدة: ${link}`;
  }
  const what = product ? `${qty}${en(product.name)}` : "our products";
  return `Hello! This is ${en(producer.name)}. ${what} is ready now, as you asked. Order in one tap: ${link}`;
}

/**
 * The helper list: everything that needs a person's attention, with what the helper prepared.
 * `rows` are already limited to what this login may see.
 */
export function helperTasks({ producers, products, inquiries, handovers, subscriptions }, base, now = Date.now()) {
  const tasks = [];
  const pages = []; // pages to finish, grouped into one copilot card
  const productsOf = (id) => products.filter((p) => p.producerId === id);
  for (const producer of producers) {
    const mine = productsOf(producer.id);

    // 🌾 Harvest messenger: reservations whose product is back in stock.
    const ready = subscriptions.filter((s) => s.producerId === producer.id && s.status === "waiting")
      .map((s) => ({ s, product: s.productId ? mine.find((p) => p.id === s.productId) : null }))
      .filter(({ s, product }) => (s.productId ? inStock(product) : mine.some(inStock)));
    const byProduct = new Map();
    for (const r of ready) byProduct.set(r.product?.id ?? "", [...(byProduct.get(r.product?.id ?? "") ?? []), r]);
    for (const [productId, list] of byProduct) {
      const product = list[0].product;
      tasks.push({
        id: `harvest:${producer.id}:${productId}`, agent: "harvest", producerId: producer.id, priority: 1,
        product: product ? { id: product.id, name: product.name } : null,
        units: list.reduce((n, r) => n + (r.s.quantity ?? 0), 0),
        messages: list.map(({ s }) => ({ subscriptionId: s.id, contact: s.contact, lang: s.lang ?? "en", quantity: s.quantity ?? 0, text: harvestMessage(s, producer, product, base) })),
      });
    }

    // 🤝 Copilot: questions waiting for a person.
    for (const h of handovers.filter((x) => x.producerId === producer.id && x.status === "open")) {
      tasks.push({ id: `question:${h.id}`, agent: "copilot", kind: "question", producerId: producer.id, priority: 2, handoverId: h.id, question: h.question, lang: h.lang ?? "en", at: h.createdAt });
    }
    // 🤝 Copilot: orders nobody has replied to for a day.
    const late = inquiries.filter((i) => i.producerId === producer.id && i.status === "new" && now - Date.parse(i.createdAt) > DAY);
    if (late.length) tasks.push({ id: `late:${producer.id}`, agent: "copilot", kind: "lateOrders", producerId: producer.id, priority: 2, count: late.length });

    // 📖 Story helper / 🤝 Copilot: what this maker's page is missing.
    const gaps = [];
    if (!en(producer.story).trim()) gaps.push("story");
    if (!(producer.approvedFacts ?? []).length) gaps.push("facts");
    if (!mine.length) gaps.push("products");
    if (!producer.videoUrl) gaps.push("video");
    if (!producer.media?.arMind) gaps.push("card");
    if (!producer.whatsapp) gaps.push("whatsapp");
    // No story yet → the story helper offers an interview. Anything else missing → the copilot's "pages to finish" list.
    if (gaps.includes("story") || gaps.includes("facts")) tasks.push({ id: `gaps:${producer.id}`, agent: "story", kind: "gaps", producerId: producer.id, priority: 1, gaps });
    else if (gaps.length) pages.push({ producerId: producer.id, gaps });

    // 💰 Price check: well below what other producers ask (from the price guide).
    const guide = priceGuide(products, producer.id);
    for (const p of mine) {
      const g = guide[p.id];
      if (g?.status === "ok" && g.diffPct <= -25) {
        tasks.push({ id: `price:${p.id}`, agent: "price", producerId: producer.id, priority: 3, product: { id: p.id, name: p.name, price: p.price, size: p.size }, guide: { min: g.min, max: g.max, median: g.median, unit: g.unit, diffPct: g.diffPct } });
      }
    }
  }
  if (pages.length) tasks.push({ id: "pages", agent: "copilot", kind: "pages", producerId: pages[0].producerId, priority: 3, pages });
  return tasks.sort((a, b) => a.priority - b.priority);
}

export const helpersAiAvailable = () => geminiConfigured();

async function json(system, text, timeoutMs = 30000) {
  const r = await geminiGenerate({
    contents: [{ role: "user", parts: [{ text }] }],
    config: { systemInstruction: system, responseMimeType: "application/json", abortSignal: AbortSignal.timeout(timeoutMs) },
  });
  return JSON.parse(r.text);
}

/** 📖 Story helper: turns five short answers into a draft the producer checks before saving. */
export async function draftStory(producer, answers) {
  const out = await json(
    "You help a small family producer in Al Dhafra, UAE, write the story on their Living Card page. " +
      "Use only what they said; never invent facts, awards, dates or numbers. Keep their voice: warm, plain, first person plural (\"we\"). " +
      "Return JSON: {\"tagline_en\", \"tagline_ar\", \"story_en\", \"story_ar\", \"facts\": [up to 6 short factual sentences in English that a visitor might ask about, such as care, use or how it is made]}. " +
      "Tagline: under 8 words. Story: 3 to 5 sentences. Arabic in natural Gulf-friendly Modern Standard Arabic.",
    JSON.stringify({ producer: en(producer.name), location: producer.location, answers }),
  );
  const s = (v, n) => String(v ?? "").trim().slice(0, n);
  return {
    tagline: { en: s(out.tagline_en, 120), ar: s(out.tagline_ar, 120) },
    story: { en: s(out.story_en, 1500), ar: s(out.story_ar, 1500) },
    facts: (Array.isArray(out.facts) ? out.facts : []).map((f) => s(f, 300)).filter(Boolean).slice(0, 6),
  };
}

/** 🤝 Copilot: a suggested answer to a visitor's question, only from the producer's approved facts. */
export async function suggestAnswer(producer, products, handover) {
  const out = await json(
    "You help a Community Connector answer a visitor's question for a small producer in Al Dhafra, UAE. " +
      "Use only the producer's approved facts and catalogue below. If they don't contain the answer, say so in `answer` and set `ask_producer` to what to ask the producer. " +
      `Write the answer in ${handover.lang === "ar" ? "Arabic" : "English"}, two or three short sentences. Return JSON: {"answer", "ask_producer"}.`,
    JSON.stringify({
      question: handover.question,
      facts: producer.approvedFacts ?? [],
      products: products.map((p) => ({ name: en(p.name), price: p.price, size: p.size, availability: p.availability })),
    }),
  );
  return { answer: String(out.answer ?? "").slice(0, 1500), askProducer: String(out.ask_producer ?? "").slice(0, 500) };
}
