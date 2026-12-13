// Draws the Living Card front: a Sadu-weave inspired pattern (unique per producer,
// seeded by slug), optional producer artwork, and the name panel.
// The same image is (1) compiled into the MindAR target and (2) printed, so the
// printed card always matches what the AR camera is looking for.
// Dense geometric detail = many corners = reliable image tracking.

export const CARD_W = 1200;
export const CARD_H = 757; // 85.6 × 54 mm

const SADU = ["#8b1e1e", "#1d1a17", "#f2ebe0", "#c58b3a", "#2f5d3a", "#5a1414"];

function rng(seedText) {
  let h = 2166136261;
  for (const c of seedText) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function band(ctx, y, h, rand) {
  const pick = () => SADU[Math.floor(rand() * SADU.length)];
  let bg = pick();
  let fg = pick();
  while (fg === bg) fg = pick();
  ctx.fillStyle = bg;
  ctx.fillRect(0, y, CARD_W, h);
  ctx.fillStyle = fg;
  const kind = Math.floor(rand() * 5);
  const step = h * (0.8 + rand() * 0.8);
  const offset = rand() * step;
  for (let x = -step + offset; x < CARD_W + step; x += step) {
    ctx.beginPath();
    if (kind === 0) { // triangles (teeth)
      ctx.moveTo(x, y + h); ctx.lineTo(x + step / 2, y); ctx.lineTo(x + step, y + h);
    } else if (kind === 1) { // diamonds
      ctx.moveTo(x + step / 2, y + h * 0.1); ctx.lineTo(x + step * 0.9, y + h / 2);
      ctx.lineTo(x + step / 2, y + h * 0.9); ctx.lineTo(x + step * 0.1, y + h / 2);
    } else if (kind === 2) { // zigzag
      ctx.moveTo(x, y + h * 0.65); ctx.lineTo(x + step / 2, y + h * 0.15); ctx.lineTo(x + step, y + h * 0.65);
      ctx.lineTo(x + step, y + h * 0.95); ctx.lineTo(x + step / 2, y + h * 0.45); ctx.lineTo(x, y + h * 0.95);
    } else if (kind === 3) { // checker blocks
      ctx.rect(x, y, step / 2, h / 2); ctx.rect(x + step / 2, y + h / 2, step / 2, h / 2);
    } else { // hourglass ("eyes")
      ctx.moveTo(x + step * 0.15, y + h * 0.15); ctx.lineTo(x + step * 0.85, y + h * 0.15);
      ctx.lineTo(x + step * 0.15, y + h * 0.85); ctx.lineTo(x + step * 0.85, y + h * 0.85);
    }
    ctx.closePath();
    ctx.fill();
  }
  // small accent dots for extra trackable detail
  ctx.fillStyle = SADU[2];
  for (let x = offset / 2; x < CARD_W; x += step) {
    ctx.fillRect(x + step * 0.45, y + h * 0.45, h * 0.1, h * 0.1);
  }
}

function pattern(ctx, y0, y1, rand) {
  let y = y0;
  while (y < y1) {
    const h = Math.min(y1 - y, 28 + Math.floor(rand() * 46));
    band(ctx, y, h, rand);
    y += h;
    if (y < y1) { ctx.fillStyle = SADU[1]; ctx.fillRect(0, y, CARD_W, 6); y += 6; }
  }
}

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

/** A thin strip of this producer's Sadu pattern, for the visitor page banner. */
export function drawPatternStrip(canvas, slug, height = 150) {
  canvas.width = CARD_W;
  canvas.height = height;
  pattern(canvas.getContext("2d"), 0, height, rng(slug));
  return canvas;
}

/** Render the card front into `canvas`. `producer.media.artwork` is optional. */
export async function drawCardFront(canvas, producer) {
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  const rand = rng(producer.slug);
  const panelTop = Math.round(CARD_H * 0.7);

  if (producer.media?.artwork) {
    pattern(ctx, 0, 120, rand);
    const img = await loadImage(producer.media.artwork);
    const boxY = 120, boxH = panelTop - 120 - 70;
    const scale = Math.max(CARD_W / img.width, boxH / img.height);
    const w = img.width * scale, h = img.height * scale;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, boxY, CARD_W, boxH); ctx.clip();
    ctx.drawImage(img, (CARD_W - w) / 2, boxY + (boxH - h) / 2, w, h);
    ctx.restore();
    pattern(ctx, panelTop - 70, panelTop, rand);
  } else {
    pattern(ctx, 0, panelTop, rand);
  }

  // name panel
  ctx.fillStyle = "#2b1a10";
  ctx.fillRect(0, panelTop, CARD_W, CARD_H - panelTop);
  ctx.fillStyle = "#c58b3a";
  ctx.fillRect(0, panelTop, CARD_W, 8);
  // Three rows: English name (left), Arabic name (right), footer (left).
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#fff";
  ctx.textAlign = "left";
  ctx.font = "bold 58px system-ui, 'Segoe UI', sans-serif";
  ctx.fillText(producer.name.en, 48, panelTop + 76, CARD_W - 96);
  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.font = "bold 48px 'Segoe UI', Tahoma, 'Noto Sans Arabic', sans-serif";
  ctx.fillText(producer.name.ar, CARD_W - 48, panelTop + 146, CARD_W - 96);
  ctx.direction = "ltr";
  ctx.textAlign = "left";
  ctx.font = "26px system-ui, 'Segoe UI', sans-serif";
  ctx.fillStyle = "#e9d6b8";
  ctx.fillText("THE LIVING CARD · DHAFRA CONNECT", 48, CARD_H - 28, CARD_W * 0.6);
  return canvas;
}
