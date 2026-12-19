// A ready-made 1080 × 1920 image for WhatsApp Status or Instagram Stories:
// the producer's Sadu pattern, name, QR code and products with prices.
import { drawPatternStrip } from "/cardart.js";

const W = 1080, H = 1920;
const SANS = "system-ui, 'Segoe UI', Tahoma, 'Noto Sans Arabic', sans-serif";

function loadImg(src, cors) {
  return new Promise((ok, fail) => {
    const i = new Image();
    if (cors) i.crossOrigin = "anonymous"; // photos on Vercel Blob are another origin
    i.onload = () => ok(i);
    i.onerror = fail;
    i.src = src;
  });
}

function wrap(ctx, text, maxW) {
  const lines = [];
  let cur = "";
  for (const w of String(text).split(" ")) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && ctx.measureText(next).width > maxW) { lines.push(cur); cur = w; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

function cover(ctx, img, x, y, w, h) {
  const s = Math.max(w / img.width, h / img.height);
  const sw = w / s, sh = h / s;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

async function draw(p, lang, withPhotos) {
  const ar = lang === "ar";
  const L = (o) => (ar ? o?.ar || o?.en : o?.en || o?.ar) || "";
  const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fffaf2";
  ctx.fillRect(0, 0, W, H);
  const strip = drawPatternStrip(document.createElement("canvas"), p.slug, 220);
  ctx.drawImage(strip, 0, 0, W, 220);
  ctx.drawImage(strip, 0, H - 120, W, 120);

  ctx.textAlign = "center";
  ctx.direction = ar ? "rtl" : "ltr";
  let y = 330;
  ctx.fillStyle = "#2b1a10";
  ctx.font = `800 76px ${SANS}`;
  for (const l of wrap(ctx, L(p.name), W - 140)) { ctx.fillText(l, W / 2, y); y += 88; }
  ctx.fillStyle = "#5a4636";
  ctx.font = `40px ${SANS}`;
  const sub = [L(p.tagline), p.location].filter(Boolean).join(" · ");
  if (sub) for (const l of wrap(ctx, sub, W - 160).slice(0, 2)) { ctx.fillText(l, W / 2, y); y += 52; }

  // Products: up to four, two per row.
  const prods = [...p.products].sort((a, b) => (a.availability === "out") - (b.availability === "out")).slice(0, 4);
  y += 30;
  const cw = 440, ch = 330, gap = 40, x0 = (W - cw * 2 - gap) / 2;
  for (const [i, x] of prods.entries()) {
    const cx = x0 + (i % 2) * (cw + gap), cy = y + Math.floor(i / 2) * (ch + 120 + gap);
    ctx.fillStyle = "#ece0cc";
    ctx.fillRect(cx, cy, cw, ch);
    if (withPhotos && x.image) {
      try { cover(ctx, await loadImg(x.image, true), cx, cy, cw, ch); } catch {}
    }
    ctx.fillStyle = "#2b1a10";
    ctx.font = `bold 34px ${SANS}`;
    const name = wrap(ctx, L(x.name), cw)[0] ?? "";
    ctx.fillText(name, cx + cw / 2, cy + ch + 46);
    ctx.fillStyle = "#7b3f1d";
    ctx.font = `32px ${SANS}`;
    const price = x.price > 0 ? `${x.price} ${ar ? "درهم" : "AED"}${x.size ? ` / ${x.size}` : ""}` : "";
    ctx.fillText(x.availability === "out" ? (ar ? "الحصاد القادم" : "Next harvest") : price, cx + cw / 2, cy + ch + 90);
  }
  const rows = Math.ceil(prods.length / 2);
  y += rows * (ch + 120 + gap) + (rows ? 10 : 0);

  // QR in a white card, then the call to action.
  const q = Math.min(420, H - 120 - 220 - y - 20);
  const qr = await loadImg(`/qr/${encodeURIComponent(p.slug)}.svg?src=status`);
  ctx.fillStyle = "#fff";
  ctx.fillRect((W - q) / 2 - 24, y - 24, q + 48, q + 48);
  ctx.drawImage(qr, (W - q) / 2, y, q, q);
  y += q + 90;
  ctx.fillStyle = "#7b3f1d";
  ctx.font = `800 52px ${SANS}`;
  ctx.fillText(ar ? "امسح لتشاهد قصتنا وتطلب" : "Scan to see our story and order", W / 2, y);
  return c;
}

/** PNG blob of the share image. Falls back to no photos if a photo can't be used. */
export async function shareImage(p, lang) {
  const toBlob = (c) => new Promise((ok, fail) => { try { c.toBlob((b) => (b ? ok(b) : fail(new Error("empty"))), "image/png"); } catch (e) { fail(e); } });
  try {
    return await toBlob(await draw(p, lang, true));
  } catch {
    return toBlob(await draw(p, lang, false));
  }
}
