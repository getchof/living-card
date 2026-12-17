// AR "meet the maker": MindAR tracks the printed card front and plays the
// producer's video on top of it, with Arabic/English captions.
import { I18N, getLang, setLang, visitorId, api, esc } from "/common.js";

const slug = location.pathname.split("/").filter(Boolean).pop();
let lang = getLang();
const t = (k) => I18N[lang][k] ?? I18N.en[k] ?? k;
const L = (o) => o?.[lang] || o?.en || "";
const $ = (id) => document.getElementById(id);

let producer;
let video = null;
let found = false;
let hasVideo = false;
let tipsTimer = null;
let readyTimer = null;
let readyIndex = 0;

function labels() {
  setLang(lang);
  $("langBtn").textContent = t("lang");
  $("hintText").textContent = t("arHint");
  $("back").href = `/p/${slug}?src=ar`;
  if (producer) $("title").textContent = L(producer.name);
  renderPanel();
  renderTips();
  renderMaker();
  selectCaptionTrack();
}

// Scanning help: shown when the card hasn't been found after a few seconds.
function renderTips() {
  $("tips").innerHTML = `<h3>${esc(t("arTipsTitle"))}</h3>
    <ul>${["arTip1", "arTip2", "arTip3", "arTip4"].map((k) => `<li>${esc(t(k))}</li>`).join("")}</ul>
    <a class="btn small" href="/p/${slug}?src=ar">${esc(t("arOpenPage"))}</a>`;
}
function startTipsTimer() {
  clearTimeout(tipsTimer);
  tipsTimer = setTimeout(() => { if (!found) { $("tips").classList.remove("hidden"); $("hintText").classList.add("hidden"); } }, 7000);
}
function hideTips() {
  clearTimeout(tipsTimer);
  $("tips").classList.add("hidden");
  $("hintText").classList.remove("hidden");
}

// A producer without a video yet: a clear card instead of an empty panel.
function renderMaker() {
  if (!producer || hasVideo) return;
  $("maker").innerHTML = `<div class="eyebrow">${esc(t("meetMaker"))}</div>
    <h2>${esc(L(producer.name))}</h2>
    ${L(producer.tagline) ? `<p>${esc(L(producer.tagline))}</p>` : ""}
    <p class="small">${esc(t("arNoVideo"))}</p>
    <a class="btn small" href="/p/${slug}?src=ar&from=ar#story">${esc(t("arReadStory"))}</a>`;
}

// The card is alive: it shows what the producer has ready today, from live stock.
const readyProducts = () => (producer?.products ?? []).filter((p) => p.availability === "in_stock" || p.availability === "low");
function readyChip() {
  const list = readyProducts();
  if (!list.length) return "";
  const p = list[readyIndex % list.length];
  const price = p.price > 0 ? `<span class="ar-price">${p.price} ${esc(p.currency || "AED")}</span>` : "";
  return `<a class="ar-ready" href="/p/${slug}?src=ar&from=ar&order=${encodeURIComponent(p.id)}">
    <span class="ar-dot" aria-hidden="true"></span><b>${esc(t(p.availability === "low" ? "arFewLeft" : "arReadyNow"))}</b><span class="ar-item">${esc(L(p.name))}</span>${price}</a>`;
}
function startReadyRotation() {
  clearInterval(readyTimer);
  if (readyProducts().length > 1) readyTimer = setInterval(() => { readyIndex++; const c = $("readyChip"); if (c) c.innerHTML = readyChip(); }, 4000);
}

function renderPanel() {
  if (!producer) return;
  // Slim bar so the camera view (and the card) stays visible.
  $("panel").innerHTML = `
    <div id="readyChip">${readyChip()}</div>
    <div class="ar-bar">
      ${video ? `<button class="small green" id="sound">${video.muted ? "🔊" : "🔇"}</button>` : ""}
      <a class="btn small" href="/p/${slug}?src=ar&from=ar#order">${esc(t("orderAgain"))}</a>
      <a class="btn ghost small" href="/p/${slug}?src=ar&from=ar#chat">${esc(t("arAsk"))}</a>
    </div>`;
  const sound = $("sound");
  if (sound)
    sound.onclick = () => {
      // Only toggles sound; the video itself plays only while the card is tracked.
      video.muted = !video.muted;
      if (found) video.play().catch(() => {});
      renderPanel();
    };
}

function failPage(message) {
  const div = document.createElement("div");
  div.className = "ar-error";
  div.innerHTML = `<h2>${esc(message)}</h2><p><a class="btn" href="/p/${slug}?src=ar">${esc(t("arOpenPage"))}</a></p>`;
  document.body.append(div);
}

// Captions: read cues from the selected <track> and draw them as an overlay
// (a-video renders to a texture, so the browser's native captions wouldn't show).
function selectCaptionTrack() {
  if (!video) return;
  const tracks = [...video.textTracks];
  const chosen = tracks.find((tr) => tr.language === lang) || tracks[0];
  for (const tr of tracks) {
    tr.mode = tr === chosen ? "hidden" : "disabled";
    tr.oncuechange = tr === chosen ? showCue : null;
  }
  showCue();
}
function showCue() {
  const tr = video && [...video.textTracks].find((x) => x.mode === "hidden");
  const cues = tr?.activeCues ? [...tr.activeCues] : [];
  const visible = found || $("pip").classList.contains("show");
  const text = cues.map((c) => c.text).join(" ").trim();
  $("captions").innerHTML = visible && text ? `<span ${lang === "ar" ? 'dir="rtl"' : ""}>${esc(text)}</span>` : "";
}

function buildScene() {
  hasVideo = Boolean(producer.videoUrl) && !/youtu/.test(producer.videoUrl);
  const tracks = (producer.subtitleLangs || [])
    .map((l) => `<track kind="subtitles" srclang="${l}" label="${l}" src="/api/producers/${slug}/subtitles/${l}.vtt">`)
    .join("");
  // Card front is 1 unit wide and 0.63 tall in target space; a 16:9 video fits across it.
  const content = hasVideo
    ? `<a-video src="#makerVideo" width="1" height="0.5625" position="0 0 0.01"></a-video>`
    : `<a-plane color="#d9a441" opacity="0.35" width="1" height="0.63" position="0 0 0.01"></a-plane>`;

  // The <video> lives in the floating mini-player (#pip). The same element feeds the
  // texture on the card, so playback (and sound) is continuous when it moves between them.
  if (hasVideo) {
    $("pip").insertAdjacentHTML(
      "afterbegin",
      `<video id="makerVideo" src="${esc(producer.videoUrl)}" preload="auto" crossorigin="anonymous" playsinline webkit-playsinline loop muted>${tracks}</video>`,
    );
  }

  $("stage").innerHTML = `
    <a-scene mindar-image="imageTargetSrc: ${producer.media.arMind}; uiScanning: no; uiError: no; filterMinCF: 0.0001; filterBeta: 0.001; missTolerance: 12; warmupTolerance: 3"
      color-space="sRGB" renderer="colorManagement: true" vr-mode-ui="enabled: false"
      device-orientation-permission-ui="enabled: false" embedded style="width:100%;height:100%">
      <a-camera position="0 0 0" look-controls="enabled: false"></a-camera>
      <a-entity id="target" mindar-image-target="targetIndex: 0">${content}</a-entity>
    </a-scene>`;

  video = $("makerVideo");
  const scene = document.querySelector("a-scene");
  const target = $("target");
  let started = false; // has the visitor seen the card at least once?
  let closed = false; // did they close the mini-player?
  const setPip = (on) => {
    $("pip").classList.toggle("show", on);
    document.body.classList.toggle("pip-on", on);
  };

  scene.addEventListener("arError", () => failPage(t("arError")));
  target.addEventListener("targetFound", () => {
    found = true;
    started = true;
    closed = false;
    setPip(false); // back onto the card
    $("hint").classList.add("hidden");
    hideTips();
    if (!hasVideo) $("maker").classList.remove("hidden");
    $("panel").classList.add("show");
    startReadyRotation();
    video?.play().catch(() => {});
    showCue();
  });
  target.addEventListener("targetLost", () => {
    found = false;
    $("hint").classList.remove("hidden");
    $("hint").classList.add("lost");
    startTipsTimer();
    if (video && started && !closed) setPip(true); // keep playing in the corner
    else video?.pause();
    showCue();
  });
  $("pipClose").onclick = () => {
    closed = true;
    video?.pause();
    setPip(false);
    showCue();
  };
  if (video) video.addEventListener("loadedmetadata", selectCaptionTrack, { once: true });
}

$("langBtn").onclick = () => {
  lang = lang === "ar" ? "en" : "ar";
  labels();
};

(async () => {
  labels();
  try {
    producer = await api(`/api/producers/${encodeURIComponent(slug)}`);
  } catch {
    return failPage("Producer not found.");
  }
  if (!producer.media?.arMind) return failPage(t("arNoTarget"));
  api("/api/scan", { body: { slug, src: "ar", visitorId: visitorId() } }).catch(() => {});
  buildScene();
  labels();
  startTipsTimer();
})();
