// The Dhafra Run: instead of one courier per order, orders from a town travel
// together on a scheduled day. A Community Connector collects from the producers
// and drives one route to pickup points in the cities.
import crypto from "node:crypto";

// Day of the run, 0 = Sunday … 5 = Friday. Orders need at least MIN_DAYS to be packed.
const RUN_WEEKDAY = Number(process.env.RUN_WEEKDAY ?? 5);
const MIN_DAYS = 2;

export const DELIVERY = ["farm", "pickup", "arranged"];
// City pickup points (a partner shop or café in a real pilot).
export const CITIES = {
  "abu-dhabi": { en: "Abu Dhabi", ar: "أبوظبي" },
  dubai: { en: "Dubai", ar: "دبي" },
  "al-ain": { en: "Al Ain", ar: "العين" },
};

/** The next run date (YYYY-MM-DD, UAE time) that still leaves time to pack. */
export function nextRun(from = new Date()) {
  const uae = new Date(from.getTime() + 4 * 3600 * 1000); // UTC+4, no daylight saving
  const d = new Date(Date.UTC(uae.getUTCFullYear(), uae.getUTCMonth(), uae.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + MIN_DAYS);
  while (d.getUTCDay() !== RUN_WEEKDAY) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

// Short code the visitor and producer both see, without look-alike characters.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const orderCode = () => Array.from(crypto.randomBytes(6), (b) => ALPHABET[b % ALPHABET.length]).join("");
