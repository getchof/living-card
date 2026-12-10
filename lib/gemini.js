// Shared Gemini client with fallback: the free tier sometimes answers
// 503 "high demand" or 429 "rate limit". Try the main model, then backup models,
// before the caller falls back to its offline mode.
import { GoogleGenAI } from "@google/genai";

const MODELS = [
  process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  ...(process.env.GEMINI_FALLBACK_MODELS ?? "gemini-3.5-flash,gemini-3.1-flash-lite").split(","),
]
  .map((m) => m.trim())
  .filter((m, i, all) => m && all.indexOf(m) === i);

const RETRYABLE = [404, 429, 500, 503, 504];
let client = null;

export const geminiConfigured = () => Boolean(process.env.GEMINI_API_KEY);

/** generateContent with automatic model fallback. `request` is everything except `model`. */
export async function geminiGenerate(request) {
  client ??= new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    ...(process.env.GEMINI_BASE_URL ? { httpOptions: { baseUrl: process.env.GEMINI_BASE_URL } } : {}),
  });
  let lastErr;
  for (const model of MODELS) {
    try {
      return await client.models.generateContent({ ...request, model });
    } catch (err) {
      lastErr = err;
      const status = err?.status ?? Number(String(err?.message).match(/"code":\s*(\d{3})/)?.[1]);
      if (!RETRYABLE.includes(status)) throw err;
      console.warn(`Gemini ${model} unavailable (${status}), trying next model`);
    }
  }
  throw lastErr;
}
