import express from "express";
import fs from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
import { db, newId, slugify, UPLOAD_DIR } from "./lib/db.js";
import { ask, aiStatus } from "./lib/assistant.js";
import { login, logout, isAuthed, requireAuth, rateLimit, usingDevPassword, loginDisabled } from "./lib/auth.js";
import { blobEnabled, blobUploadRoute, isBlobUrl, UPLOAD_KINDS, PRODUCER_KINDS } from "./lib/storage.js";
import { CATEGORIES, MIN_PEERS, priceGuide, marketRange } from "./lib/pricing.js";
import { draftListing } from "./lib/listing.js";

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
const SOURCES = new Set(["card", "pack", "link", "ar"]);
const AVAIL = new Set(["in_stock", "low", "out"]);
// Wrap async handlers so a rejected promise reaches the error handler.
const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const bilingual = (v, fallback = "") =>
  typeof v === "string" ? { en: v, ar: v } : { en: v?.en ?? fallback, ar: v?.ar || v?.en || fallback };

const productsOf = (producerId) => db.filter("products", (p) => p.producerId === producerId);
const bySlug = (slug) => db.find("producers", (p) => p.slug === slug);

async function requireProducer(req, res) {
  const key = req.params.slug;
  const producer = (await bySlug(key)) || (await db.find("producers", (p) => p.id === key));
  if (!producer) res.status(404).json({ error: "Producer not found" });
  return producer;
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
app.get("/ar/:slug", (_req, res) => res.sendFile(path.join(PUBLIC, "ar.html")));

// ---------- Auth ----------
app.post("/api/login", rateLimit("login", 10), login);
app.post("/api/logout", logout);
app.get("/api/me", (req, res) =>
  res.json({ authed: isAuthed(req), devPassword: usingDevPassword && !loginDisabled, loginDisabled, uploadMode: blobEnabled ? "blob" : "local" }),
);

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
  const { subtitles, ...rest } = p;
  return {
    ...rest,
    media: publicMedia(p),
    subtitleLangs: Object.keys(subtitles ?? {}).filter((k) => subtitles[k]),
    products: await productsOf(p.id),
    connector: connector ? { name: connector.name } : null,
  };
}

app.get("/api/producers", h(async (_req, res) => {
  res.json(await Promise.all((await db.all("producers")).map(publicProducer)));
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
app.get("/api/admin/producers/:slug", requireAuth, h(async (req, res) => {
  const producer = await requireProducer(req, res);
  if (producer) res.json({ ...(await publicProducer(producer)), subtitles: producer.subtitles ?? { en: "", ar: "" } });
}));

app.post("/api/producers", requireAuth, h(async (req, res) => {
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
    whatsapp: String(b.whatsapp || "").replace(/[^\d]/g, ""),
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

app.patch("/api/producers/:slug", requireAuth, h(async (req, res) => {
  const producer = await requireProducer(req, res);
  if (!producer) return;
  const b = req.body || {};
  const patch = {};
  for (const k of ["name", "tagline", "story"]) if (b[k] !== undefined) patch[k] = bilingual(b[k]);
  for (const k of ["location", "email", "videoUrl", "connectorId"]) if (b[k] !== undefined) patch[k] = b[k];
  if (b.whatsapp !== undefined) patch.whatsapp = String(b.whatsapp).replace(/[^\d]/g, "");
  if (Array.isArray(b.approvedFacts)) patch.approvedFacts = b.approvedFacts.map(String).filter((s) => s.trim());
  if (b.subtitles) patch.subtitles = { en: String(b.subtitles.en ?? ""), ar: String(b.subtitles.ar ?? "") };
  // Opt-in only: shows a "Made by a Person of Determination" badge if the producer chooses it.
  if (b.podMaker !== undefined) patch.podMaker = Boolean(b.podMaker);
  res.json(await db.update("producers", producer.id, patch));
}));

async function recordMedia(producer, kind, url) {
  const patch = { media: { ...(producer.media ?? {}), [kind]: url } };
  if (kind === "video") patch.videoUrl = url;
  if (kind === "arMind") patch.media.arBuiltAt = now();
  return db.update("producers", producer.id, patch);
}

// Vercel Blob: token exchange for browser uploads, then the dashboard records the URL.
app.post("/api/blob-upload", requireAuth, h(blobUploadRoute));
app.post("/api/producers/:slug/media", requireAuth, h(async (req, res) => {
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
  requireAuth,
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

app.post("/api/products/:id/media", requireAuth, h(async (req, res) => {
  const url = req.body?.url;
  if (!isBlobUrl(url)) return res.status(400).json({ error: "Not a Vercel Blob URL" });
  const row = await db.update("products", req.params.id, { image: url });
  row ? res.json(row) : res.status(404).json({ error: "Product not found" });
}));

app.post(
  "/api/products/:id/upload",
  requireAuth,
  express.raw({ type: () => true, limit: "6mb" }),
  h(async (req, res) => {
    if (blobEnabled) return res.status(400).json({ error: "This deployment uploads to Vercel Blob" });
    const product = await db.find("products", (p) => p.id === req.params.id);
    if (!product) return res.status(404).json({ error: "Product not found" });
    const url = saveLocalUpload(req, res, "productImage", `product-${product.id}`);
    if (url) res.json(await db.update("products", product.id, { image: url }));
  }),
);

app.post("/api/producers/:slug/products", requireAuth, h(async (req, res) => {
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
app.get("/api/admin/price-guide/:slug", requireAuth, h(async (req, res) => {
  const producer = await requireProducer(req, res);
  if (!producer) return;
  res.json({
    minPeers: MIN_PEERS,
    categories: Object.fromEntries(Object.entries(CATEGORIES).map(([k, v]) => [k, v.en])),
    guide: priceGuide(await db.all("products"), producer.id),
  });
}));

app.patch("/api/products/:id", requireAuth, h(async (req, res) => {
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

app.delete("/api/products/:id", requireAuth, h(async (req, res) => {
  (await db.remove("products", req.params.id)) ? res.status(204).end() : res.status(404).json({ error: "Product not found" });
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
  await db.insert("scans", {
    id: newId("scn"),
    producerId: producer.id,
    visitorId: String(visitorId).slice(0, 64),
    src: SOURCES.has(src) ? src : "link",
    isReturn,
    at: now(),
  });
  res.json({ visits: previous.length + 1, isReturn });
}));

// ---------- Inquiries / reorders ----------
app.post("/api/inquiries", rateLimit("inquiry", 10), h(async (req, res) => {
  const b = req.body || {};
  const producer = await bySlug(b.slug);
  if (!producer) return res.status(400).json({ error: "Unknown producer" });
  if (!String(b.contact || "").trim()) return res.status(400).json({ error: "Contact (phone or email) is required" });
  const product = b.productId ? await db.find("products", (p) => p.id === b.productId && p.producerId === producer.id) : null;
  const inquiry = await db.insert("inquiries", {
    id: newId("inq"),
    producerId: producer.id,
    productId: product?.id ?? null,
    productName: product?.name.en ?? null,
    type: b.type === "question" ? "question" : "reorder",
    customerName: String(b.customerName || "").slice(0, 100),
    contact: String(b.contact).slice(0, 100),
    quantity: Math.max(1, Math.min(999, Number(b.quantity) || 1)),
    message: String(b.message || "").slice(0, 1000),
    src: SOURCES.has(b.src) ? b.src : "link",
    status: "new",
    createdAt: now(),
  });
  res.status(201).json({ id: inquiry.id, status: inquiry.status });
}));

app.get("/api/inquiries", requireAuth, h(async (req, res) => {
  const rows = req.query.producerId
    ? await db.filter("inquiries", (i) => i.producerId === req.query.producerId)
    : await db.all("inquiries");
  res.json([...rows].reverse());
}));

app.patch("/api/inquiries/:id", requireAuth, h(async (req, res) => {
  const status = req.body?.status;
  if (!["new", "contacted", "closed"].includes(status)) return res.status(400).json({ error: "Invalid status" });
  const row = await db.update("inquiries", req.params.id, { status });
  row ? res.json(row) : res.status(404).json({ error: "Not found" });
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
  res.json(await ask(producer, await productsOf(producer.id), history, lang === "ar" ? "ar" : "en"));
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

app.get("/api/handovers", requireAuth, h(async (_req, res) => res.json([...(await db.all("handovers"))].reverse())));

app.patch("/api/handovers/:id", requireAuth, h(async (req, res) => {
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

app.get("/api/connectors", requireAuth, h(async (_req, res) => res.json(await db.all("connectors"))));

// ---------- Speak & Snap: photo + voice → bilingual listing draft (staff) ----------
app.post("/api/admin/listing-draft/:slug", requireAuth, express.json({ limit: "4mb" }), h(async (req, res) => {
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
  const dup = await db.find("subscriptions", (s) => s.producerId === producer.id && s.contact === contact && s.productId === (product?.id ?? null) && s.status === "waiting");
  if (dup) return res.json({ id: dup.id, status: dup.status });
  const row = await db.insert("subscriptions", {
    id: newId("sub"),
    producerId: producer.id,
    productId: product?.id ?? null,
    productName: product?.name.en ?? null,
    contact,
    lang: b.lang === "ar" ? "ar" : "en",
    status: "waiting",
    createdAt: now(),
  });
  res.status(201).json({ id: row.id, status: row.status });
}));

app.get("/api/admin/subscriptions", requireAuth, h(async (req, res) => {
  const rows = req.query.producerId
    ? await db.filter("subscriptions", (s) => s.producerId === req.query.producerId)
    : await db.all("subscriptions");
  res.json([...rows].reverse());
}));

app.patch("/api/admin/subscriptions/:id", requireAuth, h(async (req, res) => {
  const status = req.body?.status;
  if (!["waiting", "notified"].includes(status)) return res.status(400).json({ error: "Invalid status" });
  const row = await db.update("subscriptions", req.params.id, { status, ...(status === "notified" ? { notifiedAt: now() } : {}) });
  row ? res.json(row) : res.status(404).json({ error: "Not found" });
}));

app.delete("/api/admin/subscriptions/:id", requireAuth, h(async (req, res) => {
  (await db.remove("subscriptions", req.params.id)) ? res.status(204).end() : res.status(404).json({ error: "Not found" });
}));

// ---------- Analytics ----------
app.get("/api/analytics", requireAuth, h(async (_req, res) => {
  const [scans, producers, inquiries, handovers, subscriptions] = await Promise.all(
    ["scans", "producers", "inquiries", "handovers", "subscriptions"].map((t) => db.all(t)),
  );
  res.json(
    producers.map((p) => {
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
