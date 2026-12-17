// "Other language": translate the visitor page into any language with the AI.
// Arabic and English stay hand-written; every other language is translated on
// request and cached, so the next visitor in that language gets it instantly.
import crypto from "node:crypto";
import { db } from "./db.js";
import { geminiConfigured, geminiGenerate } from "./gemini.js";

const MAX_KEYS = 400;
const MAX_CHARS = 40000;

/** A language name such as "Hindi" or "Tagalog": letters, spaces and a few marks only. */
export function cleanLanguage(v) {
  const s = String(v ?? "").trim().replace(/\s+/g, " ");
  return /^[\p{L}\p{M} ().'-]{2,40}$/u.test(s) ? s : null;
}

/** Validates {key: text} and returns a clean copy, or null if it is too big or malformed. */
export function cleanTexts(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const entries = Object.entries(v).filter(([k, s]) => typeof s === "string" && s.trim() && k.length <= 80);
  if (!entries.length || entries.length > MAX_KEYS) return null;
  if (entries.reduce((n, [, s]) => n + s.length, 0) > MAX_CHARS) return null;
  return Object.fromEntries(entries);
}

export const translationAvailable = () => geminiConfigured();

/**
 * Translates the values of `texts` from English into `language`. Keys are kept.
 * Results are cached by language and content. Missing keys fall back to English.
 */
export async function translateTexts(language, texts) {
  const id = "tr_" + crypto.createHash("sha1").update("v2\n" + language.toLowerCase() + "\n" + JSON.stringify(texts)).digest("hex").slice(0, 24);
  const cached = await db.find("translations", (r) => r.id === id);
  if (cached) return { texts: cached.texts, cached: true };

  const response = await geminiGenerate({
    contents: [{ role: "user", parts: [{ text: JSON.stringify(texts) }] }],
    config: {
      systemInstruction:
        `Translate the values of this JSON object from English into ${language}. ` +
        "It is the page of a small family producer in Al Dhafra, UAE, seen by a festival visitor. " +
        "Keep every key exactly. Keep emoji, numbers, prices, currency codes (AED), {placeholders}, web addresses and phone numbers unchanged. " +
        `Write names of people, farms and places in the script of ${language} (transliterate them, e.g. Al Dhafra, Liwa, Ghayathi); never leave Arabic script in a language that doesn't use it. ` +
        "Use plain, warm, everyday words. Return only the JSON object.",
      responseMimeType: "application/json",
      abortSignal: AbortSignal.timeout(45000),
    },
  });
  let out;
  try {
    out = JSON.parse(response.text);
  } catch {
    throw new Error("The translation came back unreadable");
  }
  const result = {};
  for (const [k, en] of Object.entries(texts)) result[k] = typeof out?.[k] === "string" && out[k].trim() ? out[k] : en;
  await db.insert("translations", { id, language, texts: result, at: new Date().toISOString() });
  return { texts: result, cached: false };
}
