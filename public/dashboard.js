import { api, esc, getLang, setLang, toast } from "/common.js";
import { t, dashLang, setDashLang } from "/dash-i18n.js";

let producers = [];
let connectors = [];
let current = localStorage.getItem("lc_dash_producer") || null;
let uploadMode = "local"; // "blob" when deployed with Vercel Blob (from /api/me)
let isStaff = false;
let tab = "home";
let orderView = "orders"; // orders | reservations | questions
let adding = null; // Products tab: null (list) | "speak" | "type"
const openSections = new Set(); // "My page" sections the person has opened

const $ = (id) => document.getElementById(id);
const L = (o) => o?.[dashLang()] || o?.en || o?.ar || "";
const locale = () => (dashLang() === "ar" ? "ar-AE" : "en-GB");
const when = (iso) => new Date(iso).toLocaleString(locale(), { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const me = () => producers.find((p) => p.id === current) ?? null;
const nameOf = (id) => L(producers.find((p) => p.id === id)?.name) || t("none");
const availOptions = (sel) => ["in_stock", "low", "out"].map((k) => `<option value="${k}" ${k === sel ? "selected" : ""}>${t(k)}</option>`).join("");
const patch = (url, body) => api(url, { method: "PATCH", body });
// Run an action and show what went wrong instead of failing silently.
const attempt = async (fn) => {
  try {
    await fn();
    return true;
  } catch (err) {
    toast(err.message);
    return false;
  }
};

// ---------- Uploads ----------
const EXT = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "application/octet-stream": "mind" };
// productId set → a product photo; otherwise producer media (video, artwork, AR files).
async function uploadMedia(p, kind, blob, type, productId) {
  type = type || blob.type;
  if (uploadMode === "blob") {
    // Deployed on Vercel: send the file straight to Vercel Blob, then record its URL.
    const { upload: blobUpload } = await import("/vendor/vercel-blob-client.js");
    const stored = await blobUpload(`${p.slug}/${productId ?? kind}.${EXT[type] || "bin"}`, blob, {
      access: "public",
      handleUploadUrl: "/api/blob-upload",
      clientPayload: JSON.stringify({ kind }),
      contentType: type,
      multipart: blob.size > 20 * 1024 * 1024,
    });
    return productId
      ? api(`/api/products/${productId}/media`, { body: { url: stored.url } })
      : api(`/api/producers/${p.id}/media`, { body: { kind, url: stored.url } });
  }
  const res = await fetch(productId ? `/api/products/${productId}/upload` : `/api/producers/${p.id}/upload/${kind}`, {
    method: "POST",
    headers: { "Content-Type": type },
    body: blob,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error && dashLang() === "en" ? data.error : t("uploadFailed"));
  return data;
}

// Downscale a photo in the browser: smaller uploads, faster AI.
async function shrinkImage(file, maxSide) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
}
const blobToBase64 = (blob) =>
  new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(",")[1]); fr.readAsDataURL(blob); });

// ---------- Shell ----------
async function loadAll() {
  // Staff get every producer (incl. hidden ones); a producer account gets only its own.
  [producers, connectors] = await Promise.all([api("/api/admin/producers-list"), api("/api/connectors")]);
  if (!producers.some((p) => p.id === current)) current = producers[0]?.id ?? null;
  fillPicker();
}
function fillPicker() {
  $("pick").innerHTML = producers.map((x) => `<option value="${x.id}" ${x.id === current ? "selected" : ""}>${esc(L(x.name))}</option>`).join("");
}

const VIEWS = { home: homeTab, orders: ordersTab, products: productsTab, page: pageTab, helpers: helpersTab, impact: impactTab, register: registerTab };

function show(name) {
  tab = name;
  document.querySelectorAll("#tabs button").forEach((b) => {
    const on = b.dataset.tab === name;
    b.classList.toggle("active", on);
    if (on) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  document.querySelectorAll("main > section").forEach((s) => s.classList.toggle("hidden", s.id !== `tab-${name}`));
  // The producer picker has no effect on orders (staff see everyone's) or on registering.
  $("pick").parentElement.classList.toggle("hidden", ["orders", "register", "impact"].includes(name));
  return VIEWS[name]();
}
function go(name) {
  window.scrollTo(0, 0);
  return show(name);
}

async function loadOrders() {
  const [orders, reservations, questions] = await Promise.all([api("/api/inquiries"), api("/api/admin/subscriptions"), api("/api/handovers")]);
  const open = {
    orders: orders.filter((r) => r.status === "new").length,
    reservations: reservations.filter((r) => r.status === "waiting").length,
    questions: questions.filter((r) => r.status === "open").length,
  };
  const urgent = open.orders + open.questions; // reservations wait for the harvest
  $("orderBadge").textContent = urgent;
  $("orderBadge").classList.toggle("hidden", !urgent);
  return { orders, reservations, questions, open };
}

// ---------- Home ----------
const SOURCES = { card: "srcCard", pack: "srcPack", link: "srcLink", ar: "srcAr", share: "srcShare", gift: "srcGift", poster: "srcPoster", status: "srcStatus" };
function sourceChart(bySrc) {
  const max = Math.max(...Object.keys(SOURCES).map((k) => bySrc[k] || 0));
  if (!max) return `<p class="muted small">${t("noScans")}</p>`;
  return `<div class="bars">${Object.entries(SOURCES).map(([k, label]) => `
    <div class="bar-row"><span class="bar-label">${t(label)}</span>
      <span class="bar-track"><span class="bar-fill" style="width:${((bySrc[k] || 0) / max) * 100}%"></span></span>
      <span class="bar-value">${bySrc[k] || 0}</span></div>`).join("")}</div>`;
}

const hasStory = (p) => Boolean(L(p.story).trim() && p.whatsapp);
const hasCard = (p) => Boolean(p.media?.arMind);
function checklist(p) {
  const steps = [
    [p.products.length > 0, "set1", "product"],
    [hasStory(p), "set2", "story"],
    [hasCard(p), "set3", "card"],
  ];
  const n = steps.filter(([ok]) => ok).length;
  if (n === steps.length) return "";
  const next = steps.findIndex(([ok]) => !ok);
  return `<div class="card setup">
    <div class="row"><h2 class="grow">${t("setupTitle")}</h2><span class="muted small">${t("setupLead", { n })}</span></div>
    <ol>${steps.map(([ok, key, act], i) => `
      <li class="${ok ? "ok" : ""}">
        <span class="tick ${ok ? "ok" : ""}" aria-hidden="true">${ok ? "✓" : i + 1}</span>
        <div class="grow"><b>${t(key)}</b><div class="small muted">${t(`${key}d`)}</div></div>
        ${ok ? `<span class="small muted">${t("done")}</span>` : `<button class="${i === next ? "" : "ghost"}" data-step="${act}">${t("start")}</button>`}
      </li>`).join("")}</ol>
  </div>`;
}

// Share kit: everything a producer needs to bring visitors to their page.
const shareUrl = (p, src = "share") => `${location.origin}/p/${p.slug}?src=${src}`;
function shareKit(p) {
  const text = t("skShareText", { name: L(p.name), url: shareUrl(p) });
  return `<div class="card share-kit"><h2>${t("skTitle")}</h2><p class="small muted">${t("skLead")}</p>
    <div class="row acts">
      <a class="btn green" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">${t("skWhatsapp")} ↗</a>
      <button class="ghost" data-sk="copy">${t("skCopy")}</button>
      <a class="btn ghost" href="/poster/${p.slug}" target="_blank">${t("skPoster")} ↗</a>
      <button class="ghost" data-sk="image">${t("skImage")}</button>
    </div><div id="skOut"></div></div>`;
}
function wireShareKit(el, p) {
  el.querySelector("[data-sk=copy]").onclick = () => attempt(async () => { await navigator.clipboard.writeText(shareUrl(p)); toast(t("skCopied")); });
  el.querySelector("[data-sk=image]").onclick = (e) => attempt(async () => {
    const btn = e.currentTarget;
    btn.disabled = true;
    $("skOut").innerHTML = `<p class="muted">${t("skMaking")}</p>`;
    try {
      const { shareImage } = await import("/sharekit.js");
      const blob = await shareImage(p, dashLang());
      const file = new File([blob], `${p.slug}-status.png`, { type: "image/png" });
      const url = URL.createObjectURL(blob);
      $("skOut").innerHTML = `<p><b>${t("skReady")}</b></p><img class="sk-preview" src="${url}" alt="${t("skImage")}">
        <div class="row acts">${navigator.canShare?.({ files: [file] }) ? `<button id="skSend">${t("skSend")}</button>` : ""}
        <a class="btn ghost" href="${url}" download="${file.name}">⬇ ${t("skDownload")}</a></div>`;
      const send = $("skSend");
      if (send) send.onclick = () => navigator.share({ files: [file], text: t("skShareText", { name: L(p.name), url: shareUrl(p, "status") }) }).catch(() => {});
    } finally {
      btn.disabled = false;
    }
  });
}

// What visitors searched for and nobody sells yet (words and counts only).
async function wantedCard() {
  const box = $("wanted");
  if (!box) return;
  const top = await api("/api/requests/top").catch(() => []);
  if (!top.length) return;
  box.innerHTML = `<div class="card wanted"><h2>${t("wantTitle")}</h2><p class="small muted">${t("wantLead")}</p>
    <div class="want-chips">${top.map((r) => `<span class="want-chip"><b><bdi>${esc(r.what)}</bdi></b> · ${r.count === 1 ? t("wantOne") : t("wantN", { n: r.count })}</span>`).join("")}</div></div>`;
}

async function homeTab() {
  const el = $("tab-home");
  const p = me();
  if (!p) return (el.innerHTML = `<p class="muted">${t("noProducers")}</p>`);
  const [stats, o] = await Promise.all([api("/api/analytics"), loadOrders()]);
  const s = stats.find((x) => x.producerId === p.id);
  const todo = [["orders", "newOrders"], ["questions", "questions"], ["reservations", "reservations"]];
  el.innerHTML = `
    <div class="dash-head"><h1>${esc(L(p.name))}</h1>
      ${p.isSample ? `<span class="sample-badge">${t("sample")}</span>` : ""}
      <span class="grow"></span>
      <a class="btn ghost small" href="/p/${p.slug}?src=link" target="_blank">${t("visitorPage")} ↗</a>
      ${hasCard(p) ? `<a class="btn ghost small" href="/card/${p.slug}" target="_blank">${t("printCard")} ↗</a>` : ""}</div>
    ${checklist(p)}
    ${shareKit(p)}
    <div id="wanted"></div>
    <h2>${t("todoTitle")}</h2>
    <div class="todo">${todo.map(([view, label]) => `
      <button type="button" class="${o.open[view] && view !== "reservations" ? "attn" : ""}" data-view="${view}"><b>${o.open[view]}</b><span>${t(label)}</span></button>`).join("")}</div>
    <div class="card">
      <h2>${t("visitsTitle")}</h2>
      <div class="kpis">
        <div class="kpi"><b>${s.scans}</b><span>${t("kScans")}</span></div>
        <div class="kpi"><b>${s.uniqueVisitors}</b><span>${t("kUnique")}</span></div>
        <div class="kpi"><b>${s.returningVisitors}</b><span>${t("kReturn")}</span></div>
      </div>
      <h3>${t("sourcesTitle")}</h3>
      ${sourceChart(s.bySrc)}
    </div>
    ${isStaff ? `<div class="card"><h2>${t("allProducers")}</h2>${producers.map((x) => {
      const st = stats.find((y) => y.producerId === x.id);
      const off = x.approved === false;
      return `<div class="mini-row"><div class="grow"><strong>${esc(L(x.name))}</strong> ${off ? `<span class="pill open">${t("hidden")}</span>` : ""}
          <div class="small muted">${t("rowStats", { scans: st?.scans ?? 0, orders: st?.inquiries ?? 0, products: x.products.length })}</div></div>
        <button class="ghost small" data-open="${x.id}">${t("open")}</button>
        <button class="ghost small" data-listed="${x.id}" data-show="${off ? 1 : ""}">${t(off ? "show" : "hide")}</button></div>`;
    }).join("")}</div>` : ""}`;

  el.querySelectorAll("[data-step]").forEach((b) => (b.onclick = () => {
    if (b.dataset.step !== "product") return openSection(b.dataset.step);
    adding = "speak";
    go("products");
  }));
  wireShareKit(el, p);
  wantedCard();
  el.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => { orderView = b.dataset.view; go("orders"); }));
  el.querySelectorAll("[data-open]").forEach((b) => (b.onclick = () => { pick(b.dataset.open); go("home"); }));
  // Staff moderation: hide or show a producer on the public homepage list.
  el.querySelectorAll("[data-listed]").forEach((b) => (b.onclick = () => attempt(async () => {
    const on = Boolean(b.dataset.show);
    await patch(`/api/producers/${b.dataset.listed}`, { approved: on });
    toast(t(on ? "shownToast" : "hiddenToast"));
    await loadAll();
    await homeTab();
  })));
}

// ---------- Orders: orders, reservations and questions in one place ----------
const isPhone = (c) => /^\+?[\d\s()-]{7,}$/.test(c);
const isEmail = (c) => /^\S+@\S+\.\S+$/.test(c);
// wa.me needs the international number: 050 123 4567 → 971501234567, 00971… → 971…
function waNumber(c) {
  let d = String(c).replace(/[^\d]/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  else if (/^05\d{8}$/.test(d)) d = `971${d.slice(1)}`;
  return d;
}
function contactLink(contact, subject, text) {
  if (isPhone(contact)) return `https://wa.me/${waNumber(contact)}?text=${encodeURIComponent(text)}`;
  if (isEmail(contact)) return `mailto:${encodeURIComponent(contact)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
  return null;
}
// Ready-written messages are in the visitor's language, not the dashboard's.
function replyText(r) {
  const p = producers.find((x) => x.id === r.producerId);
  const product = p?.products.find((x) => x.id === r.productId);
  const name = r.customerName ? ` ${r.customerName}` : "";
  if (r.lang === "ar") {
    const what = product ? `${r.quantity} × ${product.name.ar || product.name.en}` : "طلبك";
    return `مرحباً${name}! معك ${p?.name.ar || p?.name.en || ""}. شكراً على طلبك (${what}). لنؤكد السعر والتوصيل هنا.`;
  }
  const what = product ? `${r.quantity} × ${product.name.en || product.name.ar}` : "your inquiry";
  return `Hello${name}! This is ${p?.name.en || p?.name.ar || ""}. Thank you for your order (${what}). Let's confirm the price and delivery here.`;
}
function notifyText(s, p) {
  const url = `${location.origin}/p/${p.slug}`;
  const prod = p.products.find((x) => x.id === s.productId);
  const product = (s.lang === "ar" ? prod?.name.ar : prod?.name.en) || s.productName || (s.lang === "ar" ? "منتجاتنا" : "our products");
  if (s.quantity)
    return s.lang === "ar"
      ? `مرحباً! معك ${p.name.ar || p.name.en}. حجزت ${s.quantity} × ${product} من الحصاد الجديد، وهو جاهز الآن. رد على هذه الرسالة لتأكيد الطلب والتوصيل: ${url}`
      : `Hello! This is ${p.name.en || p.name.ar}. You reserved ${s.quantity} × ${product} from the new harvest, and it's ready now. Reply to confirm your order and delivery: ${url}`;
  return s.lang === "ar"
    ? `مرحباً! معك ${p.name.ar || p.name.en}. ${product} متوفر الآن من الحصاد الجديد. يمكنك الطلب بالرد على هذه الرسالة أو من هنا: ${url}`
    : `Hello! This is ${p.name.en || p.name.ar}. ${product} is available again from the new harvest. Reply to order, or visit: ${url}`;
}
// Product name in the dashboard's language, falling back to what was stored with the order.
function productName(row, fallback) {
  const prod = producers.find((p) => p.id === row.producerId)?.products.find((x) => x.id === row.productId);
  return L(prod?.name) || row.productName || t(fallback);
}
const ofWhom = (row) => (isStaff ? `<div class="small muted">${esc(nameOf(row.producerId))}</div>` : "");
const folded = (key, rows, html) => (rows.length ? `<details class="fold"><summary>${t(key, { n: rows.length })}</summary>${rows.map(html).join("")}</details>` : "");
const emptyCard = (key) => `<div class="card muted">${t(key)}</div>`;

const NEXT_STATUS = { new: ["contacted", "markContacted"], contacted: ["closed", "markClosed"], closed: ["new", "reopen"] };
const CITY = { "abu-dhabi": { en: "Abu Dhabi", ar: "أبوظبي" }, dubai: { en: "Dubai", ar: "دبي" }, "al-ain": { en: "Al Ain", ar: "العين" } };
const runDate = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
const deliveryLine = (r) =>
  r.delivery === "pickup" ? t("dvPickup", { city: esc(L(CITY[r.city]) || r.city), date: runDate(r.runDate) })
  : r.delivery === "farm" ? t("dvFarm") : r.delivery === "arranged" ? t("dvArranged") : "";

// Dhafra Run: open city-pickup orders grouped by run day, then by city.
function runView(orders) {
  const rows = orders.filter((r) => r.delivery === "pickup" && r.status !== "closed" && r.runDate);
  if (!rows.length) return `<p class="muted">${t("runLead")}</p>${emptyCard("runNone")}`;
  const days = [...new Set(rows.map((r) => r.runDate))].sort();
  return `<p class="muted">${t("runLead")}</p>` + days.map((d) => {
    const mine = rows.filter((r) => r.runDate === d);
    const cities = Object.keys(CITY).filter((c) => mine.some((r) => r.city === c));
    return `<div class="card run"><div class="row"><h2 class="grow">${t("runFor", { date: runDate(d) })}</h2>
        <span class="muted small">${t("runCount", { orders: mine.length, units: mine.reduce((n, r) => n + (r.quantity || 0), 0), producers: new Set(mine.map((r) => r.producerId)).size })}</span></div>
      ${cities.map((c) => `<h3>${esc(L(CITY[c]))} <span class="muted small">(${mine.filter((r) => r.city === c).length})</span></h3>
        ${mine.filter((r) => r.city === c).map((r) => `<div class="mini-row"><div class="grow"><b>${esc(productName(r, "generalQ"))} × ${r.quantity}</b>
          <div class="small muted">${esc(nameOf(r.producerId))} · ${esc(r.customerName)} <bdi>${esc(r.contact)}</bdi>${r.code ? ` · ${t("codeLabel", { code: esc(r.code) })}` : ""}</div></div>
          <span class="pill ${r.status}">${t(`st_${r.status}`)}</span></div>`).join("")}`).join("")}</div>`;
  }).join("");
}

function orderCard(r) {
  const link = r.status !== "closed" && contactLink(r.contact, nameOf(r.producerId), replyText(r));
  const [to, label] = NEXT_STATUS[r.status];
  return `<article class="card order">
    <div class="row"><strong class="grow">${esc(productName(r, "generalQ"))}${r.productId ? ` × ${r.quantity}` : ""}</strong><span class="pill ${r.status}">${t(`st_${r.status}`)}</span></div>
    ${ofWhom(r)}
    <div>${esc(r.customerName)} <bdi>${esc(r.contact)}</bdi></div>
    ${r.delivery || r.code ? `<div class="small"><b>${deliveryLine(r)}</b>${r.code ? ` <span class="muted">· ${t("codeLabel", { code: esc(r.code) })}</span>` : ""}</div>` : ""}
    ${r.message ? `<p class="quote" dir="auto">${esc(r.message)}</p>` : ""}
    <div class="small muted">${when(r.createdAt)} · ${t(SOURCES[r.src] ?? "srcLink")}</div>
    <div class="row acts">
      ${link ? `<a class="btn green" target="_blank" rel="noopener" href="${esc(link)}" ${r.status === "new" ? `data-order="${r.id}" data-to="contacted"` : ""}>${t(isPhone(r.contact) ? "replyWhatsapp" : "replyEmail")} ↗</a>` : ""}
      <button class="ghost" data-order="${r.id}" data-to="${to}">${t(label)}</button>
      ${isStaff ? `<button class="ghost danger" data-delorder="${r.id}">${t("deleteSpam")}</button>` : ""}
    </div></article>`;
}

// Demand per product from the waiting list: people waiting and units reserved.
function demandSummary(p, waiting) {
  const byProduct = new Map();
  for (const s of waiting) {
    const d = byProduct.get(s.productId ?? "") ?? { people: 0, units: 0 };
    d.people += 1;
    d.units += s.quantity ?? 0;
    byProduct.set(s.productId ?? "", d);
  }
  const back = p.products.filter((x) => x.availability !== "out" && byProduct.has(x.id));
  return `<div class="card"><h3>${t("demandTitle")}</h3><p class="small muted">${t("demandLead")}</p>
    <div class="kpis">${[...byProduct.entries()]
      .sort((a, b) => b[1].units - a[1].units || b[1].people - a[1].people)
      .map(([id, d]) => {
        const people = d.people === 1 ? t("person") : t("people", { n: d.people });
        const name = id ? L(p.products.find((x) => x.id === id)?.name) || t("none") : t("anyProduct");
        return `<div class="kpi"><b>${d.units || d.people}</b><span>${esc(name)}</span><small>${t(d.units ? "reservedBy" : "waitingPeople", { people })}</small></div>`;
      }).join("")}</div>
    ${back.length ? `<div class="welcome-back">${t("backInStock", { names: back.map((x) => esc(L(x.name))).join(", ") })}</div>` : ""}</div>`;
}
function reservationCard(s) {
  const p = producers.find((x) => x.id === s.producerId);
  const link = p && contactLink(s.contact, L(p.name), notifyText(s, p));
  return `<article class="card order">
    <div class="row"><strong class="grow">${esc(productName(s, "anyProduct"))}${s.quantity ? ` × ${s.quantity}` : ""}</strong><span class="pill ${s.status === "waiting" ? "open" : "contacted"}">${t(`st_${s.status}`)}</span></div>
    ${ofWhom(s)}
    <div><bdi>${esc(s.contact)}</bdi></div>
    <div class="small muted">${when(s.createdAt)} · ${s.lang === "ar" ? "العربية" : "English"}</div>
    <div class="row acts">
      ${link ? `<a class="btn green" target="_blank" rel="noopener" href="${esc(link)}" data-told="${s.id}">${t(isPhone(s.contact) ? "tellWhatsapp" : "tellEmail")} ↗</a>` : ""}
      <button class="ghost" data-unsub="${s.id}">${t("remove")}</button>
    </div></article>`;
}
function questionCard(q) {
  const open = q.status === "open";
  return `<form class="card order" data-question="${q.id}">
    <div class="row"><strong class="grow" dir="auto">“${esc(q.question)}”</strong><span class="pill ${q.status}">${t(`st_${q.status}`)}</span></div>
    ${ofWhom(q)}
    <div class="small muted">${t("contactOf", { contact: `<bdi>${esc(q.contact || t("notGiven"))}</bdi>` })} · ${when(q.createdAt)}</div>
    <label>${t("yourAnswer")}<textarea name="reply" rows="2" dir="auto" required>${esc(q.reply)}</textarea></label>
    ${open ? `<label class="row check"><input type="checkbox" name="addToFacts" /> <span>${t("teach")}</span></label>` : ""}
    <div class="row acts"><button>${t(open ? "markAnswered" : "save")}</button></div></form>`;
}

async function ordersTab() {
  const el = $("tab-orders");
  const o = await loadOrders();
  const views = [["orders", "tabOrders"], ["run", "runTab"], ["reservations", "reservations"], ["questions", "questions"]];
  let body;
  if (orderView === "orders") {
    const open = o.orders.filter((r) => r.status !== "closed");
    body = (open.map(orderCard).join("") || emptyCard("noOrders")) + folded("completedN", o.orders.filter((r) => r.status === "closed"), orderCard);
  } else if (orderView === "run") {
    body = runView(o.orders);
  } else if (orderView === "reservations") {
    const waiting = o.reservations.filter((s) => s.status === "waiting");
    body = producers.map((p) => {
      const mine = waiting.filter((s) => s.producerId === p.id);
      return mine.length ? (isStaff ? `<h2 class="who">${esc(L(p.name))}</h2>` : "") + demandSummary(p, mine) + mine.map(reservationCard).join("") : "";
    }).join("") || emptyCard("noReservations");
    body += folded("toldN", o.reservations.filter((s) => s.status !== "waiting"), reservationCard);
  } else {
    const open = o.questions.filter((q) => q.status === "open");
    body = (open.length ? `<p class="muted">${t("questionsLead")}</p>${open.map(questionCard).join("")}` : emptyCard("noQuestions"))
      + folded("answeredN", o.questions.filter((q) => q.status !== "open"), questionCard);
  }
  el.innerHTML = `<h1>${t("tabOrders")}</h1>
    <div class="seg">${views.map(([v, label]) => `<button type="button" data-view="${v}" aria-pressed="${v === orderView}">${t(label)}${o.open[v] ? ` (${o.open[v]})` : ""}</button>`).join("")}</div>${body}`;

  el.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => { orderView = b.dataset.view; ordersTab(); }));
  // Links open WhatsApp/email as usual; the status is updated alongside.
  const redraw = (a) => (a.tagName === "A" ? setTimeout(ordersTab, 500) : ordersTab());
  el.querySelectorAll("[data-order]").forEach((b) => b.addEventListener("click", () => attempt(async () => {
    await patch(`/api/inquiries/${b.dataset.order}`, { status: b.dataset.to });
    redraw(b);
  })));
  el.querySelectorAll("[data-delorder]").forEach((b) => (b.onclick = () => {
    if (confirm(t("confirmDelOrder"))) attempt(async () => { await api(`/api/inquiries/${b.dataset.delorder}`, { method: "DELETE" }); await ordersTab(); });
  }));
  el.querySelectorAll("[data-told]").forEach((a) => a.addEventListener("click", () => attempt(async () => {
    await patch(`/api/admin/subscriptions/${a.dataset.told}`, { status: "notified" });
    redraw(a);
  })));
  el.querySelectorAll("[data-unsub]").forEach((b) => (b.onclick = () => {
    if (confirm(t("confirmUnsub"))) attempt(async () => { await api(`/api/admin/subscriptions/${b.dataset.unsub}`, { method: "DELETE" }); await ordersTab(); });
  }));
  el.querySelectorAll("[data-question]").forEach((f) => (f.onsubmit = (e) => {
    e.preventDefault();
    attempt(async () => {
      await patch(`/api/handovers/${f.dataset.question}`, { reply: f.reply.value, status: "answered", addToFacts: Boolean(f.addToFacts?.checked) });
      toast(t("saved"));
      await loadAll();
      await ordersTab();
    });
  }));
}

// ---------- Helpers: AI agents that prepare, and a person approves ----------
const AGENT = { harvest: "🌾", story: "📖", copilot: "🤝", price: "💰" };
let storyDraft = null; // the story helper's draft, kept while the producer checks it
const logHelper = (producerId, agent, action) => api("/api/helpers/log", { body: { producerId, agent, action } }).catch(() => {});

function taskCard(k) {
  const p = producers.find((x) => x.id === k.producerId);
  const who = isStaff ? `<div class="small muted">${esc(L(p?.name))}</div>` : "";
  const head = (title) => `<div class="row"><strong class="grow">${AGENT[k.agent]} ${title}</strong><span class="pill open">${t(`agent_${k.agent}`)}</span></div>${who}`;
  if (k.agent === "harvest") {
    const name = k.product ? esc(L(k.product.name)) : t("anyProduct");
    return `<article class="card helper">${head(t("hvTitle", { product: name }))}
      <p class="small muted">${t("hvLead", { n: k.messages.length, units: k.units })}</p>
      ${k.messages.map((m) => `<div class="hv-msg" data-sub="${m.subscriptionId}">
        <div class="small"><bdi>${esc(m.contact)}</bdi> · ${m.lang === "ar" ? "العربية" : "English"}${m.quantity ? ` · × ${m.quantity}` : ""}</div>
        <textarea rows="3" dir="auto">${esc(m.text)}</textarea>
        <div class="row acts"><a class="btn green" target="_blank" rel="noopener" data-hv-send="${m.subscriptionId}" data-contact="${esc(m.contact)}" data-producer="${k.producerId}">${t(isPhone(m.contact) ? "tellWhatsapp" : "tellEmail")} ↗</a></div>
      </div>`).join("")}</article>`;
  }
  if (k.kind === "question") {
    return `<form class="card helper" data-hq="${k.handoverId}" data-producer="${k.producerId}">${head(`“${esc(k.question)}”`)}
      <div class="row acts"><button type="button" class="ghost" data-suggest>${t("cpSuggest")}</button></div>
      <p class="small muted hidden" data-ask></p>
      <label>${t("yourAnswer")}<textarea name="reply" rows="3" dir="auto" required></textarea></label>
      <label class="row check"><input type="checkbox" name="addToFacts" checked /> <span>${t("teach")}</span></label>
      <div class="row acts"><button>${t("cpSend")}</button></div></form>`;
  }
  if (k.kind === "lateOrders") return `<article class="card helper">${head(t("cpLate", { n: k.count }))}<div class="row acts"><button class="ghost" data-go="orders">${t("cpOpenOrders")}</button></div></article>`;
  if (k.kind === "gaps") {
    const story = k.gaps.includes("story") || k.gaps.includes("facts");
    return `<article class="card helper">${head(t("gapTitle"))}
      <p class="small">${k.gaps.map((g) => t(`gap_${g}`)).join(" · ")}</p>
      <div class="row acts">${story ? `<button class="ghost" data-interview="${k.producerId}">${t("stStart")}</button>` : ""}<button class="ghost" data-go-page="${k.producerId}">${t("cpOpenPage")}</button></div></article>`;
  }
  if (k.kind === "pages") {
    return `<article class="card helper"><div class="row"><strong class="grow">${AGENT.copilot} ${t("pagesTitle")}</strong><span class="pill open">${t("agent_copilot")}</span></div>
      <p class="small muted">${t("pagesLead")}</p>
      ${k.pages.map((x) => `<div class="mini-row"><div class="grow"><b>${esc(nameOf(x.producerId))}</b><div class="small muted">${x.gaps.map((g) => t(`gap_${g}`)).join(" · ")}</div></div>
        <button class="ghost small" data-go-page="${x.producerId}">${t("cpOpenPage")}</button></div>`).join("")}</article>`;
  }
  if (k.agent === "price") {
    return `<article class="card helper">${head(t("prTitle", { product: esc(L(k.product.name)) }))}
      <p class="small">${t("prLead", { price: k.product.price, pct: Math.abs(k.guide.diffPct), min: k.guide.min, max: k.guide.max, unit: esc(k.guide.unit ?? "") })}</p>
      <div class="row acts"><button class="ghost" data-go-products="${k.producerId}">${t("prOpen")}</button><button class="ghost" data-price-ok="${k.producerId}" data-name="${esc(L(k.product.name))}">${t("prKeep")}</button></div></article>`;
  }
  return "";
}

const STORY_QS = ["sq1", "sq2", "sq3", "sq4", "sq5"];
function interviewHtml(p) {
  if (storyDraft?.producerId === p.id) {
    const d = storyDraft.draft;
    return `<form class="card helper" id="storyDraft"><h3>📖 ${t("stDraftTitle")}</h3><p class="small muted">${t("stDraftLead")}</p>
      <div class="grid2">
        <label>${t("taglineEn")}<input name="tEn" value="${esc(d.tagline.en)}"></label>
        <label>${t("taglineAr")}<input name="tAr" dir="rtl" value="${esc(d.tagline.ar)}"></label>
        <label>${t("storyEn")}<textarea name="sEn" rows="5">${esc(d.story.en)}</textarea></label>
        <label>${t("storyAr")}<textarea name="sAr" rows="5" dir="rtl">${esc(d.story.ar)}</textarea></label>
      </div>
      ${d.facts.length ? `<p><b>${t("stFacts")}</b></p>${d.facts.map((f, i) => `<label class="row check"><input type="checkbox" name="f${i}" checked /> <span>${esc(f)}</span></label>`).join("")}` : ""}
      <div class="row acts"><button>${t("stSave")}</button><button type="button" class="ghost" id="stDiscard">${t("stDiscard")}</button></div></form>`;
  }
  return `<form class="card helper" id="interview"><h3>📖 ${t("stTitle", { name: esc(L(p.name)) })}</h3><p class="small muted">${t("stLead")}</p>
    ${STORY_QS.map((q, i) => `<label>${i + 1}. ${t(q)}<textarea name="a${i}" rows="2" dir="auto"></textarea></label>`).join("")}
    <div class="row acts"><button>${t("stWrite")}</button><span class="small muted" id="stStatus"></span></div></form>`;
}

async function helpersTab() {
  const el = $("tab-helpers");
  const [{ tasks, ai }, log] = await Promise.all([api("/api/helpers"), api("/api/helpers/log")]);
  const p = me();
  el.innerHTML = `<div class="dash-head"><h1 class="grow">${t("tabHelpers")}</h1></div>
    <p class="muted">${t("hpLead")}</p>
    <div class="agent-legend">${Object.keys(AGENT).map((a) => `<span>${AGENT[a]} <b>${t(`agent_${a}`)}</b> · ${t(`agentDo_${a}`)}</span>`).join("")}</div>
    ${ai ? "" : `<div class="notice">${t("hpNoAi")}</div>`}
    <h2>${t("hpToday")} <span class="muted small">(${tasks.length})</span></h2>
    ${tasks.length ? tasks.map(taskCard).join("") : `<div class="card muted">${t("hpNone")}</div>`}
    <div id="interviewBox">${p ? interviewHtml(p) : ""}</div>
    <h2>📋 ${t("hpLog")}</h2>
    <div class="card">${log.length ? log.map((r) => `<div class="mini-row"><span>${AGENT[r.agent] ?? "•"}</span><div class="grow">${esc(r.action)}<div class="small muted">${t(r.by === "staff" ? "byStaff" : "byProducer")}${r.byName ? ` (${esc(r.byName)})` : ""} · ${isStaff ? `${esc(nameOf(r.producerId))} · ` : ""}${when(r.at)}</div></div></div>`).join("") : `<p class="muted">${t("hpLogEmpty")}</p>`}</div>`;
  const badge = $("helperBadge");
  badge.textContent = tasks.length;
  badge.classList.toggle("hidden", !tasks.length);

  // 🌾 Send a harvest message: opens WhatsApp/email with the (edited) text, marks the reservation as told, logs it.
  el.querySelectorAll("[data-hv-send]").forEach((a) => {
    const box = a.closest(".hv-msg");
    const update = () => (a.href = contactLink(a.dataset.contact, "The Living Card", box.querySelector("textarea").value));
    update();
    box.querySelector("textarea").oninput = update;
    a.addEventListener("click", () => attempt(async () => {
      await patch(`/api/admin/subscriptions/${a.dataset.hvSend}`, { status: "notified" });
      await logHelper(a.dataset.producer, "harvest", t("logHarvest", { contact: a.dataset.contact }));
      setTimeout(helpersTab, 600);
    }));
  });
  // 🤝 Suggest an answer, then send it with the normal answer flow.
  el.querySelectorAll("[data-hq]").forEach((f) => {
    f.querySelector("[data-suggest]").onclick = (e) => attempt(async () => {
      e.target.disabled = true;
      e.target.textContent = t("working");
      const r = await api(`/api/helpers/answer/${f.dataset.hq}`, { method: "POST" });
      f.reply.value = r.answer;
      if (r.askProducer) { const n = f.querySelector("[data-ask]"); n.textContent = t("cpAsk", { q: r.askProducer }); n.classList.remove("hidden"); }
      e.target.textContent = t("cpSuggestAgain");
      e.target.disabled = false;
    });
    f.onsubmit = (e) => {
      e.preventDefault();
      attempt(async () => {
        await patch(`/api/handovers/${f.dataset.hq}`, { reply: f.reply.value, status: "answered", addToFacts: f.addToFacts.checked });
        await logHelper(f.dataset.producer, "copilot", t("logAnswer"));
        toast(t("saved"));
        await helpersTab();
      });
    };
  });
  el.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => go(b.dataset.go)));
  const pickAnd = (id, view) => { current = id; localStorage.setItem("lc_dash_producer", id); $("pick").value = id; go(view); };
  el.querySelectorAll("[data-go-page]").forEach((b) => (b.onclick = () => pickAnd(b.dataset.goPage, "page")));
  el.querySelectorAll("[data-go-products]").forEach((b) => (b.onclick = () => pickAnd(b.dataset.goProducts, "products")));
  el.querySelectorAll("[data-price-ok]").forEach((b) => (b.onclick = () => attempt(async () => {
    await logHelper(b.dataset.priceOk, "price", t("logPriceKept", { product: b.dataset.name }));
    toast(t("saved"));
    await helpersTab();
  })));
  el.querySelectorAll("[data-interview]").forEach((b) => (b.onclick = () => {
    if (b.dataset.interview !== current) { current = b.dataset.interview; localStorage.setItem("lc_dash_producer", current); $("pick").value = current; }
    helpersTab().then(() => $("interviewBox").scrollIntoView({ behavior: "smooth" }));
  }));

  // 📖 Story helper: five answers → a draft → the producer edits and saves it to their page.
  const iv = $("interview");
  if (iv) iv.onsubmit = (e) => {
    e.preventDefault();
    attempt(async () => {
      $("stStatus").textContent = t("working");
      const answers = STORY_QS.map((_, i) => iv[`a${i}`].value);
      const draft = await api(`/api/helpers/story/${p.id}`, { body: { answers } });
      storyDraft = { producerId: p.id, draft };
      await helpersTab();
      $("interviewBox").scrollIntoView({ behavior: "smooth" });
    }).then((ok) => { if (!ok && $("stStatus")) $("stStatus").textContent = ""; });
  };
  const sd = $("storyDraft");
  if (sd) {
    $("stDiscard").onclick = () => { storyDraft = null; helpersTab(); };
    sd.onsubmit = (e) => {
      e.preventDefault();
      attempt(async () => {
        const facts = storyDraft.draft.facts.filter((_, i) => sd[`f${i}`]?.checked);
        await patch(`/api/producers/${p.id}`, {
          tagline: { en: sd.tEn.value, ar: sd.tAr.value },
          story: { en: sd.sEn.value, ar: sd.sAr.value },
          approvedFacts: [...(p.approvedFacts ?? []), ...facts],
        });
        await logHelper(p.id, "story", t("logStory", { n: facts.length }));
        storyDraft = null;
        await loadAll();
        toast(t("saved"));
        await helpersTab();
      });
    };
  }
}

// ---------- Impact report for organisers (staff) ----------
function barsOf(obj, label = (k) => k) {
  const rows = Object.entries(obj).sort((a, b) => (b[1].scans ?? b[1]) - (a[1].scans ?? a[1]));
  const val = (v) => (typeof v === "object" ? v.scans : v);
  const max = Math.max(1, ...rows.map(([, v]) => val(v)));
  return rows.length ? `<div class="bars">${rows.map(([k, v]) => `<div class="bar-row"><span class="bar-label">${esc(label(k))}</span>
    <span class="bar-track"><span class="bar-fill" style="width:${(val(v) / max) * 100}%"></span></span>
    <span class="bar-value">${val(v)}${typeof v === "object" ? ` · ${t("imOrdersShort", { n: v.orders })}` : ""}</span></div>`).join("")}</div>` : `<p class="muted">${t("none")}</p>`;
}
async function impactTab() {
  const el = $("tab-impact");
  const d = await api("/api/impact");
  const kpi = (v, k) => `<div class="kpi"><b>${v}</b><span>${t(k)}</span></div>`;
  el.innerHTML = `<div class="dash-head"><h1 class="grow">${t("tabImpact")}</h1><button class="ghost" onclick="window.print()">${t("imPrint")}</button></div>
    <p class="muted">${t("imLead")}</p>
    <div class="card"><h3>${t("imConnection")}</h3><div class="kpis">
      ${kpi(d.scans, "imScans")}${kpi(d.visitors, "imVisitors")}${kpi(d.returning, "imReturning")}${kpi(`${d.returnRate}%`, "imReturnRate")}</div></div>
    <div class="card"><h3>${t("imSales")}</h3><div class="kpis">
      ${kpi(d.orders, "imOrders")}${kpi(d.ordersFromReturning, "imOrdersBack")}${kpi(d.reservations, "imReservations")}${kpi(d.reservedUnits, "imUnits")}</div></div>
    <div class="card"><h3>${t("imCommunity")}</h3><div class="kpis">
      ${kpi(d.producers, "imProducers")}${kpi(d.producersJoined, "imJoined")}${kpi(d.producersWithCard, "imWithCard")}${kpi(`${d.questionsAnswered}/${d.questionsToPeople}`, "imQuestions")}${kpi(d.giftScans, "imGifts")}</div></div>
    <div class="acct-cols">
      <div class="card"><h3>${t("imByArea")}</h3>${barsOf(d.byArea)}</div>
      <div class="card"><h3>${t("imBySource")}</h3>${barsOf(d.bySrc, (k) => t(SOURCES[k] ?? "srcLink"))}</div>
      <div class="card"><h3>${t("imLanguages")}</h3>${barsOf(d.languages)}</div>
      <div class="card"><h3>${t("imHelpers")}</h3>${barsOf(d.helpers, (k) => `${AGENT[k] ?? ""} ${t(`agent_${k}`)}`)}</div>
    </div>
    <p class="small muted">${t("imNote")}</p>
    <div class="card" id="reqCard"></div>`;
  requestsCard();
}

// Staff: everything visitors asked for, with a ready message for those who want to be told.
async function requestsCard() {
  const box = $("reqCard");
  if (!box) return;
  const { top, rows } = await api("/api/admin/requests");
  const waiting = rows.filter((r) => r.status === "waiting");
  box.innerHTML = `<h3>${t("reqTitle")}</h3><p class="small muted">${t("reqLead")}</p>
    ${top.length ? barsOf(Object.fromEntries(top.map((r) => [r.what, r.count]))) : `<p class="muted">${t("reqNone")}</p>`}
    ${waiting.map((r) => {
      const link = contactLink(r.contact, "The Living Card", t("reqMsg", { what: r.what, url: `${location.origin}/` }));
      return `<div class="mini-row"><div class="grow"><b><bdi>${esc(r.what)}</bdi></b> <span class="small muted">· <bdi>${esc(r.contact)}</bdi> ${t("reqWaiting")} · ${when(r.createdAt)}</span></div>
        ${link ? `<a class="btn small green" target="_blank" rel="noopener" href="${esc(link)}" data-reqtold="${r.id}">${t("reqTell")} ↗</a>` : ""}
        <button class="ghost small danger" data-reqdel="${r.id}">${t("del")}</button></div>`;
    }).join("")}`;
  box.querySelectorAll("[data-reqtold]").forEach((a) => a.addEventListener("click", () => attempt(async () => {
    await patch(`/api/admin/requests/${a.dataset.reqtold}`, { status: "told" });
    setTimeout(requestsCard, 500);
  })));
  box.querySelectorAll("[data-reqdel]").forEach((b) => (b.onclick = () => attempt(async () => {
    await api(`/api/admin/requests/${b.dataset.reqdel}`, { method: "DELETE" });
    await requestsCard();
  })));
}

// ---------- Form fields ----------
const input = (name, label, value = "", attrs = "") => `<label>${t(label)}<input name="${name}" value="${esc(value)}" ${attrs} /></label>`;
const area = (name, label, value = "", attrs = 'rows="3"') => `<label>${t(label)}<textarea name="${name}" ${attrs}>${esc(value)}</textarea></label>`;
const catOptions = (cats, sel) =>
  `<option value="">${t("catAuto")}</option>` + Object.entries(cats).map(([k, v]) => `<option value="${k}" ${k === sel ? "selected" : ""}>${esc(L(v))}</option>`).join("");

// The same fields everywhere: checking a spoken draft, typing a new product, editing one.
function productFields(cats, x = {}, note = "") {
  return `<div class="grid2">
    ${input("nameEn", "nameEn", x.name?.en, 'dir="ltr"')}${input("nameAr", "nameAr", x.name?.ar, 'dir="rtl"')}
    ${input("price", "price", x.price ?? "", 'type="number" min="0" step="any" inputmode="decimal"')}
    <label>${t("availability")}<select name="availability">${availOptions(x.availability)}</select></label>
  </div>${note}
  <div class="grid2">
    ${input("size", "size", x.size, `maxlength="24" placeholder="${t("sizeHint")}"`)}
    <label>${t("category")}<select name="category">${catOptions(cats, x.category)}</select></label>
    ${area("descEn", "descEn", x.description?.en, 'rows="2" dir="ltr"')}${area("descAr", "descAr", x.description?.ar, 'rows="2" dir="rtl"')}
  </div>`;
}
// One language is enough: the other shows the same text until someone translates it.
const both = (en, ar) => ({ en: en.trim() || ar.trim(), ar: ar.trim() || en.trim() });
function readName(f) {
  const name = both(f.nameEn.value, f.nameAr.value);
  if (!name.en) throw new Error(t("needName"));
  return name;
}
const readProduct = (f) => ({
  name: readName(f), description: both(f.descEn.value, f.descAr.value),
  price: f.price.value, availability: f.availability.value, category: f.category.value, size: f.size.value.trim(),
});

// ---------- Products ----------
function priceLine(g) {
  if (g?.status !== "ok") return `<span class="small muted">${t({ "no-category": "pgNoCat", "no-price": "pgNoPrice" }[g?.status] ?? "pgFew")}</span>`;
  // Your price (dot) against other producers' lowest–highest (band) and middle price (tick).
  const lo = Math.min(g.min, g.value), span = Math.max(g.max, g.value) - lo || 1;
  const pos = (v) => `${((v - lo) / span) * 100}%`;
  const unit = t(g.unit === "kg" ? "perKg" : "perItem");
  return `<div class="pg-range" dir="ltr"><span class="pg-band" style="left:${pos(g.min)};right:calc(100% - ${pos(g.max)})"></span>
      <span class="pg-median" style="left:${pos(g.median)}"></span><span class="pg-you" style="left:${pos(g.value)}"></span></div>
    <div class="small"><b>${t({ above: "pgAbove", below: "pgBelow", typical: "pgTypical" }[g.position], { n: Math.abs(g.diffPct) })}</b>
      <span class="muted">· ${t("pgOthers", { min: g.min, max: g.max, unit })}</span></div>`;
}

async function productsTab() {
  const el = $("tab-products");
  const p = me();
  if (!p) return (el.innerHTML = `<p class="muted">${t("noProducers")}</p>`);
  const pg = await api(`/api/admin/price-guide/${p.id}`);
  if (adding) return adding === "speak" ? speakView(el, p, pg) : typeView(el, p, pg);

  el.innerHTML = `
    <div class="dash-head"><h1 class="grow">${t("tabProducts")}</h1><button class="big" id="addBtn">${t("addProduct")}</button></div>
    ${p.products.length ? "" : emptyCard("noProducts")}
    ${p.products.map((x) => `
      <article class="card item">
        <label class="thumb" title="${t("addPhoto")}">
          ${x.image ? `<img src="${esc(x.image)}" alt="${t("photoAlt")}">` : `<small>${t("addPhoto")}</small>`}
          <input type="file" class="vh" accept="image/png,image/jpeg,image/webp" data-photo="${x.id}" aria-label="${t("addPhoto")}" /></label>
        <div class="grow"><strong>${esc(L(x.name))}</strong><div>${x.price > 0 ? `${x.price} ${t("aed")}` : t("noPrice")}${x.size ? ` <span class="muted">/ <bdi>${esc(x.size)}</bdi></span>` : ""}</div></div>
        <select data-avail="${x.id}" aria-label="${t("availability")}" class="${x.availability}">${availOptions(x.availability)}</select>
        <details class="edit"><summary>${t("edit")}</summary>
          <form data-edit="${x.id}">${productFields(pg.categories, x)}
            <div class="row acts"><button>${t("save")}</button><button type="button" class="ghost danger" data-del="${x.id}">${t("del")}</button></div></form></details>
      </article>`).join("")}
    ${p.products.length ? `<div class="card stock-remote" id="stockRemote"><h2>${t("srTitle")}</h2><p class="small muted">${t("srLead")}</p>
      <div id="srBody"><button class="ghost" id="srGet">${t("srGet")}</button></div></div>` : ""}
    ${p.products.length ? `<details class="card adv"><summary><b>${t("priceGuide")}</b></summary>
      <p class="small muted">${t("pgLead", { n: pg.minPeers })}</p>
      ${p.products.map((x) => `<div class="pg-row"><strong>${esc(L(x.name))}</strong>${priceLine(pg.guide[x.id])}</div>`).join("")}</details>` : ""}`;

  $("addBtn").onclick = () => { adding = "speak"; go("products"); };
  // Stock remote: a private link (and its QR) to change stock with one tap.
  const showLink = (url) => {
    $("srBody").innerHTML = `<div class="row" style="align-items:flex-start">
        <img class="sr-qr" src="/api/admin/stock-link/${p.id}/qr.svg?t=${Date.now()}" alt="QR">
        <div class="grow"><p class="small sr-url"><a href="${esc(url)}" target="_blank">${esc(url)}</a></p>
          <div class="row"><a class="btn" href="${esc(url)}" target="_blank">${t("srOpen")} ↗</a><button class="ghost" id="srCopy">${t("srCopy")}</button><button class="ghost small" id="srNew">${t("srNew")}</button></div>
          <p class="small muted">${t("srKeep")}</p></div></div>`;
    $("srCopy").onclick = () => attempt(async () => { await navigator.clipboard.writeText(url); toast(t("skCopied")); });
    $("srNew").onclick = () => confirm(t("srNewConfirm")) && attempt(async () => showLink((await api(`/api/admin/stock-link/${p.id}/rotate`, { body: {} })).url));
  };
  const srGet = $("srGet");
  if (srGet) srGet.onclick = () => attempt(async () => showLink((await api(`/api/admin/stock-link/${p.id}`)).url));
  const refresh = async (msg) => { toast(msg); await loadAll(); await productsTab(); };
  el.querySelectorAll("[data-photo]").forEach((i) => (i.onchange = () => i.files[0] && attempt(async () => {
    toast(t("uploading"));
    await uploadMedia(p, "productImage", await shrinkImage(i.files[0], 1280), "image/jpeg", i.dataset.photo);
    await refresh(t("photoSaved"));
  })));
  el.querySelectorAll("[data-avail]").forEach((s) => (s.onchange = () => attempt(async () => {
    await patch(`/api/products/${s.dataset.avail}`, { availability: s.value });
    await refresh(t("stockSaved"));
  })));
  el.querySelectorAll("[data-edit]").forEach((f) => (f.onsubmit = (e) => {
    e.preventDefault();
    attempt(async () => { await patch(`/api/products/${f.dataset.edit}`, readProduct(f)); await refresh(t("saved")); });
  }));
  el.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => {
    if (confirm(t("confirmDel"))) attempt(async () => { await api(`/api/products/${b.dataset.del}`, { method: "DELETE" }); await refresh(t("saved")); });
  }));
}

const addHead = (title, other, label) => `
  <p><button type="button" class="link" id="listBtn">${t("backToList")}</button></p>
  <div class="dash-head"><h1 class="grow">${t(title)}</h1><button type="button" class="link" id="otherBtn" data-to="${other}">${t(label)}</button></div>`;
function wireAddHead() {
  $("listBtn").onclick = () => { adding = null; go("products"); };
  $("otherBtn").onclick = (e) => { adding = e.target.dataset.to; go("products"); };
}
async function publishedNow() {
  toast(t("published"));
  adding = null;
  await loadAll();
  // Still setting up? Back to the checklist for the next step.
  await go(hasStory(me()) && hasCard(me()) ? "products" : "home");
}

function typeView(el, p, pg) {
  el.innerHTML = `${addHead("addProduct", "speak", "preferSpeaking")}
    <form class="card" id="typeForm">${productFields(pg.categories)}<p><button class="big">${t("publish")}</button></p></form>`;
  wireAddHead();
  $("typeForm").onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector("button.big");
    btn.disabled = true;
    const ok = await attempt(() => {
      const body = readProduct(e.target);
      return api(`/api/producers/${p.id}/products`, { body });
    });
    if (ok) return attempt(publishedNow);
    btn.disabled = false;
  };
}

// Speak & Snap: photo + voice → listing (for producers who can't easily type).
const emptySnap = () => ({ photo: null, preview: "", transcript: "", draft: null, market: null, mode: "", lang: dashLang() });
let snap = null;

function speakView(el, p, pg) {
  snap ??= emptySnap();
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const d = snap.draft;
  const keep = () => (snap.transcript = $("snapText").value);
  const draftProduct = d && {
    name: { en: d.name_en, ar: d.name_ar }, description: { en: d.description_en, ar: d.description_ar },
    category: d.category, size: d.size, price: d.price_aed || (snap.market ? Math.round(snap.market.median) : ""),
  };
  const marketNote = snap.market
    ? `<p class="small muted">${t("market", { min: snap.market.min, max: snap.market.max, n: snap.market.peerCount })} ${d?.price_aed ? "" : t("marketFilled")}</p>`
    : "";
  el.innerHTML = `${addHead("snapTitle", "type", "preferTyping")}
    <p class="muted">${t("snapLead")}</p>
    <div class="card snap">
      <div class="snap-steps">
        <label class="snap-btn">
          ${snap.preview ? `<img src="${snap.preview}" alt="${t("photoAlt")}">` : `<span class="snap-ico" aria-hidden="true">📷</span>`}
          <b>1 · ${t(snap.preview ? "changePhoto" : "takePhoto")}</b>
          <input type="file" class="vh" id="snapPhoto" accept="image/*" capture="environment" aria-label="${t("takePhoto")}" />
        </label>
        <div class="snap-btn ${SR ? "" : "disabled"}">
          <span class="snap-ico" id="micIco" aria-hidden="true">🎤</span>
          <b>2 · ${t("speak")}</b>
          ${SR ? `<div class="seg"><button type="button" data-snaplang="ar" aria-pressed="${snap.lang === "ar"}">العربية</button><button type="button" data-snaplang="en" aria-pressed="${snap.lang === "en"}">English</button></div>
          <button type="button" class="big" id="snapMic">${t("tapTalk")}</button>` : `<span class="small">${t("noVoice")}</span>`}
        </div>
      </div>
      <label>${t("youSaid")}<textarea id="snapText" rows="3" dir="auto" placeholder="${t("snapExample")}">${esc(snap.transcript)}</textarea></label>
      <p><button class="big wide-btn" id="snapGo">3 · ${t("createListing")}</button></p>
    </div>
    ${d ? `
    <form class="card snap-draft" id="snapForm">
      <div class="row"><h2 class="grow">${t("checkTitle")}</h2><span class="pill ${snap.mode === "gemini" ? "contacted" : "open"}">${t(snap.mode === "gemini" ? "byAi" : "byOffline")}</span></div>
      ${productFields(pg.categories, draftProduct, marketNote)}
      ${d.approved_fact ? `<label class="row check"><input type="checkbox" name="addFact" checked /> <span dir="auto">${t("teachFact", { fact: esc(d.approved_fact) })}</span></label>` : ""}
      <p class="row"><button class="big green">${t("publish")}</button><button type="button" class="ghost" id="snapReset">${t("startOver")}</button></p>
    </form>` : ""}`;
  wireAddHead();

  $("snapPhoto").onchange = (e) => e.target.files[0] && attempt(async () => {
    keep();
    snap.photo = await shrinkImage(e.target.files[0], 1280);
    snap.preview = URL.createObjectURL(snap.photo);
    speakView(el, p, pg);
  });
  el.querySelectorAll("[data-snaplang]").forEach((b) => (b.onclick = () => { keep(); snap.lang = b.dataset.snaplang; speakView(el, p, pg); }));
  const mic = $("snapMic");
  const listen = () => {
    const rec = new SR();
    rec.lang = snap.lang === "ar" ? "ar-AE" : "en-US";
    rec.interimResults = true;
    rec.continuous = true;
    const box = $("snapText");
    const before = box.value ? box.value + " " : "";
    mic.textContent = t("listening");
    $("micIco").classList.add("listening");
    rec.onresult = (ev) => { box.value = before + [...ev.results].map((r) => r[0].transcript).join(" "); };
    rec.onend = () => { mic.textContent = t("talkAgain"); mic.onclick = listen; $("micIco")?.classList.remove("listening"); };
    rec.onerror = (ev) => {
      if (ev.error === "aborted") return;
      const key = `mic_${ev.error}`, msg = t(key);
      toast(msg !== key ? msg : t("micError", { error: ev.error }), 7000);
      if (ev.error !== "no-speech") box.focus();
    };
    mic.onclick = () => rec.stop();
    try { rec.start(); } catch { rec.onend(); }
  };
  if (mic) mic.onclick = listen;

  $("snapGo").onclick = async (e) => {
    keep();
    if (!snap.transcript.trim() && !snap.photo) return toast(t("snapNeed"));
    e.target.disabled = true;
    e.target.textContent = t("writing");
    const ok = await attempt(async () => {
      const small = snap.photo ? await shrinkImage(snap.photo, 1024) : null;
      const r = await api(`/api/admin/listing-draft/${p.id}`, {
        body: { transcript: snap.transcript.trim(), imageBase64: small ? await blobToBase64(small) : "", imageType: "image/jpeg" },
      });
      Object.assign(snap, { draft: r.draft, market: r.market, mode: r.draft.mode });
    });
    if (!$("snapGo")) return; // they moved on while waiting
    speakView(el, p, pg);
    if (ok) $("snapForm").scrollIntoView({ behavior: "smooth" });
  };
  if (!d) return;
  $("snapReset").onclick = () => { snap = emptySnap(); go("products"); };
  $("snapForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const btn = f.querySelector("button.green");
    btn.disabled = true;
    let made;
    if (!(await attempt(async () => { made = await api(`/api/producers/${p.id}/products`, { body: readProduct(f) }); }))) {
      btn.disabled = false;
      return;
    }
    // The product exists now; a photo or fact that fails can be added later from the list.
    const { photo, draft } = snap;
    snap = emptySnap();
    if (photo) await attempt(() => uploadMedia(p, "productImage", photo, "image/jpeg", made.id));
    if (f.addFact?.checked) await attempt(() => patch(`/api/producers/${p.id}`, { approvedFacts: [...p.approvedFacts, draft.approved_fact] }));
    attempt(publishedNow);
  };
}

// ---------- My page: one section at a time, each with its own Save ----------
async function openSection(id) {
  openSections.clear();
  openSections.add(id);
  await go("page");
  $(`sec-${id}`)?.scrollIntoView({ behavior: "smooth" });
}

const VIDEO = "video/mp4,video/webm,video/quicktime";
const section = (id, title, ok, html, cls = "") => `
  <details class="card sec ${cls}" id="sec-${id}" data-sec="${id}" ${openSections.has(id) ? "open" : ""}>
    <summary><span class="tick ${ok ? "ok" : ""}" aria-hidden="true">${ok ? "✓" : ""}</span><span class="grow"><b>${t(title)}</b><span class="small muted">${t(`${title}D`)}</span></span></summary>
    <div class="sec-body">${html}</div></details>`;
const uploadRow = (kind, accept, label) =>
  `<form data-upload="${kind}" class="row"><input type="file" class="grow" accept="${accept}" aria-label="${t(label)}" /><button class="ghost">${t(label)}</button></form>`;
const pair = (key, v) => `${input(`${key}En`, `${key}En`, v?.en, `dir="ltr" placeholder="${t(`${key}Ex`)}"`)}${input(`${key}Ar`, `${key}Ar`, v?.ar, 'dir="rtl"')}`;

async function pageTab() {
  const el = $("tab-page");
  if (!me()) return (el.innerHTML = `<p class="muted">${t("noProducers")}</p>`);
  const p = await api(`/api/admin/producers/${current}`);
  el.innerHTML = `
    <div class="dash-head"><h1 class="grow">${t("tabPage")}</h1><a class="btn ghost small" href="/p/${p.slug}?src=link" target="_blank">${t("visitorPage")} ↗</a></div>

    ${section("story", "secStory", hasStory(p), `<form id="storyForm">
      <div class="grid2">${input("nameEn", "nameEn", p.name.en, 'dir="ltr"')}${input("nameAr", "nameAr", p.name.ar, 'dir="rtl"')}
        ${input("taglineEn", "taglineEn", p.tagline?.en, 'dir="ltr"')}${input("taglineAr", "taglineAr", p.tagline?.ar, 'dir="rtl"')}
        ${area("storyEn", "storyEn", p.story.en, 'rows="5" dir="ltr"')}${area("storyAr", "storyAr", p.story.ar, 'rows="5" dir="rtl"')}
        ${input("whatsapp", "whatsapp", p.whatsapp, 'type="tel" dir="ltr" placeholder="050 123 4567"')}</div>
      <label class="row check"><input type="checkbox" name="podMaker" ${p.podMaker ? "checked" : ""} /> <span>${t("pod")}. ${t("podNote")}</span></label>
      <p><button>${t("save")}</button></p></form>`)}

    ${section("video", "secVideo", Boolean(p.videoUrl), `
      <p class="muted">${t("videoLead")}</p>
      <p>${p.videoUrl ? `${t("videoHave")} <a href="${esc(p.videoUrl)}" target="_blank" rel="noopener">${t("watch")}</a>` : t("videoNone")}</p>
      ${uploadRow("video", VIDEO, "uploadVideo")}
      <form id="videoForm" class="adv">${input("videoUrl", "videoUrl", p.videoUrl, 'dir="ltr"')}<p><button class="ghost">${t("save")}</button></p></form>`)}

    ${section("card", "secCard", hasCard(p), `
      <p class="muted">${t("cardLead")}</p>
      <canvas id="preview" class="card-preview"></canvas>
      <p id="arStatus" role="status">${hasCard(p) ? t("cardReady") : ""}</p>
      <progress id="arProgress" max="100" value="0" class="hidden"></progress>
      <div class="row acts">
        ${hasCard(p) ? `<a class="btn big" href="/card/${p.slug}" target="_blank">${t("printCard")} ↗</a><a class="btn ghost" href="/ar/${p.slug}" target="_blank">${t("arView")} ↗</a>` : ""}
        <button id="arBuild" class="${hasCard(p) ? "ghost" : "big"}">${t(hasCard(p) ? "cardRebuild" : "cardBuild")}</button>
      </div>
      ${hasCard(p) ? `<p class="small muted">${t("cardReprint")}</p>` : ""}
      <details class="more adv"><summary>${t("artTitle")}</summary><p class="small muted">${t("artLead")} ${p.media.artwork ? t("artSet") : ""}</p>${uploadRow("artwork", "image/png,image/jpeg,image/webp", "uploadArt")}</details>`)}

    ${section("facts", "secFacts", p.approvedFacts.length > 0, `<form id="factsForm">
      <p class="muted">${t("factsLead")}</p>
      <textarea name="facts" rows="8" dir="auto" aria-label="${t("secFacts")}" placeholder="${t("factsEx")}">${esc(p.approvedFacts.join("\n"))}</textarea>
      <p><button>${t("save")}</button></p></form>`)}

    ${section("visit", "secVisit", Boolean(L(p.visitInfo) || L(p.delivery) || L(p.season)), `<form id="visitForm">
      <div class="grid2">${input("location", "location", p.location)}${input("mapsUrl", "maps", p.mapsUrl, 'dir="ltr" placeholder="https://maps.app.goo.gl/…"')}
        ${pair("visit", p.visitInfo)}${pair("delivery", p.delivery)}${pair("season", p.season)}</div>
      <p><button>${t("save")}</button></p></form>`)}

    ${section("more", "secMore", Boolean(p.subtitles.en || p.subtitles.ar || p.media.signVideo), `<form id="subsForm">
      <p class="muted">${t("subsLead")}</p>
      <div class="grid2">${area("subEn", "subsEn", p.subtitles.en, 'rows="6" dir="ltr" placeholder="00:00.000 --> 00:04.000&#10;Welcome to our farm."')}${area("subAr", "subsAr", p.subtitles.ar, 'rows="6" dir="auto" placeholder="00:00.000 --> 00:04.000&#10;أهلاً بكم في مزرعتنا."')}</div>
      <p><button>${t("save")}</button></p></form>
      <p class="muted">${t(p.media.signVideo ? "signHave" : "signLead")}</p>${uploadRow("signVideo", VIDEO, "uploadSign")}`, "adv")}`;

  el.querySelectorAll("[data-sec]").forEach((d) => d.addEventListener("toggle", () => (d.open ? openSections.add(d.dataset.sec) : openSections.delete(d.dataset.sec))));
  const refresh = async (msg) => { toast(msg); await loadAll(); await pageTab(); };
  const saves = (id, read) => ($(id).onsubmit = (e) => {
    e.preventDefault();
    attempt(async () => { await patch(`/api/producers/${p.id}`, read(e.target)); await refresh(t("saved")); });
  });
  const two = (f, k) => ({ en: f[`${k}En`].value.trim(), ar: f[`${k}Ar`].value.trim() });
  saves("storyForm", (f) => ({ name: readName(f), tagline: two(f, "tagline"), story: two(f, "story"), whatsapp: f.whatsapp.value, podMaker: f.podMaker.checked }));
  saves("videoForm", (f) => ({ videoUrl: f.videoUrl.value.trim() }));
  saves("factsForm", (f) => ({ approvedFacts: f.facts.value.split("\n") }));
  saves("visitForm", (f) => ({ location: f.location.value.trim(), mapsUrl: f.mapsUrl.value.trim(), visitInfo: two(f, "visit"), delivery: two(f, "delivery"), season: two(f, "season") }));
  saves("subsForm", (f) => ({ subtitles: { en: f.subEn.value, ar: f.subAr.value } }));
  el.querySelectorAll("[data-upload]").forEach((f) => (f.onsubmit = async (e) => {
    e.preventDefault();
    const file = f.querySelector("input").files[0];
    if (!file) return toast(t("chooseFile"));
    const btn = f.querySelector("button");
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = t("uploading");
    if (await attempt(() => uploadMedia(p, f.dataset.upload, file))) return refresh(t("uploaded"));
    btn.disabled = false;
    btn.textContent = label;
  }));

  const { drawCardFront } = await import("/cardart.js");
  const preview = $("preview");
  drawCardFront(preview, p).catch(() => {});
  // Draws the card front and compiles it into the MindAR tracking file, in this browser.
  $("arBuild").onclick = async (e) => {
    const bar = $("arProgress");
    const status = $("arStatus");
    e.target.disabled = true;
    bar.classList.remove("hidden");
    status.textContent = t("cardWait");
    try {
      await drawCardFront(preview, p);
      const { Compiler } = await import("/vendor/mind-ar-1.2.5/mindar-image.prod.js");
      const compiler = new Compiler();
      await compiler.compileImageTargets([preview], (pct) => (bar.value = pct));
      const mind = await compiler.exportData();
      const png = await new Promise((r) => preview.toBlob(r, "image/png"));
      await uploadMedia(p, "arFront", png, "image/png");
      await uploadMedia(p, "arMind", new Blob([mind]), "application/octet-stream");
      await refresh(t("cardMade"));
    } catch (err) {
      console.error(err);
      status.textContent = t("cardFailed", { error: err.message });
      bar.classList.add("hidden");
      e.target.disabled = false;
    }
  };
}

// ---------- Register a producer (staff) ----------
function registerTab() {
  $("tab-register").innerHTML = `<h1>${t("regTitle")}</h1>
    <form class="card" id="registerForm"><p class="muted">${t("regLead")}</p>
      <div class="grid2">${input("nameEn", "nameEn", "", 'dir="ltr"')}${input("nameAr", "nameAr", "", 'dir="rtl"')}
        ${input("location", "location", "Al Dhafra")}${input("whatsapp", "whatsapp", "", 'type="tel" dir="ltr" placeholder="050 123 4567"')}
        <label>${t("connector")}<select name="connectorId"><option value="">${t("noConnector")}</option>${connectors.map((c) => `<option value="${c.id}">${esc(c.name)} (${esc(c.area)})</option>`).join("")}</select></label></div>
      <label class="row check"><input type="checkbox" name="isSample" /> <span>${t("isSample")}</span></label>
      <p><button class="big">${t("create")}</button></p></form>`;
  $("registerForm").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    attempt(async () => {
      const p = await api("/api/producers", {
        body: { name: readName(f), location: f.location.value, whatsapp: f.whatsapp.value, connectorId: f.connectorId.value || null, isSample: f.isSample.checked },
      });
      pick(p.id);
      await loadAll();
      toast(t("created"));
      await go("home");
    });
  };
}

// ---------- Start ----------
function pick(id) {
  current = id;
  localStorage.setItem("lc_dash_producer", id);
  $("pick").value = id;
  adding = null;
  snap = null;
  openSections.clear();
}
$("pick").onchange = (e) => { pick(e.target.value); show(tab); };
$("tabs").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  adding = null;
  go(b.dataset.tab);
};
$("logout").onclick = async () => {
  await Promise.all([api("/api/logout", { body: {} }), api("/api/users/logout", { body: {} })]);
  location.href = isStaff ? "/login" : "/account";
};
$("langBtn").onclick = () => {
  if ($("snapText")) snap.transcript = $("snapText").value;
  setDashLang(dashLang() === "ar" ? "en" : "ar");
  labels();
  fillPicker();
  show(tab);
};
// Simple mode: larger text and buttons, optional sections hidden.
function applySimple(on) {
  document.body.classList.toggle("simple", on);
  $("simpleBtn").setAttribute("aria-pressed", String(on));
  localStorage.setItem("lc_simple", on ? "1" : "");
}
$("simpleBtn").onclick = () => applySimple(!document.body.classList.contains("simple"));
applySimple(Boolean(localStorage.getItem("lc_simple")));

setDashLang(getLang());
const session = await api("/api/me");
function labels() {
  setLang(dashLang()); // remembers the choice and sets the page direction
  document.title = `${isStaff ? t("dashStaff") : t("dashFor")} · The Living Card`;
  $("langBtn").textContent = dashLang() === "ar" ? "English" : "العربية";
  for (const el of document.querySelectorAll("[data-t]")) el.textContent = t(el.dataset.t);
  $("who").textContent = isStaff ? t("dashStaff") : `${t("dashFor")} · @${session.username}`;
}
if (!session.authed) location.href = "/account?next=/dashboard";
else {
  uploadMode = session.uploadMode || "local";
  isStaff = session.role === "staff";
  document.body.classList.toggle("is-staff", isStaff);
  if (!isStaff) current = session.producerId;
  labels();
  await loadAll();
  await show("home");
}
