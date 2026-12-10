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

async function overview() {
  const stats = await api("/api/analytics");
  document.getElementById("tab-overview").innerHTML = stats
    .map(
      (s) => `
    <div class="card">
      <h2>${esc(s.name)}</h2>
      <div class="row">
        <div class="stat"><b>${s.scans}</b>Scans</div>
        <div class="stat"><b>${s.uniqueVisitors}</b>Unique visitors</div>
        <div class="stat"><b>${s.returningVisitors}</b>Returning visitors</div>
        <div class="stat"><b>${s.inquiries}</b>Inquiries</div>
        <div class="stat"><b>${s.openHandovers}</b>Open handovers</div>
      </div>
      <p class="small muted">Scan source: festival card ${s.bySrc.card} · packaging ${s.bySrc.pack} · direct link ${s.bySrc.link}</p>
    </div>`,
    )
    .join("") || "<p class='muted'>No producers yet.</p>";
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
  const p = await api(`/api/admin/producers/${current}`);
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
          <tr><th>Product</th><th>Price</th><th>Availability</th><th></th></tr>
          ${p.products
            .map(
              (x) => `<tr>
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
          </div>
          <p><button>Add product</button></p>
        </form>
      </div>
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
  const upload = async (kind, blob, type) => {
    type = type || blob.type;
    if (uploadMode === "blob") {
      // Deployed on Vercel: send the file straight to Vercel Blob, then record its URL.
      const { upload: blobUpload } = await import("https://esm.sh/@vercel/blob@2.9.0/client");
      const stored = await blobUpload(`${p.slug}/${kind}.${EXT[type] || "bin"}`, blob, {
        access: "public",
        handleUploadUrl: "/api/blob-upload",
        clientPayload: JSON.stringify({ kind }),
        contentType: type,
        multipart: blob.size > 20 * 1024 * 1024,
      });
      return api(`/api/producers/${p.id}/media`, { body: { kind, url: stored.url } });
    }
    const res = await fetch(`/api/producers/${p.id}/upload/${kind}`, {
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
      const { Compiler } = await import("https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/mindar-image.prod.js");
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
  document.querySelectorAll("[data-avail]").forEach((s) => {
    s.onchange = async () => {
      await api(`/api/products/${s.dataset.avail}`, { method: "PATCH", body: { availability: s.value } });
      toast("Availability updated");
      await loadAll();
    };
  });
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
