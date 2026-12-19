// The home page search: typos, plurals, Arabic spelling and English/Arabic synonyms.
import test from "node:test";
import assert from "node:assert/strict";
import seed from "../data/seed.json" with { type: "json" };
import { indexOf, score } from "../public/search.js";

const producers = seed.producers.map((p) => ({ ...p, products: seed.products.filter((x) => x.producerId === p.id) }));
producers.push({ slug: "mana-farm", name: { en: "mana_farm", ar: "mana_farm" }, location: "Al Dhafra", products: [{ name: { en: "Fresh mango", ar: "Buy a mango" }, description: { en: "Fresh yellow mangoes", ar: "ثمار مانجو صفراء طازجة" } }] });
const idx = new Map(producers.map((p) => [p.slug, indexOf(p)]));
const find = (q) => producers.filter((p) => score(q, idx.get(p.slug)) > 0).map((p) => p.slug);
const weaver = "sample-sadu-weaver";

for (const [q, want] of [
  ["mango", "mana-farm"], ["mangoes", "mana-farm"], ["mangos", "mana-farm"], ["mnago", "mana-farm"], ["mangp", "mana-farm"],
  ["مانجو", "mana-farm"], ["منجا", "mana-farm"],
  ["sadu", weaver], ["sado", weaver], ["سدو", weaver], ["السدو", weaver], ["weaving", weaver], ["cushion", weaver], ["cushions", weaver],
  ["khalas", "sample-date-farm"], ["khlas", "sample-date-farm"], ["khals", "sample-date-farm"], ["خلاص", "sample-date-farm"],
  ["dates", "sample-date-farm"], ["date", "sample-date-farm"], ["تمر", "sample-date-farm"], ["التمر", "sample-date-farm"], ["tamr", "sample-date-farm"], ["datse", "sample-date-farm"],
  ["liwa", "sample-date-farm"], ["ليوا", "sample-date-farm"],
  ["date paste", "sample-date-farm"], ["dibs", "sample-date-farm"],
]) {
  test(`"${q}" finds ${want}`, () => assert.ok(find(q).includes(want), JSON.stringify(find(q))));
}

test("a typo doesn't drag in everything", () => {
  assert.deepEqual(find("mango"), ["mana-farm"]);
  assert.ok(!find("sadu").some((s) => s.includes("date")));
  assert.ok(!find("honey").includes(weaver));
});

test("nonsense and missing products find nothing", () => {
  for (const q of ["zzzz", "chocolate", "laptop", "xyz"]) assert.deepEqual(find(q), [], q);
});

test("every word has to match", () => {
  assert.deepEqual(find("mango sadu"), []);
  assert.ok(find("fresh mango").includes("mana-farm"));
});

test("exact matches rank above typos", () => {
  const p = idx.get("sample-date-farm");
  assert.ok(score("khalas", p) > score("khals", p));
});
