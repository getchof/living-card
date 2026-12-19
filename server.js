import express from "express";
import fs from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
import { db, newId, slugify, UPLOAD_DIR } from "./lib/db.js";
import { ask, aiStatus } from "./lib/assistant.js";
import { login, logout, isAuthed, rateLimit, usingDevPassword, loginDisabled } from "./lib/auth.js";
import { blobEnabled, blobUploadRoute, isBlobUrl, UPLOAD_KINDS, PRODUCER_KINDS } from "./lib/storage.js";
import { CATEGORIES, MIN_PEERS, priceGuide, marketRange } from "./lib/pricing.js";
import { draftListing } from "./lib/listing.js";
import { CITIES, DELIVERY, nextRun, orderCode } from "./lib/run.js";
import crypto from "node:crypto";
import { cleanLanguage, cleanTexts, translateTexts, translationAvailable } from "./lib/translate.js";
import { helperTasks, draftStory, suggestAnswer, helpersAiAvailable } from "./lib/helpers.js";
import { currentUser, publicUser, signup as userSignup, login as userLogin, logout as userLogout } from "./lib/users.js";

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.resolve("public");

app.set("trust proxy", 1); // correct https/IP behind Vercel, Render, ngrok, etc.
// Small JSON bodies everywhere, except Speak & Snap which carries a photo (it sets its own limit).
const smallJson = express.json({ limit: "300kb" });
app.use((req, res, next) => (req.path.startsWith("/api/admin/listing-draft/") ? next() : smallJson(req, res, next)));
// Locally Express serves public/; on Vercel the CDN does (express.static is ignored there).
app.use(express.static(PUBLIC, { extensions: ["html"] }));
if (!blobEnabled) app.use("/uploads", express.static(UPLOAD_DIR, { maxAge: "1h" }));

const now = () => new Date().toISOString();
const baseUrl = (req) => process.env.PUBLIC_BASE_URL?.replace(/\/$/, "") || `${req.protocol}://${req.get("host")}`;
const SOURCES = new Set(["card", "pack", "link", "ar", "share", "gift", "poster", "status"]);
const AVAIL = new Set(["in_stock", "low", "out"]);
// Wrap async handlers so a rejected promise reaches the error handler.
const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const bilingual = (v, fallback = "") =>
  typeof v === "string" ? { en: v, ar: v } : { en: v?.en ?? fallback, ar: v?.ar || v?.en || fallback };

// International digits for wa.me links: 050 123 4567 → 971501234567, 00971… → 971…
function waDigits(v) {
  let d = String(v || "").replace(/[^\d]/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  else if (/^05\d{8}$/.test(d)) d = `971${d.slice(1)}`;
  return d;
}

const productsOf = (producerId) => db.filter("products", (p) => p.producerId === producerId);
const bySlug = (slug) => db.find("producers", (p) => p.slug === slug);

// ---------- Access: staff (admin password) see everything; producer accounts only their own ----------
async function resolveAccess(req) {
  if (isAuthed(req)) return { staff: true };
  const u = await currentUser(req);
  if (u?.role === "producer" && u.producerId) return { staff: false, producerId: u.producerId, user: u };
  return null;
}
const requireAccess = (req, res, next) =>
  resolveAccess(req)
    .then((a) => (a ? ((req.access = a), next()) : res.status(401).json({ error: "Login required" })))
    .catch(next);
const requireStaff = (req, res, next) => (isAuthed(req) ? ((req.access = { staff: true }), next()) : res.status(401).json({ error: "Staff login required" }));
const owns = (req, producerId) => Boolean(req.access?.staff || (req.access && req.access.producerId === producerId));
// Filter a list to what this login may see.
const visible = (req, rows) => (req.access?.staff ? rows : rows.filter((r) => r.producerId === req.access?.producerId));

async function requireProducer(req, res) {
  const key = req.params.slug;
  const producer = (await bySlug(key)) || (await db.find("producers", (p) => p.id === key));
  if (!producer) {
    res.status(404).json({ error: "Producer not found" });
    return null;
  }
  // On protected routes, a producer account may only act on its own producer.
  if (req.access && !owns(req, producer.id)) {
    res.status(403).json({ error: "This isn't your producer" });
    return null;
  }
  return producer;
}

async function requireOwnProduct(req, res) {
  const product = await db.find("products", (p) => p.id === req.params.id);
  if (!product) return void res.status(404).json({ error: "Product not found" });
  if (!owns(req, product.producerId)) return void res.status(403).json({ error: "This isn't your product" });
  return product;
}

function toVtt(text) {
  const t = String(text || "").replace(/\r\n/g, "\n").trim();
  if (!t) return "";
  return t.startsWith("WEBVTT") ? t : `WEBVTT\n\n${t}`;
}

// Media the browser must read pixels/bytes from (canvas, MindAR) is served same-origin.
const PROXIED = ["artwork", "arFront", "arMind"];
function publicMedia(p) {
  const media = { ...(p.media ?? {}) };
  for (const k of PROXIED) {
    if (media[k] && isBlobUrl(media[k])) media[k] = `/api/media/${p.slug}/${k}?v=${encodeURIComponent(media[k].slice(-12))}`;
  }
  return media;
}

// ---------- Pages (local; on Vercel see vercel.json rewrites) ----------
app.get("/p/:slug", (_req, res) => res.sendFile(path.join(PUBLIC, "p.html")));
app.get("/card/:slug", (_req, res) => res.sendFile(path.join(PUBLIC, "card.html")));
app.get("/poster/:slug", (_req, res) => res.sendFile(path.join(PUBLIC, "poster.html")));
app.get("/stock/:key", (_req, res) => res.sendFile(path.join(PUBLIC, "stock.html")));
app.get("/ar/:slug", (_req, res) => res.sendFile(path.join(PUBLIC, "ar.html")));

// ---------- Auth ----------
app.post("/api/login", rateLimit("login", 10), login);
app.post("/api/logout", logout);
app.get("/api/me", h(async (req, res) => {
  const access = await resolveAccess(req);
  res.json({
    authed: Boolean(access),
    role: access ? (access.staff ? "staff" : "producer") : null,
    producerId: access?.producerId ?? null,
    username: access?.user?.username ?? null,
    devPassword: usingDevPassword && !loginDisabled,
    loginDisabled,
    uploadMode: blobEnabled ? "blob" : "local",
  });
}));

// ---------- QR codes ----------
// Same producer page for every QR; ?src= tells us whether it was the card or the packaging.
app.get("/qr/:slug.svg", h(async (req, res) => {
  const producer = await bySlug(req.params.slug);
  if (!producer) return res.status(404).end();
  const src = SOURCES.has(req.query.src) ? req.query.src : "card";
  const url = `${baseUrl(req)}/p/${producer.slug}?src=${src}`;
  const svg = await QRCode.toString(url, { type: "svg", errorCorrectionLevel: "M", margin: 1 });
  res.type("image/svg+xml").send(svg);
}));

// ---------- Producers & products (public read) ----------
async function publicProducer(p) {
  const connector = await db.find("connectors", (c) => c.id === p.connectorId);
  const { subtitles, stockKey, ...rest } = p;
  return {
    ...rest,
    media: publicMedia(p),
    subtitleLangs: Object.keys(subtitles ?? {}).filter((k) => subtitles[k]),
    products: await productsOf(p.id),
    connector: connector ? { name: connector.name } : null,
  };
}

// Public list: only approved producers (self-registered ones wait for staff approval).
app.get("/api/producers", h(async (_req, res) => {
  res.json(await Promise.all((await db.all("producers")).filter((p) => p.approved !== false).map(publicProducer)));
}));

app.get("/api/producers/:slug", h(async (req, res) => {
  const producer = await requireProducer(req, res);
  if (producer) res.json(await publicProducer(producer));
}));

app.get("/api/producers/:slug/subtitles/:lang.vtt", h(async (req, res) => {
  const producer = await requireProducer(req, res);
  if (!producer) return;
  const vtt = toVtt(producer.subtitles?.[req.params.lang]);
  if (!vtt) return res.status(404).end();
  res.type("text/vtt").send(vtt);
}));

// Same-origin proxy for Blob-hosted artwork / AR files (small; needed for canvas + MindAR).
app.get("/api/media/:slug/:kind", h(async (req, res) => {
  const producer = await requireProducer(req, res);
  if (!producer) return;
  const url = producer.media?.[req.params.kind];
  if (!PROXIED.includes(req.params.kind) || !url) return res.status(404).end();
  if (!isBlobUrl(url)) return res.redirect(url);
  const upstream = await fetch(url);
  if (!upstream.ok) return res.status(502).end();
  res.set("Content-Type", upstream.headers.get("content-type") || "application/octet-stream");
  res.set("Cache-Control", "public, max-age=3600");
  res.send(Buffer.from(await upstream.arrayBuffer()));
}));

// ---------- Producers & products (staff) ----------
app.get("/api/admin/producers/:slug", requireAccess, h(async (req, res) => {
  const producer = await requireProducer(req, res);
  if (producer) res.json({ ...(await publicProducer(producer)), subtitles: producer.subtitles ?? { en: "", ar: "" } });
}));

app.post("/api/producers", requireStaff, h(async (req, res) => {
  const b = req.body || {};
  const nameEn = (b.name?.en ?? b.name ?? "").trim();
  if (!nameEn) return res.status(400).json({ error: "Producer name is required" });
  let slug = slugify(b.slug || nameEn);
  while (await bySlug(slug)) slug = `${slugify(nameEn)}-${Math.floor(Math.random() * 900 + 100)}`;
  const producer = await db.insert("producers", {
    id: newId("pro"),
    slug,
    isSample: Boolean(b.isSample),
    name: bilingual(b.name),
    tagline: bilingual(b.tagline),
    story: bilingual(b.story),
    location: b.location || "Al Dhafra",
    whatsapp: waDigits(b.whatsapp),
    email: b.email || "",
    videoUrl: b.videoUrl || "",
    connectorId: b.connectorId || null,
    approvedFacts: Array.isArray(b.approvedFacts) ? b.approvedFacts.filter(Boolean) : [],
    subtitles: { en: "", ar: "" },
    media: {},
    createdAt: now(),
  });
  res.status(201).json(producer);
}));

app.patch("/api/producers/:slug", requireAccess, h(async (req, res) => {
  const producer = await requireProducer(req, res);
  if (!producer) return;
  const b = req.body || {};
  const patch = {};
  for (const k of ["name", "tagline", "story", "visitInfo", "delivery", "season"]) if (b[k] !== undefined) patch[k] = bilingual(b[k]);
  if (b.mapsUrl !== undefined) {
    const u = String(b.mapsUrl).trim();
    if (u && !/^https:\/\//.test(u)) return res.status(400).json({ error: "Map link must start with https://" });
    patch.mapsUrl = u;
  }
  for (const k of ["location", "email", "videoUrl", "connectorId"]) if (b[k] !== undefined) patch[k] = b[k];
  if (b.whatsapp !== undefined) patch.whatsapp = waDigits(b.whatsapp);
  if (Array.isArray(b.approvedFacts)) patch.approvedFacts = b.approvedFacts.map(String).filter((s) => s.trim());
  if (b.subtitles) patch.subtitles = { en: String(b.subtitles.en ?? ""), ar: String(b.subtitles.ar ?? "") };
  // Opt-in only: shows a "Made by a Person of Determination" badge if the producer chooses it.
  if (b.podMaker !== undefined) patch.podMaker = Boolean(b.podMaker);
  // Only staff can approve a self-registered producer for the public list.
  if (b.approved !== undefined) {
    if (!req.access?.staff) return res.status(403).json({ error: "Only staff can approve producers" });
    patch.approved = Boolean(b.approved);
  }
  res.json(await db.update("producers", producer.id, patch));
}));

async function recordMedia(producer, kind, url) {
  const patch = { media: { ...(producer.media ?? {}), [kind]: url } };
  if (kind === "video") patch.videoUrl = url;
  if (kind === "arMind") patch.media.arBuiltAt = now();
  return db.update("producers", producer.id, patch);
}

// Vercel Blob: token exchange for browser uploads, then the dashboard records the URL.
app.post("/api/blob-upload", requireAccess, h(blobUploadRoute));
app.post("/api/producers/:slug/media", requireAccess, h(async (req, res) => {
  const producer = await requireProducer(req, res);
  if (!producer) return;
  const { kind, url } = req.body || {};
  if (!PRODUCER_KINDS.includes(kind)) return res.status(400).json({ error: "Unknown upload kind" });
  if (!isBlobUrl(url)) return res.status(400).json({ error: "Not a Vercel Blob URL" });
  res.json(await recordMedia(producer, kind, url));
}));

// Local disk: raw-body upload.
app.post(
  "/api/producers/:slug/upload/:kind",
  requireAccess,
  express.raw({ type: () => true, limit: "80mb" }),
  h(async (req, res) => {
    if (blobEnabled) return res.status(400).json({ error: "This deployment uploads to Vercel Blob" });
    const producer = await requireProducer(req, res);
    if (!producer) return;
    const kind = req.params.kind;
    if (!PRODUCER_KINDS.includes(kind)) return res.status(400).json({ error: "Unknown upload kind" });
    const url = saveLocalUpload(req, res, kind, `${producer.slug}-${kind}`);
    if (url) res.json(await recordMedia(producer, kind, url));
  }),
);

// Writes a raw-body upload to DATA_DIR/uploads (local mode). Returns its URL, or null after sending an error.
function saveLocalUpload(req, res, kind, baseName) {
  const fail = (status, error) => (res.status(status).json({ error }), null);
  const spec = UPLOAD_KINDS[kind];
  const type = String(req.headers["content-type"] || "").split(";")[0];
  const ext = spec.types[type];
  if (!ext) return fail(415, `Unsupported file type ${type || "(none)"}`);
  if (!req.body?.length) return fail(400, "Empty file");
  if (req.body.length > spec.max) return fail(413, `File too large (max ${spec.max / 1024 / 1024} MB)`);
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  for (const old of fs.readdirSync(UPLOAD_DIR)) if (old.startsWith(`${baseName}.`)) fs.rmSync(path.join(UPLOAD_DIR, old));
  const file = `${baseName}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, file), req.body);
  return `/uploads/${file}?v=${Date.now()}`;
}

// ---------- Product photos ----------
const okProductImage = (url) => url === "" || isBlobUrl(url) || /^\/(sample-media|uploads)\/[\w.-]+(\?v=\w+)?$/.test(url);

app.post("/api/products/:id/media", requireAccess, h(async (req, res) => {
  if (!(await requireOwnProduct(req, res))) return;
  const url = req.body?.url;
  if (!isBlobUrl(url)) return res.status(400).json({ error: "Not a Vercel Blob URL" });
  res.json(await db.update("products", req.params.id, { image: url }));
}));

app.post(
  "/api/products/:id/upload",
  requireAccess,
  express.raw({ type: () => true, limit: "6mb" }),
  h(async (req, res) => {
    if (blobEnabled) return res.status(400).json({ error: "This deployment uploads to Vercel Blob" });
    const product = await requireOwnProduct(req, res);
    if (!product) return;
    const url = saveLocalUpload(req, res, "productImage", `product-${product.id}`);
    if (url) res.json(await db.update("products", product.id, { image: url }));
  }),
);

app.post("/api/producers/:slug/products", requireAccess, h(async (req, res) => {
  const producer = await requireProducer(req, res);
  if (!producer) return;
  const b = req.body || {};
  if (!(b.name?.en ?? b.name)) return res.status(400).json({ error: "Product name is required" });
  const product = await db.insert("products", {
    id: newId("prd"),
    producerId: producer.id,
    name: bilingual(b.name),
    description: bilingual(b.description),
    price: Number(b.price) || 0,
    currency: b.currency || "AED",
    availability: AVAIL.has(b.availability) ? b.availability : "in_stock",
    category: CATEGORIES[b.category] ? b.category : "",
    size: String(b.size ?? "").slice(0, 24),
    createdAt: now(),
  });
  res.status(201).json(product);
}));

// Private price guide (staff only): this producer's prices vs other producers, per kg or per item.
app.get("/api/admin/price-guide/:slug", requireAccess, h(async (req, res) => {
  const producer = await requireProducer(req, res);
  if (!producer) return;
  res.json({
    minPeers: MIN_PEERS,
    categories: Object.fromEntries(Object.entries(CATEGORIES).map(([k, { en, ar }]) => [k, { en, ar }])),
    guide: priceGuide(await db.all("products"), producer.id),
  });
}));

app.patch("/api/products/:id", requireAccess, h(async (req, res) => {
  if (!(await requireOwnProduct(req, res))) return;
  const b = req.body || {};
  const patch = {};
  if (b.name !== undefined) patch.name = bilingual(b.name);
  if (b.description !== undefined) patch.description = bilingual(b.description);
  if (b.price !== undefined) patch.price = Number(b.price) || 0;
  if (b.image !== undefined) {
    if (!okProductImage(String(b.image))) return res.status(400).json({ error: "Invalid image URL" });
    patch.image = String(b.image);
  }
  if (b.category !== undefined) {
    if (b.category !== "" && !CATEGORIES[b.category]) return res.status(400).json({ error: "Unknown category" });
    patch.category = b.category;
  }
  if (b.size !== undefined) patch.size = String(b.size).slice(0, 24);
  if (b.availability !== undefined) {
    if (!AVAIL.has(b.availability)) return res.status(400).json({ error: "Invalid availability" });
    patch.availability = b.availability;
  }
  const row = await db.update("products", req.params.id, patch);
  row ? res.json(row) : res.status(404).json({ error: "Product not found" });
}));

app.delete("/api/products/:id", requireAccess, h(async (req, res) => {
  if (!(await requireOwnProduct(req, res))) return;
  await db.remove("products", req.params.id);
  res.status(204).end();
}));

// Producers this login can manage (staff: all, including unapproved; producer: their own).
app.get("/api/admin/producers-list", requireAccess, h(async (req, res) => {
  const all = await db.all("producers");
  res.json(await Promise.all(all.filter((p) => owns(req, p.id)).map(publicProducer)));
}));

// Producer sign-up: creates the producer profile (listed publicly straight away) + the account.
// Staff can still hide a producer from the public list (approved: false) if needed.
app.post("/api/users/signup-producer", rateLimit("signup", 10), h(async (req, res) => {
  const b = req.body || {};
  const nameEn = String(b.producerName ?? "").trim().slice(0, 60);
  await userSignup(req, res, {
    beforeCreate: async () => {
      if (nameEn.length < 2) return { error: "Please enter your farm or shop name" };
      let slug = slugify(nameEn);
      while (await bySlug(slug)) slug = `${slugify(nameEn)}-${Math.floor(Math.random() * 900 + 100)}`;
      const producer = await db.insert("producers", {
        id: newId("pro"),
        slug,
        isSample: false,
        approved: true,
        name: bilingual({ en: nameEn, ar: String(b.producerNameAr ?? "").trim().slice(0, 60) }),
        tagline: bilingual(""),
        story: bilingual(""),
        location: String(b.location || "Al Dhafra").slice(0, 60),
        whatsapp: "",
        email: "",
        videoUrl: "",
        connectorId: null,
        approvedFacts: [],
        subtitles: { en: "", ar: "" },
        media: {},
        createdAt: now(),
      });
      return { role: "producer", producerId: producer.id };
    },
  });
}));

// ---------- Visitor accounts (optional) ----------
app.post("/api/users/signup", rateLimit("signup", 10), h(userSignup));
app.post("/api/users/login", rateLimit("userlogin", 15), h(userLogin));
app.post("/api/users/logout", userLogout);
app.get("/api/users/me", h(async (req, res) => res.json({ user: publicUser(await currentUser(req)) })));

// Everything for the "My account" page: saved cards, orders, waiting list, other producers.
app.get("/api/users/me/overview", h(async (req, res) => {
  const user = await currentUser(req);
  if (!user) return res.status(401).json({ error: "Please sign in" });
  const [producers, scans, inquiries, subs] = await Promise.all(["producers", "scans", "inquiries", "subscriptions"].map((t) => db.all(t)));
  const myScans = scans.filter((s) => s.userId === user.id);
  const summary = async (p) => {
    const mine = myScans.filter((s) => s.producerId === p.id);
    const full = await publicProducer(p);
    return {
      id: p.id, slug: p.slug, name: p.name, tagline: p.tagline, location: p.location, isSample: p.isSample, podMaker: p.podMaker,
      media: { arFront: full.media.arFront ?? null, arMind: Boolean(full.media.arMind) },
      products: full.products.map(({ id, name, price, currency, availability, image }) => ({ id, name, price, currency, availability, image })),
      visits: mine.length,
      lastVisit: mine.length ? mine.map((s) => s.at).sort().at(-1) : null,
    };
  };
  const savedIds = (user.savedProducerIds ?? []).filter((id) => producers.some((p) => p.id === id));
  const cards = await Promise.all(savedIds.map((id) => summary(producers.find((p) => p.id === id))));
  cards.sort((a, b) => String(b.lastVisit ?? "").localeCompare(String(a.lastVisit ?? "")));
  const nameOf = (id) => producers.find((p) => p.id === id)?.name ?? { en: "", ar: "" };
  res.json({
    user: publicUser(user),
    cards,
    orders: inquiries.filter((i) => i.userId === user.id).reverse()
      .map((i) => ({ id: i.id, producer: nameOf(i.producerId), productName: i.productName, quantity: i.quantity, type: i.type, status: i.status, createdAt: i.createdAt })),
    waiting: subs.filter((s) => s.userId === user.id).reverse()
      .map((s) => ({ id: s.id, producer: nameOf(s.producerId), productName: s.productName, status: s.status, createdAt: s.createdAt })),
    discover: await Promise.all(producers.filter((p) => !savedIds.includes(p.id) && p.approved !== false).map(summary)),
  });
}));

app.post("/api/users/me/cards", h(async (req, res) => {
  const user = await currentUser(req);
  if (!user) return res.status(401).json({ error: "Please sign in" });
  const producer = await bySlug(req.body?.slug);
  if (!producer) return res.status(404).json({ error: "Producer not found" });
  const ids = user.savedProducerIds ?? [];
  if (!ids.includes(producer.id)) await db.update("users", user.id, { savedProducerIds: [...ids, producer.id] });
  res.json({ saved: true });
}));

app.delete("/api/users/me/cards/:producerId", h(async (req, res) => {
  const user = await currentUser(req);
  if (!user) return res.status(401).json({ error: "Please sign in" });
  await db.update("users", user.id, { savedProducerIds: (user.savedProducerIds ?? []).filter((id) => id !== req.params.producerId) });
  res.status(204).end();
}));

// Guests can scan and order without an account. When they sign in later, attach what this
// browser did as a guest. visitorId is a random id known only to that browser, so it is
// never sent to producers (see hideVisitor).
const visitorKey = (v) => (typeof v === "string" && v.length >= 16 ? v.slice(0, 64) : null);
const hideVisitor = ({ visitorId, ...row }) => row;

app.post("/api/users/me/claim", rateLimit("claim", 20), h(async (req, res) => {
  const user = await currentUser(req);
  if (!user) return res.status(401).json({ error: "Please sign in" });
  const visitorId = visitorKey(req.body?.visitorId);
  if (!visitorId) return res.status(400).json({ error: "visitorId required" });
  const saved = new Set(user.savedProducerIds ?? []);
  const claimed = {};
  for (const table of ["scans", "inquiries", "subscriptions"]) {
    const rows = await db.filter(table, (r) => r.visitorId === visitorId && !r.userId);
    for (const r of rows) {
      await db.update(table, r.id, { userId: user.id });
      saved.add(r.producerId);
    }
    claimed[table] = rows.length;
  }
  await db.update("users", user.id, { savedProducerIds: [...saved] });
  res.json({ claimed });
}));

// ---------- Scan tracking (public) ----------
// A visit counts as a "return" if the same browser visited this producer more than 30 minutes ago.
app.post("/api/scan", rateLimit("scan", 60), h(async (req, res) => {
  const { slug, src, visitorId } = req.body || {};
  const producer = await bySlug(slug);
  if (!producer || !visitorId) return res.status(400).json({ error: "slug and visitorId required" });
  const previous = await db.filter("scans", (s) => s.producerId === producer.id && s.visitorId === visitorId);
  const lastAt = previous.length ? Math.max(...previous.map((s) => Date.parse(s.at))) : 0;
  const isReturn = lastAt > 0 && Date.now() - lastAt > 30 * 60 * 1000;
  const user = await currentUser(req);
  await db.insert("scans", {
    id: newId("scn"),
    producerId: producer.id,
    visitorId: String(visitorId).slice(0, 64),
    userId: user?.id ?? null,
    src: SOURCES.has(src) ? src : "link",
    isReturn,
    at: now(),
  });
  // Signed-in visitors: every card they scan is kept in "My Living Cards".
  let saved = false;
  if (user) {
    if (!(user.savedProducerIds ?? []).includes(producer.id)) {
      await db.update("users", user.id, { savedProducerIds: [...(user.savedProducerIds ?? []), producer.id] });
    }
    saved = true;
  }
  // Has this browser (or signed-in visitor) ordered from this producer before? Then the page says "Order again".
  const vk = visitorKey(visitorId);
  const ordered = Boolean(await db.find("inquiries", (q) => q.producerId === producer.id && q.type === "reorder"
    && ((vk && q.visitorId === vk) || (user && q.userId === user.id))));
  res.json({ visits: previous.length + 1, isReturn, saved, ordered });
}));

// ---------- Inquiries / reorders ----------
app.post("/api/inquiries", rateLimit("inquiry", 10), h(async (req, res) => {
  const b = req.body || {};
  const producer = await bySlug(b.slug);
  if (!producer) return res.status(400).json({ error: "Unknown producer" });
  if (!String(b.contact || "").trim()) return res.status(400).json({ error: "Contact (phone or email) is required" });
  const product = b.productId ? await db.find("products", (p) => p.id === b.productId && p.producerId === producer.id) : null;
  // How it gets to the buyer: from the farm, a city pickup point on the next Dhafra Run, or arranged with the producer.
  const how = DELIVERY.includes(b.delivery) ? b.delivery : "arranged";
  if (how === "pickup" && !CITIES[b.city]) return res.status(400).json({ error: "Please choose a pickup city" });
  const delivery = how === "pickup" ? { delivery: how, city: b.city, runDate: nextRun() } : { delivery: how };
  const user = await currentUser(req);
  if (user) await db.update("users", user.id, { lastContact: String(b.contact).slice(0, 100) });
  const inquiry = await db.insert("inquiries", {
    id: newId("inq"),
    producerId: producer.id,
    userId: user?.id ?? null,
    visitorId: visitorKey(b.visitorId),
    productId: product?.id ?? null,
    productName: product?.name.en ?? null,
    type: b.type === "question" ? "question" : "reorder",
    customerName: String(b.customerName || "").slice(0, 100),
    contact: String(b.contact).slice(0, 100),
    quantity: Math.max(1, Math.min(999, Number(b.quantity) || 1)),
    message: String(b.message || "").slice(0, 1000),
    src: SOURCES.has(b.src) ? b.src : "link",
    lang: b.lang === "ar" ? "ar" : "en",
    status: "new",
    code: orderCode(),
    ...delivery,
    createdAt: now(),
  });
  res.status(201).json({ id: inquiry.id, status: inquiry.status, code: inquiry.code, delivery: inquiry.delivery, city: inquiry.city, runDate: inquiry.runDate });
}));

// ---------- "Ask for it": what visitors search for and nobody sells yet ----------
// The search words are kept (without any phone number or email typed into them);
// a contact only if the visitor asks to be told, with consent.
const cleanWish = (s) =>
  String(s ?? "")
    .replace(/\S+@\S+\.\S+/g, "")
    .replace(/\+?\d[\d\s()-]{6,}\d/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
const wishKey = (s) => cleanWish(s).toLowerCase();

app.post("/api/requests", rateLimit("request", 10), h(async (req, res) => {
  const b = req.body || {};
  const what = cleanWish(b.what);
  if (what.length < 2) return res.status(400).json({ error: "Please write what you are looking for" });
  const contact = String(b.contact || "").trim().slice(0, 100);
  if (contact && !b.consent) return res.status(400).json({ error: "Please agree to be contacted" });
  const row = await db.insert("requests", {
    id: newId("req"),
    what,
    key: wishKey(what),
    area: CITIES_AREA.has(b.area) ? b.area : "",
    lang: b.lang === "ar" ? "ar" : "en",
    contact,
    status: contact ? "waiting" : "noted",
    createdAt: now(),
  });
  res.status(201).json({ id: row.id });
}));
const CITIES_AREA = new Set(["Liwa", "Madinat Zayed", "Ghayathi", "Ruwais", "Al Mirfa", "Al Dhafra"]);

// What is wanted most, counted by people. Producers see the words and counts, never contacts.
function topRequests(rows, limit = 8) {
  const byKey = new Map();
  for (const r of rows) {
    const g = byKey.get(r.key) ?? { what: r.what, count: 0, waiting: 0, last: r.createdAt };
    g.count++;
    if (r.status === "waiting") g.waiting++;
    if (r.createdAt > g.last) g.last = r.createdAt;
    byKey.set(r.key, g);
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count || b.last.localeCompare(a.last)).slice(0, limit);
}
app.get("/api/requests/top", requireAccess, h(async (_req, res) => res.json(topRequests(await db.all("requests")))));
// Staff: every request, with contacts, to tell people when someone starts selling it.
app.get("/api/admin/requests", requireStaff, h(async (_req, res) => res.json({ top: topRequests(await db.all("requests"), 20), rows: [...(await db.all("requests"))].reverse() })));
app.patch("/api/admin/requests/:id", requireStaff, h(async (req, res) => {
  if (!["waiting", "told", "noted"].includes(req.body?.status)) return res.status(400).json({ error: "Invalid status" });
  const row = await db.update("requests", req.params.id, { status: req.body.status });
  row ? res.json(row) : res.status(404).json({ error: "Not found" });
}));
app.delete("/api/admin/requests/:id", requireStaff, h(async (req, res) => {
  (await db.remove("requests", req.params.id)) ? res.status(204).end() : res.status(404).json({ error: "Not found" });
}));

// ---------- Dhafra Run ----------
app.get("/api/run", (_req, res) => res.json({ date: nextRun(), cities: CITIES }));

// ---------- Stock remote: a private link that lets a producer change stock with one tap, no login ----------
const newStockKey = () => crypto.randomBytes(18).toString("base64url");
async function stockLink(req, res, rotate) {
  const producer = await requireProducer(req, res);
  if (!producer) return;
  let key = producer.stockKey;
  if (!key || rotate) {
    key = newStockKey();
    await db.update("producers", producer.id, { stockKey: key });
  }
  res.json({ url: `${baseUrl(req)}/stock/${key}` });
}
app.get("/api/admin/stock-link/:slug", requireAccess, h((req, res) => stockLink(req, res, false)));
// QR of the private link, to print and keep (never cached: it changes when rotated).
app.get("/api/admin/stock-link/:slug/qr.svg", requireAccess, h(async (req, res) => {
  const producer = await requireProducer(req, res);
  if (!producer) return;
  if (!producer.stockKey) return res.status(404).end();
  const svg = await QRCode.toString(`${baseUrl(req)}/stock/${producer.stockKey}`, { type: "svg", errorCorrectionLevel: "M", margin: 1 });
  res.set("Cache-Control", "no-store").type("image/svg+xml").send(svg);
}));
app.post("/api/admin/stock-link/:slug/rotate", requireAccess, h((req, res) => stockLink(req, res, true)));

const byStockKey = (key) => (typeof key === "string" && key.length >= 20 ? db.find("producers", (p) => p.stockKey === key) : null);
app.get("/api/stock/:key", rateLimit("stock", 60), h(async (req, res) => {
  const producer = await byStockKey(req.params.key);
  if (!producer) return res.status(404).json({ error: "This link no longer works. Ask for a new one in the dashboard." });
  const products = (await productsOf(producer.id)).map(({ id, name, availability, image, price, currency, size }) => ({ id, name, availability, image, price, currency, size }));
  res.json({ name: producer.name, slug: producer.slug, products });
}));
app.post("/api/stock/:key", rateLimit("stock", 60), h(async (req, res) => {
  const producer = await byStockKey(req.params.key);
  if (!producer) return res.status(404).json({ error: "This link no longer works. Ask for a new one in the dashboard." });
  const { productId, availability } = req.body || {};
  if (!AVAIL.has(availability)) return res.status(400).json({ error: "Invalid availability" });
  const product = await db.find("products", (p) => p.id === productId && p.producerId === producer.id);
  if (!product) return res.status(404).json({ error: "Product not found" });
  const row = await db.update("products", product.id, { availability });
  res.json({ id: row.id, availability: row.availability });
}));

// A row (inquiry, handover, subscription) that this login may change, or null after replying 403/404.
async function requireOwnRow(req, res, table) {
  const row = await db.find(table, (r) => r.id === req.params.id);
  if (!row) return void res.status(404).json({ error: "Not found" });
  if (!owns(req, row.producerId)) return void res.status(403).json({ error: "Not yours" });
  return row;
}

app.get("/api/inquiries", requireAccess, h(async (req, res) => {
  let rows = visible(req, await db.all("inquiries"));
  if (req.query.producerId) rows = rows.filter((i) => i.producerId === req.query.producerId);
  res.json(rows.map(hideVisitor).reverse());
}));

app.patch("/api/inquiries/:id", requireAccess, h(async (req, res) => {
  const status = req.body?.status;
  if (!["new", "contacted", "closed"].includes(status)) return res.status(400).json({ error: "Invalid status" });
  if (!(await requireOwnRow(req, res, "inquiries"))) return;
  res.json(hideVisitor(await db.update("inquiries", req.params.id, { status })));
}));

// Staff only: remove a spam or test order. Producers can only change an order's status.
app.delete("/api/inquiries/:id", requireStaff, h(async (req, res) => {
  const row = await db.find("inquiries", (q) => q.id === req.params.id);
  if (!row) return res.status(404).json({ error: "Not found" });
  await db.remove("inquiries", row.id);
  res.status(204).end();
}));

// ---------- AI assistant (public, rate-limited) ----------
app.post("/api/assistant", rateLimit("assistant", 20), h(async (req, res) => {
  const { slug, messages, lang } = req.body || {};
  const producer = await bySlug(slug);
  if (!producer) return res.status(404).json({ error: "Unknown producer" });
  const history = (Array.isArray(messages) ? messages : [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-10);
  if (history.at(-1)?.role !== "user") return res.status(400).json({ error: "Last message must be the visitor's question" });
  // Arabic and English, or any other language the visitor picked ("Other language").
  const visitorLang = lang === "ar" || lang === "en" ? lang : cleanLanguage(req.body.langName) ?? "en";
  res.json(await ask(producer, await productsOf(producer.id), history, visitorLang));
}));

// ---------- Helpers: AI agents that prepare, a person approves ----------
const HELPER_AGENTS = new Set(["harvest", "story", "copilot", "price"]);

app.get("/api/helpers", requireAccess, h(async (req, res) => {
  const [producers, products, inquiries, handovers, subscriptions] = await Promise.all(
    ["producers", "products", "inquiries", "handovers", "subscriptions"].map((t) => db.all(t)),
  );
  const mine = req.access?.staff ? producers : producers.filter((p) => p.id === req.access?.producerId);
  const ids = new Set(mine.map((p) => p.id));
  const only = (rows) => rows.filter((r) => ids.has(r.producerId));
  // The price check compares with every producer's prices, so it gets the full product list.
  const tasks = helperTasks({ producers: mine, products, inquiries: only(inquiries), handovers: only(handovers), subscriptions: only(subscriptions) }, baseUrl(req))
    .filter((t) => t.agent !== "price" || ids.has(t.producerId));
  res.json({ tasks, ai: helpersAiAvailable() });
}));

// 📖 Story helper: a draft only. The producer edits it and saves it with the normal profile form.
app.post("/api/helpers/story/:slug", requireAccess, rateLimit("helper-ai", 20), h(async (req, res) => {
  const producer = await requireProducer(req, res);
  if (!producer) return;
  const answers = (Array.isArray(req.body?.answers) ? req.body.answers : []).map((a) => String(a ?? "").trim().slice(0, 1000));
  if (!answers.some(Boolean)) return res.status(400).json({ error: "Answer at least one question" });
  if (!helpersAiAvailable()) return res.status(503).json({ error: "The AI helper isn't available right now" });
  try {
    res.json(await draftStory(producer, answers));
  } catch (err) {
    console.warn("Story helper failed:", err.message);
    res.status(503).json({ error: "The AI helper isn't available right now. Please try again." });
  }
}));

// 🤝 Copilot: a suggested answer to a waiting question. The Connector edits and sends it.
app.post("/api/helpers/answer/:id", requireAccess, rateLimit("helper-ai", 20), h(async (req, res) => {
  const row = await requireOwnRow(req, res, "handovers");
  if (!row) return;
  if (!helpersAiAvailable()) return res.status(503).json({ error: "The AI helper isn't available right now" });
  const producer = await db.find("producers", (p) => p.id === row.producerId);
  try {
    res.json(await suggestAnswer(producer, await productsOf(producer.id), row));
  } catch (err) {
    console.warn("Answer helper failed:", err.message);
    res.status(503).json({ error: "The AI helper isn't available right now. Please try again." });
  }
}));

// Activity log: what a helper prepared and who approved it.
app.post("/api/helpers/log", requireAccess, h(async (req, res) => {
  const b = req.body || {};
  if (!HELPER_AGENTS.has(b.agent) || !owns(req, b.producerId)) return res.status(400).json({ error: "Unknown helper or producer" });
  const user = await currentUser(req);
  const row = await db.insert("agentlog", {
    id: newId("log"),
    producerId: b.producerId,
    agent: b.agent,
    action: String(b.action || "").slice(0, 200),
    by: req.access?.staff ? "staff" : "producer",
    byName: user?.displayName ?? (req.access?.staff ? "Staff" : ""),
    at: now(),
  });
  res.status(201).json(row);
}));
app.get("/api/helpers/log", requireAccess, h(async (req, res) => {
  res.json(visible(req, await db.all("agentlog")).reverse().slice(0, 50));
}));

// ---------- Other language: AI translation of the visitor page (cached) ----------
app.post("/api/translate", rateLimit("translate", 30), h(async (req, res) => {
  const language = cleanLanguage(req.body?.language);
  const texts = cleanTexts(req.body?.texts);
  if (!language || !texts) return res.status(400).json({ error: "Give a language name and up to 400 short texts" });
  if (!translationAvailable()) return res.status(503).json({ error: "Translation isn't available right now" });
  try {
    res.json(await translateTexts(language, texts));
  } catch (err) {
    console.warn("Translation failed:", err.message);
    res.status(503).json({ error: "Translation isn't available right now. Please try again." });
  }
}));

// ---------- Human handover to Community Connector ----------
app.post("/api/handovers", rateLimit("handover", 10), h(async (req, res) => {
  const b = req.body || {};
  const producer = await bySlug(b.slug);
  if (!producer) return res.status(400).json({ error: "Unknown producer" });
  if (!String(b.question || "").trim()) return res.status(400).json({ error: "Question required" });
  const row = await db.insert("handovers", {
    id: newId("hnd"),
    producerId: producer.id,
    connectorId: producer.connectorId,
    question: String(b.question).slice(0, 1000),
    contact: String(b.contact || "").slice(0, 100),
    lang: b.lang === "ar" ? "ar" : "en",
    status: "open",
    reply: "",
    createdAt: now(),
  });
  res.status(201).json({ id: row.id, status: row.status });
}));

app.get("/api/handovers", requireAccess, h(async (req, res) => res.json([...visible(req, await db.all("handovers"))].reverse())));

app.patch("/api/handovers/:id", requireAccess, h(async (req, res) => {
  if (!(await requireOwnRow(req, res, "handovers"))) return;
  const b = req.body || {};
  const patch = {};
  if (b.reply !== undefined) patch.reply = String(b.reply).slice(0, 2000);
  if (["open", "answered"].includes(b.status)) patch.status = b.status;
  const row = await db.update("handovers", req.params.id, patch);
  if (!row) return res.status(404).json({ error: "Not found" });
  // Teach the assistant: an answered question can become an approved fact.
  if (b.addToFacts && row.reply) {
    const producer = await db.find("producers", (p) => p.id === row.producerId);
    await db.update("producers", producer.id, { approvedFacts: [...producer.approvedFacts, `Q: ${row.question} A: ${row.reply}`] });
  }
  res.json(row);
}));

app.get("/api/connectors", requireAccess, h(async (_req, res) => res.json(await db.all("connectors"))));

// ---------- Speak & Snap: photo + voice → bilingual listing draft (staff) ----------
app.post("/api/admin/listing-draft/:slug", requireAccess, express.json({ limit: "4mb" }), h(async (req, res) => {
  const producer = await requireProducer(req, res);
  if (!producer) return;
  const { transcript = "", imageBase64 = "", imageType = "image/jpeg" } = req.body || {};
  if (!String(transcript).trim() && !imageBase64) return res.status(400).json({ error: "Add a photo or describe the product" });
  if (imageBase64 && !/^image\/(jpeg|png|webp)$/.test(imageType)) return res.status(415).json({ error: "Photo must be JPG, PNG or WebP" });
  const draft = await draftListing({ transcript: String(transcript).slice(0, 3000), imageBase64, imageType });
  const market = marketRange(await db.all("products"), { category: draft.category, size: draft.size, name: draft.name_en }, producer.id);
  res.json({ draft, market });
}));

// ---------- "Notify me at harvest" ----------
app.post("/api/subscriptions", rateLimit("subscribe", 10), h(async (req, res) => {
  const b = req.body || {};
  const producer = await bySlug(b.slug);
  if (!producer) return res.status(400).json({ error: "Unknown producer" });
  const contact = String(b.contact || "").trim().slice(0, 100);
  if (!contact) return res.status(400).json({ error: "Phone or email is required" });
  if (!b.consent) return res.status(400).json({ error: "Please agree to be contacted" });
  const product = b.productId ? await db.find("products", (p) => p.id === b.productId && p.producerId === producer.id) : null;
  // Optional reservation from the next harvest: how many the visitor would like (0 = just tell me).
  const quantity = Math.max(0, Math.min(99, Math.floor(Number(b.quantity) || 0)));
  const dup = await db.find("subscriptions", (s) => s.producerId === producer.id && s.contact === contact && s.productId === (product?.id ?? null) && s.status === "waiting");
  if (dup) {
    if (quantity !== (dup.quantity ?? 0)) await db.update("subscriptions", dup.id, { quantity });
    return res.json({ id: dup.id, status: dup.status });
  }
  const user = await currentUser(req);
  if (user) await db.update("users", user.id, { lastContact: contact });
  const row = await db.insert("subscriptions", {
    id: newId("sub"),
    producerId: producer.id,
    userId: user?.id ?? null,
    visitorId: visitorKey(b.visitorId),
    productId: product?.id ?? null,
    productName: product?.name.en ?? null,
    quantity,
    contact,
    lang: b.lang === "ar" ? "ar" : "en",
    status: "waiting",
    createdAt: now(),
  });
  res.status(201).json({ id: row.id, status: row.status });
}));

app.get("/api/admin/subscriptions", requireAccess, h(async (req, res) => {
  let rows = visible(req, await db.all("subscriptions"));
  if (req.query.producerId) rows = rows.filter((s) => s.producerId === req.query.producerId);
  res.json(rows.map(hideVisitor).reverse());
}));

app.patch("/api/admin/subscriptions/:id", requireAccess, h(async (req, res) => {
  const status = req.body?.status;
  if (!["waiting", "notified"].includes(status)) return res.status(400).json({ error: "Invalid status" });
  if (!(await requireOwnRow(req, res, "subscriptions"))) return;
  res.json(hideVisitor(await db.update("subscriptions", req.params.id, { status, ...(status === "notified" ? { notifiedAt: now() } : {}) })));
}));

app.delete("/api/admin/subscriptions/:id", requireAccess, h(async (req, res) => {
  if (!(await requireOwnRow(req, res, "subscriptions"))) return;
  await db.remove("subscriptions", req.params.id);
  res.status(204).end();
}));

// ---------- Analytics ----------
// Impact report for organisers (staff only): what the cards do after the festival.
app.get("/api/impact", requireStaff, h(async (req, res) => {
  const [scans, producers, inquiries, handovers, subscriptions, translations, agentlog] = await Promise.all(
    ["scans", "producers", "inquiries", "handovers", "subscriptions", "translations", "agentlog"].map((t) => db.all(t)),
  );
  const orders = inquiries.filter((i) => i.type === "reorder");
  // An order "from someone who came back": the same browser had already returned to that producer before ordering.
  const returnedBefore = (o) => o.visitorId && scans.some((s) => s.isReturn && s.visitorId === o.visitorId && s.producerId === o.producerId && s.at <= o.createdAt);
  const area = (p) => String(p?.location || "Al Dhafra").split(",")[0].trim();
  const byArea = {};
  for (const s of scans) { const a = area(producers.find((p) => p.id === s.producerId)); (byArea[a] ??= { scans: 0, orders: 0 }).scans++; }
  for (const o of orders) { const a = area(producers.find((p) => p.id === o.producerId)); (byArea[a] ??= { scans: 0, orders: 0 }).orders++; }
  const bySrc = {};
  for (const s of scans) bySrc[s.src] = (bySrc[s.src] || 0) + 1;
  const langs = {};
  for (const i of inquiries) langs[i.lang === "ar" ? "Arabic" : "English"] = (langs[i.lang === "ar" ? "Arabic" : "English"] || 0) + 1;
  for (const t of translations) langs[t.language] = (langs[t.language] || 0) + 1;
  const visitors = new Set(scans.map((s) => s.visitorId));
  const returning = new Set(scans.filter((s) => s.isReturn).map((s) => s.visitorId));
  const helpers = {};
  for (const l of agentlog) helpers[l.agent] = (helpers[l.agent] || 0) + 1;
  res.json({
    scans: scans.length,
    visitors: visitors.size,
    returning: returning.size,
    returnRate: visitors.size ? Math.round((returning.size / visitors.size) * 100) : 0,
    orders: orders.length,
    ordersFromReturning: orders.filter(returnedBefore).length,
    reservations: subscriptions.length,
    reservedUnits: subscriptions.reduce((n, s) => n + (s.quantity ?? 0), 0),
    giftScans: bySrc.gift || 0,
    questionsToPeople: handovers.length,
    questionsAnswered: handovers.filter((h) => h.status === "answered").length,
    producers: producers.length,
    producersJoined: producers.filter((p) => !p.isSample).length,
    producersWithCard: producers.filter((p) => p.media?.arMind).length,
    byArea,
    bySrc,
    languages: langs,
    helpers,
  });
}));

app.get("/api/analytics", requireAccess, h(async (req, res) => {
  const [scans, producers, inquiries, handovers, subscriptions] = await Promise.all(
    ["scans", "producers", "inquiries", "handovers", "subscriptions"].map((t) => db.all(t)),
  );
  res.json(
    producers.filter((p) => owns(req, p.id)).map((p) => {
      const mine = scans.filter((s) => s.producerId === p.id);
      const bySrc = { card: 0, pack: 0, link: 0, ar: 0 };
      for (const s of mine) bySrc[s.src] = (bySrc[s.src] || 0) + 1;
      return {
        producerId: p.id,
        name: p.name.en,
        scans: mine.length,
        uniqueVisitors: new Set(mine.map((s) => s.visitorId)).size,
        returningVisitors: new Set(mine.filter((s) => s.isReturn).map((s) => s.visitorId)).size,
        bySrc,
        inquiries: inquiries.filter((i) => i.producerId === p.id).length,
        openHandovers: handovers.filter((x) => x.producerId === p.id && x.status === "open").length,
        waitingSubscribers: subscriptions.filter((x) => x.producerId === p.id && x.status === "waiting").length,
      };
    }),
  );
}));

app.get("/api/health", h(async (_req, res) => {
  res.json({ ok: true, db: db.kind, uploads: blobEnabled ? "vercel-blob" : "local", ai: aiStatus(), loginDisabled });
}));

app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

app.use((err, _req, res, _next) => {
  if (err.type === "entity.too.large") return res.status(413).json({ error: "File too large" });
  console.error(err);
  res.status(500).json({ error: "Server error" });
});

// Vercel imports the app; locally we listen.
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Living Card running at http://localhost:${PORT}  |  db: ${db.kind}  |  uploads: ${blobEnabled ? "vercel-blob" : "local"}  |  assistant: ${aiStatus()}`);
    if (usingDevPassword) console.warn('Dashboard password is the dev default "dhafra-demo". Set ADMIN_PASSWORD before deploying.');
  });
}

export default app;
