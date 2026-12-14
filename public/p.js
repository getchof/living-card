import { I18N, getLang, setLang, visitorId, api, esc, toast } from "/common.js";
import { drawPatternStrip } from "/cardart.js";

const slug = location.pathname.split("/").filter(Boolean).pop();
const src = new URLSearchParams(location.search).get("src") || "link";
let lang = getLang();
let producer = null;
let visit = null;
let account = null; // signed-in visitor (optional)
let recommended = new Set();
const chat = []; // {role, content, mode?, needs_human?}
let sent = null; // last confirmation shown in place of a form: { kind: "order" | "notify", contact }

const t = (k) => I18N[lang][k] ?? I18N.en[k] ?? k;
const L = (obj) => obj?.[lang] || obj?.en || "";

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
    parts.push(`${L(p.name)}. ${t("priceLabel")}: ${p.price} ${lang === "ar" ? "درهم" : "dirhams"}. ${t(p.availability)}. ${L(p.description)}`);
  }
  return parts.filter(Boolean).join(". ");
}

function speak() {
  const synth = window.speechSynthesis;
  if (!synth) return toast("Read aloud isn't supported in this browser.");
  synth.cancel();
  const u = new SpeechSynthesisUtterance(pageScript());
  u.lang = lang === "ar" ? "ar-SA" : "en-US";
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

function render() {
  setLang(lang);
  document.title = `${L(producer.name)} · The Living Card`;
  document.querySelector("[data-t=platform]").textContent = t("platform");
  document.getElementById("homeLink").title = t("backHome");
  document.getElementById("langBtn").textContent = t("lang");
  document.getElementById("acctLink").textContent = account ? `👤 @${account.username}` : `👤 ${t("signIn")}`;
  document.getElementById("acctLink").href = account ? "/account" : `/account?next=${encodeURIComponent(location.pathname)}`;

  const products = producer.products
    .map(
      (p) => `
      <div class="prod ${recommended.has(p.id) ? "highlight" : ""} ${p.availability === "out" ? "is-out" : ""}" id="p-${p.id}">
        <div class="prod-img">${p.image ? `<img src="${esc(p.image)}" alt="${esc(L(p.name))}" loading="lazy">` : `<span>🌴</span>`}
          ${recommended.has(p.id) ? `<span class="pill new prod-tag">${esc(t("recommended"))}</span>` : ""}</div>
        <div class="prod-body">
          <strong>${esc(L(p.name))}</strong>
          <div class="small muted">${esc(L(p.description))}</div>
          <div class="row" style="justify-content:space-between;margin:.5rem 0">
            <span class="price">${p.price} ${esc(p.currency)}${p.size ? ` <small>/ ${esc(p.size)}</small>` : ""}</span>
            <span class="pill ${p.availability}"><span aria-hidden="true">${{ in_stock: "✓", low: "!", out: "✕" }[p.availability] ?? ""}</span> ${esc(t(p.availability))}</span>
          </div>
          ${
            p.availability === "out"
              ? `<button class="small ghost" style="width:100%" data-notify="${p.id}">${esc(t("notifyMe"))}</button>`
              : `<button class="small" style="width:100%" data-order="${p.id}">${esc(t("orderAgain"))}</button>`
          }
        </div>
      </div>`,
    )
    .join("");

  const wa = producer.whatsapp
    ? `<a class="btn green" target="_blank" rel="noopener" href="https://wa.me/${producer.whatsapp}?text=${encodeURIComponent(
        `${L(producer.name)} – The Living Card`,
      )}">${esc(t("whatsapp"))}</a>`
    : "";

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

  document.getElementById("app").innerHTML = `
    ${producer.approved === false ? `<div class="welcome-back" style="background:#fff3cd;border-color:#f0d68a;color:#6b4e00">⏳ ${esc(t("notListed"))}</div>` : ""}
    ${producer.isSample ? `<p><span class="sample-badge">${esc(t("sampleNote"))}</span></p>` : ""}
    ${visit?.saved ? `<p><a class="saved-chip" href="/account">${esc(t("savedCard"))}</a></p>` : ""}
    ${visit?.isReturn ? `<div class="welcome-back">${esc(t("welcomeBack").replace("{n}", visit.visits))}</div>` : ""}

    <div class="a11y-bar" role="toolbar" aria-label="${esc(t("a11yBar"))}">
      <button class="ghost small" id="readBtn" aria-pressed="${reading}">${esc(t(reading ? "stopReading" : "readAloud"))}</button>
      <button class="ghost small" id="largeBtn" aria-pressed="${a11y.large}">${esc(t("largeText"))}</button>
      <button class="ghost small" id="contrastBtn" aria-pressed="${a11y.contrast}">${esc(t("contrast"))}</button>
    </div>

    <section class="hero hero-card">
      <div class="hero-banner">${producer.media?.artwork ? `<img src="${esc(producer.media.artwork)}" alt="">` : `<canvas id="heroArt" aria-hidden="true"></canvas>`}</div>
      <div class="hero-body">
        <div class="row" style="justify-content:space-between;align-items:flex-start">
          <h1>${esc(L(producer.name))}</h1>
          <span class="pill local-pill">🌴 ${esc(t("madeInDhafra"))}</span>
        </div>
        <p class="hero-tagline">${esc(L(producer.tagline))}</p>
        ${producer.podMaker ? `<p><span class="pod-badge">💜 ${esc(t("podBadge"))}</span></p>` : ""}
        <div class="info-grid">${info}</div>
      </div>
    </section>

    <nav class="jump subnav row" aria-label="${esc(L(producer.name))}">
      <a href="#story">${esc(t("navStory"))}</a>
      <a href="#products">${esc(t("navProducts"))}</a>
      <a href="#chat">${esc(t("navAsk"))}</a>
      <a href="#order">${esc(t("navOrder"))}</a>
      <button type="button" class="ghost small" id="shareBtn">↗ ${esc(t("share"))}</button>
    </nav>

    <section class="card" id="story">
      <h2>${esc(t("meetMaker"))}</h2>
      <div class="row" style="margin-bottom:.8rem">
        ${producer.media?.arMind ? `<a class="btn green" href="/ar/${slug}">${esc(t("viewAR"))}</a>` : ""}
        ${producer.media?.signVideo ? `<button class="ghost" id="signBtn">${esc(t(useSign ? "standardVersion" : "signVersion"))}</button>` : ""}
      </div>
      ${videoHtml(useSign && producer.media?.signVideo ? producer.media.signVideo : producer.videoUrl)}
      <h3 style="margin-top:1rem">${esc(t("story"))}</h3>
      <p>${esc(L(producer.story))}</p>
      ${producer.connector ? `<p class="small muted">${esc(t("supportedBy"))}: ${esc(producer.connector.name)}</p>` : ""}
    </section>

    <section class="card" id="products">
      <h2>${esc(t("products"))}</h2>
      ${products ? `<div class="prod-grid">${products}</div>` : "<p class='muted'>—</p>"}
    </section>

    <section class="card" id="chat">
      <h2>${esc(t("askTitle"))}</h2>
      <div class="chat-log" id="log"></div>
      <div class="suggest" id="suggest">${t("suggestions").map((s) => `<button>${esc(s)}</button>`).join("")}</div>
      <form class="row" id="askForm">
        <input class="grow" id="q" autocomplete="off" placeholder="${esc(t("askPlaceholder"))}" style="flex:1;width:auto" />
        <button type="button" class="ghost" id="mic" title="Voice">${t("speak")}</button>
        <button>${esc(t("send"))}</button>
      </form>
    </section>

    <section class="card" id="order">
      <h2>${esc(t("orderTitle"))}</h2>
      ${sent?.kind === "order" ? sentPanel(sent, wa) : ""}
      <form id="orderForm" class="${sent?.kind === "order" ? "hidden" : ""}">
        <div class="grid2">
          <div>
            <label>${esc(t("product"))}</label>
            <select name="productId">
              <option value="">${esc(t("general"))}</option>
              ${producer.products.map((p) => `<option value="${p.id}" ${p.availability === "out" ? "disabled" : ""}>${esc(L(p.name))}</option>`).join("")}
            </select>
          </div>
          <div><label>${esc(t("quantity"))}</label><input name="quantity" type="number" min="1" max="999" value="1" /></div>
          <div><label>${esc(t("yourName"))}</label><input name="customerName" value="${esc(account?.displayName ?? "")}" /></div>
          <div><label>${esc(t("contact"))}</label><input name="contact" required value="${esc(account?.lastContact ?? "")}" /></div>
        </div>
        <label>${esc(t("message"))}</label>
        <textarea name="message" rows="2"></textarea>
        <p class="small muted">${esc(t("orderNote"))}</p>
        <div class="row"><button>${esc(t("submit"))}</button>${wa}</div>
      </form>
    </section>

    <section class="card notify-card" id="notify">
      <h2>${esc(t("notifyTitle"))}</h2>
      ${sent?.kind === "notify" ? sentPanel(sent) : `<p class="muted">${esc(t("notifyLead"))}</p>`}
      <form id="notifyForm" class="${sent?.kind === "notify" ? "hidden" : ""}">
        <div class="grid2">
          <div><label>${esc(t("product"))}</label>
            <select name="productId"><option value="">${esc(t("notifyAny"))}</option>
              ${producer.products.map((p) => `<option value="${p.id}">${esc(L(p.name))}${p.availability === "out" ? ` (${esc(t("out"))})` : ""}</option>`).join("")}
            </select></div>
          <div><label>${esc(t("reserveQty"))}</label>
            <select name="quantity">${[0, 1, 2, 3, 4, 5, 10].map((n) => `<option value="${n}">${n ? n : esc(t("reserveNone"))}</option>`).join("")}</select></div>
          <div><label>${esc(t("contact"))}</label><input name="contact" required autocomplete="tel" value="${esc(account?.lastContact ?? "")}" /></div>
        </div>
        <label class="row consent"><input type="checkbox" name="consent" required style="width:auto" /> ${esc(t("notifyConsent"))}</label>
        <p><button>${esc(t("notifySubmit"))}</button></p>
      </form>
    </section>

    <div class="action-bar" role="navigation" aria-label="${esc(t("contactProducer"))}">
      <a class="btn" href="#order">${esc(t("orderAgain"))}</a>
      ${producer.whatsapp ? `<a class="btn green" target="_blank" rel="noopener" href="https://wa.me/${producer.whatsapp}?text=${encodeURIComponent(`${L(producer.name)} – The Living Card`)}">WhatsApp</a>` : ""}
      <a class="btn ghost" href="#chat">${esc(t("arAsk"))}</a>
    </div>
  `;
  const heroArt = document.getElementById("heroArt");
  if (heroArt) drawPatternStrip(heroArt, producer.slug);
  renderLog();
  wire();
}

// Shown in place of the order / notify form after sending, with clear ways to carry on.
function sentPanel(s, wa = "") {
  const fill = (k) =>
    t(k).replace("{name}", L(producer.name)).replace("{contact}", s.contact).replace("{qty}", s.qty).replace("{product}", s.product || t("notifyAny"));
  const isOrder = s.kind === "order";
  const title = isOrder ? "sentTitle" : s.qty ? "reserveSentTitle" : "notifySentTitle";
  return `<div class="sent-panel" role="status" tabindex="-1" id="sentPanel">
      <div class="sent-check" aria-hidden="true">✓</div>
      <h3>${esc(fill(title))}</h3>
      <p>${esc(fill(isOrder ? "sentNext" : "notifySentNext"))}</p>
      ${isOrder && wa ? `<p class="small muted">${esc(t("sentWhatsapp"))}</p>` : ""}
      <div class="row">
        <a class="btn" href="#products" data-reset>${esc(t("backToProducts"))}</a>
        ${isOrder && wa ? wa : ""}
        ${account ? `<a class="btn ghost" href="/account">${esc(t("trackOrders"))}</a>` : `<a class="btn ghost" href="/account?next=${encodeURIComponent(location.pathname)}">${esc(t("signInToTrack"))}</a>`}
        <button type="button" class="ghost" data-reset>${esc(t("sendAnother"))}</button>
      </div>
    </div>`;
}

function showSent(kind, contact, extra = {}) {
  sent = { kind, contact, ...extra };
  render();
  const panel = document.getElementById("sentPanel");
  panel?.scrollIntoView({ behavior: "smooth", block: "center" });
  panel?.focus({ preventScroll: true });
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
            <input name="contact" placeholder="${esc(t("handoverContact"))}" style="flex:1;width:auto" />
            <button class="small">${esc(t("handoverSend"))}</button>
          </div></form>`;
      }
      if (m.handedOver) html += `<div class="handover small">${esc(t("handoverDone"))}</div>`;
      return html;
    })
    .join("");
  log.scrollTop = log.scrollHeight;
  document.getElementById("suggest").classList.toggle("hidden", chat.length > 0);
}

async function sendQuestion(text) {
  text = text.trim();
  if (!text) return;
  chat.push({ role: "user", content: text });
  chat.push({ role: "assistant", content: "…" });
  renderLog();
  try {
    const history = chat.slice(0, -1).map(({ role, content }) => ({ role, content }));
    const r = await api("/api/assistant", { body: { slug, lang, messages: history } });
    chat[chat.length - 1] = { role: "assistant", content: r.answer, mode: r.mode, needs_human: r.needs_human, question: text };
    if (r.recommended_product_ids?.length) {
      recommended = new Set(r.recommended_product_ids);
      render(); // re-render to highlight suggested products; chat state lives in `chat`
      return;
    }
  } catch (e) {
    chat[chat.length - 1] = { role: "assistant", content: e.message, needs_human: true, question: text };
  }
  renderLog();
}

function wire() {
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
  // Leaving a confirmation: show the form again (and follow the link, if any).
  document.querySelectorAll("[data-reset]").forEach((b) => {
    b.addEventListener("click", () => {
      const back = b.getAttribute("href");
      sent = null;
      render();
      if (back) document.querySelector(back)?.scrollIntoView({ behavior: "smooth" });
    });
  });
  const signBtn = document.getElementById("signBtn");
  if (signBtn) signBtn.onclick = () => { useSign = !useSign; render(); };

  // "Notify me": out-of-stock buttons jump to the form with the product picked.
  document.querySelectorAll("[data-notify]").forEach((b) => {
    b.onclick = () => {
      const f = document.getElementById("notifyForm");
      f.productId.value = b.dataset.notify;
      document.getElementById("notify").scrollIntoView({ behavior: "smooth" });
      f.contact.focus({ preventScroll: true });
    };
  });
  document.getElementById("notifyForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      await api("/api/subscriptions", {
        body: { slug, productId: f.productId.value, quantity: f.quantity.value, contact: f.contact.value, consent: f.consent.checked, lang },
      });
      const prod = producer.products.find((p) => p.id === f.productId.value);
      showSent("notify", f.contact.value, { qty: Number(f.quantity.value), product: prod ? L(prod.name) : "" });
    } catch (err) {
      toast(err.message);
    }
  };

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
    await api("/api/handovers", { body: { slug, lang, question: m.question, contact: e.target.contact.value } });
    m.handedOver = true;
    renderLog();
  };

  document.querySelectorAll("[data-order]").forEach((b) => {
    b.onclick = () => {
      const f = document.getElementById("orderForm");
      f.productId.value = b.dataset.order;
      document.getElementById("order").scrollIntoView({ behavior: "smooth" });
      f.contact.focus({ preventScroll: true });
    };
  });

  document.getElementById("orderForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      await api("/api/inquiries", {
        body: {
          slug,
          src,
          type: f.productId.value ? "reorder" : "question",
          productId: f.productId.value,
          quantity: f.quantity.value,
          customerName: f.customerName.value,
          contact: f.contact.value,
          message: f.message.value,
          lang,
        },
      });
      showSent("order", f.contact.value);
    } catch (err) {
      toast(err.message);
    }
  };

  // Voice questions (browser speech recognition), typing stays as fallback.
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = document.getElementById("mic");
  if (!SR) mic.classList.add("hidden");
  else
    mic.onclick = () => {
      const rec = new SR();
      rec.lang = lang === "ar" ? "ar-AE" : "en-US";
      rec.interimResults = false;
      const q = document.getElementById("q");
      q.placeholder = t("listening");
      rec.onresult = (ev) => sendQuestion(ev.results[0][0].transcript);
      rec.onend = () => (q.placeholder = t("askPlaceholder"));
      rec.start();
    };
}

document.getElementById("langBtn").onclick = () => {
  lang = lang === "ar" ? "en" : "ar";
  render();
};

(async () => {
  try {
    producer = await api(`/api/producers/${encodeURIComponent(slug)}`);
  } catch {
    document.getElementById("app").innerHTML = "<p>Producer not found.</p>";
    return;
  }
  account = (await api("/api/users/me").catch(() => ({}))).user ?? null;
  // Coming back from the AR view counts as the same visit (AR already logged a scan).
  if (new URLSearchParams(location.search).get("from") !== "ar") {
    visit = await api("/api/scan", { body: { slug, src, visitorId: visitorId() } }).catch(() => null);
  }
  render();
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView({ behavior: "smooth" });
})();
