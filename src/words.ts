// words.ts — the word list, the ladder graph, daily puzzles, hints and practice pairs.
// Data comes from scripts/build_words.mjs (src/generated/words.json), baked into the bundle.
import data from "./generated/words.json";

/** a = answer (start/end), c = common, u = uncommon, x = rare but valid, s = valid but never shown. */
export type Tier = "a" | "c" | "u" | "x" | "s";

const TIER_RANK: Record<Tier, number> = { a: 0, c: 1, u: 2, x: 3, s: 9 };
const words: string[] = [];
const tiers = new Map<string, Tier>();
for (let i = 0; i < data.tiers.length; i++) {
  const w = data.words.slice(i * 4, i * 4 + 4);
  words.push(w);
  tiers.set(w, data.tiers[i] as Tier);
}
const answers = words.filter((w) => tiers.get(w) === "a");

export const WORD_COUNT = words.length;
export const isWord = (w: string): boolean => tiers.has(w);
export const tierOf = (w: string): Tier | undefined => tiers.get(w);

/** Number of positions where a and b differ. */
export function diff(a: string, b: string): number {
  let n = 0;
  for (let i = 0; i < 4; i++) if (a[i] !== b[i]) n++;
  return n;
}

const nbrCache = new Map<string, string[]>();
export function neighbours(w: string): string[] {
  let out = nbrCache.get(w);
  if (out) return out;
  out = [];
  for (let i = 0; i < 4; i++) {
    for (let c = 97; c <= 122; c++) {
      const ch = String.fromCharCode(c);
      if (ch === w[i]) continue;
      const v = w.slice(0, i) + ch + w.slice(i + 1);
      if (tiers.has(v)) out.push(v);
    }
  }
  nbrCache.set(w, out);
  return out;
}

/** BFS distances from `from`, optionally only through words that pass `ok`. */
export function distances(from: string, ok: (w: string) => boolean = () => true): Map<string, number> {
  const dist = new Map([[from, 0]]);
  const q = [from];
  for (let h = 0; h < q.length; h++) {
    const u = q[h];
    const du = dist.get(u)!;
    for (const v of neighbours(u)) {
      if (!dist.has(v) && ok(v)) {
        dist.set(v, du + 1);
        q.push(v);
      }
    }
  }
  return dist;
}

// ---------- puzzles ----------

export interface Puzzle {
  start: string;
  end: string;
  par: number;
  /** One par-length route between start and end (words in between), all common words. */
  route: string[];
  /** Daily puzzle number (1 = launch day), or 0 for practice. */
  number: number;
}

const DAY_MS = 86_400_000;
/** UTC day of puzzle #1: 2026-10-20. */
export const EPOCH_DAY = Math.floor(Date.UTC(2026, 9, 20) / DAY_MS);

export function utcDay(now = Date.now()): number {
  return Math.floor(now / DAY_MS);
}

/** Milliseconds until the next UTC midnight (the next daily puzzle). */
export function msToNextDay(now = Date.now()): number {
  return (utcDay(now) + 1) * DAY_MS - now;
}

export function dailyPuzzle(day = utcDay()): Puzzle {
  const n = day - EPOCH_DAY;
  const list = data.daily;
  const raw = list[((n % list.length) + list.length) % list.length];
  return {
    start: raw.slice(0, 4),
    end: raw.slice(4, 8),
    par: Number(raw[8]),
    route: raw.slice(9).split(",").filter(Boolean),
    number: n + 1,
  };
}

const common = (w: string) => {
  const t = tiers.get(w);
  return t === "a" || t === "c";
};

// ---------- practice ----------
// A pool of practice pairs separate from the dailies (scripts/build_words.mjs). Each player gets
// their own shuffled order (from a saved seed) and a saved position in it, so no pair repeats until
// the whole pool has been played; then a new seed starts a fresh order.

export const PRACTICE_COUNT = data.practice.length / 9;

function practiceRaw(i: number): Puzzle {
  const raw = data.practice.slice(i * 9, i * 9 + 9);
  const start = raw.slice(0, 4);
  const end = raw.slice(4, 8);
  return { start, end, par: Number(raw[8]), route: routeBetween(start, end), number: 0 };
}

/** The pair at position `pos` of the order shuffled by `seed`. */
export function practiceAt(seed: number, pos: number): Puzzle {
  return practiceRaw(shuffledIndex(seed, pos % PRACTICE_COUNT));
}

/** Position `pos` of a seeded Fisher-Yates shuffle of 0..PRACTICE_COUNT-1 (cached per seed). */
let orderSeed = -1;
let order: Uint16Array | null = null;
function shuffledIndex(seed: number, pos: number): number {
  if (!order || orderSeed !== seed) {
    order = new Uint16Array(PRACTICE_COUNT);
    for (let i = 0; i < PRACTICE_COUNT; i++) order[i] = i;
    let s = seed >>> 0 || 1;
    const r = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 2 ** 32);
    for (let i = PRACTICE_COUNT - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = order[i];
      order[i] = order[j];
      order[j] = t;
    }
    orderSeed = seed;
  }
  return order[pos];
}

function routeBetween(start: string, end: string): string[] {
  const d = distances(end, common);
  const out: string[] = [];
  let cur = start;
  while ((d.get(cur) ?? 0) > 0) {
    const k = d.get(cur)!;
    cur = neighbours(cur).filter((v) => d.get(v) === k - 1).sort(byTier)[0];
    if (cur !== end) out.push(cur);
  }
  return out;
}

function byTier(p: string, q: string): number {
  return TIER_RANK[tiers.get(p)!] - TIER_RANK[tiers.get(q)!] || p.localeCompare(q);
}

// ---------- hints ----------

const toEndCache = new Map<string, Map<string, number>>();
/** Shortest number of steps from `w` to `end` (any valid words), or undefined if there is no way. */
export function stepsLeft(w: string, end: string): number | undefined {
  let d = toEndCache.get(end);
  if (!d) {
    d = distances(end);
    toEndCache.set(end, d);
  }
  return d.get(w);
}

/**
 * The next word on a shortest path from `from` to `end`, preferring the most common word.
 * Never returns a SOFT word or a word already on the ladder. Undefined when there is no way on.
 */
export function hintFrom(from: string, end: string, used: Set<string>): string | undefined {
  const k = stepsLeft(from, end);
  if (k === undefined || k === 0) return undefined;
  return neighbours(from)
    .filter((v) => stepsLeft(v, end) === k - 1 && tiers.get(v) !== "s" && (v === end || !used.has(v)))
    .sort(byTier)[0];
}
