// Demo matcher for the public showcase. Written from scratch for this repository with synthetic data;
// it is NOT the private production implementation. It shows the idea the README describes:
// deterministic candidate scoring, hard-conflict checks, and routing uncertain rows to human review.
// No language model is called here.

const SIZE_WORDS = { "קטן": "S", "קטנה": "S", "בינוני": "M", "בינונית": "M", "גדול": "L", "גדולה": "L",
  "ענק": "XL", "ענקית": "XL", "משפחתי": "XL", "משפחתית": "XL", "אישי": "S", "אישית": "S" };
const PACKAGE_WORDS = { "פחית": "can", "בקבוק": "bottle", "כוס": "cup", "מגש": "tray" };
const DIET_WORDS = ["זירו", "זרו", "דיאט", "zero", "diet", "ללא סוכר"];
const STOP = new Set(["של", "עם", "ו", "את", "ב", "ל"]);
// Units are compared as numbers by conflicts(), so they do not count as name words.
const UNITS = new Set(["מל", "מיליליטר", "ml", "ליטר", "l", "גרם", "גר", "ג", "g", "יחידות", "יח"]);

export function normalize(text) {
  return String(text).toLowerCase()
    .replace(/["'`׳״]/g, "")
    .replace(/[()\[\],.\-–/+]/g, " ")
    .replace(/\s+/g, " ").trim();
}

// Volume in millilitres, from "330 מל", "1.5 ליטר", "500ml", "1.5L".
export function volumeMl(text) {
  const t = String(text).toLowerCase().replace(/["'׳״]/g, "");
  let m = t.match(/(\d+(?:\.\d+)?)\s*(?:ליטר|ל(?![א-ת])|l\b)/);
  if (m) return Math.round(parseFloat(m[1]) * 1000);
  m = t.match(/(\d+)\s*(?:מל|מיליליטר|ml)/);
  return m ? parseInt(m[1], 10) : null;
}

// Weight in grams, from "200 גרם", "200 ג".
export function weightG(text) {
  const m = String(text).replace(/["'׳״]/g, "").match(/(\d+)\s*(?:גרם|גר|ג(?![א-ת])|g\b)/);
  return m ? parseInt(m[1], 10) : null;
}

export function attributes(text) {
  const n = normalize(text);
  const words = n.split(" ");
  const size = words.map((w) => SIZE_WORDS[w]).find(Boolean) || null;
  const pack = words.map((w) => PACKAGE_WORDS[w]).find(Boolean) || null;
  const diet = DIET_WORDS.some((w) => n.includes(w));
  const count = (n.match(/(\d+)\s*(?:יחידות|יח|חתיכות)/) || [])[1];
  return { size, pack, diet, volume: volumeMl(text), weight: weightG(text),
           count: count ? parseInt(count, 10) : null };
}

function tokens(text) {
  return normalize(text).split(" ").filter((w) => w && !STOP.has(w) && !UNITS.has(w) && !/^\d+(\.\d+)?$/.test(w));
}

function bigrams(word) {
  const out = [];
  for (let i = 0; i < word.length - 1; i++) out.push(word.slice(i, i + 2));
  return out.length ? out : [word];
}

function dice(a, b) {
  const A = bigrams(a), B = bigrams(b);
  const left = [...B];
  let hit = 0;
  for (const g of A) { const i = left.indexOf(g); if (i >= 0) { hit++; left.splice(i, 1); } }
  return (2 * hit) / (A.length + B.length);
}

// Soft token overlap: each menu token is matched to its closest catalog token.
export function similarity(a, b) {
  const A = tokens(a), B = tokens(b);
  if (!A.length || !B.length) return 0;
  const cover = (X, Y) => X.reduce((s, x) => s + Math.max(...Y.map((y) => (x === y ? 1 : dice(x, y)))), 0) / X.length;
  return 0.6 * cover(A, B) + 0.4 * cover(B, A);
}

const SIZE_LABEL = { S: "קטן", M: "בינוני", L: "גדול", XL: "משפחתי" };
const PACK_LABEL = { can: "פחית", bottle: "בקבוק", cup: "כוס", tray: "מגש" };

// A hard conflict blocks a candidate no matter how similar the names are.
export function conflicts(menu, cand) {
  const m = attributes(menu.name), c = attributes(cand.name), out = [];
  if (m.volume && c.volume && m.volume !== c.volume) out.push(`נפח שונה: ${m.volume} מ״ל מול ${c.volume} מ״ל`);
  if (m.weight && c.weight && m.weight !== c.weight) out.push(`משקל שונה: ${m.weight} ג׳ מול ${c.weight} ג׳`);
  if (m.diet !== c.diet) out.push(m.diet ? "בתפריט זירו/דיאט, בקופה רגיל" : "בקופה זירו/דיאט, בתפריט רגיל");
  if (m.size && c.size && m.size !== c.size) out.push(`גודל שונה: ${SIZE_LABEL[m.size]} מול ${SIZE_LABEL[c.size]}`);
  if (m.pack && c.pack && m.pack !== c.pack) out.push(`אריזה שונה: ${PACK_LABEL[m.pack]} מול ${PACK_LABEL[c.pack]}`);
  if (m.count && c.count && m.count !== c.count) out.push(`כמות שונה: ${m.count} מול ${c.count}`);
  return out;
}

export const POLICY = { auto: 0.86, review: 0.55, margin: 0.08, priceTolerance: 0.15 };

export function matchItem(menu, catalog, policy = POLICY) {
  const scored = catalog.map((cand) => {
    const hard = conflicts(menu, cand);
    const notes = [];
    let score = similarity(menu.name, cand.name);
    if (menu.price != null && cand.price != null && menu.price > 0) {
      const gap = Math.abs(menu.price - cand.price) / menu.price;
      if (gap > policy.priceTolerance) { score -= 0.06; notes.push(`פער מחיר ${Math.round(gap * 100)}%`); }
    }
    return { cand, score: Math.max(0, Math.min(1, score)), hard, notes };
  }).sort((a, b) => (a.hard.length ? 1 : 0) - (b.hard.length ? 1 : 0) || b.score - a.score);

  const valid = scored.filter((s) => !s.hard.length);
  const best = valid[0] || null;
  // Shown to the reviewer: the chosen candidate first, then the closest names, blocked ones included,
  // so the reviewer sees why a similar-looking entry was rejected.
  const rest = scored.filter((s) => s !== best).sort((a, b) => b.score - a.score);
  const top = (best ? [best] : []).concat(rest).slice(0, 4);
  const second = valid[1] || null;
  const reasons = [];
  let status;
  if (!best || best.score < policy.review) {
    status = "missing";
    reasons.push(best ? "אין מועמד מספיק קרוב" : "כל המועמדים נפסלו בבדיקות");
  } else if (best.score >= policy.auto && (!second || best.score - second.score >= policy.margin) && !best.notes.length) {
    status = "auto";
  } else {
    status = "review";
    if (best.score < policy.auto) reasons.push("ביטחון מתחת לסף האישור האוטומטי");
    if (second && best.score - second.score < policy.margin) reasons.push("שני מועמדים קרובים מאוד");
    reasons.push(...best.notes);
  }
  const blocked = scored.find((s) => s.hard.length && (!best || s.score > best.score));
  if (blocked) reasons.push(`נפסל מועמד דומה יותר (${blocked.cand.code}): ${blocked.hard[0]}`);
  return { menu, best, top, status, reasons };
}

export function matchAll(menu, catalog, policy = POLICY) {
  return menu.map((item) => matchItem(item, catalog, policy));
}

export function toCsv(rows) {
  const cell = (v) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // spreadsheet formula injection guard
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ["menu_item", "menu_price", "pos_code", "pos_name", "confidence", "decision"];
  const body = rows.map((r) => [r.menu.name, r.menu.price, r.code || "", r.posName || "",
    r.confidence == null ? "" : r.confidence.toFixed(2), r.decision]);
  return "﻿" + [head, ...body].map((line) => line.map(cell).join(",")).join("\r\n");
}
