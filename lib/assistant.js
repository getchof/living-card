// The Living Card assistant.
// One central service, scoped per producer: it answers ONLY from that
// producer's approved facts + catalogue, and flags a human handover
// (to the Community Connector) when the answer isn't in that material.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";

const AnswerSchema = z.object({
  answer: z.string(),
  needs_human: z.boolean(),
  recommended_product_ids: z.array(z.string()),
});

const hasCredentials = () =>
  Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

let client = null;
const getClient = () => (client ??= new Anthropic());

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

Reply in the visitor's language (the request tells you which). Keep answers to two to four short sentences, warm and plain, with no markdown.

${knowledgeBlock(producer, products)}`;
}

// Offline fallback so the demo works without an API key or network:
// keyword overlap against the approved facts. Clearly labelled as such.
function offlineAnswer(producer, products, question, lang) {
  const words = question
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 2);
  const scored = producer.approvedFacts
    .map((fact) => {
      const f = fact.toLowerCase();
      return { fact, score: words.filter((w) => f.includes(w) || f.includes(w.replace(/s$/, ""))).length };
    })
    .sort((a, b) => b.score - a.score);
  const recommended = products
    .filter((p) => words.some((w) => p.name.en.toLowerCase().includes(w)))
    .map((p) => p.id);
  if (!scored.length || scored[0].score === 0) {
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
 * @param {"en"|"ar"} lang
 */
export async function ask(producer, products, history, lang = "en") {
  const question = history.at(-1)?.content ?? "";
  if (!hasCredentials()) return offlineAnswer(producer, products, question, lang);

  const messages = history.slice(-10).map((m) => ({ role: m.role, content: String(m.content).slice(0, 2000) }));
  messages[messages.length - 1] = {
    role: "user",
    content: `(Visitor language: ${lang === "ar" ? "Arabic" : "English"})\n${messages.at(-1).content}`,
  };

  try {
    const response = await getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 2000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(AnswerSchema) },
      system: [{ type: "text", text: systemPrompt(producer, products), cache_control: { type: "ephemeral" } }],
      messages,
    });

    if (response.stop_reason === "refusal" || !response.parsed_output) {
      return { ...offlineAnswer(producer, products, "", lang), mode: "claude" };
    }
    const validIds = new Set(products.map((p) => p.id));
    const out = response.parsed_output;
    return {
      answer: out.answer,
      needs_human: out.needs_human,
      recommended_product_ids: out.recommended_product_ids.filter((id) => validIds.has(id)),
      mode: "claude",
    };
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError || err instanceof Anthropic.APIConnectionError) {
      console.warn("Assistant unavailable, using offline mode:", err.message);
    } else if (err instanceof Anthropic.APIError) {
      console.error("Claude API error:", err.status, err.message);
    } else {
      console.error("Assistant error:", err);
    }
    return offlineAnswer(producer, products, question, lang);
  }
}
