// "Speak & Snap": turn a product photo + a spoken description into a bilingual
// listing draft, so producers who can't easily type (People of Determination,
// elderly artisans, low literacy) can list products. A person always reviews
// the draft before it's published.
import { geminiGenerate, geminiConfigured } from "./gemini.js";
import { CATEGORIES, categoryOf, gramsOf, latinDigits } from "./pricing.js";

const DRAFT_SCHEMA = {
  type: "object",
  properties: {
    name_en: { type: "string", description: "Short product name in English, include the size if mentioned, e.g. 'Khalas dates – 1 kg box'." },
    name_ar: { type: "string", description: "The same name in natural Arabic." },
    description_en: { type: "string", description: "One or two plain sentences in English, only facts the producer said or that are visible in the photo." },
    description_ar: { type: "string", description: "The same description in natural Arabic." },
    category: { type: "string", enum: Object.keys(CATEGORIES) },
    size: { type: "string", description: "Size or weight if stated, like '1 kg', '500 g', '750 ml'; empty string if unknown." },
    price_aed: { type: "number", description: "Price in AED only if the producer said one; otherwise 0." },
    approved_fact: { type: "string", description: "One useful fact for customers from what the producer said (storage, how it's made, how to use). Empty if none." },
  },
  required: ["name_en", "name_ar", "description_en", "description_ar", "category", "size", "price_aed", "approved_fact"],
  additionalProperties: false,
};

const PROMPT = `You help a local producer in Al Dhafra, UAE, list a product on a small marketplace.
The producer may be a Person of Determination or an elderly artisan, and described the product by voice; the transcript can be informal, in Arabic, English or a mix, and may contain speech-recognition mistakes.
Write a clear, honest listing in both English and Arabic. Use only what the producer said and what is visible in the photo. Do not invent health claims, awards, origins or prices. Keep it warm and simple.

The producer's words come first. If the photo and the description disagree (for example the photo shows a reused jar or only the packaging), describe the product the producer talked about and use the photo only for extra visible details.
Always capture a size, weight or volume if the producer said one, in any form (Arabic or Western digits, or words like "كيلو واحد" or "half a kilo"), and write it as e.g. "1 kg", "500 g", "750 ml".`;

async function draftWithGemini({ transcript, imageBase64, imageType }) {
  const parts = [];
  if (imageBase64) parts.push({ inlineData: { data: imageBase64, mimeType: imageType || "image/jpeg" } });
  parts.push({ text: `Producer's description (transcript):\n"""${transcript || "(no description, use the photo)"}"""` });
  const res = await geminiGenerate({
    contents: [{ role: "user", parts }],
    config: {
      systemInstruction: PROMPT,
      responseMimeType: "application/json",
      responseJsonSchema: DRAFT_SCHEMA,
      abortSignal: AbortSignal.timeout(30_000),
    },
  });
  const d = JSON.parse(String(res.text).trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  if (!d.name_en || !CATEGORIES[d.category]) throw new Error("Incomplete draft");
  return d;
}

// Works without any AI: keeps the producer's own words and guesses category/size.
function offlineDraft(transcript) {
  const text = String(transcript || "").trim();
  const first = text.split(/[.!?؟\n]/)[0].trim().slice(0, 60) || "New product";
  const fake = { name: { en: text, ar: text } };
  const grams = gramsOf({ name: { en: text } });
  const price = latinDigits(text).match(/(\d+(?:\.\d+)?)\s*(?:aed|dhs?|dirhams?|درهم|دراهم)/i);
  return {
    name_en: first,
    name_ar: first,
    description_en: text,
    description_ar: text,
    category: categoryOf(fake) || "other",
    size: grams ? (grams >= 1000 ? `${grams / 1000} kg` : `${grams} g`) : "",
    price_aed: price ? Number(price[1]) : 0,
    approved_fact: "",
  };
}

/** @returns {Promise<object>} draft + mode ("gemini" | "offline") */
export async function draftListing({ transcript, imageBase64, imageType }) {
  if (geminiConfigured()) {
    try {
      return { ...(await draftWithGemini({ transcript, imageBase64, imageType })), mode: "gemini" };
    } catch (err) {
      console.warn("Speak & Snap: Gemini draft failed, using offline draft:", err.message);
    }
  }
  return { ...offlineDraft(transcript), mode: "offline" };
}
