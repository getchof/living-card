// Data store with two backends, same async API:
//   - Postgres (Neon via Vercel Storage) when DATABASE_URL is set  → production / Vercel
//   - a local JSON file (DATA_DIR/db.json) otherwise                → laptop / dev
// Postgres keeps every record as JSONB in one table, so the app's data shapes
// (producers, products, inquiries, handovers, scans, connectors) don't change.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import seed from "../data/seed.json" with { type: "json" };

export const TABLES = ["producers", "products", "inquiries", "handovers", "scans", "connectors", "subscriptions", "users", "translations", "agentlog", "requests"];
export const DATA_DIR = path.resolve(process.env.DATA_DIR || "data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");

export const newId = (prefix) => `${prefix}_${crypto.randomBytes(5).toString("hex")}`;

export function slugify(text) {
  const base = String(text || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .slice(0, 40);
  return base || "producer";
}

const stamp = (patch) => ({ ...patch, updatedAt: new Date().toISOString() });

// ---------- Local JSON file ----------
function createFileStore() {
  const DB_FILE = path.join(DATA_DIR, "db.json");
  let state = null;
  const load = () => {
    if (state) return state;
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2));
    state = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    for (const t of TABLES) state[t] ??= [];
    return state;
  };
  const save = () => {
    const tmp = DB_FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
    fs.renameSync(tmp, DB_FILE);
  };
  return {
    kind: "file",
    async all(table) { return load()[table]; },
    async insert(table, row) { load()[table].push(row); save(); return row; },
    async update(table, id, patch) {
      const row = load()[table].find((r) => r.id === id);
      if (!row) return null;
      Object.assign(row, stamp(patch));
      save();
      return row;
    },
    async remove(table, id) {
      const rows = load()[table];
      const i = rows.findIndex((r) => r.id === id);
      if (i === -1) return false;
      rows.splice(i, 1);
      save();
      return true;
    },
  };
}

// ---------- Postgres ----------
// `query(text, params)` must resolve to an array of row objects.
export function createPgStore(query) {
  let ready = null;
  const init = () =>
    (ready ??= (async () => {
      await query(
        `CREATE TABLE IF NOT EXISTS lc_records (
           tbl  text   NOT NULL,
           id   text   NOT NULL,
           seq  bigserial,
           data jsonb  NOT NULL,
           PRIMARY KEY (tbl, id)
         )`,
        [],
      );
      const [{ n }] = await query(`SELECT count(*)::int AS n FROM lc_records WHERE tbl = 'producers'`, []);
      if (n === 0) {
        for (const t of TABLES)
          for (const row of seed[t] ?? [])
            await query(`INSERT INTO lc_records (tbl, id, data) VALUES ($1, $2, $3::jsonb) ON CONFLICT DO NOTHING`, [
              t, row.id, JSON.stringify(row),
            ]);
      }
    })().catch((e) => { ready = null; throw e; }));

  return {
    kind: "postgres",
    async all(table) {
      await init();
      const rows = await query(`SELECT data FROM lc_records WHERE tbl = $1 ORDER BY seq`, [table]);
      return rows.map((r) => r.data);
    },
    async insert(table, row) {
      await init();
      await query(`INSERT INTO lc_records (tbl, id, data) VALUES ($1, $2, $3::jsonb)`, [table, row.id, JSON.stringify(row)]);
      return row;
    },
    async update(table, id, patch) {
      await init();
      const rows = await query(
        `UPDATE lc_records SET data = data || $3::jsonb WHERE tbl = $1 AND id = $2 RETURNING data`,
        [table, id, JSON.stringify(stamp(patch))],
      );
      return rows[0]?.data ?? null;
    },
    async remove(table, id) {
      await init();
      const rows = await query(`DELETE FROM lc_records WHERE tbl = $1 AND id = $2 RETURNING id`, [table, id]);
      return rows.length > 0;
    },
  };
}

async function createNeonStore(url) {
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(url);
  return createPgStore((text, params) => sql.query(text, params));
}

const backend = process.env.DATABASE_URL ? await createNeonStore(process.env.DATABASE_URL) : createFileStore();

export const db = {
  kind: backend.kind,
  all: (table) => backend.all(table),
  async find(table, pred) { return (await backend.all(table)).find(pred); },
  async filter(table, pred) { return (await backend.all(table)).filter(pred); },
  insert: (table, row) => backend.insert(table, row),
  update: (table, id, patch) => backend.update(table, id, patch),
  remove: (table, id) => backend.remove(table, id),
};
