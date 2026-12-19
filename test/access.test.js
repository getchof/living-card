// Runs the real server on temporary data (no API keys, database or Blob) and
// checks who can see and change what.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const STAFF_PASSWORD = "test-staff-password";
const VICTIM = "sample-date-farm";
let base, server, dataDir;
let staff, producer, visitor; // session cookies
let own; // the producer account's slug
let productId, inquiryId, handoverId, subscriptionId; // all belong to VICTIM

const freePort = () =>
  new Promise((resolve) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

async function call(method, url, { cookie, body } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch {}
  return { status: res.status, data, cookie: res.headers.get("set-cookie")?.split(";")[0] };
}

async function ok(method, url, options) {
  const r = await call(method, url, options);
  assert.ok(r.status < 300, `${method} ${url} → ${r.status} ${JSON.stringify(r.data)}`);
  return r;
}

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "living-card-test-"));
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, PORT: String(port), DATA_DIR: dataDir, ADMIN_PASSWORD: STAFF_PASSWORD };
  for (const k of ["DATABASE_URL", "BLOB_READ_WRITE_TOKEN", "GEMINI_API_KEY", "XAI_API_KEY", "VERCEL", "SESSION_SECRET", "PUBLIC_BASE_URL"]) delete env[k];
  let log = "";
  server = spawn(process.execPath, ["server.js"], { cwd: path.resolve(import.meta.dirname, ".."), env });
  server.stdout.on("data", (d) => (log += d));
  server.stderr.on("data", (d) => (log += d));
  for (let i = 0; ; i++) {
    if (await fetch(`${base}/api/health`).then((r) => r.ok, () => false)) break;
    if (i > 100 || server.exitCode !== null) throw new Error(`Server did not start:\n${log}`);
    await new Promise((r) => setTimeout(r, 100));
  }

  staff = (await ok("POST", "/api/login", { body: { password: STAFF_PASSWORD } })).cookie;
  producer = (await ok("POST", "/api/users/signup-producer", { body: { username: "maker", password: "secret123", producerName: "Test Maker" } })).cookie;
  visitor = (await ok("POST", "/api/users/signup", { body: { username: "guest", password: "secret123" } })).cookie;
  own = (await ok("GET", "/api/admin/producers-list", { cookie: producer })).data[0].slug;

  productId = (await ok("GET", `/api/producers/${VICTIM}`)).data.products[0].id;
  inquiryId = (await ok("POST", "/api/inquiries", { cookie: visitor, body: { slug: VICTIM, contact: "guest@example.com", productId, quantity: 2 } })).data.id;
  handoverId = (await ok("POST", "/api/handovers", { body: { slug: VICTIM, question: "Do you ship to Germany?" } })).data.id;
  subscriptionId = (await ok("POST", "/api/subscriptions", { body: { slug: VICTIM, contact: "guest@example.com", consent: true, quantity: 3 } })).data.id;
});

after(async () => {
  if (server && server.exitCode === null) {
    const exited = new Promise((r) => server.once("exit", r));
    server.kill();
    await exited;
  }
  if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
});

const protectedRoutes = () => [
  ["GET", "/api/inquiries"],
  ["GET", "/api/handovers"],
  ["GET", "/api/admin/subscriptions"],
  ["GET", "/api/admin/producers-list"],
  ["GET", "/api/analytics"],
  ["GET", "/api/connectors"],
  ...foreignRoutes(),
];

// Every route that reads or changes one producer's private data, aimed at VICTIM.
const foreignRoutes = () => [
  ["GET", `/api/admin/producers/${VICTIM}`],
  ["GET", `/api/admin/price-guide/${VICTIM}`],
  ["PATCH", `/api/producers/${VICTIM}`, { tagline: "hacked" }],
  ["POST", `/api/producers/${VICTIM}/media`, { kind: "video", url: "https://x.public.blob.vercel-storage.com/a.mp4" }],
  ["POST", `/api/producers/${VICTIM}/upload/video`, { a: 1 }],
  ["POST", `/api/producers/${VICTIM}/products`, { name: "hacked" }],
  ["POST", `/api/admin/listing-draft/${VICTIM}`, { transcript: "hacked" }],
  ["PATCH", `/api/products/${productId}`, { price: 1 }],
  ["POST", `/api/products/${productId}/media`, { url: "https://x.public.blob.vercel-storage.com/a.png" }],
  ["POST", `/api/products/${productId}/upload`, { a: 1 }],
  ["DELETE", `/api/products/${productId}`],
  ["PATCH", `/api/inquiries/${inquiryId}`, { status: "closed" }],
  ["PATCH", `/api/handovers/${handoverId}`, { reply: "hacked", addToFacts: true }],
  ["PATCH", `/api/admin/subscriptions/${subscriptionId}`, { status: "notified" }],
  ["DELETE", `/api/admin/subscriptions/${subscriptionId}`],
];

async function expectAll(t, routes, cookie, status) {
  for (const [method, url, body] of routes) {
    await t.test(`${method} ${url} → ${status}`, async () => {
      assert.equal((await call(method, url, { cookie, body })).status, status);
    });
  }
}

test("signed-out visitors can't use dashboard routes", (t) => expectAll(t, protectedRoutes(), undefined, 401));
test("visitor accounts can't use dashboard routes", (t) => expectAll(t, protectedRoutes(), visitor, 401));
test("a producer can't read or change another producer's data", (t) => expectAll(t, foreignRoutes(), producer, 403));

test("a producer's lists contain only their own data", async () => {
  for (const url of ["/api/inquiries", "/api/handovers", "/api/admin/subscriptions"]) {
    assert.deepEqual((await ok("GET", url, { cookie: producer })).data, [], url);
  }
  assert.deepEqual((await ok("GET", "/api/admin/producers-list", { cookie: producer })).data.map((p) => p.slug), [own]);
  assert.equal((await ok("GET", "/api/analytics", { cookie: producer })).data.length, 1);
});

test("a producer can manage their own products", async () => {
  const p = (await ok("POST", `/api/producers/${own}/products`, { cookie: producer, body: { name: "Honey", price: 50 } })).data;
  assert.equal((await ok("PATCH", `/api/products/${p.id}`, { cookie: producer, body: { price: 60 } })).data.price, 60);
  await ok("DELETE", `/api/products/${p.id}`, { cookie: producer });
});

test("only staff can register producers or change their public listing", async () => {
  assert.equal((await call("POST", "/api/producers", { cookie: producer, body: { name: "X" } })).status, 401);
  assert.equal((await call("PATCH", `/api/producers/${own}`, { cookie: producer, body: { approved: true } })).status, 403);
  await ok("PATCH", `/api/producers/${own}`, { cookie: staff, body: { approved: false } });
  assert.ok(!(await ok("GET", "/api/producers")).data.some((p) => p.slug === own));
});

test("wrong passwords and forged cookies are refused", async () => {
  assert.equal((await call("POST", "/api/login", { body: { password: "nope" } })).status, 401);
  assert.equal((await call("POST", "/api/users/login", { body: { username: "maker", password: "nope" } })).status, 401);
  assert.equal((await call("GET", "/api/inquiries", { cookie: `lc_session=${Math.floor(Date.now() / 1000) + 9999}.forged` })).status, 401);
});

test("orders and reservations reach staff, and need contact details and consent", async () => {
  const order = (await ok("GET", "/api/inquiries", { cookie: staff })).data.find((i) => i.id === inquiryId);
  assert.equal(order.quantity, 2);
  assert.equal(order.status, "new");
  assert.equal((await ok("GET", "/api/admin/subscriptions", { cookie: staff })).data.find((s) => s.id === subscriptionId).quantity, 3);
  assert.equal((await call("POST", "/api/inquiries", { body: { slug: VICTIM } })).status, 400);
  assert.equal((await call("POST", "/api/subscriptions", { body: { slug: VICTIM, contact: "a@example.com" } })).status, 400);
});

test("a Connector's answer teaches the assistant", async () => {
  const messages = [{ role: "user", content: "Do you ship to Germany?" }];
  const askIt = async () => (await ok("POST", "/api/assistant", { body: { slug: VICTIM, messages } })).data;
  assert.equal((await askIt()).needs_human, true);
  await ok("PATCH", `/api/handovers/${handoverId}`, { cookie: staff, body: { reply: "Not yet, UAE only.", status: "answered", addToFacts: true } });
  const r = await askIt();
  assert.equal(r.needs_human, false);
  assert.match(r.answer, /Not yet, UAE only/);
});

test("guest orders join the account created afterwards, for that browser only", async () => {
  const visitorId = crypto.randomUUID();
  await ok("POST", "/api/scan", { body: { slug: VICTIM, src: "card", visitorId } });
  await ok("POST", "/api/inquiries", { body: { slug: VICTIM, contact: "late@example.com", productId, quantity: 4, visitorId } });
  await ok("POST", "/api/subscriptions", { body: { slug: VICTIM, contact: "late@example.com", consent: true, visitorId } });
  const late = (await ok("POST", "/api/users/signup", { body: { username: "late", password: "secret123" } })).cookie;
  const overview = async (cookie) => (await ok("GET", "/api/users/me/overview", { cookie })).data;
  assert.equal((await overview(late)).orders.length, 0);

  await ok("POST", "/api/users/me/claim", { cookie: late, body: { visitorId } });
  const mine = await overview(late);
  assert.equal(mine.orders[0].quantity, 4);
  assert.equal(mine.waiting.length, 1);
  assert.deepEqual(mine.cards.map((c) => c.slug), [VICTIM]);

  // Already owned, so a second account can't take them; and signed-out visitors can't claim.
  await ok("POST", "/api/users/me/claim", { cookie: producer, body: { visitorId } });
  assert.equal((await overview(producer)).orders.length, 0);
  assert.equal((await call("POST", "/api/users/me/claim", { body: { visitorId } })).status, 401);
});

test("the dashboard never reveals a visitor's browser id", async () => {
  for (const url of ["/api/inquiries", "/api/admin/subscriptions"]) {
    for (const row of (await ok("GET", url, { cookie: staff })).data) assert.ok(!("visitorId" in row), url);
  }
});

test("only visitors who ordered before are told to order again", async () => {
  const fresh = "order-again-test-visitor-1";
  const other = "order-again-test-visitor-2";
  const scan = async (v, slug = VICTIM) => (await ok("POST", "/api/scan", { body: { slug, src: "card", visitorId: v } })).data;
  assert.equal((await scan(fresh)).ordered, false);
  // A question is not an order.
  await ok("POST", "/api/inquiries", { body: { slug: VICTIM, type: "question", contact: "0500000001", visitorId: fresh } });
  assert.equal((await scan(fresh)).ordered, false);
  await ok("POST", "/api/inquiries", { body: { slug: VICTIM, type: "reorder", contact: "0500000001", quantity: 1, visitorId: fresh } });
  assert.equal((await scan(fresh)).ordered, true);
  // Another browser, or another producer, still sees "Order".
  assert.equal((await scan(other)).ordered, false);
  assert.equal((await scan(fresh, "sample-sadu-weaver")).ordered, false);
});

test("only staff can delete an order (for spam or test orders)", async () => {
  const mine = (await ok("POST", "/api/inquiries", { body: { slug: own, type: "reorder", contact: "0500000002", quantity: 1 } })).data.id;
  // The producer who received it can't delete it, nor can a visitor or someone signed out.
  assert.equal((await call("DELETE", `/api/inquiries/${mine}`, { cookie: producer })).status, 401);
  assert.equal((await call("DELETE", `/api/inquiries/${mine}`, { cookie: visitor })).status, 401);
  assert.equal((await call("DELETE", `/api/inquiries/${mine}`)).status, 401);
  await ok("DELETE", `/api/inquiries/${mine}`, { cookie: staff });
  const left = (await ok("GET", "/api/inquiries", { cookie: staff })).data;
  assert.ok(!left.some((q) => q.id === mine));
  assert.equal((await call("DELETE", `/api/inquiries/${mine}`, { cookie: staff })).status, 404);
});

test("Other language: the translate endpoint checks its input and needs the AI", async () => {
  assert.equal((await call("POST", "/api/translate", { body: { language: "Hindi<script>", texts: { a: "Hello" } } })).status, 400);
  assert.equal((await call("POST", "/api/translate", { body: { language: "Hindi", texts: {} } })).status, 400);
  const big = Object.fromEntries(Array.from({ length: 401 }, (_, i) => [`k${i}`, "x"]));
  assert.equal((await call("POST", "/api/translate", { body: { language: "Hindi", texts: big } })).status, 400);
  // The tests run without an AI key, so a valid request is refused politely.
  assert.equal((await call("POST", "/api/translate", { body: { language: "Hindi", texts: { a: "Hello" } } })).status, 503);
});

test("Helpers: each producer sees only their own tasks and log; only staff see the impact report", async () => {
  assert.equal((await call("GET", "/api/helpers")).status, 401);
  assert.equal((await call("GET", "/api/helpers", { cookie: visitor })).status, 401);
  const mine = (await ok("GET", "/api/helpers", { cookie: producer })).data.tasks;
  assert.ok(mine.every((t) => t.producerId === mine[0]?.producerId));
  assert.ok(!mine.some((t) => (t.pages ?? []).some((p) => p.producerId !== mine[0].producerId)));
  const all = (await ok("GET", "/api/helpers", { cookie: staff })).data.tasks;
  assert.ok(new Set(all.map((t) => t.producerId)).size >= 1);
  // A reservation for a product that's in stock gives the harvest messenger a one-tap order link.
  const back = all.find((t) => t.agent === "harvest");
  if (back?.product) assert.match(back.messages[0].text, /\?order=/);
  // The log: a producer can't write to another producer's log.
  const victimId = (await ok("GET", `/api/producers/${VICTIM}`)).data.id;
  assert.equal((await call("POST", "/api/helpers/log", { cookie: producer, body: { producerId: victimId, agent: "story", action: "x" } })).status, 400);
  assert.equal((await call("POST", "/api/helpers/log", { cookie: producer, body: { producerId: mine[0]?.producerId ?? "", agent: "nope", action: "x" } })).status, 400);
  await ok("POST", "/api/helpers/log", { cookie: staff, body: { producerId: victimId, agent: "story", action: "checked" } });
  const theirs = (await ok("GET", "/api/helpers/log", { cookie: producer })).data;
  assert.ok(!theirs.some((r) => r.producerId === victimId));
  // Drafting with the AI is refused without a key, and producers can't draft for someone else.
  assert.equal((await call("POST", `/api/helpers/story/${VICTIM}`, { cookie: producer, body: { answers: ["a"] } })).status, 403);
  assert.equal((await call("GET", "/api/impact", { cookie: producer })).status, 401);
  const impact = (await ok("GET", "/api/impact", { cookie: staff })).data;
  assert.ok(impact.scans >= 1 && typeof impact.returnRate === "number");
});

test("orders choose a delivery: city pickup gets the next Dhafra Run date, and a short code", async () => {
  const send = (body) => call("POST", "/api/inquiries", { body: { slug: VICTIM, contact: "run@example.com", productId, quantity: 1, ...body } });
  assert.equal((await send({ delivery: "pickup", city: "paris" })).status, 400);
  const r = (await send({ delivery: "pickup", city: "dubai" })).data;
  assert.match(r.code, /^[A-Z2-9]{6}$/);
  assert.equal(r.city, "dubai");
  assert.match(r.runDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Date(`${r.runDate}T12:00:00Z`).getUTCDay(), 5, "runs are on Fridays");
  assert.ok(Date.parse(r.runDate) - Date.now() > 24 * 3600 * 1000, "at least a day to pack");
  assert.equal((await send({ delivery: "farm" })).data.delivery, "farm");
  assert.equal((await send({})).data.delivery, "arranged");
  const row = (await ok("GET", "/api/inquiries", { cookie: staff })).data.find((i) => i.code === r.code);
  assert.equal(row.runDate, r.runDate);
});

test("stock remote: a private link changes stock without a login, and never leaks", async () => {
  // Only the owner (or staff) can get the link.
  assert.equal((await call("GET", `/api/admin/stock-link/${VICTIM}`, { cookie: producer })).status, 403);
  assert.equal((await call("GET", `/api/admin/stock-link/${VICTIM}`)).status, 401);
  const url = (await ok("GET", `/api/admin/stock-link/${VICTIM}`, { cookie: staff })).data.url;
  const key = url.split("/stock/")[1];
  assert.ok(key.length >= 20);
  assert.equal((await ok("GET", `/api/admin/stock-link/${VICTIM}`, { cookie: staff })).data.url, url, "stable until rotated");
  // Never in public producer data.
  for (const u of ["/api/producers", `/api/producers/${VICTIM}`]) assert.ok(!JSON.stringify((await ok("GET", u)).data).includes(key), u);

  const list = (await ok("GET", `/api/stock/${key}`)).data;
  assert.ok(list.products.length > 0);
  const pid = list.products[0].id;
  await ok("POST", `/api/stock/${key}`, { body: { productId: pid, availability: "out" } });
  assert.equal((await ok("GET", `/api/producers/${VICTIM}`)).data.products.find((p) => p.id === pid).availability, "out");
  assert.equal((await call("POST", `/api/stock/${key}`, { body: { productId: pid, availability: "gone" } })).status, 400);
  // Another producer's product can't be changed with this key.
  const theirs = (await ok("POST", `/api/producers/${own}/products`, { cookie: producer, body: { name: "Not yours" } })).data;
  assert.equal((await call("POST", `/api/stock/${key}`, { body: { productId: theirs.id, availability: "out" } })).status, 404);
  // Rotating kills the old link.
  const fresh = (await ok("POST", `/api/admin/stock-link/${VICTIM}/rotate`, { cookie: staff })).data.url;
  assert.notEqual(fresh, url);
  assert.equal((await call("GET", `/api/stock/${key}`)).status, 404);
  assert.equal((await call("GET", "/api/stock/short")).status, 404);
  await ok("POST", `/api/stock/${fresh.split("/stock/")[1]}`, { body: { productId: pid, availability: "in_stock" } });
});

test("ask for it: requests are counted for producers, contacts only for staff", async () => {
  const ask = (body) => call("POST", "/api/requests", { body });
  assert.equal((await ask({ what: "" })).status, 400);
  assert.equal((await ask({ what: "camel cheese", contact: "a@b.co" })).status, 400, "contact needs consent");
  assert.equal((await ask({ what: "Camel cheese" })).status, 201);
  assert.equal((await ask({ what: "camel cheese call 0501234567", contact: "050 111 2222", consent: true })).status, 201);
  assert.equal((await ask({ what: "camel cheese" })).status, 201);
  assert.equal((await ask({ what: "mango" })).status, 201);
  // Producers see what is wanted, not who asked.
  const top = (await ok("GET", "/api/requests/top", { cookie: producer })).data;
  const cheese = top.find((r) => r.what.toLowerCase() === "camel cheese");
  assert.equal(top[0].what.toLowerCase(), "camel cheese");
  assert.ok(cheese.count >= 2);
  assert.ok(!JSON.stringify(top).includes("050"), "no contacts or numbers for producers");
  assert.equal((await call("GET", "/api/requests/top")).status, 401);
  assert.equal((await call("GET", "/api/admin/requests", { cookie: producer })).status, 401);
  const all = (await ok("GET", "/api/admin/requests", { cookie: staff })).data;
  const withContact = all.rows.find((r) => r.contact);
  assert.equal(withContact.status, "waiting");
  assert.doesNotMatch(withContact.what, /0501234567/, "numbers typed into the search are removed");
  await ok("PATCH", `/api/admin/requests/${withContact.id}`, { cookie: staff, body: { status: "told" } });
});
