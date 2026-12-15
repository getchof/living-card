// Visitor accounts (optional): username + password, so returning visitors and
// judges can see "My Living Cards", their orders and their waiting list.
// Separate from the staff login. Passwords are hashed with scrypt + salt.
import crypto from "node:crypto";
import { db, newId } from "./db.js";

const COOKIE = "lc_user";
const MAX_AGE_S = 30 * 24 * 3600;
const SECRET = crypto
  .createHash("sha256")
  .update(`living-card-users:${process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || "dev"}`)
  .digest();

export const USERNAME_RE = /^[a-z0-9_.-]{3,24}$/;

export function normalizeUsername(u) {
  return String(u ?? "").trim().toLowerCase();
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [, salt, hash] = String(stored).split(":");
  if (!salt || !hash) return false;
  const test = Buffer.from(hashPassword(password, salt).split(":")[2], "hex");
  const real = Buffer.from(hash, "hex");
  return test.length === real.length && crypto.timingSafeEqual(test, real);
}

const sign = (v) => crypto.createHmac("sha256", SECRET).update(v).digest("base64url");

function readCookie(req) {
  for (const part of (req.headers.cookie || "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === COOKIE) return decodeURIComponent(v.join("="));
  }
  return null;
}

function setSession(req, res, userId) {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE_S);
  const payload = `${userId}.${exp}`;
  const secure = req.secure ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${COOKIE}=${payload}.${sign(payload)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${MAX_AGE_S}${secure}`);
}

/** The signed-in visitor, or null. */
export async function currentUser(req) {
  const token = readCookie(req);
  if (!token) return null;
  const [id, exp, sig] = token.split(".");
  if (!id || !exp || !sig) return null;
  const expected = sign(`${id}.${exp}`);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  if (Number(exp) < Date.now() / 1000) return null;
  return (await db.find("users", (u) => u.id === id)) ?? null;
}

export const publicUser = (u) =>
  u && {
    id: u.id,
    username: u.username,
    displayName: u.displayName || u.username,
    role: u.role || "visitor",
    producerId: u.producerId || null,
    lastContact: u.lastContact || "",
    savedProducerIds: u.savedProducerIds ?? [],
    createdAt: u.createdAt,
  };

/**
 * Create an account and sign in. `beforeCreate` (optional) runs after validation
 * and returns extra fields, e.g. { role: "producer", producerId } for producer sign-up.
 */
export async function signup(req, res, { beforeCreate } = {}) {
  const username = normalizeUsername(req.body?.username);
  const password = String(req.body?.password ?? "");
  const displayName = String(req.body?.displayName ?? "").trim().slice(0, 40);
  if (!USERNAME_RE.test(username)) return res.status(400).json({ error: "Username: 3–24 characters, letters, numbers, . _ or -" });
  if (password.length < 6) return res.status(400).json({ error: "Password must be at least 6 characters" });
  if (await db.find("users", (u) => u.username === username)) return res.status(409).json({ error: "That username is taken" });
  const extra = beforeCreate ? await beforeCreate() : {};
  if (extra?.error) return res.status(400).json({ error: extra.error });
  const user = await db.insert("users", {
    id: newId("usr"),
    username,
    displayName: displayName || username,
    passwordHash: hashPassword(password),
    role: "visitor",
    producerId: null,
    savedProducerIds: [],
    lastContact: "",
    createdAt: new Date().toISOString(),
    ...extra,
  });
  setSession(req, res, user.id);
  res.status(201).json({ user: publicUser(user) });
}

export async function login(req, res) {
  const username = normalizeUsername(req.body?.username);
  const user = await db.find("users", (u) => u.username === username);
  // Same message either way, so usernames can't be probed.
  if (!user || !verifyPassword(req.body?.password ?? "", user.passwordHash)) {
    return res.status(401).json({ error: "Wrong username or password" });
  }
  setSession(req, res, user.id);
  res.json({ user: publicUser(user) });
}

export function logout(_req, res) {
  res.setHeader("Set-Cookie", `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
  res.json({ ok: true });
}
