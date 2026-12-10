// Tiny JSON-file data store. Good enough for the hackathon demo; the shape
// mirrors the tables you'd create in Supabase/PostgreSQL later
// (producers, products, inquiries, handovers, scans, connectors).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

// DATA_DIR can point at a persistent disk in production (e.g. /var/data on Render).
export const DATA_DIR = path.resolve(process.env.DATA_DIR || "data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const DB_FILE = path.join(DATA_DIR, "db.json");
const SEED_FILE = path.resolve("data", "seed.json");

let state = null;

function load() {
  if (state) return state;
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) fs.copyFileSync(SEED_FILE, DB_FILE);
  state = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  for (const t of ["producers", "products", "inquiries", "handovers", "scans", "connectors"]) {
    state[t] ??= [];
  }
  return state;
}

function save() {
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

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

export const db = {
  all(table) {
    return load()[table];
  },
  find(table, pred) {
    return load()[table].find(pred);
  },
  filter(table, pred) {
    return load()[table].filter(pred);
  },
  insert(table, row) {
    load()[table].push(row);
    save();
    return row;
  },
  update(table, id, patch) {
    const row = load()[table].find((r) => r.id === id);
    if (!row) return null;
    Object.assign(row, patch, { updatedAt: new Date().toISOString() });
    save();
    return row;
  },
  remove(table, id) {
    const rows = load()[table];
    const i = rows.findIndex((r) => r.id === id);
    if (i === -1) return false;
    rows.splice(i, 1);
    save();
    return true;
  },
};
