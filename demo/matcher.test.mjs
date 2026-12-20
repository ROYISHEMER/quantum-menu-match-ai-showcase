// node --test demo/
import assert from "node:assert/strict";
import { test } from "node:test";

import { CATALOG, MENU } from "./data.js";
import { attributes, conflicts, matchAll, matchItem, similarity, toCsv, volumeMl } from "./matcher.js";

const byName = (name) => matchAll(MENU, CATALOG).find((r) => r.menu.name === name);

test("volume is read in millilitres from Hebrew and Latin units", () => {
  assert.equal(volumeMl("קולה 330 מ״ל"), 330);
  assert.equal(volumeMl("ספרייט 1.5 ליטר"), 1500);
  assert.equal(volumeMl("water 500ml"), 500);
  assert.equal(volumeMl("המבורגר קלאסי"), null);
});

test("attributes: size, package, diet, weight, count", () => {
  assert.deepEqual(attributes("קוקה קולה זירו פחית 330 מ״ל"),
    { size: null, pack: "can", diet: true, volume: 330, weight: null, count: null });
  assert.equal(attributes("צ׳יפס גדול").size, "L");
  assert.equal(attributes("המבורגר 200 גרם").weight, 200);
  assert.equal(attributes("נאגטס 9 יחידות").count, 9);
});

test("regular and zero never match each other, in either direction", () => {
  const zero = { name: "קוקה קולה זירו פחית 330", price: 12 };
  const regular = { name: "קוקה קולה פחית 330", price: 12 };
  assert.ok(conflicts(regular, zero).length);
  assert.ok(conflicts(zero, regular).length);
  assert.equal(byName("קוקה קולה פחית 330 מ״ל").best.cand.code, "1001");
  assert.equal(byName("קוקה קולה זירו פחית 330 מ״ל").best.cand.code, "1002");
});

test("a different volume, weight, size or count blocks the candidate", () => {
  assert.equal(byName("קולה בקבוק 500 מ״ל").best.cand.code, "1003");
  assert.equal(byName("המבורגר קלאסי 300 גרם").best.cand.code, "2002");
  assert.equal(byName("צ'יפס קטן").best.cand.code, "2011");
  assert.equal(byName("פיצה מרגריטה אישית").best.cand.code, "3002");
});

test("no exact count in the catalog means missing, not the nearest count", () => {
  const r = byName("נאגטס 9 יחידות");
  assert.equal(r.status, "missing");
  assert.ok(r.reasons.some((x) => x.includes("כמות שונה")));
});

test("items with no counterpart are missing; near names go to review", () => {
  assert.equal(byName("טירמיסו").status, "missing");
  assert.equal(byName("מרק היום").status, "missing");
  assert.equal(byName("עוגת שוקולד חמה").status, "review");
});

test("a blocked candidate is never chosen, even alone in the catalog", () => {
  const r = matchItem({ name: "ספרייט פחית 330 מ״ל", price: 12 },
    [{ code: "9", name: "ספרייט זירו פחית 330 מל", price: 12 }]);
  assert.equal(r.status, "missing");
  assert.equal(r.best, null);
});

test("a large price gap sends an otherwise exact name to review", () => {
  const r = matchItem({ name: "סלט יווני", price: 40 }, [{ code: "7", name: "סלט יווני", price: 60 }]);
  assert.equal(r.status, "review");
  assert.ok(r.reasons.some((x) => x.includes("פער מחיר")));
});

test("similarity is 1 for the same words in a different order and 0 for empty input", () => {
  assert.equal(similarity("שניצל בגט", "בגט שניצל"), 1);
  assert.equal(similarity("", "בגט שניצל"), 0);
});

test("every menu item gets exactly one decision", () => {
  const all = matchAll(MENU, CATALOG);
  assert.equal(all.length, MENU.length);
  for (const r of all) assert.ok(["auto", "review", "missing"].includes(r.status));
});

test("CSV export quotes commas and neutralises formula cells", () => {
  const csv = toCsv([{ menu: { name: '=SUM(A1), "x"', price: 5 }, code: "1", posName: "a", confidence: 0.5,
    decision: "auto" }]);
  const line = csv.split("\r\n")[1];
  assert.ok(line.startsWith(`"'=SUM(A1), ""x""",5,1,a,0.50,auto`));
});

test("the reviewer sees the chosen candidate first, then blocked look-alikes with a reason", () => {
  const r = byName("ספרייט 1.5 ליטר");
  assert.equal(r.top[0], r.best);
  assert.equal(r.best.cand.code, "1010");
  const zero = r.top.find((c) => c.cand.code === "1011");
  assert.ok(zero && zero.hard.length);
});
