import { I18N, getLang, setLang, visitorId, api, esc, toast } from "/common.js";
import { drawPatternStrip, drawCardFront, CARD_W, CARD_H } from "/cardart.js";

const slug = location.pathname.split("/").filter(Boolean).pop();
const src = new URLSearchParams(location.search).get("src") || "link";
let lang = getLang();
let producer = null;
let visit = null;
let account = null; // signed-in visitor (optional)
const chat = []; // {role, content, mode?, needs_human?, products?}
// The order sheet: which product, and whether it's for now or the next harvest.
let sheet = { product: null, kind: "order", contact: "", sent: null };

const t = (k) => I18N[lang]?.[k] ?? I18N.en[k] ?? k;
const L = (obj) => obj?.[lang] || obj?.en || obj?.ar || "";
const $ = (id) => document.getElementById(id);

// ---------- Accessibility: read aloud, larger text, high contrast (remembered on this device) ----------
let reading = false;
let useSign = false;
const a11y = JSON.parse(localStorage.getItem("lc_a11y") || '{"large":false,"contrast":false}');
function applyA11y() {
  document.documentElement.classList.toggle("a11y-large", a11y.large);
  document.documentElement.classList.toggle("a11y-contrast", a11y.contrast);
  localStorage.setItem("lc_a11y", JSON.stringify(a11y));
}
applyA11y();

function pageScript() {
  const parts = [L(producer.name), L(producer.tagline), producer.location];
  if (producer.podMaker) parts.push(t("podBadge"));
  parts.push(`${t("story")}. ${L(producer.story)}`, t("products"));
  for (const p of producer.products) {
    parts.push(`${L(p.name)}. ${p.price > 0 ? `${t("priceLabel")}: ${p.price} ${lang === "ar" ? "درهم" : "dirhams"}` : t("askPrice")}. ${t(p.availability)}. ${L(p.description)}`);
  }
  return parts.filter(Boolean).join(". ");
}

function speak() {
  const synth = window.speechSynthesis;
  if (!synth) return toast("Read aloud isn't supported in this browser.");
  synth.cancel();
  const u = new SpeechSynthesisUtterance(pageScript());
  u.lang = xlang ? xlang.code : lang === "ar" ? "ar-SA" : "en-US";
  const voice = synth.getVoices().find((v) => v.lang?.toLowerCase().startsWith(lang));
  if (voice) u.voice = voice;
  u.rate = 0.95;
  u.onend = u.onerror = () => {
    reading = false;
    const b = document.getElementById("readBtn");
    if (b) { b.textContent = t("readAloud"); b.setAttribute("aria-pressed", "false"); }
  };
  reading = true;
  synth.speak(u);
}

function videoHtml(url) {
  if (!url) return `<div class="video"><div>🎥<br>${esc(t("noVideo"))}</div></div>`;
  const yt = url.match(/(?:youtu\.be\/|v=|shorts\/)([\w-]{11})/);
  if (yt) return `<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${yt[1]}?cc_load_policy=1&hl=${lang}" allowfullscreen></iframe></div>`;
  const tracks = (producer.subtitleLangs || [])
    .map(
      (l) =>
        `<track kind="subtitles" srclang="${l}" label="${l === "ar" ? "العربية" : "English"}" src="/api/producers/${slug}/subtitles/${l}.vtt" ${l === lang ? "default" : ""}>`,
    )
    .join("");
  return `<div class="video"><video src="${esc(url)}" controls playsinline preload="metadata">${tracks}</video></div>`;
}

const fillT = (k, v) => t(k).replace(/\{(\w+)\}/g, (m, x) => v[x] ?? m);
const pageUrl = () => `${location.origin}/p/${slug}?src=share`;
const waLink = () => `https://wa.me/${producer.whatsapp}?text=${encodeURIComponent(fillT("waAskText", { producer: L(producer.name), url: pageUrl() }))}`;
// The Dhafra Run: the next scheduled day orders travel to city pickup points.
let run = null;
const runDay = () => (run ? new Date(`${run.date}T12:00:00Z`).toLocaleDateString(lang === "ar" ? "ar-AE" : "en-GB", { weekday: "long", day: "numeric", month: "long" }) : "");
// The confirmed order, with its code and delivery choice, sent by the visitor to the producer's WhatsApp.
function waSentLink(p, sent) {
  const price = p?.price > 0 ? ` (${p.price * sent.qty} ${p.currency})` : "";
  const how = sent.delivery === "pickup"
    ? fillT("howRun", { city: L(run?.cities?.[sent.city]) || sent.city, date: runDay() })
    : t(sent.delivery === "farm" ? "howFarm" : "howArranged");
  const text = fillT("waFull", {
    producer: L(producer.name), code: sent.code, qty: sent.qty, product: p ? L(p.name) : t("general"), price, how,
    name: sent.name ? fillT("nameLine", { name: sent.name }) : "",
  }).trim();
  return `https://wa.me/${producer.whatsapp}?text=${encodeURIComponent(text)}`;
}
// The whole order written out, in the visitor's language, ready to send to the producer.
const waOrderLink = (p, qty = 1) => {
  const price = p.price > 0 ? ` (${p.price} ${p.currency}${p.size ? ` / ${p.size}` : ""})` : "";
  const text = fillT("waOrderText", { producer: L(producer.name), qty, product: L(p.name), price, url: pageUrl() });
  return `https://wa.me/${producer.whatsapp}?text=${encodeURIComponent(text)}`;
};
const isSaved = () => Boolean(visit?.saved || account?.savedProducerIds?.includes(producer.id));
// Someone who has ordered from this producer before sees "Order again"; everyone else sees "Order".
const orderedKey = () => `lc_ordered_${producer.id}`;
const hasOrdered = () => Boolean(visit?.ordered || localStorage.getItem(orderedKey()));
const orderWord = () => t(hasOrdered() ? "orderAgain" : "order");
// Coming back here after signing up must not count as another scan.
const signupLink = (back) =>
  `/account?mode=signup&role=visitor${back ? `&next=${encodeURIComponent(`/p/${slug}?from=account`)}` : ""}`;

const priceText = (p) => (p.price > 0 ? `${p.price} ${esc(p.currency)}` : esc(t("askPrice")));

function productHtml(p) {
  const out = p.availability === "out";
  return `
    <div class="prod ${out ? "is-out" : ""}">
      <div class="prod-img">${p.image ? `<img src="${esc(p.image)}" alt="${esc(L(p.name))}" loading="lazy">` : `<span aria-hidden="true">🌴</span>`}</div>
      <div class="prod-body">
        <strong>${esc(L(p.name))}</strong>
        <div class="small muted">${esc(L(p.description))}</div>
        <div class="row" style="justify-content:space-between;margin:.5rem 0">
          <span class="price">${priceText(p)}${p.size ? ` <small>/ ${esc(p.size)}</small>` : ""}</span>
          <span class="pill ${p.availability}"><span aria-hidden="true">${{ in_stock: "✓", low: "!", out: "✕" }[p.availability] ?? ""}</span> ${esc(t(p.availability))}</span>
        </div>
        <div class="prod-acts">
          <button class="grow ${out ? "ghost" : ""}" data-order="${p.id}">${esc(out ? t("reserve") : orderWord())}</button>
          ${!out && producer.whatsapp ? `<a class="btn green wa-btn" target="_blank" rel="noopener" href="${esc(waOrderLink(p))}" aria-label="${esc(t("waOrderLabel"))}: ${esc(L(p.name))}">${esc(t("waOrder"))}</a>` : ""}
        </div>
      </div>
    </div>`;
}

// One quiet line about the account, never a wall: the page is always usable without one.
function accountLine() {
  if (isSaved()) return `<p><a class="saved-chip" href="/account">${esc(t("savedCard"))}</a></p>`;
  if (account) return "";
  const back = visit?.isReturn;
  return `<div class="save-line ${back ? "again" : ""}"><span>${esc(back ? t("welcomeBack").replace("{n}", visit.visits) : t("saveLead"))}</span>
    <a class="btn small" href="${esc(signupLink(true))}">${esc(t("saveCard"))}</a></div>`;
}

// ---------- Other language: the page and the assistant, translated by AI ----------
// Arabic and English are written by hand; any other language is translated on request.
const OTHER_LANGS = [
  ["हिन्दी", "Hindi", "hi"], ["اردو", "Urdu", "ur"], ["മലയാളം", "Malayalam", "ml"], ["Tagalog", "Tagalog", "tl"],
  ["বাংলা", "Bengali", "bn"], ["தமிழ்", "Tamil", "ta"], ["Русский", "Russian", "ru"], ["中文", "Chinese", "zh"],
  ["Français", "French", "fr"], ["Deutsch", "German", "de"], ["Español", "Spanish", "es"], ["Italiano", "Italian", "it"],
  ["Türkçe", "Turkish", "tr"], ["فارسی", "Persian", "fa"], ["日本語", "Japanese", "ja"], ["한국어", "Korean", "ko"],
];
const RTL = new Set(["ur", "fa", "he", "ps", "sd", "ckb", "ug", "yi"]);
let xlang = null; // { name, native, code } while another language is on

function applyLang() {
  if (!xlang) return setLang(lang);
  document.documentElement.lang = xlang.code;
  document.documentElement.dir = RTL.has(xlang.code) ? "rtl" : "ltr";
}

// What gets translated: every interface text, plus the producer's own words.
function textsToTranslate() {
  const texts = {};
  for (const [k, v] of Object.entries(I18N.en)) {
    if (typeof v === "string") texts[`ui.${k}`] = v;
    else if (Array.isArray(v)) v.forEach((s, i) => (texts[`ui.${k}.${i}`] = s));
  }
  const en = (o) => o?.en || o?.ar || "";
  for (const f of ["tagline", "story", "visitInfo", "delivery", "season"]) if (en(producer[f])) texts[`p.${f}`] = en(producer[f]);
  for (const p of producer.products) {
    if (en(p.name)) texts[`prd.${p.id}.name`] = en(p.name);
    if (en(p.description)) texts[`prd.${p.id}.description`] = en(p.description);
  }
  return texts;
}

async function useOtherLanguage(choice, quiet = false) {
  const code = choice.code || `x-${choice.name.toLowerCase().replace(/[^a-z]/g, "").slice(0, 12) || "other"}`;
  if (!quiet) toast(t("translating"), 30000);
  let r;
  try {
    r = await api("/api/translate", { body: { language: choice.name, texts: textsToTranslate() } });
  } catch (err) {
    toast(err.message || t("translateFail"), 6000);
    return false;
  }
  const ui = {};
  const lists = {};
  for (const [k, v] of Object.entries(r.texts)) {
    if (k.startsWith("ui.")) {
      const m = k.slice(3).match(/^(.+)\.(\d+)$/);
      if (m && Array.isArray(I18N.en[m[1]])) (lists[m[1]] ??= [])[Number(m[2])] = v;
      else ui[k.slice(3)] = v;
    } else if (k.startsWith("p.")) (producer[k.slice(2)] ??= {})[code] = v;
    else if (k.startsWith("prd.")) {
      const [, id, field] = k.split(".");
      const p = producer.products.find((x) => x.id === id);
      if (p) (p[field] ??= {})[code] = v;
    }
  }
  I18N[code] = { ...ui, ...lists, lang: "English" };
  xlang = { name: choice.name, native: choice.native || choice.name, code };
  lang = code;
  localStorage.setItem("lc_xlang", JSON.stringify(xlang));
  if ($("langSheet").open) $("langSheet").close();
  toast(t("aiTranslated"), 2500);
  render();
  return true;
}

function backToEnglish() {
  xlang = null;
  localStorage.removeItem("lc_xlang");
  lang = "en";
  render();
}

function openLangSheet() {
  const box = $("langSheet");
  box.innerHTML = `${sheetHead(esc(t("otherLang")))}
    <p class="muted">${esc(t("otherLangLead"))}</p>
    <div class="lang-grid">${OTHER_LANGS.map(([nat, name, code]) => `<button type="button" class="ghost" data-xl="${code}" lang="${code}">${esc(nat)}<small>${esc(name)}</small></button>`).join("")}</div>
    <form class="row" id="xlForm" style="margin-top:.8rem">
      <input id="xlName" class="grow" maxlength="40" placeholder="${esc(t("typeLang"))}" aria-label="${esc(t("typeLang"))}" />
      <button>${esc(t("translateBtn"))}</button>
    </form>
    <p class="small muted">${esc(t("aiTranslatedNote"))}</p>`;
  wireClose(box);
  box.querySelectorAll("[data-xl]").forEach((b) => (b.onclick = () => {
    const [native, name, code] = OTHER_LANGS.find((x) => x[2] === b.dataset.xl);
    useOtherLanguage({ native, name, code });
  }));
  $("xlForm").onsubmit = (e) => {
    e.preventDefault();
    const name = $("xlName").value.trim();
    if (name) useOtherLanguage({ name, native: name });
  };
  if (!box.open) box.showModal();
}

// ---------- Gift a Living Card: send this producer's card to a friend ----------
const loadImg = (src) => new Promise((ok, fail) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = fail; i.src = src; });

function wrapText(ctx, text, maxW) {
  const words = String(text).split(/\s+/), lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

async function giftCanvas(from, note) {
  const W = CARD_W, H = CARD_H + 560;
  const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fffaf2";
  ctx.fillRect(0, 0, W, H);
  const front = producer.media?.arFront ? await loadImg(producer.media.arFront) : await drawCardFront(document.createElement("canvas"), producer);
  ctx.drawImage(front, 0, 0, W, CARD_H);
  const qr = await loadImg(`/qr/${encodeURIComponent(slug)}.svg?src=gift`);
  const rtl = document.documentElement.dir === "rtl";
  const q = 400, pad = 60, top = CARD_H + 80;
  ctx.drawImage(qr, rtl ? W - pad - q : pad, top, q, q);
  ctx.direction = rtl ? "rtl" : "ltr";
  ctx.textAlign = rtl ? "right" : "left";
  const x = rtl ? W - pad - q - 50 : pad + q + 50, maxW = W - q - pad * 2 - 50;
  let y = top + 40;
  const write = (text, font, color, lh) => {
    ctx.font = font; ctx.fillStyle = color;
    for (const l of wrapText(ctx, text, maxW)) { ctx.fillText(l, x, y); y += lh; }
  };
  const sans = "system-ui, 'Segoe UI', Tahoma, sans-serif";
  write(from ? `🎁 ${t("giftFromLine").replace("{name}", from)}` : `🎁 ${t("giftFor")}`, `bold 46px ${sans}`, "#7b3f1d", 60);
  if (note) { y += 6; write(`“${note}”`, `italic 38px ${sans}`, "#2b1a10", 50); }
  y += 14;
  write(t("giftScan").replace("{producer}", L(producer.name)), `34px ${sans}`, "#4a3426", 46);
  ctx.font = `26px ${sans}`; ctx.fillStyle = "#a0521d";
  ctx.fillText("The Living Card · Dhafra Connect", x, CARD_H + 560 - 50);
  return c;
}

function openGift() {
  const box = $("giftSheet");
  box.innerHTML = `${sheetHead(esc(t("giftTitle")))}
    <p class="muted">${esc(t("giftLead"))}</p>
    <form id="giftForm">
      <label for="giftFrom">${esc(t("giftFrom"))}</label><input id="giftFrom" maxlength="40" autocomplete="name" />
      <label for="giftNote">${esc(t("giftNote"))}</label><input id="giftNote" maxlength="120" />
      <p><button class="big wide-btn">${esc(t("giftMake"))}</button></p>
    </form>
    <div id="giftOut"></div>`;
  wireClose(box);
  $("giftForm").onsubmit = async (e) => {
    e.preventDefault();
    const from = $("giftFrom").value.trim(), note = $("giftNote").value.trim();
    const canvas = await giftCanvas(from, note);
    const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
    const file = new File([blob], `living-card-gift-${slug}.png`, { type: "image/png" });
    const url = `${location.origin}/p/${slug}?src=gift`;
    const text = t("giftShareText").replace("{producer}", L(producer.name)).replace("{url}", url);
    const img = URL.createObjectURL(blob);
    $("giftOut").innerHTML = `<img class="gift-preview" src="${img}" alt="${esc(t("giftTitle"))}">
      <div class="row"><button type="button" class="big grow" id="giftSend">${esc(t("giftSend"))}</button>
      <a class="btn ghost" href="${img}" download="${file.name}">⬇ ${esc(t("giftDownload"))}</a></div>`;
    $("giftSend").onclick = async () => {
      try {
        if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], text });
        if (navigator.share) return await navigator.share({ title: L(producer.name), text, url });
        await navigator.clipboard.writeText(text);
        toast(t("linkCopied"));
      } catch {}
    };
  };
  if (!box.open) box.showModal();
}

function render() {
  applyLang();
  document.title = `${L(producer.name)} · The Living Card`;
  document.querySelector("[data-t=platform]").textContent = t("platform");
  $("homeLink").title = t("backHome");
  $("langBtn").textContent = xlang ? "English" : t("lang");
  $("xlangBtn").textContent = xlang ? `🌐 ${xlang.native}` : "🌐";
  $("xlangBtn").title = t("otherLang");
  $("xlangBtn").setAttribute("aria-label", t("otherLang"));
  $("acctLink").textContent = account ? `@${account.username}` : t("signIn");
  $("acctLink").href = account ? "/account" : `/account?next=${encodeURIComponent(`/p/${slug}?from=account`)}`;

  const mapHref =
    producer.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(producer.location || "Al Dhafra")}`;
  const info = [
    ["📍", t("infoLocation"), `${esc(producer.location || "Al Dhafra")}<br><a href="${esc(mapHref)}" target="_blank" rel="noopener">${esc(t("directions"))} ↗</a>`],
    L(producer.visitInfo) && ["🗓️", t("infoVisits"), esc(L(producer.visitInfo))],
    L(producer.delivery) && ["🚚", t("infoDelivery"), esc(L(producer.delivery))],
    L(producer.season) && ["🌴", t("infoSeason"), esc(L(producer.season))],
  ]
    .filter(Boolean)
    .map(([icon, label, body]) => `<div class="info-tile"><span class="info-icon" aria-hidden="true">${icon}</span><div><b>${esc(label)}</b><div class="small">${body}</div></div></div>`)
    .join("");

  $("app").innerHTML = `
    ${producer.approved === false ? `<div class="notice">${esc(t("notListed"))}</div>` : ""}
    ${xlang ? `<div class="ai-note">🌐 ${esc(t("aiTranslated"))} · <button type="button" class="link" id="toEnglish">English</button> · <button type="button" class="link" id="toArabic">العربية</button></div>` : ""}

    <section class="hero hero-card">
      <div class="hero-banner">${producer.media?.artwork ? `<img src="${esc(producer.media.artwork)}" alt="">` : `<canvas id="heroArt" aria-hidden="true"></canvas>`}</div>
      <div class="hero-body">
        <div class="row" style="justify-content:space-between;align-items:flex-start">
          <h1>${esc(L(producer.name))}</h1>
          <span class="pill local-pill">🌴 ${esc(t("madeInDhafra"))}</span>
        </div>
        <p class="hero-tagline">${esc(L(producer.tagline))}</p>
        ${producer.podMaker ? `<p><span class="pod-badge">💜 ${esc(t("podBadge"))}</span></p>` : ""}
        ${producer.isSample ? `<p><span class="sample-badge">${esc(t("sampleNote"))}</span></p>` : ""}
        ${producer.media?.arMind ? `<a class="btn big green wide-btn" href="/ar/${slug}">${esc(t("viewAR"))}</a>` : ""}
        ${accountLine()}
        <div class="row tools">
          <button type="button" class="link" id="shareBtn">↗ ${esc(t("share"))}</button>
          <button type="button" class="link" id="giftBtn">🎁 ${esc(t("giftCard"))}</button>
        </div>
        <div class="a11y-bar" role="group" aria-label="${esc(t("a11yBar"))}">
          <button class="ghost" id="readBtn" aria-pressed="${reading}">${esc(t(reading ? "stopReading" : "readAloud"))}</button>
          <button class="ghost" id="largeBtn" aria-pressed="${a11y.large}">${esc(t("largeText"))}</button>
          <button class="ghost" id="contrastBtn" aria-pressed="${a11y.contrast}">${esc(t("contrast"))}</button>
        </div>
      </div>
    </section>

    <section class="sect" id="story">
      <h2>${esc(t("meetMaker"))}</h2>
      ${producer.videoUrl ? videoHtml(useSign && producer.media?.signVideo ? producer.media.signVideo : producer.videoUrl) : ""}
      ${producer.media?.signVideo ? `<p><button class="ghost small" id="signBtn">${esc(t(useSign ? "standardVersion" : "signVersion"))}</button></p>` : ""}
      <p>${esc(L(producer.story) || t("noStory"))}</p>
      ${producer.connector ? `<p class="small muted">${esc(t("supportedBy"))}: ${esc(producer.connector.name)}</p>` : ""}
    </section>

    <section class="sect" id="products">
      <h2>${esc(t("products"))}</h2>
      ${producer.products.length ? `<div class="prod-grid">${producer.products.map(productHtml).join("")}</div>` : `<p class="muted">${esc(t("noProducts"))}</p>`}
      <p class="center"><button type="button" class="link" id="anyBtn">${esc(t("anyHarvest"))}</button></p>
    </section>

    <section class="sect" id="visit">
      <h2>${esc(t("goodToKnow"))}</h2>
      <div class="info-grid">${info}</div>
    </section>

    <div class="action-bar">
      <a class="btn" href="#products">${esc(orderWord())}</a>
      <button type="button" class="ghost" id="askBtn">${esc(t("arAsk"))}</button>
      ${producer.whatsapp ? `<a class="btn green" target="_blank" rel="noopener" href="${waLink()}">WhatsApp</a>` : ""}
    </div>`;
  if ($("heroArt")) drawPatternStrip($("heroArt"), producer.slug);
  wire();
}

// ---------- Order sheet: one short form, for now or for the next harvest ----------
function openOrder(productId) {
  const product = producer.products.find((p) => p.id === productId) ?? null;
  sheet = { product, kind: product && product.availability !== "out" ? "order" : "reserve", contact: sheet.contact || account?.lastContact || "", sent: null };
  renderSheet();
  if (!$("orderSheet").open) $("orderSheet").showModal();
}

const sheetHead = (title) =>
  `<div class="sheet-head"><h2 tabindex="-1">${title}</h2><button type="button" class="ghost small" data-close aria-label="${esc(t("close"))}">✕</button></div>`;

function deliveryHtml() {
  const pick = sheet.delivery ?? "farm";
  const opt = (v, title, sub) => `<label class="get-opt"><input type="radio" name="delivery" value="${v}" ${pick === v ? "checked" : ""} />
    <span><b>${esc(title)}</b><small>${esc(sub)}</small></span></label>`;
  return `<fieldset class="get"><legend>${esc(t("getTitle"))}</legend>
    ${opt("farm", t("getFarm"), t("getFarmD"))}
    ${run ? opt("pickup", t("getRun"), fillT("getRunD", { date: runDay() })) : ""}
    ${pick === "pickup" && run ? `<div class="get-city"><label for="city">${esc(t("getCity"))}</label>
      <select id="city" name="city">${Object.entries(run.cities).map(([k, v]) => `<option value="${k}" ${sheet.city === k ? "selected" : ""}>${esc(L(v))}</option>`).join("")}</select>
      <p class="small muted">${esc(t("runWhat"))}</p></div>` : ""}
    ${opt("arranged", t("getArranged"), t("getArrangedD"))}</fieldset>`;
}

function renderSheet() {
  const { product: p, kind, sent } = sheet;
  const box = $("orderSheet");
  if (sent) {
    const fill = (k) => esc(t(k).replace("{name}", L(producer.name)).replace("{contact}", sent.contact).replace("{qty}", sent.qty).replace("{product}", p ? L(p.name) : t("notifyAny")));
    const order = kind === "order";
    box.innerHTML = `${sheetHead(fill(order ? "sentTitle" : sent.qty ? "reserveSentTitle" : "notifySentTitle"))}
      <div class="sent-panel" role="status"><span class="sent-check" aria-hidden="true">✓</span><p>${fill(order ? "sentNext" : "notifySentNext")}
        ${order && sent.code ? `<br><span class="small">${esc(t("orderCode"))}: <b class="code">${esc(sent.code)}</b></span>` : ""}</p></div>
      ${order && producer.whatsapp ? `<a class="btn big green wide-btn" id="sendWa" target="_blank" rel="noopener" href="${esc(waSentLink(p, sent))}">${esc(fillT("sendWa", { name: L(producer.name) }))}</a>
        <p class="small muted center">${esc(t("sendWaWhy"))}</p>` : ""}
      ${account
        ? `<a class="btn big wide-btn" href="/account">${esc(t("trackOrders"))}</a>`
        : `<div class="ask-account"><b>${esc(t("trackTitle"))}</b><p class="small muted">${esc(t("trackLead"))}</p>
           <a class="btn big wide-btn" href="${signupLink(false)}">${esc(t("createAccount"))}</a></div>`}
      <button type="button" class="ghost wide-btn" data-close>${esc(t(account ? "backToProducts" : "noThanks"))}</button>
`;
  } else {
    const canOrder = p && p.availability !== "out";
    box.innerHTML = `${sheetHead(esc(kind === "order" ? orderWord() : t("reserve")))}
      ${p ? `<div class="sheet-prod">${p.image ? `<img src="${esc(p.image)}" alt="">` : ""}<div><b>${esc(L(p.name))}</b><div class="price">${priceText(p)}</div></div></div>` : ""}
      ${canOrder ? `<div class="seg">
        <button type="button" data-kind="order" aria-pressed="${kind === "order"}">${esc(t("kindNow"))}</button>
        <button type="button" data-kind="reserve" aria-pressed="${kind === "reserve"}">${esc(t("kindNext"))}</button></div>` : ""}
      <form id="sheetForm">
        ${p ? `<label for="qty">${esc(t("quantity"))}</label>
          ${kind === "order"
            ? `<div class="stepper"><button type="button" class="ghost" data-step="-1" aria-label="−1">−</button>
               <input id="qty" name="quantity" type="number" inputmode="numeric" min="1" max="999" value="1" required />
               <button type="button" class="ghost" data-step="1" aria-label="+1">+</button></div>`
            : `<select id="qty" name="quantity">${[0, 1, 2, 3, 4, 5, 10].map((n) => `<option value="${n}">${n || esc(t("reserveNone"))}</option>`).join("")}</select>`}` : ""}
        ${kind === "order" ? deliveryHtml() : ""}
        <label for="contact">${esc(t("contact"))}</label>
        <input id="contact" name="contact" required maxlength="100" value="${esc(sheet.contact)}" />
        ${kind === "order"
          ? `<details class="more"><summary>${esc(t("addNote"))}</summary>
               <label for="cname">${esc(t("yourName"))}</label><input id="cname" name="customerName" maxlength="100" autocomplete="name" value="${esc(account?.displayName ?? "")}" />
               <label for="cmsg">${esc(t("message"))}</label><textarea id="cmsg" name="message" rows="2" maxlength="1000"></textarea></details>`
          : `<label class="row consent"><input type="checkbox" name="consent" required /> <span>${esc(t("notifyConsent"))}</span></label>`}
        <p class="form-err" role="alert"></p>
        <button class="big wide-btn">${esc(t(kind === "order" ? "submit" : "notifySubmit"))}</button>
        ${kind === "order" && p && producer.whatsapp ? `<p class="center small"><a id="waSheet" target="_blank" rel="noopener" href="${esc(waOrderLink(p))}">${esc(t("waOrSheet"))} ↗</a></p>` : ""}
        <p class="small muted center">${esc(t(kind === "order" ? "orderNote" : "notifyLead"))}</p>
      </form>`;
    box.querySelectorAll("[data-kind]").forEach((b) => (b.onclick = () => { sheet.contact = $("sheetForm").contact.value; sheet.kind = b.dataset.kind; renderSheet(); }));
    box.querySelectorAll("[data-step]").forEach((b) => (b.onclick = () => { const q = $("qty"); q.value = Math.min(999, Math.max(1, (Number(q.value) || 1) + Number(b.dataset.step))); }));
    const syncWa = () => { const w = $("waSheet"); if (w) w.href = waOrderLink(p, Math.min(999, Math.max(1, Number($("qty").value) || 1))); };
    box.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", syncWa));
    $("qty")?.addEventListener("input", syncWa);
    $("sheetForm").onsubmit = submitSheet;
    // Changing how to get it redraws the form (to show the city), keeping what was typed.
    box.querySelectorAll("[name=delivery]").forEach((x) => (x.onchange = () => {
      const f = $("sheetForm");
      Object.assign(sheet, { delivery: x.value, contact: f.contact.value, qtyDraft: f.quantity?.value, city: f.city?.value ?? sheet.city });
      renderSheet();
      if ($("qty") && sheet.qtyDraft) $("qty").value = sheet.qtyDraft;
    }));
  }
  wireClose(box);
}

async function submitSheet(e) {
  e.preventDefault();
  const f = e.target;
  const btn = f.querySelector("button.big");
  const order = sheet.kind === "order";
  const body = { slug, lang, visitorId: visitorId(), productId: sheet.product?.id ?? "", quantity: f.quantity?.value ?? 0, contact: f.contact.value };
  btn.disabled = true;
  try {
    let made = {};
    if (order) {
      const delivery = f.querySelector("[name=delivery]:checked")?.value ?? "arranged";
      made = await api("/api/inquiries", { body: { ...body, src, type: "reorder", customerName: f.customerName.value, message: f.message.value, delivery, city: f.city?.value } });
    } else await api("/api/subscriptions", { body: { ...body, consent: f.consent.checked } });
    sheet.contact = f.contact.value;
    sheet.sent = { contact: f.contact.value, qty: Number(body.quantity), code: made.code, delivery: made.delivery, city: made.city, name: f.customerName?.value.trim() };
    if (order) {
      localStorage.setItem(orderedKey(), "1");
      document.querySelectorAll("[data-order]:not(.ghost), .action-bar a[href='#products']").forEach((b) => (b.textContent = orderWord()));
    }
    renderSheet();
    $("orderSheet").querySelector("h2").focus();
  } catch (err) {
    f.querySelector(".form-err").textContent = err.message;
    btn.disabled = false;
  }
}

function wireClose(box) {
  box.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => box.close()));
  box.onclick = (e) => { if (e.target === box) box.close(); }; // tap outside
}

// ---------- Chat sheet ----------
function renderChat() {
  const box = $("chatSheet");
  box.innerHTML = `${sheetHead(esc(t("askTitle")))}
    <div class="chat-log" id="log" aria-live="polite"></div>
    <div class="suggest" id="suggest">${t("suggestions").map((s) => `<button type="button">${esc(s)}</button>`).join("")}</div>
    <form class="ask-form" id="askForm">
      <input id="q" autocomplete="off" aria-label="${esc(t("askPlaceholder"))}" placeholder="${esc(t("askPlaceholder"))}" />
      <button type="button" class="ghost" id="mic" aria-label="${esc(t("speakLabel"))}">${t("speak")}</button>
      <button>${esc(t("send"))}</button>
    </form>`;
  wireClose(box);
  wireChat();
  renderLog();
}

function openChat() {
  renderChat();
  if (!$("chatSheet").open) $("chatSheet").showModal();
}

function renderLog() {
  const log = document.getElementById("log");
  if (!log) return;
  log.innerHTML = chat
    .map((m, i) => {
      let html = `<div class="msg ${m.role}" dir="auto">${esc(m.content)}${m.mode === "offline" ? `<span class="meta">${esc(t("offline"))}</span>` : ""}</div>`;
      if (m.needs_human && !m.handedOver) {
        html += `<form class="handover" data-handover="${i}">
          <div class="small">${esc(t("handoverPrompt"))}</div>
          <div class="row" style="margin-top:.4rem">
            <input name="contact" required placeholder="${esc(t("handoverContact"))}" style="flex:1;width:auto" />
            <button class="small">${esc(t("handoverSend"))}</button>
          </div></form>`;
      }
      if (m.handedOver) html += `<div class="handover small">${esc(t("handoverDone"))}</div>`;
      if (m.products?.length) {
        html += `<div class="suggest">${m.products.map((p) => `<button type="button" data-chat-order="${p.id}">${esc(p.availability === "out" ? t("reserve") : orderWord())}: ${esc(L(p.name))}</button>`).join("")}</div>`;
      }
      return html;
    })
    .join("");
  log.scrollTop = log.scrollHeight;
  log.querySelectorAll("[data-chat-order]").forEach((b) => (b.onclick = () => { $("chatSheet").close(); openOrder(b.dataset.chatOrder); }));
  $("suggest").classList.toggle("hidden", chat.length > 0);
}

async function sendQuestion(text) {
  text = text.trim();
  if (!text) return;
  chat.push({ role: "user", content: text });
  chat.push({ role: "assistant", content: "…" });
  renderLog();
  try {
    const history = chat.slice(0, -1).map(({ role, content }) => ({ role, content }));
    const r = await api("/api/assistant", { body: { slug, lang, langName: xlang?.name, messages: history } });
    chat[chat.length - 1] = {
      role: "assistant", content: r.answer, mode: r.mode, needs_human: r.needs_human, question: text,
      products: producer.products.filter((p) => r.recommended_product_ids?.includes(p.id)),
    };
  } catch (e) {
    chat[chat.length - 1] = { role: "assistant", content: e.message, needs_human: true, question: text };
  }
  renderLog();
}

function wire() {
  if ($("toEnglish")) {
    $("toEnglish").onclick = backToEnglish;
    $("toArabic").onclick = () => { xlang = null; localStorage.removeItem("lc_xlang"); lang = "ar"; render(); };
  }
  document.getElementById("readBtn").onclick = (e) => {
    if (reading) {
      window.speechSynthesis?.cancel();
      reading = false;
    } else speak();
    e.target.textContent = t(reading ? "stopReading" : "readAloud");
    e.target.setAttribute("aria-pressed", String(reading));
  };
  document.getElementById("largeBtn").onclick = (e) => {
    a11y.large = !a11y.large;
    applyA11y();
    e.target.setAttribute("aria-pressed", String(a11y.large));
  };
  document.getElementById("contrastBtn").onclick = (e) => {
    a11y.contrast = !a11y.contrast;
    applyA11y();
    e.target.setAttribute("aria-pressed", String(a11y.contrast));
  };
  document.getElementById("shareBtn").onclick = async () => {
    const url = `${location.origin}/p/${slug}?src=share`;
    try {
      if (navigator.share) return await navigator.share({ title: L(producer.name), text: t("shareText"), url });
      await navigator.clipboard.writeText(url);
      toast(t("linkCopied"));
    } catch {}
  };
  $("giftBtn").onclick = openGift;
  const signBtn = document.getElementById("signBtn");
  if (signBtn) signBtn.onclick = () => { useSign = !useSign; render(); };

  document.querySelectorAll("[data-order]").forEach((b) => (b.onclick = () => openOrder(b.dataset.order)));
  $("anyBtn").onclick = () => openOrder(null);
  $("askBtn").onclick = openChat;
}

function wireChat() {
  document.getElementById("askForm").onsubmit = (e) => {
    e.preventDefault();
    const q = document.getElementById("q");
    sendQuestion(q.value);
    q.value = "";
  };
  document.getElementById("suggest").onclick = (e) => {
    if (e.target.tagName === "BUTTON") sendQuestion(e.target.textContent);
  };

  document.getElementById("log").onsubmit = async (e) => {
    e.preventDefault();
    const i = Number(e.target.dataset.handover);
    const m = chat[i];
    try {
      await api("/api/handovers", { body: { slug, lang, question: m.question, contact: e.target.contact.value } });
      m.handedOver = true;
    } catch (err) {
      chat.push({ role: "assistant", content: err.message });
    }
    renderLog();
  };

  // Voice questions (browser speech recognition), typing stays as fallback.
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = document.getElementById("mic");
  if (!SR) mic.classList.add("hidden");
  else
    mic.onclick = () => {
      const rec = new SR();
      rec.lang = xlang ? xlang.code : lang === "ar" ? "ar-AE" : "en-US";
      rec.interimResults = false;
      const q = document.getElementById("q");
      q.placeholder = t("listening");
      rec.onresult = (ev) => sendQuestion(ev.results[0][0].transcript);
      rec.onend = () => (q.placeholder = t("askPlaceholder"));
      rec.start();
    };
}

document.getElementById("langBtn").onclick = () => {
  if (xlang) return backToEnglish();
  lang = lang === "ar" ? "en" : "ar";
  render();
};
document.getElementById("xlangBtn").onclick = openLangSheet;

(async () => {
  try {
    producer = await api(`/api/producers/${encodeURIComponent(slug)}`);
  } catch {
    document.getElementById("app").innerHTML = "<p>Producer not found.</p>";
    return;
  }
  account = (await api("/api/users/me").catch(() => ({}))).user ?? null;
  run = await api("/api/run").catch(() => null);
  // Coming back from the AR view or from signing in counts as the same visit.
  if (!["ar", "account"].includes(new URLSearchParams(location.search).get("from"))) {
    visit = await api("/api/scan", { body: { slug, src, visitorId: visitorId() } }).catch(() => null);
  }
  render();
  // A visitor who chose another language before gets it again.
  const savedX = JSON.parse(localStorage.getItem("lc_xlang") || "null");
  if (savedX?.name) useOtherLanguage(savedX, true);
  // One-tap links (from the card in AR, or a harvest message) open the order sheet with the product chosen.
  const orderId = new URLSearchParams(location.search).get("order");
  if (orderId && producer.products.some((p) => p.id === orderId)) openOrder(orderId);
  // Links from the AR view and older shared links.
  else if (location.hash === "#chat") openChat();
  else if (["#order", "#notify", "#products"].includes(location.hash)) $("products").scrollIntoView({ behavior: "smooth" });
})();
