// Minimal staff login for the dashboard: one shared password (ADMIN_PASSWORD),
// a signed, HTTP-only session cookie, and a tiny per-IP rate limiter.
import crypto from "node:crypto";

const DEV_PASSWORD = "dhafra-demo";
export const PASSWORD = process.env.ADMIN_PASSWORD || DEV_PASSWORD;
export const usingDevPassword = !process.env.ADMIN_PASSWORD;
// On a public deployment the well-known dev password must never work.
export const loginDisabled = usingDevPassword && Boolean(process.env.VERCEL || process.env.NODE_ENV === "production");

const SECRET = crypto.createHash("sha256").update(`living-card:${process.env.SESSION_SECRET || PASSWORD}`).digest();
const COOKIE = "lc_session";
const MAX_AGE_S = 7 * 24 * 3600;

const sign = (value) => crypto.createHmac("sha256", SECRET).update(value).digest("base64url");

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function readCookie(req, name) {
  const raw = req.headers.cookie || "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

export function isAuthed(req) {
  const token = readCookie(req, COOKIE);
  if (!token) return false;
  const [exp, sig] = token.split(".");
  return Boolean(exp && sig) && safeEqual(sig, sign(exp)) && Number(exp) > Date.now() / 1000;
}

export function login(req, res) {
  if (loginDisabled) return res.status(503).json({ error: "Login is disabled until ADMIN_PASSWORD is set on the server." });
  if (!safeEqual(req.body?.password ?? "", PASSWORD)) return res.status(401).json({ error: "Wrong password" });
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE_S);
  const secure = req.secure ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${COOKIE}=${exp}.${sign(exp)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${MAX_AGE_S}${secure}`);
  res.json({ ok: true });
}

export function logout(_req, res) {
  res.setHeader("Set-Cookie", `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
  res.json({ ok: true });
}

export function requireAuth(req, res, next) {
  if (isAuthed(req)) return next();
  res.status(401).json({ error: "Login required" });
}

/** Fixed-window limiter: `max` requests per `windowMs` per IP per bucket. */
export function rateLimit(bucket, max, windowMs = 60_000) {
  const hits = new Map();
  setInterval(() => hits.clear(), windowMs).unref();
  return (req, res, next) => {
    const key = `${bucket}:${req.ip}`;
    const n = (hits.get(key) || 0) + 1;
    hits.set(key, n);
    if (n > max) return res.status(429).json({ error: "Too many requests, please wait a minute." });
    next();
  };
}
