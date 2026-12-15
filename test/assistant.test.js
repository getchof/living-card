// The offline fallback must hand over rather than give an unrelated fact.
import test from "node:test";
import assert from "node:assert/strict";
import seed from "../data/seed.json" with { type: "json" };
import { offlineAnswer } from "../lib/assistant.js";

const farm = seed.producers.find((p) => p.slug === "sample-date-farm");
const products = seed.products.filter((p) => p.producerId === farm.id);
const ask = (q, lang = "en", producer = farm) => offlineAnswer(producer, products, q, lang);

for (const [question, expected] of [
  ["How should I store these dates?", /^Storage:/],
  ["Do you deliver within the UAE?", /UAE only/],
  ["What are the white spots?", /sugar crystallising/],
]) {
  test(`answers: ${question}`, () => {
    const r = ask(question);
    assert.equal(r.needs_human, false);
    assert.match(r.answer, expected);
  });
}

for (const question of [
  "Do you ship to Germany?",
  "Do you ship to Germany for a wedding next month?",
  "Can I book a camel ride?",
  "Do you have dates?",
  "",
]) {
  test(`hands over: ${question || "(empty)"}`, () => assert.equal(ask(question).needs_human, true));
}

test("matches Arabic facts and hands over in Arabic", () => {
  const producer = { approvedFacts: ["يحفظ التمر في الثلاجة ستة أشهر"] };
  assert.equal(ask("هل يحفظ في الثلاجة؟", "ar", producer).needs_human, false);
  const r = ask("هل توصلون إلى ألمانيا؟", "ar", producer);
  assert.equal(r.needs_human, true);
  assert.match(r.answer, /فريق/);
});
