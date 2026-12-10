import { I18N, getLang, setLang, visitorId, api, esc, toast } from "/common.js";

const slug = location.pathname.split("/").filter(Boolean).pop();
const src = new URLSearchParams(location.search).get("src") || "link";
let lang = getLang();
let producer = null;
let visit = null;
let recommended = new Set();
const chat = []; // {role, content, mode?, needs_human?}

const t = (k) => I18N[lang][k] ?? I18N.en[k] ?? k;
const L = (obj) => obj?.[lang] || obj?.en || "";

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
  document.getElementById("langBtn").textContent = t("lang");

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
            <span class="price">${p.price} ${esc(p.currency)}</span>
            <span class="pill ${p.availability}"><span aria-hidden="true">${{ in_stock: "✓", low: "!", out: "✕" }[p.availability] ?? ""}</span> ${esc(t(p.availability))}</span>
          </div>
          <button class="small" style="width:100%" data-order="${p.id}" ${p.availability === "out" ? "disabled" : ""}>${esc(t("orderAgain"))}</button>
        </div>
      </div>`,
    )
    .join("");

  const wa = producer.whatsapp
    ? `<a class="btn green" target="_blank" rel="noopener" href="https://wa.me/${producer.whatsapp}?text=${encodeURIComponent(
        `${L(producer.name)} – The Living Card`,
      )}">${esc(t("whatsapp"))}</a>`
    : "";

  document.getElementById("app").innerHTML = `
    ${producer.isSample ? `<p><span class="sample-badge">${esc(t("sampleNote"))}</span></p>` : ""}
    ${visit?.isReturn ? `<div class="welcome-back">${esc(t("welcomeBack").replace("{n}", visit.visits))}</div>` : ""}

    <section class="hero">
      <h1>${esc(L(producer.name))}</h1>
      <p class="muted">${esc(L(producer.tagline))} · ${esc(producer.location)}</p>
    </section>

    <section class="card">
      <h2>${esc(t("meetMaker"))}</h2>
      ${producer.media?.arMind ? `<p><a class="btn green" href="/ar/${slug}">${esc(t("viewAR"))}</a></p>` : ""}
      ${videoHtml(producer.videoUrl)}
      <h3 style="margin-top:1rem">${esc(t("story"))}</h3>
      <p>${esc(L(producer.story))}</p>
      ${producer.connector ? `<p class="small muted">${esc(t("supportedBy"))}: ${esc(producer.connector.name)}</p>` : ""}
    </section>

    <section class="card">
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
      <form id="orderForm">
        <div class="grid2">
          <div>
            <label>${esc(t("product"))}</label>
            <select name="productId">
              <option value="">${esc(t("general"))}</option>
              ${producer.products.map((p) => `<option value="${p.id}" ${p.availability === "out" ? "disabled" : ""}>${esc(L(p.name))}</option>`).join("")}
            </select>
          </div>
          <div><label>${esc(t("quantity"))}</label><input name="quantity" type="number" min="1" max="999" value="1" /></div>
          <div><label>${esc(t("yourName"))}</label><input name="customerName" /></div>
          <div><label>${esc(t("contact"))}</label><input name="contact" required /></div>
        </div>
        <label>${esc(t("message"))}</label>
        <textarea name="message" rows="2"></textarea>
        <p class="small muted">${esc(t("orderNote"))}</p>
        <div class="row"><button>${esc(t("submit"))}</button>${wa}</div>
      </form>
    </section>
  `;
  renderLog();
  wire();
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
        },
      });
      f.reset();
      toast(t("orderDone"));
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
  // Coming back from the AR view counts as the same visit (AR already logged a scan).
  if (new URLSearchParams(location.search).get("from") !== "ar") {
    visit = await api("/api/scan", { body: { slug, src, visitorId: visitorId() } }).catch(() => null);
  }
  render();
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView({ behavior: "smooth" });
})();
