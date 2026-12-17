// The Living Card assistant.
// One central service, scoped per producer: it answers ONLY from that
// producer's approved facts + catalogue, and flags a human handover
// (to the Community Connector) when the answer isn't in that material.
//
// Providers, tried in order (AI_PROVIDERS, default "gemini,grok"):
//   gemini  – Google Gemini via @google/genai (GEMINI_API_KEY)
//   grok    – xAI Grok via REST Responses API (XAI_API_KEY)
// If none is configured or all fail, it falls back to offline keyword matching.
import { geminiGenerate } from "./gemini.js";

const GROK_MODEL = process.env.GROK_MODEL || "grok-4.20-0309-non-reasoning";
const XAI_BASE_URL = (process.env.XAI_BASE_URL || "https://api.x.ai/v1").replace(/\/$/, "");
const TIMEOUT_MS = 20_000;

const ANSWER_SCHEMA = {
  type: "object",
  properties: {
    answer: { type: "string", description: "Reply to the visitor, 2-4 short sentences, no markdown." },
    needs_human: { type: "boolean", description: "True if the approved information does not answer the question." },
    recommended_product_ids: { type: "array", items: { type: "string" }, description: "Catalogue ids mentioned or suggested." },
  },
  required: ["answer", "needs_human", "recommended_product_ids"],
  additionalProperties: false,
};

const AVAILABILITY = { in_stock: "in stock", low: "low stock", out: "out of stock" };

function knowledgeBlock(producer, products) {
  const facts = producer.approvedFacts.map((f, i) => `${i + 1}. ${f}`).join("\n");
  const catalogue = products
    .map(
      (p) =>
        `- id=${p.id} | ${p.name.en} / ${p.name.ar} | ${p.price} ${p.currency} | ${AVAILABILITY[p.availability] ?? p.availability} | ${p.description.en}`,
    )
    .join("\n");
  return `<producer>
Name: ${producer.name.en} / ${producer.name.ar}
Location: ${producer.location}
Story: ${producer.story.en}
</producer>

<approved_facts>
${facts || "(none yet)"}
</approved_facts>

<catalogue>
${catalogue || "(no products yet)"}
</catalogue>`;
}

function systemPrompt(producer, products) {
  return `You are the Living Card assistant for one local producer in Al Dhafra, UAE. Visitors reach you by scanning the producer's card, at the festival or months later at home.

Answer only from the producer information below. It has been approved by the producer, so it is the only source you may state as fact. If the answer isn't there (a price that isn't listed, a delivery date, a custom order, a health claim, anything about another business), say plainly that you'll pass the question to the producer's team, and set needs_human to true. Don't guess and don't fill gaps from general knowledge.

When a visitor wants to buy or reorder, point them to the "Order again" button; you can't take orders or payments yourself. If a product is out of stock, say so and suggest an in-stock alternative from the catalogue when one fits.

Put the ids of any catalogue products you mention or suggest in recommended_product_ids (empty list otherwise).

Reply in the visitor's language (the request tells you which). Keep answers to two to four short sentences, warm and plain, with no markdown. Respond with JSON matching the schema.

${knowledgeBlock(producer, products)}`;
}

// ---------- Providers ----------

async function askGemini(system, messages) {
  const response = await geminiGenerate({
    contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
    config: {
      systemInstruction: system,
      responseMimeType: "application/json",
      responseJsonSchema: ANSWER_SCHEMA,
      abortSignal: AbortSignal.timeout(TIMEOUT_MS),
    },
  });
  return response.text;
}

async function askGrok(system, messages) {
  const res = await fetch(`${XAI_BASE_URL}/responses`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.XAI_API_KEY}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      model: GROK_MODEL,
      input: [{ role: "system", content: system }, ...messages],
      text: { format: { type: "json_schema", name: "living_card_answer", schema: ANSWER_SCHEMA, strict: true } },
      store: false,
    }),
  });
  if (!res.ok) throw new Error(`xAI ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  if (typeof data.output_text === "string") return data.output_text;
  for (const item of data.output ?? []) {
    for (const part of item.content ?? []) if (part.type === "output_text" && part.text) return part.text;
  }
  throw new Error("xAI response had no text output");
}

const PROVIDERS = {
  gemini: { configured: () => Boolean(process.env.GEMINI_API_KEY), call: askGemini },
  grok: { configured: () => Boolean(process.env.XAI_API_KEY), call: askGrok },
};

const providerOrder = () =>
  (process.env.AI_PROVIDERS || "gemini,grok")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((name) => PROVIDERS[name]?.configured());

export function aiStatus() {
  const order = providerOrder();
  return order.length ? order.join(" → ") + " → offline" : "offline keyword mode (set GEMINI_API_KEY and/or XAI_API_KEY)";
}

// Parse and validate the model's JSON; anything malformed counts as a failure.
function parseAnswer(text, products) {
  const cleaned = String(text).trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  const out = JSON.parse(cleaned);
  if (typeof out.answer !== "string" || !out.answer.trim() || typeof out.needs_human !== "boolean") {
    throw new Error("Answer JSON missing required fields");
  }
  const validIds = new Set(products.map((p) => p.id));
  return {
    answer: out.answer.trim(),
    needs_human: out.needs_human,
    recommended_product_ids: (Array.isArray(out.recommended_product_ids) ? out.recommended_product_ids : []).filter((id) =>
      validIds.has(id),
    ),
  };
}

// ---------- Offline fallback ----------
// Keyword overlap against the approved facts, so the demo works with no key or
// no network. Clearly labelled as such in the UI. A wrong answer is worse than a
// handover, so one shared word ("month") is not enough: at least half of the
// question's meaningful words must appear in the fact.
const STOPWORDS = new Set(
  ("the and for are was you your can could does did how what when where which who why will would should with from this that these those " +
    "have has had get about please there they them its our any some not but " +
    "كيف هل ما ماذا من في على الى إلى عن هذا هذه ذلك متى أين كم هو هي يمكن يمكنني لي مع أو").split(" "),
);
const tokens = (text) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w))
    .map((w) => w.replace(/^(?:وال|بال|ال)(?=.{3})/, ""));
// Same word, allowing for endings: store/storage, deliver/delivery, date/dates.
const sameWord = (a, b) => {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 4 && long.startsWith(short.slice(0, Math.max(4, short.length - 1)));
};

export function offlineAnswer(producer, products, question, lang) {
  const words = [...new Set(tokens(question))];
  const facts = producer.approvedFacts.map((fact) => ({ fact, words: tokens(fact) }));
  const has = (f, w) => f.words.some((x) => sameWord(w, x));
  // Words found in most facts ("dates" on a date farm) say nothing about the topic.
  const topic = words.filter((w) => facts.length < 3 || facts.filter((f) => has(f, w)).length <= facts.length / 2);
  const scored = facts
    .map((f) => ({ fact: f.fact, score: topic.length ? topic.filter((w) => has(f, w)).length / topic.length : 0 }))
    .sort((a, b) => b.score - a.score);
  const recommended = products
    .filter((p) => words.some((w) => p.name.en.toLowerCase().includes(w)))
    .map((p) => p.id);
  if (!scored.length || scored[0].score < 0.5) {
    return {
      answer:
        lang === "ar"
          ? "لا أملك هذه المعلومة بعد. سأحوّل سؤالك إلى فريق المنتج ليرد عليك."
          : "I don't have that information yet. I'll pass your question to the producer's team so they can reply.",
      needs_human: true,
      recommended_product_ids: recommended,
      mode: "offline",
    };
  }
  return { answer: scored[0].fact, needs_human: false, recommended_product_ids: recommended, mode: "offline" };
}

/**
 * @param {object} producer
 * @param {object[]} products
 * @param {{role: "user"|"assistant", content: string}[]} history  last turn is the visitor's question
 * @param {string} lang  "en", "ar", or the name of another language the visitor chose
 */
export async function ask(producer, products, history, lang = "en") {
  const question = history.at(-1)?.content ?? "";
  const messages = history.slice(-10).map((m) => ({ role: m.role, content: String(m.content).slice(0, 2000) }));
  messages[messages.length - 1] = {
    role: "user",
    content: `(Visitor language: ${lang === "ar" ? "Arabic" : lang === "en" ? "English" : lang})\n${messages.at(-1).content}`,
  };
  const system = systemPrompt(producer, products);

  for (const name of providerOrder()) {
    try {
      const text = await PROVIDERS[name].call(system, messages);
      return { ...parseAnswer(text, products), mode: name };
    } catch (err) {
      console.warn(`Assistant provider "${name}" failed, trying next:`, err.message);
    }
  }
  return offlineAnswer(producer, products, question, lang === "ar" ? "ar" : "en");
}
