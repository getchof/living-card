import { api, esc, toast } from "/common.js";

let producers = [];
let connectors = [];
let current = localStorage.getItem("lc_dash_producer") || null;
let uploadMode = "local"; // "blob" when deployed with Vercel Blob (from /api/me)
const AV = { in_stock: "In stock", low: "Low stock", out: "Out of stock" };
const when = (iso) => new Date(iso).toLocaleString();
const nameOf = (id) => producers.find((p) => p.id === id)?.name.en ?? "—";

async function loadAll() {
  [producers, connectors] = await Promise.all([api("/api/producers"), api("/api/connectors")]);
  if (!producers.some((p) => p.id === current)) current = producers[0]?.id ?? null;
  document.getElementById("connectorSelect").innerHTML =
    `<option value="">None</option>` + connectors.map((c) => `<option value="${c.id}">${esc(c.name)} (${esc(c.area)})</option>`).join("");
}

function show(tab) {
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll("main > section").forEach((s) => s.classList.toggle("hidden", s.id !== `tab-${tab}`));
  ({ overview, inquiries, handovers, producer: producerTab }[tab] ?? (() => {}))();
}

// Price guide: your unit price + a range bar of other producers (min–max, median tick, your dot).
function priceGuideCells(g) {
  if (!g) return `<td>—</td><td>—</td>`;
  const unit = g.unit === "kg" ? "/kg" : "/item";
  const mine = g.value != null ? `<b>${g.value} AED</b><span class="muted small">${unit}</span>` : "—";
  const note = {
    "no-category": "Pick a category to compare.",
    "no-price": "Add a price to compare.",
    "too-few": `Not enough other sellers yet (${g.peerCount ?? 0} of ${2} needed).`,
  }[g.status];
  if (g.status !== "ok") return `<td>${mine}</td><td class="small muted">${note}</td>`;
  const lo = Math.min(g.min, g.value), hi = Math.max(g.max, g.value), span = hi - lo || 1;
  const pos = (v) => `${((v - lo) / span) * 100}%`;
  const verdict = {
    above: `↑ ${g.diffPct}% above the median`,
    below: `↓ ${Math.abs(g.diffPct)}% below the median`,
    typical: `≈ typical (${g.diffPct > 0 ? "+" : ""}${g.diffPct}%)`,
  }[g.position];
  return `<td>${mine}</td>
    <td>
      <div class="pg-range" title="Others: ${g.min}–${g.max} AED${unit}, median ${g.median}. You: ${g.value}.">
        <span class="pg-band" style="left:${pos(g.min)};right:calc(100% - ${pos(g.max)})"></span>
        <span class="pg-median" style="left:${pos(g.median)}"></span>
        <span class="pg-you" style="left:${pos(g.value)}"></span>
      </div>
      <div class="small"><span class="pg-verdict ${g.position}">${verdict}</span>
        <span class="muted"> · others ${g.min}–${g.max} AED${unit}, median ${g.median} (${g.peerCount} producers)</span></div>
    </td>`;
}

const STOCK = { in_stock:["✓", "In stock"], low: ["!", "Low stock"], out: ["✕", "Out of stock"] };
const stockPill = (a) => `<span class="pill ${a}"><span aria-hidden="true">${STOCK[a]?.[0] ?? ""}</span> ${STOCK[a]?.[1] ?? a}</span>`;
const SOURCES = [["card", "Festival card"], ["pack", "Packaging"], ["link", "Direct link"], ["ar", "AR view"]];

function sourceChart(bySrc) {
  const total = SOURCES.reduce((n, [k]) => n + (bySrc[k] || 0), 0);
  const max = Math.max(1, ...SOURCES.map(([k]) => bySrc[k] || 0));
  if (!total) return `<p class="muted small">No scans yet. Print the card and scan its QR to see where visitors come from.</p>`;
  return `<div class="bars" role="table" aria-label="Scans by source">
    ${SOURCES.map(([k, label]) => {
      const n = bySrc[k] || 0;
      const pct = Math.round((n / total) * 100);
      return `<div class="bar-row" role="row" title="${label}: ${n} scan${n === 1 ? "" : "s"} (${pct}%)">
        <span class="bar-label" role="cell">${label}</span>
        <span class="bar-track" role="cell"><span class="bar-fill" style="width:${(n / max) * 100}%"></span></span>
        <span class="bar-value" role="cell">${n}</span>
      </div>`;
    }).join("")}
  </div>`;
}

async function overview() {
  const el = document.getElementById("tab-overview");
  const [stats, inq] = await Promise.all([api("/api/analytics"), api("/api/inquiries")]);
  if (!producers.length) return (el.innerHTML = "<p class='muted'>No producers yet. Register one to get started.</p>");
  el.innerHTML = producers
    .map((p) => {
      const s = stats.find((x) => x.producerId === p.id) ?? { scans: 0, uniqueVisitors: 0, returningVisitors: 0, inquiries: 0, openHandovers: 0, bySrc: {} };
      const mine = inq.filter((i) => i.producerId === p.id);
      const fresh = mine.filter((i) => i.status === "new").length;
      const returnRate = s.uniqueVisitors ? Math.round((s.returningVisitors / s.uniqueVisitors) * 100) : 0;
      const inStock = p.products.filter((x) => x.availability !== "out").length;
      return `
      <article class="ov">
        <header class="ov-hero">
          <div class="ov-cardart" data-art="${p.id}">${p.media?.arFront ? `<img src="${esc(p.media.arFront)}" alt="Living Card front">` : ""}</div>
          <div class="ov-info">
            <div class="row"><h2 style="margin:0">${esc(p.name.en)}</h2>${p.isSample ? '<span class="sample-badge">sample</span>' : ""}</div>
            <div class="muted"><span dir="rtl">${esc(p.name.ar)}</span></div>
            <p class="muted small" style="margin:.4rem 0 .8rem">${esc(p.tagline.en)} · ${esc(p.location)}</p>
            <div class="row">
              <a class="btn small" href="/p/${p.slug}?src=link" target="_blank">Visitor page ↗</a>
              <a class="btn ghost small" href="/card/${p.slug}" target="_blank">Print card</a>
              ${p.media?.arMind ? `<a class="btn ghost small" href="/ar/${p.slug}" target="_blank">AR view</a>` : `<span class="small muted">AR not built yet</span>`}
            </div>
          </div>
        </header>

        <div class="kpis">
          <div class="kpi"><span>Scans</span><b>${s.scans}</b><small>all time</small></div>
          <div class="kpi"><span>Unique visitors</span><b>${s.uniqueVisitors}</b><small>different phones</small></div>
          <div class="kpi"><span>Returning visitors</span><b>${s.returningVisitors}</b><small>${returnRate}% came back</small></div>
          <div class="kpi"><span>Inquiries</span><b>${s.inquiries}</b><small>${fresh} new</small></div>
          <div class="kpi ${s.openHandovers ? "attn" : ""}"><span>Open handovers</span><b>${s.openHandovers}</b><small>${s.openHandovers ? "waiting for a reply" : "all answered"}</small></div>
        </div>

        <div class="ov-grid">
          <section class="panel">
            <h3>Where scans come from</h3>
            ${sourceChart(s.bySrc)}
          </section>
          <section class="panel">
            <h3>Latest inquiries</h3>
            ${
              mine.slice(0, 4).map((i) => `
              <div class="mini-row">
                <div class="grow"><strong>${esc(i.productName ?? "General question")}</strong> × ${i.quantity}
                  <div class="small muted">${esc(i.customerName || i.contact)} · ${when(i.createdAt)}</div></div>
                <span class="pill ${i.status}">${i.status}</span>
              </div>`).join("") || `<p class="muted small">No inquiries yet.</p>`
            }
            ${mine.length > 4 ? `<p class="small"><a href="#" data-goto="inquiries">See all ${mine.length} →</a></p>` : ""}
          </section>
        </div>

        <section class="panel">
          <div class="row"><h3 class="grow" style="margin:0">Products</h3><span class="small muted">${inStock} of ${p.products.length} available</span></div>
          <div class="prod-grid">
            ${p.products.map((x) => `
              <div class="prod">
                <div class="prod-img">${x.image ? `<img src="${esc(x.image)}" alt="" loading="lazy">` : `<span>📷<br><small>No photo yet</small></span>`}</div>
                <div class="prod-body">
                  <strong>${esc(x.name.en)}</strong>
                  <div class="small muted"><span dir="rtl">${esc(x.name.ar)}</span></div>
                  <div class="row" style="justify-content:space-between;margin-top:.4rem"><b>${x.price} ${esc(x.currency)}</b>${stockPill(x.availability)}</div>
                </div>
              </div>`).join("") || `<p class="muted small">No products yet.</p>`}
          </div>
        </section>
      </article>`;
    })
    .join("");

  // Card art preview for producers without a built AR target.
  const { drawCardFront } = await import("/cardart.js");
  for (const box of el.querySelectorAll(".ov-cardart:empty")) {
    const p = producers.find((x) => x.id === box.dataset.art);
    box.append(await drawCardFront(document.createElement("canvas"), p));
  }
  el.querySelectorAll("[data-goto]").forEach((a) => (a.onclick = (e) => (e.preventDefault(), show(a.dataset.goto))));
}

async function inquiries() {
  const rows = await api("/api/inquiries");
  document.getElementById("inqCount").textContent = `(${rows.filter((r) => r.status === "new").length})`;
  document.getElementById("tab-inquiries").innerHTML = `
    <div class="card">
      <h2>Inquiries & reorder requests</h2>
      <table>
        <tr><th>When</th><th>Producer</th><th>Type</th><th>Product × qty</th><th>Customer</th><th>Message</th><th>Source</th><th>Status</th></tr>
        ${
          rows
            .map(
              (r) => `<tr>
          <td class="small">${when(r.createdAt)}</td>
          <td>${esc(nameOf(r.producerId))}</td>
          <td>${r.type}</td>
          <td>${esc(r.productName ?? "—")} × ${r.quantity}</td>
          <td>${esc(r.customerName)}<div class="small">${esc(r.contact)}</div></td>
          <td class="small">${esc(r.message)}</td>
          <td>${r.src}</td>
          <td><select data-inq="${r.id}" style="width:auto">
            ${["new", "contacted", "closed"].map((s) => `<option ${s === r.status ? "selected" : ""}>${s}</option>`).join("")}
          </select></td></tr>`,
            )
            .join("") || `<tr><td colspan="8" class="muted">No inquiries yet. Scan a card and press “Order again”.</td></tr>`
        }
      </table>
    </div>`;
  document.querySelectorAll("[data-inq]").forEach((s) => {
    s.onchange = async () => {
      await api(`/api/inquiries/${s.dataset.inq}`, { method: "PATCH", body: { status: s.value } });
      toast("Status updated");
      inquiries();
    };
  });
}

async function handovers() {
  const rows = await api("/api/handovers");
  document.getElementById("hndCount").textContent = `(${rows.filter((r) => r.status === "open").length})`;
  document.getElementById("tab-handovers").innerHTML = `
    <div class="card">
      <h2>Connector inbox</h2>
      <p class="small muted">Questions the assistant couldn't answer from approved information. Reply to the visitor directly, then optionally save the answer so the assistant knows it next time.</p>
      ${
        rows
          .map(
            (h) => `
        <form class="card" data-hnd="${h.id}">
          <div class="row"><strong class="grow">${esc(nameOf(h.producerId))}</strong><span class="pill ${h.status}">${h.status}</span></div>
          <p ${h.lang === "ar" ? 'dir="rtl"' : ""}>“${esc(h.question)}”</p>
          <p class="small muted">Visitor contact: ${esc(h.contact || "not given")} · ${when(h.createdAt)}</p>
          <label>Reply (send it to the visitor, and record it here)</label>
          <textarea name="reply" rows="2">${esc(h.reply)}</textarea>
          <div class="row" style="margin-top:.5rem">
            <label class="row" style="margin:0"><input type="checkbox" name="addToFacts" style="width:auto" /> Add to the producer's approved facts</label>
            <span class="grow"></span>
            <button>Mark answered</button>
          </div>
        </form>`,
          )
          .join("") || "<p class='muted'>Inbox is empty.</p>"
      }
    </div>`;
  document.querySelectorAll("[data-hnd]").forEach((f) => {
    f.onsubmit = async (e) => {
      e.preventDefault();
      await api(`/api/handovers/${f.dataset.hnd}`, {
        method: "PATCH",
        body: { reply: f.reply.value, status: "answered", addToFacts: f.addToFacts.checked },
      });
      toast("Saved");
      await loadAll();
      handovers();
    };
  });
}

async function producerTab() {
  const el = document.getElementById("tab-producer");
  if (!current) return (el.innerHTML = "<p class='muted'>Register a producer first.</p>");
  const [p, pg] = await Promise.all([api(`/api/admin/producers/${current}`), api(`/api/admin/price-guide/${current}`)]);
  const catOptions = (sel) =>
    `<option value="">Auto (from name)</option>` +
    Object.entries(pg.categories).map(([k, v]) => `<option value="${k}" ${k === sel ? "selected" : ""}>${esc(v)}</option>`).join("");
  el.innerHTML = `
    <div class="card row">
      <label style="margin:0">Producer</label>
      <select id="pick" style="width:auto">${producers.map((x) => `<option value="${x.id}" ${x.id === current ? "selected" : ""}>${esc(x.name.en)}</option>`).join("")}</select>
      <span class="grow"></span>
      <a class="btn ghost" href="/p/${p.slug}?src=link" target="_blank">Open visitor page</a>
      <a class="btn" href="/card/${p.slug}" target="_blank">Print Living Card</a>
    </div>

    <div class="grid2">
      <form class="card" id="profileForm">
        <h2>Profile</h2>
        <div class="row" style="align-items:flex-start">
          <img src="/qr/${p.slug}.svg?src=card" alt="QR" width="110" height="110" />
          <div class="small muted grow">Unique QR → <code>/p/${p.slug}</code><br>Card and packaging QR codes open the same page; scans are tracked separately.</div>
        </div>
        <div class="grid2">
          <div><label>Name (EN)</label><input name="nameEn" value="${esc(p.name.en)}" /></div>
          <div><label>Name (AR)</label><input name="nameAr" dir="rtl" value="${esc(p.name.ar)}" /></div>
        </div>
        <label>WhatsApp (digits only)</label><input name="whatsapp" value="${esc(p.whatsapp)}" />
        <label>Meet-the-maker video URL (MP4 or YouTube)</label><input name="videoUrl" value="${esc(p.videoUrl)}" />
        <label>Story (EN)</label><textarea name="storyEn" rows="3">${esc(p.story.en)}</textarea>
        <label>Story (AR)</label><textarea name="storyAr" rows="3" dir="rtl">${esc(p.story.ar)}</textarea>
        <label>Approved facts for the AI assistant (one per line)</label>
        <textarea name="facts" rows="7">${esc(p.approvedFacts.join("\n"))}</textarea>
        <p class="small muted">The assistant answers only from these lines and the product list. Anything else goes to the Connector inbox.</p>
        <button>Save profile</button>
      </form>

      <div class="card">
        <h2>Products & availability</h2>
        <table>
          <tr><th>Photo</th><th>Product</th><th>Price</th><th>Availability</th><th></th></tr>
          ${p.products
            .map(
              (x) => `<tr>
            <td><label class="thumb" title="Upload a photo (PNG, JPG or WebP, max 5 MB)">
              ${x.image ? `<img src="${esc(x.image)}" alt="">` : "📷"}
              <input type="file" accept="image/png,image/jpeg,image/webp" data-photo="${x.id}" hidden></label></td>
            <td>${esc(x.name.en)}<div class="small muted" dir="rtl">${esc(x.name.ar)}</div></td>
            <td>${x.price} ${esc(x.currency)}</td>
            <td><select data-avail="${x.id}">${Object.entries(AV).map(([k, v]) => `<option value="${k}" ${k === x.availability ? "selected" : ""}>${v}</option>`).join("")}</select></td>
            <td><button class="ghost small" data-del="${x.id}">✕</button></td></tr>`,
            )
            .join("")}
        </table>
        <form id="productForm" style="margin-top:1rem">
          <h3>Add product</h3>
          <div class="grid2">
            <div><label>Name (EN) *</label><input name="nameEn" required /></div>
            <div><label>Name (AR)</label><input name="nameAr" dir="rtl" /></div>
            <div><label>Description (EN)</label><input name="descEn" /></div>
            <div><label>Description (AR)</label><input name="descAr" dir="rtl" /></div>
            <div><label>Price (AED)</label><input name="price" type="number" min="0" step="0.5" /></div>
            <div><label>Availability</label><select name="availability">${Object.entries(AV).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
            <div><label>Category (for the price guide)</label><select name="category">${catOptions("")}</select></div>
            <div><label>Size (e.g. 1 kg, 500 g, 750 ml)</label><input name="size" placeholder="leave empty for per-item" /></div>
          </div>
          <p><button>Add product</button></p>
        </form>
      </div>
    </div>

    <div class="card">
      <div class="row"><h2 class="grow" style="margin:0">Price guide <span class="pill closed">🔒 private</span></h2>
        <span class="small muted">Only you and Connectors see this. Visitors never do.</span></div>
      <p class="small muted">Compares each product with the same category from other Dhafra Connect producers, per kg (or per item when there's no size). Shown only when at least ${pg.minPeers} other producers sell that category, so no single competitor's price is revealed.</p>
      <table class="pg-table">
        <tr><th>Product</th><th>Category</th><th>Size</th><th>Your price</th><th>Other producers</th></tr>
        ${p.products.map((x) => `<tr>
          <td>${esc(x.name.en)}<div class="small muted">${x.price} ${esc(x.currency)}</div></td>
          <td><select data-cat="${x.id}">${catOptions(x.category)}</select>
            ${!x.category && pg.guide[x.id]?.category ? `<div class="small muted">auto: ${esc(pg.guide[x.id].categoryLabel)}</div>` : ""}</td>
          <td><input data-size="${x.id}" value="${esc(x.size ?? "")}" placeholder="auto" style="width:6.5rem" /></td>
          ${priceGuideCells(pg.guide[x.id])}
        </tr>`).join("")}
      </table>
    </div>

    <div class="card">
      <h2>Media, subtitles & AR</h2>
      <div class="grid2">
        <div>
          <h3>1 · Meet-the-maker video</h3>
          <p class="small muted">Upload an MP4 (max 80 MB, about 30–60 s, landscape 16:9). For AR the video must be uploaded here; YouTube links only work on the regular page.</p>
          <p class="small">${p.videoUrl ? `Current: <a href="${esc(p.videoUrl)}" target="_blank">${esc(p.videoUrl.split("?")[0])}</a>` : "No video yet."}</p>
          <input type="file" id="videoFile" accept="video/mp4,video/webm,video/quicktime" />
          <p><button id="videoUpload" class="ghost">Upload video</button></p>

          <h3>2 · Subtitles (WebVTT)</h3>
          <p class="small muted">One cue per block: a time range, then the line. Example:<br><code>00:00.000 --> 00:04.000</code><br><code>Welcome to our farm in Liwa.</code></p>
          <label>English</label><textarea id="subEn" rows="5" placeholder="00:00.000 --> 00:04.000&#10;Welcome to our farm.">${esc(p.subtitles.en)}</textarea>
          <label>Arabic</label><textarea id="subAr" rows="5" dir="rtl" placeholder="00:00.000 --> 00:04.000&#10;أهلاً بكم في مزرعتنا.">${esc(p.subtitles.ar)}</textarea>
          <p><button id="subSave" class="ghost">Save subtitles</button></p>
        </div>
        <div>
          <h3>3 · Card artwork (optional)</h3>
          <p class="small muted">A detailed photo works best (dates on the palm, the producer at work). Leave it empty to use the producer's own Sadu-weave pattern.</p>
          <input type="file" id="artFile" accept="image/png,image/jpeg,image/webp" />
          <p class="row"><button id="artUpload" class="ghost">Upload artwork</button>
            ${p.media.artwork ? `<span class="small muted">Artwork set ✓</span>` : ""}</p>

          <h3>4 · Build AR target</h3>
          <p class="small muted">Draws the card front, compiles it into a MindAR tracking target in this browser (about 10–60 s), and saves both. <b>Re-print the card after rebuilding.</b></p>
          <canvas id="preview" style="width:100%;border-radius:10px;border:1px solid var(--line)"></canvas>
          <p class="row">
            <button id="arBuild" class="green">Build AR target</button>
            <span class="small" id="arStatus">${p.media.arMind ? `AR ready ✓ (built ${new Date(p.media.arBuiltAt).toLocaleString()})` : "Not built yet"}</span>
          </p>
          <progress id="arProgress" max="100" value="0" class="hidden" style="width:100%"></progress>
          ${p.media.arMind ? `<p class="small"><a href="/ar/${p.slug}" target="_blank">Open AR view →</a> (needs HTTPS + camera on a phone)</p>` : ""}
        </div>
      </div>
    </div>`;

  const { drawCardFront } = await import("/cardart.js");
  const preview = document.getElementById("preview");
  drawCardFront(preview, p).catch(() => {});

  const EXT = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "application/octet-stream": "mind" };
  // productId set → a product photo; otherwise producer media (video, artwork, AR files).
  const upload = async (kind, blob, type, productId) => {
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
      headers: { "Content-Type": type || blob.type },
      body: blob,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Upload failed (${res.status})`);
    return data;
  };
  const uploadButton = (btnId, inputId, kind) => {
    document.getElementById(btnId).onclick = async (e) => {
      const file = document.getElementById(inputId).files[0];
      if (!file) return toast("Choose a file first");
      e.target.disabled = true;
      e.target.textContent = "Uploading…";
      try {
        await upload(kind, file);
        toast("Uploaded");
        await loadAll();
        producerTab();
      } catch (err) {
        toast(err.message);
        e.target.disabled = false;
        e.target.textContent = "Retry upload";
      }
    };
  };
  uploadButton("videoUpload", "videoFile", "video");
  uploadButton("artUpload", "artFile", "artwork");

  document.getElementById("subSave").onclick = async () => {
    await api(`/api/producers/${p.id}`, {
      method: "PATCH",
      body: { subtitles: { en: document.getElementById("subEn").value, ar: document.getElementById("subAr").value } },
    });
    toast("Subtitles saved");
  };

  document.getElementById("arBuild").onclick = async (e) => {
    const btn = e.target;
    const status = document.getElementById("arStatus");
    const bar = document.getElementById("arProgress");
    btn.disabled = true;
    bar.classList.remove("hidden");
    try {
      status.textContent = "Drawing card…";
      await drawCardFront(preview, p);
      status.textContent = "Loading MindAR compiler…";
      const { Compiler } = await import("/vendor/mind-ar-1.2.5/mindar-image.prod.js");
      const compiler = new Compiler();
      status.textContent = "Compiling tracking target…";
      await compiler.compileImageTargets([preview], (pct) => (bar.value = pct));
      const mind = await compiler.exportData();
      const png = await new Promise((r) => preview.toBlob(r, "image/png"));
      status.textContent = "Saving…";
      await upload("arFront", png, "image/png");
      await upload("arMind", new Blob([mind]), "application/octet-stream");
      toast("AR target ready. Print the card again.");
      await loadAll();
      producerTab();
    } catch (err) {
      console.error(err);
      status.textContent = `Failed: ${err.message}`;
      btn.disabled = false;
    }
  };

  document.getElementById("pick").onchange = (e) => {
    current = e.target.value;
    localStorage.setItem("lc_dash_producer", current);
    producerTab();
  };
  document.getElementById("profileForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    await api(`/api/producers/${p.id}`, {
      method: "PATCH",
      body: {
        name: { en: f.nameEn.value, ar: f.nameAr.value },
        story: { en: f.storyEn.value, ar: f.storyAr.value },
        whatsapp: f.whatsapp.value,
        videoUrl: f.videoUrl.value.trim(),
        approvedFacts: f.facts.value.split("\n"),
      },
    });
    toast("Profile saved");
    await loadAll();
    producerTab();
  };
  document.querySelectorAll("[data-photo]").forEach((input) => {
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      toast("Uploading photo…");
      try {
        await upload("productImage", file, file.type, input.dataset.photo);
        toast("Photo saved");
        await loadAll();
        producerTab();
      } catch (err) {
        toast(err.message);
      }
    };
  });
  document.querySelectorAll("[data-avail]").forEach((s) => {
    s.onchange = async () => {
      await api(`/api/products/${s.dataset.avail}`, { method: "PATCH", body: { availability: s.value } });
      toast("Availability updated");
      await loadAll();
    };
  });
  // Price guide inputs: save, then redraw so the comparison updates.
  const savePg = async (id, body) => {
    try {
      await api(`/api/products/${id}`, { method: "PATCH", body });
      toast("Saved");
      await loadAll();
      producerTab();
    } catch (err) {
      toast(err.message);
    }
  };
  document.querySelectorAll("[data-cat]").forEach((s) => (s.onchange = () => savePg(s.dataset.cat, { category: s.value })));
  document.querySelectorAll("[data-size]").forEach((i) => (i.onchange = () => savePg(i.dataset.size, { size: i.value.trim() })));
  document.querySelectorAll("[data-del]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Remove this product?")) return;
      await api(`/api/products/${b.dataset.del}`, { method: "DELETE" });
      await loadAll();
      producerTab();
    };
  });
  document.getElementById("productForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    await api(`/api/producers/${p.id}/products`, {
      body: {
        name: { en: f.nameEn.value, ar: f.nameAr.value },
        description: { en: f.descEn.value, ar: f.descAr.value },
        price: f.price.value,
        availability: f.availability.value,
        category: f.category.value,
        size: f.size.value.trim(),
      },
    });
    toast("Product added");
    await loadAll();
    producerTab();
  };
}

document.getElementById("registerForm").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    const p = await api("/api/producers", {
      body: {
        name: { en: f.nameEn.value, ar: f.nameAr.value },
        tagline: { en: f.taglineEn.value, ar: f.taglineAr.value },
        story: { en: f.storyEn.value, ar: f.storyAr.value },
        location: f.location.value,
        whatsapp: f.whatsapp.value,
        connectorId: f.connectorId.value || null,
        isSample: Boolean(f.isSample.value),
      },
    });
    f.reset();
    current = p.id;
    localStorage.setItem("lc_dash_producer", current);
    await loadAll();
    toast("Producer created. Add products and approved facts next.");
    show("producer");
  } catch (err) {
    toast(err.message);
  }
};

document.getElementById("logout").onclick = async () => {
  await api("/api/logout", { body: {} });
  location.href = "/login";
};

document.getElementById("tabs").onclick = (e) => {
  const b = e.target.closest("button");
  if (b) show(b.dataset.tab);
};

const me = await api("/api/me");
uploadMode = me.uploadMode || "local";
if (!me.authed) {
  location.href = `/login?next=${encodeURIComponent(location.pathname)}`;
} else {
  await loadAll();
  show("overview");
  // badge counts
  api("/api/inquiries").then((r) => (document.getElementById("inqCount").textContent = `(${r.filter((x) => x.status === "new").length})`));
  api("/api/handovers").then((r) => (document.getElementById("hndCount").textContent = `(${r.filter((x) => x.status === "open").length})`));
}
