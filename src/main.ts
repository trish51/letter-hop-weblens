// main.ts — Letter Hop game flow: home -> play (daily or practice) -> solved.
import { debugOn, BUILD, dev, DEV_TOOLS } from "./config";
import "@fontsource/fredoka/latin-600.css";
import "@fontsource/fredoka/latin-700.css";
import "@fontsource/nunito/latin-600.css";
import "@fontsource/nunito/latin-700.css";
import "@fontsource/nunito/latin-800.css";
import "@fontsource/nunito/latin-900.css";
import "./style.css";
import { Backdrop, Variant } from "./bg";
import { Host, cheer } from "./host";
import { dailyPuzzle, practiceAt, PRACTICE_COUNT, utcDay, msToNextDay, EPOCH_DAY, stepsLeft, WORD_COUNT, isWord, hintFrom } from "./words";
import { Demo } from "./demo";
import { Ladder, newLadder, current, tryStep, undo, hintTarget, MAX_HINTS, score, StepResult } from "./game";
import * as snap from "./snap";
import { unlockAudio, suspendAudio, resumeAudio, setMuted, isMuted, sfx } from "./audio";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
if (dev.inset) document.documentElement.style.setProperty("--dev-inset", dev.inset + "px");
if (dev.carousel) $("carouselOverlay").classList.remove("hidden");

// ---------- save ----------

interface HistoryEntry { d: number; steps: number; par: number; hints: number; pts: number; ms: number }
interface DailyState { d: number; steps: string[]; hints: number; ms: number; solved: boolean; pts?: number }
interface Save {
  v: 1;
  total: number; // Ladder Points: sum of daily scores (what the leaderboard gets)
  streak: number;
  bestStreak: number;
  lastSolved: number; // UTC day of the last daily solve, -1 = never
  history: HistoryEntry[]; // newest last, capped
  daily?: DailyState; // today's puzzle, in progress or solved
  practiceSolved: number;
  /** Practice deal: position in this player's shuffled order of the practice pool. */
  practice: { seed: number; pos: number };
  settings: { muted: boolean; seenHelp: boolean; coached: boolean };
}
const HISTORY_CAP = 120;
const fresh = (): Save => ({
  v: 1, total: 0, streak: 0, bestStreak: 0, lastSolved: -1, history: [], practiceSolved: 0,
  practice: { seed: newSeed(), pos: 0 },
  settings: { muted: false, seenHelp: false, coached: false },
});
function newSeed(): number {
  return (Math.floor(Math.random() * 2 ** 31) ^ Date.now()) >>> 0 || 1;
}
let save: Save = fresh();
let saveReady = false;
let saveLoad: Promise<void> | null = null;

function persist(): void {
  if (!saveReady) return; // never write before the first read has answered
  void snap.writeSave(save).then(() => debugStatus());
}

// DEBUG builds can step between dailies (◀ ▶ on the home screen, or ?day=N). Release: always today.
let devDay: number | null = dev.day !== undefined ? dev.day : null; // dev.day only exists in test builds
const today = (): number => (devDay !== null ? EPOCH_DAY + devDay - 1 : utcDay());
/** The streak as it stands today: it only survives if yesterday (or today) was solved. */
const liveStreak = (): number => (save.lastSolved >= today() - 1 ? save.streak : 0);

// ---------- screens ----------

type ScreenId = "home" | "play" | "done" | "help" | "pause";
const SCREENS: ScreenId[] = ["home", "play", "done", "help", "pause"];
function setScreens(on: ScreenId[]): void {
  for (const id of SCREENS) {
    const el = $(id);
    const want = on.includes(id);
    if (want && el.classList.contains("hidden")) {
      el.classList.remove("hidden");
      el.classList.add("out");
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("out")));
    } else if (!want) {
      el.classList.add("hidden");
    }
  }
}
const isOn = (id: ScreenId) => !$(id).classList.contains("hidden");

/** Button feel: press-in, flash to magenta, then run the action. */
function tap(id: string, fn: () => void): void {
  const el = $(id);
  el.addEventListener("pointerdown", () => el.classList.add("pressed"));
  const up = () => el.classList.remove("pressed");
  el.addEventListener("pointerup", up);
  el.addEventListener("pointerleave", up);
  el.addEventListener("pointercancel", up);
  el.addEventListener("click", () => {
    if ((el as HTMLButtonElement).disabled) return;
    unlockAudio();
    sfx.button();
    el.classList.add("flash");
    setTimeout(() => {
      el.classList.remove("flash");
      fn();
    }, 120);
  });
}

const fmtClock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const fmtCountdown = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
};
const pts = (n: number) => n.toLocaleString("en-US");

// ---------- host ----------

const host = new Host($("host"), $("hostFace"), $("bubble"));
function placeHost(where: "home" | "play"): void {
  host.mount($(where === "home" ? "homeHost" : "playHost"));
  host.calm();
}

// ---------- home ----------

function renderHome(): void {
  const d = save.daily?.d === today() ? save.daily : undefined;
  const play = $<HTMLButtonElement>("playBtn");
  const sub = $("playSub");
  if (saveReady && d?.solved) sub.textContent = "Completed ✓";
  else if (saveReady && d && d.steps.length) sub.textContent = "In progress";
  sub.classList.toggle("hidden", !(saveReady && d && (d.solved || d.steps.length)));
  play.classList.toggle("done", !!d?.solved);
  play.classList.toggle("pulse", !d?.solved);
  $("footPoints").textContent = pts(save.total);
  $("footStreak").textContent = String(liveStreak());
  if (debugOn) {
    const n = today() - EPOCH_DAY + 1;
    const date = new Date(today() * 86_400_000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
    $("dayLabel").textContent = `#${n} · ${date}${devDay === null ? " (today)" : ""}`;
  }
}

let homeGreeted = false;
function goHome(): void {
  ladder = null;
  document.body.classList.remove("practice");
  backdrop.setVariant("day");
  setCalm(false);
  placeFace("home");
  placeHost("home");
  renderHome();
  setScreens(["home"]);
  if (!homeGreeted) {
    homeGreeted = true;
    setTimeout(() => host.say("I'm Hopper. Let's hop!", 2600), 400);
  }
}

// ---------- play ----------

let ladder: Ladder | null = null;
let mode: "daily" | "practice" = "daily";
let sel = -1; // selected column on the active row
let draft = ""; // the active row's letters
let busy = false; // during the solve celebration
/** The current hint: which word it points to, and how much it has shown (1 = the tile, 2 = the letter too). */
let hint: { from: string; word: string; col: number; level: 1 | 2 } | null = null;
let paused = false;

async function ensureSave(): Promise<void> {
  if (saveLoad) await saveLoad;
}

async function startDaily(): Promise<void> {
  const btn = $<HTMLButtonElement>("playBtn");
  if (!saveReady) {
    btn.disabled = true;
    await ensureSave();
    btn.disabled = false;
  }
  const p = dailyPuzzle(today());
  const d = save.daily?.d === today() ? save.daily : undefined;
  if (d?.solved) {
    const l = newLadder(p);
    l.steps = d.steps.slice();
    l.hints = d.hints;
    l.elapsedMs = d.ms;
    l.solved = true;
    // Already solved: show the finished ladder, then slide the results up.
    begin(l, "daily");
    setTimeout(() => ladder === l && isOn("play") && showDone(false), 600);
    return;
  }
  const l = newLadder(p);
  if (d) {
    l.steps = d.steps.slice();
    l.hints = d.hints;
    l.elapsedMs = d.ms;
  }
  begin(l, "daily");
  if (!save.settings.seenHelp) {
    save.settings.seenHelp = true;
    persist();
    openHelp();
  }
}

function startPractice(): void {
  // Deal the next pair in this player's order; a fresh shuffle once the whole pool has been played.
  if (save.practice.pos >= PRACTICE_COUNT) save.practice = { seed: newSeed(), pos: 0 };
  const p = practiceAt(save.practice.seed, save.practice.pos);
  save.practice.pos++;
  persist();
  begin(newLadder(p), "practice");
}

function begin(l: Ladder, m: "daily" | "practice"): void {
  ladder = l;
  mode = m;
  sel = -1;
  hint = null;
  lastScore = -1;
  document.body.classList.toggle("practice", m === "practice");
  backdrop.setVariant(m === "practice" ? PRACTICE_LOOK : "day");
  draft = current(l);
  busy = false;
  paused = false;
  $("playMode").textContent = m === "daily" ? "Today's puzzle" + (debugOn ? ` #${l.puzzle.number}` : "") : "Practice";
  $("playClock").textContent = fmtClock(l.elapsedMs);
  $("parCount").textContent = String(l.puzzle.par);
  placeHost("play");
  setScreens(["play"]);
  setCalm(true);
  renderLadder();
  renderKeys();
  if (l.solved) return;
  if (!save.settings.coached) coach(true);
  else setTimeout(() => host.say(`${l.puzzle.start.toUpperCase()} → ${l.puzzle.end.toUpperCase()}`, 1800), 250);
}

/** While playing, the pond goes soft and still so the ladder stands out. */
function setCalm(on: boolean): void {
  document.body.classList.toggle("calm", on);
  backdrop.setRunning(!on && !document.hidden);
}

/** First-time coaching: wiggle the word's letters until the player taps one, then point at the keys. */
let coaching = false;
function coach(on: boolean): void {
  coaching = on;
  ladderEl.classList.toggle("coach", on && sel < 0);
  $("keyboard").classList.toggle("coach", on && sel >= 0);
  if (!on) return;
  if (sel < 0) host.say("Tap a letter to change it", 0, "gold");
  else host.say("Now pick its new letter", 0, "gold");
}

function saveDailyProgress(): void {
  if (!ladder || mode !== "daily") return;
  const prev = save.daily?.d === today() ? save.daily : undefined;
  if (prev?.solved) return;
  save.daily = { d: today(), steps: ladder.steps.slice(), hints: ladder.hints, ms: Math.round(ladder.elapsedMs), solved: false };
  persist();
}

const ladderEl = $("ladder");
const wrapEl = $("ladderWrap");

function sizeTiles(): void {
  // 4 tiles across, with room for the START/END labels on the left
  const w = Math.min(window.innerWidth, 480);
  const t = Math.max(44, Math.min(68, Math.floor((w - 24 - 40) / 4.4)));
  document.documentElement.style.setProperty("--t", t + "px");
}

function rowHtml(word: string, cls: string, label: string, changedAt: number, end: string, i0: number): string {
  const tiles = [...word]
    .map((c, i) => {
      const k = ["tile"];
      if (i === changedAt) k.push("changed");
      if (end && c === end[i] && c !== " ") k.push("match");
      return `<div class="${k.join(" ")}" data-col="${i}" style="--i:${i0 + i}">${c === " " ? "" : c}</div>`;
    })
    .join("");
  return `<div class="row ${cls}">${label ? `<span class="lbl">${label}</span>` : ""}${tiles}</div>`;
}

function changedIndex(a: string, b: string): number {
  for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return i;
  return -1;
}

let lastRows = 0;
function renderLadder(): void {
  if (!ladder) return;
  const { puzzle: p, steps } = ladder;
  const end = p.end;
  let html = rowHtml(p.start, "start", "START", -1, end, 0);
  let prev = p.start;
  steps.forEach((w, i) => {
    const isEnd = ladder!.solved && i === steps.length - 1;
    const fresh = i === steps.length - 1 && steps.length > lastRows ? " step" : "";
    html += `<div class="connector"></div>` + rowHtml(w, (isEnd ? "end" : "") + fresh, isEnd ? "GOAL" : String(i + 1), changedIndex(prev, w), end, (i + 1) * 4);
    prev = w;
  });
  if (!ladder.solved) {
    html += `<div class="connector"></div>` + rowHtml(draft, "active", "", changedIndex(current(ladder), draft), end, 0);
    html += `<div class="connector"></div>` + rowHtml(end, "end", "GOAL", -1, "", 0);
  }
  lastRows = steps.length;
  ladderEl.innerHTML = html;
  ladderEl.classList.toggle("solved", ladder.solved);
  if (sel >= 0) ladderEl.querySelector(`.row.active .tile[data-col="${sel}"]`)?.classList.add("sel");
  // keep the active row in view
  const active = ladderEl.querySelector(".row.active") as HTMLElement | null;
  if (active) {
    const top = active.offsetTop - wrapEl.clientHeight / 2 + active.offsetHeight / 2;
    wrapEl.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }
  // HUD
  const n = steps.length;
  const sc = $("stepCount");
  sc.textContent = String(n);
  sc.classList.toggle("over", n > p.par);
  // hint: glow on the tile to change; on a second hint, on its new letter's key too
  if (hint && hint.from !== current(ladder)) hint = null;
  ladderEl.querySelector(`.row.active .tile[data-col="${hint?.col}"]`)?.classList.add("hinted");
  document.querySelectorAll("#keyboard .key.hinted").forEach((k) => k.classList.remove("hinted"));
  if (hint?.level === 2) document.querySelector(`#keyboard .key[data-k="${hint.word[hint.col]}"]`)?.classList.add("hinted");
  const left = MAX_HINTS - ladder.hints;
  $("hintCount").textContent = String(left);
  $<HTMLButtonElement>("undoBtn").disabled = n === 0 || ladder.solved;
  $<HTMLButtonElement>("hintBtn").disabled = ladder.solved || left <= 0;
  updateScore();
  $("undoBtn").classList.toggle("hidden", ladder.solved);
  $("hintBtn").classList.toggle("hidden", ladder.solved);
  $("resultsBtn").classList.toggle("hidden", !ladder.solved);
  $("keyboard").classList.toggle("hidden", ladder.solved);
  $("keyboard").classList.toggle("idle", sel < 0);
}

function selectCol(i: number): void {
  if (!ladder || ladder.solved || busy) return;
  unlockAudio();
  sel = sel === i ? -1 : i;
  draft = current(ladder); // a fresh selection starts from the last word
  sfx.select();
  renderLadder();
  if (coaching) coach(true);
}

ladderEl.addEventListener("pointerdown", (e) => {
  const t = (e.target as HTMLElement).closest(".row.active .tile") as HTMLElement | null;
  if (t) {
    e.preventDefault();
    selectCol(Number(t.dataset.col));
  }
});

function typeLetter(ch: string): void {
  if (!ladder || ladder.solved || busy || paused) return;
  if (sel < 0) {
    // nudge: show which tiles to tap
    const row = ladderEl.querySelector(".row.active");
    row?.classList.remove("prompt");
    void (row as HTMLElement | null)?.offsetWidth;
    row?.classList.add("prompt");
    host.say("Tap a letter first", 1600);
    sfx.key();
    return;
  }
  const cur = current(ladder);
  if (cur[sel] === ch) {
    host.say(`It's already ${ch.toUpperCase()}`, 1300);
    sfx.key();
    return;
  }
  draft = cur.slice(0, sel) + ch + cur.slice(sel + 1);
  submit(draft);
}

function submit(word: string): void {
  if (!ladder) return;
  const r = tryStep(ladder, word);
  handleResult(r, word, false);
}

function handleResult(r: StepResult, word: string, viaHint: boolean): void {
  if (!ladder) return;
  const W = word.toUpperCase();
  if (r === "ok" || r === "solved") {
    sel = -1;
    draft = current(ladder);
    if (coaching) {
      coach(false);
      save.settings.coached = true;
      persist();
    }
    if (r === "solved") {
      renderLadder();
      onSolved();
      return;
    }
    const left = stepsLeft(word, ladder.puzzle.end);
    buzz(12);
    const overNow = ladder.steps.length === ladder.puzzle.par + 1;
    sfx.hop(left !== undefined ? 1 - Math.min(1, left / Math.max(1, ladder.puzzle.par)) : 0);
    host.mood("bounce");
    if (overNow) host.say("Over par! −10 a hop", 1800, "gold");
    else host.say(viaHint ? `Try ${W}!` : cheer(left), 1500, viaHint ? "gold" : "good");
    renderLadder();
    saveDailyProgress();
    return;
  }
  // invalid
  sfx.bad();
  host.mood("shake");
  const msg = r === "notword" ? `${W} isn't a word` : r === "repeat" ? `Already used ${W}` : "Change one letter";
  host.say(msg, 1800, "bad");
  renderLadder(); // shows the bad draft
  const row = ladderEl.querySelector(".row.active");
  row?.classList.add("bad");
  buzz(60);
  setTimeout(() => {
    if (!ladder || ladder.solved) return;
    draft = current(ladder);
    renderLadder();
  }, 520);
}

function doUndo(): void {
  if (!ladder || busy) return;
  const w = undo(ladder);
  if (!w) return;
  sel = -1;
  draft = current(ladder);
  sfx.undo();
  host.say(`Back to ${draft.toUpperCase()}`, 1200);
  if (coaching) coach(true);
  renderLadder();
  saveDailyProgress();
}

function doHint(): void {
  if (!ladder || busy || ladder.solved) return;
  const cur = current(ladder);
  if (hint && hint.from === cur && hint.level === 2) {
    host.say(`Tap the glowing ${hint.word[hint.col].toUpperCase()}`, 1600, "gold");
    return; // nothing more to show: no charge
  }
  if (ladder.hints >= MAX_HINTS) return;
  if (hint && hint.from === cur) {
    hint.level = 2; // second hint on the same word: show the new letter too
    host.say("Use the glowing key!", 1800, "gold");
  } else {
    const t = hintTarget(ladder);
    if (!t) {
      sfx.bad();
      host.mood("shake");
      host.say("No way on from here. Try Undo", 2200, "bad");
      return; // no charge
    }
    hint = { from: cur, word: t.word, col: t.col, level: 1 };
    sel = t.col; // the hinted tile is selected, ready for a key
    draft = cur;
    host.say("Change this letter!", 1800, "gold");
  }
  ladder.hints++;
  sfx.hint();
  if (coaching) coach(true);
  renderLadder();
  saveDailyProgress();
}

// ---------- live score ----------

let lastScore = -1;
/** What the player would score if they finished right now (it drains as the speed bonus runs down). */
function updateScore(): void {
  if (!ladder) return;
  const v = score(ladder).total;
  $("liveScore").textContent = String(v);
  if (lastScore >= 0 && v <= lastScore - 5) {
    const f = $("scoreFloat");
    f.textContent = `−${lastScore - v}`;
    f.classList.remove("go");
    void f.offsetWidth;
    f.classList.add("go");
  }
  lastScore = v;
}

/** Haptics where the phone supports it (Android; iPhones ignore it). */
function buzz(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* not supported */
  }
}

// ---------- the player's face (Bitmoji) ----------

let bitmoji: HTMLImageElement | null = null;
/** A simple round "you" face for players without a Bitmoji (and outside Snapchat). */
const YOU_FACE = `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="#ffe1b8"/><circle cx="14" cy="17" r="2.6" fill="#23414a"/><circle cx="26" cy="17" r="2.6" fill="#23414a"/><path d="M13 25 Q20 31 27 25" stroke="#23414a" stroke-width="2.6" fill="none" stroke-linecap="round"/><ellipse cx="10" cy="23" rx="3" ry="2" fill="#ff9cb8" opacity=".6"/><ellipse cx="30" cy="23" rx="3" ry="2" fill="#ff9cb8" opacity=".6"/></svg>`;

/** Test builds only: a generic cartoon avatar standing in for a Bitmoji. */
function standIn(): HTMLImageElement {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#cfeefa"/><path d="M14 100 Q16 74 50 72 Q84 74 86 100Z" fill="#7a5cff"/><path d="M40 70 L50 82 L60 70Z" fill="#fff"/><rect x="43" y="58" width="14" height="14" rx="5" fill="#f2b98f"/><ellipse cx="50" cy="42" rx="22" ry="25" fill="#f7c9a1"/><path d="M27 40 Q26 14 50 14 Q76 14 73 42 Q70 26 52 26 Q36 26 27 40Z" fill="#5a3a26"/><circle cx="41" cy="44" r="3.2" fill="#2a1a10"/><circle cx="59" cy="44" r="3.2" fill="#2a1a10"/><path d="M40 54 Q50 63 60 54" stroke="#b5523b" stroke-width="3.2" fill="none" stroke-linecap="round"/><ellipse cx="35" cy="52" rx="4" ry="2.5" fill="#ff9c8c" opacity=".6"/><ellipse cx="65" cy="52" rx="4" ry="2.5" fill="#ff9c8c" opacity=".6"/></svg>`;
  const img = new Image();
  img.alt = "Your Bitmoji (stand-in)";
  img.src = "data:image/svg+xml," + encodeURIComponent(svg);
  return img;
}

/** The one Bitmoji <img> moves between the stats row and the results card (never both on screen). */
function placeFace(where: "home" | "done"): void {
  const home = $("meFace");
  const done = $("doneFace");
  if (where === "done") {
    done.classList.toggle("hidden", !bitmoji);
    if (bitmoji) {
      done.replaceChildren(bitmoji);
      done.style.animation = "none"; // replay the pop-in each time
      void done.offsetWidth;
      done.style.animation = "";
    }
    return;
  }
  if (bitmoji) home.replaceChildren(bitmoji);
  else if (!home.firstChild) home.innerHTML = YOU_FACE;
}

// ---------- solve ----------

function confetti(): void {
  const box = document.createElement("div");
  box.className = "confetti";
  const colors = ["#ff7a59", "#ffcf3f", "#4cbb5e", "#2a8fd0", "#ff8fb8", "#ffffff"];
  for (let i = 0; i < 60; i++) {
    const c = document.createElement("i");
    c.style.left = Math.random() * 100 + "%";
    c.style.background = colors[i % colors.length];
    if (i % 3 === 0) c.className = "round";
    c.style.setProperty("--dx", (Math.random() * 120 - 60).toFixed(0) + "px");
    c.style.setProperty("--r", (Math.random() * 720 - 360).toFixed(0) + "deg");
    c.style.animationDuration = (1.4 + Math.random() * 1.4).toFixed(2) + "s";
    c.style.animationDelay = (Math.random() * 0.4).toFixed(2) + "s";
    box.appendChild(c);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 3400);
}

let lastSubmit: snap.SubmitResult | null = null;

function onSolved(): void {
  if (!ladder) return;
  busy = true;
  setCalm(false);
  buzz([30, 60, 40]);
  sfx.solve();
  host.mood("party");
  backdrop.glow = 1;
  confetti();
  const s = score(ladder);
  const atPar = ladder.steps.length <= ladder.puzzle.par;
  host.say(atPar ? "Par! Amazing!" : "You made it!", 2600, "gold");

  if (mode === "daily") {
    const d = today();
    if (!(save.daily?.d === d && save.daily.solved)) {
      save.total += s.total;
      save.streak = save.lastSolved === d - 1 ? save.streak + 1 : save.lastSolved === d ? save.streak : 1;
      save.bestStreak = Math.max(save.bestStreak, save.streak);
      save.lastSolved = d;
      save.history.push({ d, steps: ladder.steps.length, par: ladder.puzzle.par, hints: ladder.hints, pts: s.total, ms: Math.round(ladder.elapsedMs) });
      if (save.history.length > HISTORY_CAP) save.history.splice(0, save.history.length - HISTORY_CAP);
      save.daily = { d, steps: ladder.steps.slice(), hints: ladder.hints, ms: Math.round(ladder.elapsedMs), solved: true, pts: s.total };
      persist();
      // Leaderboard: the running total, submitted after every daily solve. Fails soft.
      lastSubmit = null;
      void snap.submitTotal(save.total).then((r) => {
        lastSubmit = r;
        boardStatus(r, "doneStatus");
      });
    }
  } else {
    save.practiceSolved++;
    persist();
  }
  setTimeout(() => showDone(true), 1300);
}

const pathHtml = (words: string[]) => words.map((w) => `<b>${w.toUpperCase()}</b>`).join("<i>›</i>");

function showDone(animate: boolean): void {
  if (!ladder) return;
  const l = ladder;
  const s = score(l);
  const n = l.steps.length;
  const p = l.puzzle;
  const daily = mode === "daily";
  $("doneTitle").textContent = n <= p.par ? "Par!" : n === p.par + 1 ? "So close!" : "Solved!";
  $("chipHops").innerHTML = `<b>${n}</b> hops · par ${p.par}`;
  $("chipTime").innerHTML = `⏱ <b>${fmtClock(l.elapsedMs)}</b>`;
  const streak = liveStreak();
  $("chipStreak").innerHTML = `🔥 <b>${streak}</b>`;
  $("chipStreak").classList.toggle("hidden", !daily);
  countUp($("donePoints"), animate ? 0 : s.total, s.total, daily ? "+" : "");
  const why: string[] = [];
  if (s.overPar) why.push(`−${s.overPar} over par`);
  if (s.hints) why.push(`−${s.hints} hint${l.hints > 1 ? "s" : ""}`);
  if (why.length || s.timeBonus) why.push(`+${s.timeBonus} speed`);
  $("doneWhy").textContent = why.join(" · ");
  $("doneWhy").classList.toggle("hidden", !why.length);
  $("doneTotal").textContent = daily ? `${pts(save.total)} Ladder Points` : "Practice doesn't count";
  $("donePath").innerHTML = pathHtml([p.start, ...l.steps]);
  const over = n > p.par;
  $("shortBtn").classList.toggle("hidden", !over);
  $("shortBtn").textContent = "See shortest path ▾";
  $("shortPath").classList.add("hidden");
  $("shortPath").innerHTML = pathHtml([p.start, ...p.route, p.end]);
  $("doneNext").classList.toggle("hidden", !daily);
  $("nextClock").textContent = fmtCountdown(msToNextDay());
  $("donePrimary").textContent = daily ? "Leaderboard" : "Next word";
  if (daily && lastSubmit) boardStatus(lastSubmit, "doneStatus");
  else $("doneStatus").classList.add("hidden");
  busy = false;
  placeFace("done");
  setScreens(["play", "done"]);
}

function countUp(el: HTMLElement, from: number, to: number, prefix = ""): void {
  const t0 = performance.now();
  const dur = Math.min(1200, 300 + (to - from) * 6);
  let lastTick = 0;
  const step = (t: number) => {
    const f = Math.min(1, (t - t0) / dur);
    const v = Math.round(from + (to - from) * (1 - (1 - f) ** 3));
    el.textContent = prefix + pts(v);
    if (t - lastTick > 60 && f < 1) {
      sfx.tick();
      lastTick = t;
    }
    if (f < 1) requestAnimationFrame(step);
  };
  if (to === from) el.textContent = prefix + pts(to);
  else requestAnimationFrame(step);
}

// ---------- leaderboard ----------

function boardStatus(r: snap.SubmitResult, id: string): void {
  const el = $(id);
  if (r.ok) {
    el.textContent = r.best !== undefined ? `Leaderboard best: ${pts(r.best)} pts` : "Sent to leaderboard";
    el.className = "status-line good";
  } else if (debugOn) {
    el.textContent = `Leaderboard: ${r.error}${r.detail ? " · " + r.detail : ""}`;
    el.className = "status-line bad";
  } else {
    el.className = "status-line hidden"; // release builds hide error codes
  }
}

let boardOpening = false;
async function openLeaderboard(statusId: string, btnId: string): Promise<void> {
  if (boardOpening) return; // one request at a time: the panel can take a few seconds
  await ensureSave();
  if (!snap.has("leaderboards")) {
    host.say("Leaderboard opens in Snapchat", 2000);
    if (debugOn) boardStatus({ ok: false, error: "UNSUPPORTED" }, statusId);
    return;
  }
  if (save.total <= 0) {
    // Snapchat shows no panel until you have a score, so say how to get one
    host.say("Solve a daily to get on the board!", 2600, "gold");
    return;
  }
  const btn = $(btnId);
  const label = btn.textContent ?? "";
  boardOpening = true;
  btn.classList.add("busy");
  btn.textContent = "Opening…";
  if (debugOn) {
    const el = $(statusId);
    el.textContent = `Sending ${pts(save.total)}…`;
    el.className = "status-line";
  }
  try {
    const r = await Promise.race([
      snap.showLeaderboard(save.total),
      new Promise<snap.SubmitResult>((res) => setTimeout(() => res({ ok: false, error: "TIMEOUT" }), 12000)),
    ]);
    boardStatus(r, statusId);
  } finally {
    boardOpening = false;
    btn.classList.remove("busy");
    btn.textContent = label;
  }
}

// ---------- keyboard ----------

const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
function buildKeyboard(): void {
  const kb = $("keyboard");
  kb.innerHTML = ROWS.map((r) => `<div class="krow">${[...r].map((c) => `<button class="key" data-k="${c}">${c.toUpperCase()}</button>`).join("")}</div>`).join("");
  // pointerdown, not click: keys must feel instant
  kb.addEventListener("pointerdown", (e) => {
    const k = (e.target as HTMLElement).closest(".key") as HTMLElement | null;
    if (!k) return;
    e.preventDefault();
    unlockAudio();
    k.classList.add("down");
    setTimeout(() => k.classList.remove("down"), 110);
    typeLetter(k.dataset.k!);
  });
}
function renderKeys(): void {
  const end = ladder?.puzzle.end ?? "";
  document.querySelectorAll<HTMLElement>("#keyboard .key").forEach((k) => k.classList.toggle("inend", end.includes(k.dataset.k!)));
}

// desktop keyboard: 1-4 / arrows pick a tile, letters swap it, backspace = undo
window.addEventListener("keydown", (e) => {
  if (!isOn("play") || isOn("done") || isOn("help") || isOn("pause")) return;
  if (/^[a-z]$/i.test(e.key)) typeLetter(e.key.toLowerCase());
  else if (/^[1-4]$/.test(e.key)) selectCol(Number(e.key) - 1);
  else if (e.key === "ArrowLeft") selectCol(sel <= 0 ? 3 : sel - 1);
  else if (e.key === "ArrowRight") selectCol(sel < 0 || sel >= 3 ? 0 : sel + 1);
  else if (e.key === "Backspace") doUndo();
  else return;
  e.preventDefault();
});

// ---------- clock + pause ----------

const backdrop = new Backdrop($<HTMLCanvasElement>("bg"));
/** How the pond looks in practice, so it never feels like the daily ("dusk" | "mono" | "night"). */
const PRACTICE_LOOK: Variant = (DEV_TOOLS && (new URLSearchParams(location.search).get("look") as Variant)) || "dusk";

let lastT = performance.now();
let lastSec = -1;
function frame(t: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(250, t - lastT);
  lastT = t;
  if (document.hidden) return;
  const playing = ladder && !ladder.solved && !paused && isOn("play") && !isOn("help") && !isOn("done");
  if (playing) ladder!.elapsedMs += dt;
  const sec = Math.floor(Date.now() / 1000);
  if (sec !== lastSec) {
    lastSec = sec;
    if (ladder && isOn("play")) {
      $("playClock").textContent = fmtClock(ladder.elapsedMs);
      if (!ladder.solved) updateScore();
    }
    const left = fmtCountdown(msToNextDay());
    const a = document.getElementById("nextClock");
    if (a) a.textContent = left;
    // a new UTC day while the Lens is open
    if (devDay === null && saveReady && save.daily && save.daily.d < today() && isOn("home") && !isOn("help")) renderHome();
    if (playing && sec % 10 === 0) saveDailyProgress(); // keep the clock in the save
  }
}

function pause(): void {
  if (!ladder || ladder.solved || !isOn("play") || isOn("done") || isOn("help")) return;
  paused = true;
  setScreens(["play", "pause"]);
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    pause();
    saveDailyProgress();
    persist(); // a Lens is closed by a swipe with no teardown: save now
    suspendAudio();
    backdrop.setRunning(false);
  } else {
    resumeAudio();
    backdrop.setRunning(!document.body.classList.contains("calm"));
    lastT = performance.now();
    if (isOn("home")) renderHome();
  }
});
window.addEventListener("pagehide", () => persist());
window.addEventListener("resize", () => sizeTiles());
window.addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- wiring ----------

tap("playBtn", () => void startDaily());
tap("practiceBtn", startPractice);
tap("homeBoardBtn", () => void openLeaderboard("homeStatus", "homeBoardBtn"));
tap("helpBtn", () => openHelp());
tap("helpClose", () => {
  demo.stop();
  setScreens(isOn("play") ? ["play"] : ["home"]);
});
tap("muteBtn", () => {
  setMuted(!isMuted());
  save.settings.muted = isMuted();
  $("muteBtn").classList.toggle("off", isMuted());
  persist();
});
tap("backBtn", () => {
  saveDailyProgress();
  goHome();
});
tap("undoBtn", doUndo);
tap("hintBtn", doHint);
tap("resumeBtn", () => {
  paused = false;
  setScreens(["play"]);
});
tap("donePrimary", () => {
  if (mode === "daily") void openLeaderboard("doneStatus", "donePrimary");
  else startPractice();
});
tap("doneHome", goHome);
tap("doneClose", () => {
  setScreens(["play"]);
  setCalm(true);
});
tap("resultsBtn", () => showDone(false));
tap("shortBtn", () => {
  const hidden = $("shortPath").classList.toggle("hidden");
  $("shortBtn").textContent = hidden ? "See shortest path ▾" : "Hide shortest path ▴";
});
if (debugOn) {
  $("devDay").classList.remove("hidden");
  const step = (k: number) => {
    devDay = Math.max(1, today() - EPOCH_DAY + 1 + k);
    renderHome();
  };
  tap("dayPrev", () => step(-1));
  tap("dayNext", () => step(1));
}

// Logo: HOP hops every ~14 s while the home screen is showing, and on tap. One hop at a time.
const logo = document.querySelector(".logo") as HTMLElement;
let logoTimer = 0;
let logoSafety = 0;
function logoHop(): void {
  if (logo.classList.contains("hop")) return; // already hopping: let it finish
  logo.classList.add("hop");
  const end = () => {
    logo.classList.remove("hop");
    clearTimeout(logoSafety);
  };
  logoSafety = window.setTimeout(end, 1700); // in case animationend never fires (reduced motion)
}
// the hop ends when the last letter (P) lands
(logo.querySelector(".l2 .ch:last-of-type") as HTMLElement).addEventListener("animationend", (e) => {
  if (e.animationName === "logohop") {
    logo.classList.remove("hop");
    clearTimeout(logoSafety);
  }
});
function scheduleLogoHop(): void {
  clearInterval(logoTimer);
  logoTimer = window.setInterval(() => {
    if (isOn("home") && !isOn("help") && !document.hidden) logoHop();
  }, 14000);
}
logo.addEventListener("pointerdown", () => {
  if (logo.classList.contains("hop")) return;
  unlockAudio();
  sfx.hop(0.6);
  buzz(10);
  logoHop();
  scheduleLogoHop(); // restart the 14 s wait after a tap
});
scheduleLogoHop();
setTimeout(() => isOn("home") && logoHop(), 1500);

$("hostFace").addEventListener("pointerdown", () => {
  if (!isOn("home")) return;
  unlockAudio();
  if (host.poke()) {
    sfx.croak();
    buzz(15);
  }
});

const demo = new Demo($("demo"), $("demoLadder"), $("demoKeys"), $("demoFinger"), $("demoCaption"), document.querySelector(".demo-steps") as HTMLElement);
function openHelp(): void {
  setScreens([isOn("play") ? "play" : "home", "help"]);
  requestAnimationFrame(() => demo.start());
}


function debugStatus(): void {
  if (!debugOn) return;
  $("buildTag").textContent = `BUILD ${BUILD} · DEBUG · ${WORD_COUNT} words · ${snap.snapInfo()} · save: ${snap.storageStatus}`;
}

// ---------- boot ----------

(async () => {
  sizeTiles();
  buildKeyboard();
  if (debugOn) {
    debugStatus();
    $("buildTag").classList.remove("hidden");
  }
  goHome();
  requestAnimationFrame(frame);
  const fonts = ['600 16px "Fredoka"', '700 16px "Fredoka"', '700 15px "Nunito"', '800 15px "Nunito"', '900 15px "Nunito"'].map((f) => document.fonts.load(f).catch(() => []));
  await snap.initSnap();
  saveLoad = (async () => {
    const loaded = dev.fresh ? null : await snap.loadSave<Save>();
    if (loaded && loaded.v === 1) {
      const f = fresh();
      save = { ...f, ...loaded, practice: loaded.practice ?? f.practice, settings: { ...f.settings, ...loaded.settings } };
    }
    if (save.daily && save.daily.d !== today() && !save.daily.solved) save.daily = undefined; // yesterday's unfinished puzzle
    if (dev.skipintro) save.settings = { ...save.settings, seenHelp: true, coached: true };
    setMuted(save.settings.muted);
    $("muteBtn").classList.toggle("off", isMuted());
    saveReady = true;
    debugStatus();
  })();
  await Promise.all([saveLoad, ...fonts]);
  if (isOn("home")) renderHome();
  // Bitmoji: the player's face in the stats row and celebrating on the results card. Hopper stays the host.
  if (!dev.noface) {
    bitmoji = await snap.loadBitmoji();
    // Test builds outside Snapchat: a stand-in avatar, so the Bitmoji spots can be judged.
    if (!bitmoji && DEV_TOOLS && snap.isStub()) bitmoji = standIn();
    placeFace("home");
  }
})();

// dev hooks for the Playwright tests
(window as unknown as { __lh: unknown }).__lh = {
  get ladder() { return ladder; },
  get save() { return save; },
  get ready() { return saveReady; },
  daily: () => dailyPuzzle(today()),
};
Object.assign(window, { __lhWords: isWord, __lhHint: hintFrom });
