// build_words.mjs — builds Letter Hop's word data into src/generated/words.json.
//
// Sources (data/source, committed so the build needs no network):
//   enable1.txt              ENABLE word list (public domain)            -> "allowed" steps
//   english-words-NN.json    SCOWL size 10..50 (Kevin Atkinson, permissive licence, see SCOWL-Copyright.txt)
//                                                                         -> how common a word is
//   blocklist.mjs            hand-made HARD/SOFT lists + LDNOOBW 4-letter words
//
// Every word gets a tier:
//   a  answer: SCOWL 10/20, not a plural-looking -s word, not SOFT. Start/end words come from here.
//   c  common: SCOWL 35
//   u  uncommon: SCOWL 40/50
//   x  ENABLE only (rare but valid)
//   s  SOFT: valid step, never shown by the game
// Daily pairs: start/end tier a, par (BFS over all allowed words) 4..7, and a par-length route that
// uses only a/c words exists, so the hint and the "par route" never show an obscure word.
//
// Run: node scripts/build_words.mjs
import fs from "node:fs";
import path from "node:path";
import { HARD, SOFT, NOT_ANSWER } from "./blocklist.mjs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const src = (f) => path.join(root, "data/source", f);
const four = (w) => /^[a-z]{4}$/.test(w);

const ldnoobw = JSON.parse(fs.readFileSync(src("ldnoobw-en.json"), "utf8")).filter(four);
const hard = new Set([...HARD, ...ldnoobw]);
const soft = new Set(SOFT);
const notAnswer = new Set(NOT_ANSWER);

const enable = fs.readFileSync(src("enable1.txt"), "utf8").split(/\r?\n/).filter(four);
const level = new Map(); // word -> lowest SCOWL size it appears in
for (const l of [10, 20, 35, 40, 50]) {
  for (const w of JSON.parse(fs.readFileSync(src(`english-words-${l}.json`), "utf8"))) {
    if (four(w) && !level.has(w)) level.set(w, l);
  }
}
// allowed = ENABLE plus common modern words SCOWL has and ENABLE lacks (blog, meme, wiki...)
const allowed = [...new Set([...enable, ...level.keys()])].filter((w) => !hard.has(w)).sort();

function tierOf(w) {
  if (soft.has(w)) return "s";
  const l = level.get(w);
  if (l === undefined) return "x";
  if (l <= 20 && !notAnswer.has(w) && !(w.endsWith("s") && !w.endsWith("ss"))) return "a";
  if (l <= 35) return "c";
  return "u";
}
const tier = new Map(allowed.map((w) => [w, tierOf(w)]));

// ---------- graph ----------
const set = new Set(allowed);
const nbrs = new Map();
for (const w of allowed) {
  const out = [];
  for (let i = 0; i < 4; i++) {
    for (let c = 97; c <= 122; c++) {
      const ch = String.fromCharCode(c);
      if (ch === w[i]) continue;
      const v = w.slice(0, i) + ch + w.slice(i + 1);
      if (set.has(v)) out.push(v);
    }
  }
  nbrs.set(w, out);
}
function bfs(from, ok = () => true) {
  const dist = new Map([[from, 0]]);
  const q = [from];
  for (let h = 0; h < q.length; h++) {
    const u = q[h];
    for (const v of nbrs.get(u)) {
      if (!dist.has(v) && ok(v)) { dist.set(v, dist.get(u) + 1); q.push(v); }
    }
  }
  return dist;
}
const commonOk = (w) => tier.get(w) === "a" || tier.get(w) === "c";
function routeTo(distFromEnd, start) {
  const route = [start];
  let cur = start;
  while (distFromEnd.get(cur) > 0) {
    const d = distFromEnd.get(cur);
    const next = nbrs.get(cur)
      .filter((v) => distFromEnd.get(v) === d - 1)
      .sort((p, q) => (tier.get(p) === "a" ? 0 : 1) - (tier.get(q) === "a" ? 0 : 1) || p.localeCompare(q))[0];
    route.push(next);
    cur = next;
  }
  return route;
}

// ---------- daily pairs ----------
// Seeded shuffle so the list is stable across builds.
let seed = 0x1e77e2;
const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
const answers = allowed.filter((w) => tier.get(w) === "a");
const order = [...answers];
for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }

const TARGET = 400;
const parCount = { 4: 0, 5: 0, 6: 0, 7: 0 };
const parCap = { 4: 130, 5: 150, 6: 85, 7: 35 }; // mostly 4-5, some long ones
const used = new Map(); // word -> times used as start/end
const lastDay = new Map();
const pairs = [];
for (let round = 0; round < 6 && pairs.length < TARGET; round++) {
  for (const s of order) {
    if (pairs.length >= TARGET) break;
    if ((used.get(s) ?? 0) >= 2) continue;
    const full = bfs(s);
    const common = bfs(s, commonOk);
    const cands = answers.filter((e) => {
      const d = full.get(e);
      if (d === undefined || d < 4 || d > 7 || common.get(e) !== d) return false;
      if (parCount[d] >= parCap[d] || (used.get(e) ?? 0) >= 2) return false;
      for (let i = 0; i < 4; i++) if (s[i] === e[i]) return false; // every letter has to change
      const day = pairs.length;
      return day - (lastDay.get(e) ?? -99) > 45 && day - (lastDay.get(s) ?? -99) > 45;
    });
    if (!cands.length) continue;
    const e = cands[Math.floor(rand() * cands.length)];
    const par = full.get(e);
    const route = routeTo(bfs(e, commonOk), s);
    if (route.length - 1 !== par) throw new Error("route mismatch " + s + e);
    pairs.push({ s, e, par, route: route.slice(1, -1).join(",") });
    parCount[par]++;
    for (const w of [s, e]) { used.set(w, (used.get(w) ?? 0) + 1); lastDay.set(w, pairs.length - 1); }
  }
}

// ---------- practice pairs ----------
// A separate pool, never overlapping the daily list (so practice can't spoil a future daily).
// Par 3..6; the game deals them in a per-player shuffled order, so nothing repeats until the pool
// is used up. Each word appears at most PRACTICE_WORD_CAP times so the pool stays varied.
const PRACTICE_TARGET = 2000;
const PRACTICE_WORD_CAP = 9;
const dailyKeys = new Set(pairs.flatMap((p) => [p.s + p.e, p.e + p.s]));
const pcands = [];
for (const s of answers) {
  const full = bfs(s);
  const common = bfs(s, commonOk);
  for (const e of answers) {
    if (e <= s) continue; // one direction per pair; the game may flip it
    const d = full.get(e);
    if (d === undefined || d < 3 || d > 6 || common.get(e) !== d) continue;
    if (d >= 4 && [0, 1, 2, 3].some((i) => s[i] === e[i])) continue;
    if (dailyKeys.has(s + e)) continue;
    pcands.push([s, e, d]);
  }
}
for (let i = pcands.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pcands[i], pcands[j]] = [pcands[j], pcands[i]]; }
const pUse = new Map();
const practice = [];
const pPar = { 3: 0, 4: 0, 5: 0, 6: 0 };
const pCap = { 3: 450, 4: 700, 5: 600, 6: 250 };
for (const [s0, e0, d] of pcands) {
  if (practice.length >= PRACTICE_TARGET) break;
  if (pPar[d] >= pCap[d]) continue;
  if ((pUse.get(s0) ?? 0) >= PRACTICE_WORD_CAP || (pUse.get(e0) ?? 0) >= PRACTICE_WORD_CAP) continue;
  const [s, e] = rand() < 0.5 ? [s0, e0] : [e0, s0];
  practice.push(`${s}${e}${d}`);
  pPar[d]++;
  for (const w of [s, e]) pUse.set(w, (pUse.get(w) ?? 0) + 1);
}

// ---------- write ----------
const out = {
  words: allowed.join(""),
  tiers: allowed.map((w) => tier.get(w)).join(""),
  daily: pairs.map((p) => `${p.s}${p.e}${p.par}${p.route}`),
  practice: practice.join(""),
};
fs.mkdirSync(path.join(root, "src/generated"), { recursive: true });
fs.writeFileSync(path.join(root, "src/generated/words.json"), JSON.stringify(out));

const counts = {};
for (const t of tier.values()) counts[t] = (counts[t] ?? 0) + 1;
console.log(`allowed ${allowed.length} | tiers ${JSON.stringify(counts)} | daily ${pairs.length} | par ${JSON.stringify(parCount)}`);
console.log(`practice ${practice.length} (from ${pcands.length} candidates) | par ${JSON.stringify(pPar)}`);
console.log("first 8 days:", pairs.slice(0, 8).map((p) => `${p.s}->${p.e} (${p.par}: ${p.route})`).join("  "));
