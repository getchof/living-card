import express from "express";
import fs from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
import { db, newId, slugify, UPLOAD_DIR } from "./lib/db.js";
import { ask } from "./lib/assistant.js";
import { login, logout, isAuthed, requireAuth, rateLimit, usingDevPassword } from "./lib/auth.js";

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.resolve("public");

app.set("trust proxy", 1); // correct https/IP behind Render, Railway, ngrok, etc.
app.use(express.json({ limit: "300kb" }));
app.use(express.static(PUBLIC, { extensions: ["html"] }));
app.use("/uploads", express.static(UPLOAD_DIR, { maxAge: "1h" }));

const now = () => new Date().toISOString();
const baseUrl = (req) => process.env.PUBLIC_BASE_URL?.replace(/\/$/, "") || `${req.protocol}://${req.get("host")}`;
const SOURCES = new Set(["card", "pack", "link", "ar"]);
const AVAIL = new Set(["in_stock", "low", "out"]);

const bilingual = (v, fallback = "") =>
  typeof v === "string" ? { en: v, ar: v } : { en: v?.en ?? fallback, ar: v?.ar || v?.en || fallback };

const productsOf = (producerId) => db.filter("products", (p) => p.producerId === producerId);
const bySlug = (slug) => db.find("producers", (p) => p.slug === slug);

function requireProducer(req, res) {
  const producer = bySlug(req.params.slug) || db.find("producers", (p) => p.id === req.params.slug);
  if (!producer) res.status(404).json({ error: "Producer not found" });
  return producer;
}

function toVtt(text) {
  const t = String(text || "").replace(/\r\n/g, "\n").trim();
  if (!t) return "";
  return t.startsWith("WEBVTT") ? t : `WEBVTT\n\n${t}`;
}

// ---------- Pages ----------
app.get("/p/:slug", (_req, res) => res.sendFile(path.join(PUBLIC, "p.html")));
app.get("/card/:slug", (_req, res) => res.sendFile(path.join(PUBLIC, "card.html")));
app.get("/ar/:slug", (_req, res) => res.sendFile(path.join(PUBLIC, "ar.html")));

// ---------- Auth ----------
app.post("/api/login", rateLimit("login", 10), login);
app.post("/api/logout", logout);
app.get("/api/me", (req, res) => res.json({ authed: isAuthed(req), devPassword: usingDevPassword }));

// ---------- QR codes ----------
// Same producer page for every QR; ?src= tells us whether it was the card or the packaging.
app.get("/qr/:slug.svg", async (req, res) => {
  const producer = bySlug(req.params.slug);
  if (!producer) return res.status(404).end();
  const src = SOURCES.has(req.query.src) ? req.query.src : "card";
  const url = `${baseUrl(req)}/p/${producer.slug}?src=${src}`;
  const svg = await QRCode.toString(url, { type: "svg", errorCorrectionLevel: "M", margin: 1 });
  res.type("image/svg+xml").send(svg);
});

// ---------- Producers & products (public read) ----------
const publicProducer = (p) => {
  const connector = db.find("connectors", (c) => c.id === p.connectorId);
  const { subtitles, ...rest } = p;
  return {
    ...rest,
    media: p.media ?? {},
    subtitleLangs: Object.keys(subtitles ?? {}).filter((k) => subtitles[k]),
    products: productsOf(p.id),
    connector: connector ? { name: connector.name } : null,
  };
};

app.get("/api/producers", (_req, res) => res.json(db.all("producers").map(publicProducer)));

app.get("/api/producers/:slug", (req, res) => {
  const producer = requireProducer(req, res);
  if (producer) res.json(publicProducer(producer));
});

app.get("/api/producers/:slug/subtitles/:lang.vtt", (req, res) => {
  const producer = requireProducer(req, res);
  if (!producer) return;
  const vtt = toVtt(producer.subtitles?.[req.params.lang]);
  if (!vtt) return res.status(404).end();
  res.type("text/vtt").send(vtt);
});

// ---------- Producers & products (staff) ----------
app.get("/api/admin/producers/:slug", requireAuth, (req, res) => {
  const producer = requireProducer(req, res);
  if (producer) res.json({ ...publicProducer(producer), subtitles: producer.subtitles ?? { en: "", ar: "" } });
});

app.post("/api/producers", requireAuth, (req, res) => {
  const b = req.body || {};
  const nameEn = (b.name?.en ?? b.name ?? "").trim();
  if (!nameEn) return res.status(400).json({ error: "Producer name is required" });
  let slug = slugify(b.slug || nameEn);
  while (bySlug(slug)) slug = `${slugify(nameEn)}-${Math.floor(Math.random() * 900 + 100)}`;
  const producer = db.insert("producers", {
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
});

app.patch("/api/producers/:slug", requireAuth, (req, res) => {
  const producer = requireProducer(req, res);
  if (!producer) return;
  const b = req.body || {};
  const patch = {};
  for (const k of ["name", "tagline", "story"]) if (b[k] !== undefined) patch[k] = bilingual(b[k]);
  for (const k of ["location", "email", "videoUrl", "connectorId"]) if (b[k] !== undefined) patch[k] = b[k];
  if (b.whatsapp !== undefined) patch.whatsapp = String(b.whatsapp).replace(/[^\d]/g, "");
  if (Array.isArray(b.approvedFacts)) patch.approvedFacts = b.approvedFacts.map(String).filter((s) => s.trim());
  if (b.subtitles) patch.subtitles = { en: String(b.subtitles.en ?? ""), ar: String(b.subtitles.ar ?? "") };
  res.json(db.update("producers", producer.id, patch));
});

// Raw-body uploads: video, card artwork, and the compiled AR target + its exact card-front image.
const UPLOAD_KINDS = {
  video: { types: { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" }, max: 80 },
  artwork: { types: { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }, max: 10 },
  arFront: { types: { "image/png": "png" }, max: 10 },
  arMind: { types: { "application/octet-stream": "mind" }, max: 20 },
};

app.post(
  "/api/producers/:slug/upload/:kind",
  requireAuth,
  express.raw({ type: () => true, limit: "80mb" }),
  (req, res) => {
    const producer = requireProducer(req, res);
    if (!producer) return;
    const spec = UPLOAD_KINDS[req.params.kind];
    if (!spec) return res.status(400).json({ error: "Unknown upload kind" });
    const type = String(req.headers["content-type"] || "").split(";")[0];
    const ext = spec.types[type];
    if (!ext) return res.status(415).json({ error: `Unsupported file type ${type || "(none)"}` });
    if (!req.body?.length) return res.status(400).json({ error: "Empty file" });
    if (req.body.length > spec.max * 1024 * 1024) return res.status(413).json({ error: `File too large (max ${spec.max} MB)` });

    const file = `${producer.slug}-${req.params.kind}.${ext}`;
    for (const old of fs.readdirSync(UPLOAD_DIR)) {
      if (old.startsWith(`${producer.slug}-${req.params.kind}.`)) fs.rmSync(path.join(UPLOAD_DIR, old));
    }
    fs.writeFileSync(path.join(UPLOAD_DIR, file), req.body);
    const url = `/uploads/${file}?v=${Date.now()}`;
    const patch = { media: { ...(producer.media ?? {}), [req.params.kind]: url } };
    if (req.params.kind === "video") patch.videoUrl = url;
    if (req.params.kind === "arMind") patch.media.arBuiltAt = now();
    res.json(db.update("producers", producer.id, patch));
  },
);

app.post("/api/producers/:slug/products", requireAuth, (req, res) => {
  const producer = requireProducer(req, res);
  if (!producer) return;
  const b = req.body || {};
  if (!(b.name?.en ?? b.name)) return res.status(400).json({ error: "Product name is required" });
  const product = db.insert("products", {
    id: newId("prd"),
    producerId: producer.id,
    name: bilingual(b.name),
    description: bilingual(b.description),
    price: Number(b.price) || 0,
    currency: b.currency || "AED",
    availability: AVAIL.has(b.availability) ? b.availability : "in_stock",
    createdAt: now(),
  });
  res.status(201).json(product);
});

app.patch("/api/products/:id", requireAuth, (req, res) => {
  const b = req.body || {};
  const patch = {};
  if (b.name !== undefined) patch.name = bilingual(b.name);
  if (b.description !== undefined) patch.description = bilingual(b.description);
  if (b.price !== undefined) patch.price = Number(b.price) || 0;
  if (b.availability !== undefined) {
    if (!AVAIL.has(b.availability)) return res.status(400).json({ error: "Invalid availability" });
    patch.availability = b.availability;
  }
  const row = db.update("products", req.params.id, patch);
  row ? res.json(row) : res.status(404).json({ error: "Product not found" });
});

app.delete("/api/products/:id", requireAuth, (req, res) => {
  db.remove("products", req.params.id) ? res.status(204).end() : res.status(404).json({ error: "Product not found" });
});

// ---------- Scan tracking (public) ----------
// A visit counts as a "return" if the same browser visited this producer more than 30 minutes ago.
app.post("/api/scan", rateLimit("scan", 60), (req, res) => {
  const { slug, src, visitorId } = req.body || {};
  const producer = bySlug(slug);
  if (!producer || !visitorId) return res.status(400).json({ error: "slug and visitorId required" });
  const previous = db.filter("scans", (s) => s.producerId === producer.id && s.visitorId === visitorId);
  const lastAt = previous.length ? Math.max(...previous.map((s) => Date.parse(s.at))) : 0;
  const isReturn = lastAt > 0 && Date.now() - lastAt > 30 * 60 * 1000;
  db.insert("scans", {
    id: newId("scn"),
    producerId: producer.id,
    visitorId: String(visitorId).slice(0, 64),
    src: SOURCES.has(src) ? src : "link",
    isReturn,
    at: now(),
  });
  res.json({ visits: previous.length + 1, isReturn });
});

// ---------- Inquiries / reorders ----------
app.post("/api/inquiries", rateLimit("inquiry", 10), (req, res) => {
  const b = req.body || {};
  const producer = bySlug(b.slug);
  if (!producer) return res.status(400).json({ error: "Unknown producer" });
  if (!String(b.contact || "").trim()) return res.status(400).json({ error: "Contact (phone or email) is required" });
  const product = b.productId ? db.find("products", (p) => p.id === b.productId && p.producerId === producer.id) : null;
  const inquiry = db.insert("inquiries", {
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
});

app.get("/api/inquiries", requireAuth, (req, res) => {
  const rows = req.query.producerId ? db.filter("inquiries", (i) => i.producerId === req.query.producerId) : db.all("inquiries");
  res.json([...rows].reverse());
});

app.patch("/api/inquiries/:id", requireAuth, (req, res) => {
  const status = req.body?.status;
  if (!["new", "contacted", "closed"].includes(status)) return res.status(400).json({ error: "Invalid status" });
  const row = db.update("inquiries", req.params.id, { status });
  row ? res.json(row) : res.status(404).json({ error: "Not found" });
});

// ---------- AI assistant (public, rate-limited) ----------
app.post("/api/assistant", rateLimit("assistant", 20), async (req, res) => {
  const { slug, messages, lang } = req.body || {};
  const producer = bySlug(slug);
  if (!producer) return res.status(404).json({ error: "Unknown producer" });
  const history = (Array.isArray(messages) ? messages : [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-10);
  if (history.at(-1)?.role !== "user") return res.status(400).json({ error: "Last message must be the visitor's question" });
  const result = await ask(producer, productsOf(producer.id), history, lang === "ar" ? "ar" : "en");
  res.json(result);
});

// ---------- Human handover to Community Connector ----------
app.post("/api/handovers", rateLimit("handover", 10), (req, res) => {
  const b = req.body || {};
  const producer = bySlug(b.slug);
  if (!producer) return res.status(400).json({ error: "Unknown producer" });
  if (!String(b.question || "").trim()) return res.status(400).json({ error: "Question required" });
  const row = db.insert("handovers", {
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
});

app.get("/api/handovers", requireAuth, (_req, res) => res.json([...db.all("handovers")].reverse()));

app.patch("/api/handovers/:id", requireAuth, (req, res) => {
  const b = req.body || {};
  const patch = {};
  if (b.reply !== undefined) patch.reply = String(b.reply).slice(0, 2000);
  if (["open", "answered"].includes(b.status)) patch.status = b.status;
  const row = db.update("handovers", req.params.id, patch);
  if (!row) return res.status(404).json({ error: "Not found" });
  // Teach the assistant: an answered question can become an approved fact.
  if (b.addToFacts && row.reply) {
    const producer = db.find("producers", (p) => p.id === row.producerId);
    db.update("producers", producer.id, { approvedFacts: [...producer.approvedFacts, `Q: ${row.question} A: ${row.reply}`] });
  }
  res.json(row);
});

app.get("/api/connectors", requireAuth, (_req, res) => res.json(db.all("connectors")));

// ---------- Analytics ----------
app.get("/api/analytics", requireAuth, (_req, res) => {
  const scans = db.all("scans");
  const out = db.all("producers").map((p) => {
    const mine = scans.filter((s) => s.producerId === p.id);
    const visitors = new Set(mine.map((s) => s.visitorId));
    const returning = new Set(mine.filter((s) => s.isReturn).map((s) => s.visitorId));
    const bySrc = { card: 0, pack: 0, link: 0, ar: 0 };
    for (const s of mine) bySrc[s.src] = (bySrc[s.src] || 0) + 1;
    return {
      producerId: p.id,
      name: p.name.en,
      scans: mine.length,
      uniqueVisitors: visitors.size,
      returningVisitors: returning.size,
      bySrc,
      inquiries: db.filter("inquiries", (i) => i.producerId === p.id).length,
      openHandovers: db.filter("handovers", (h) => h.producerId === p.id && h.status === "open").length,
    };
  });
  res.json(out);
});

app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

app.use((err, _req, res, _next) => {
  if (err.type === "entity.too.large") return res.status(413).json({ error: "File too large" });
  console.error(err);
  res.status(500).json({ error: "Server error" });
});

app.listen(PORT, () => {
  const ai = process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN ? "Claude" : "offline keyword mode (set ANTHROPIC_API_KEY for Claude)";
  console.log(`Living Card running at http://localhost:${PORT}  |  assistant: ${ai}`);
  if (usingDevPassword) console.warn('Dashboard password is the dev default "dhafra-demo". Set ADMIN_PASSWORD before deploying.');
});
