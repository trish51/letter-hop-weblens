// test.mjs — headless end-to-end test of the built Lens (dist/), run before every hand-off.
//   npm run build && npm test            (add --shots to also refresh docs/screens)
// Plays a full daily puzzle (with an invalid word, an undo and a hint), a practice puzzle, and
// checks: no console errors, no network beyond the local server, the logo and PLAY outside
// Snapchat's carousel overlay, the score/streak/total, and the zip-relevant asset paths.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import fs from "node:fs";

const SHOTS = process.argv.includes("--shots");
const PORT = 4179;
const BASE = `http://localhost:${PORT}/`;
const server = spawn("node_modules/.bin/vite", ["preview", "--port", String(PORT), "--strictPort"], { stdio: "pipe" });
process.on("exit", () => server.kill()); // also on a crash, so the port is free next run
await new Promise((res, rej) => {
  server.stdout.on("data", (d) => String(d).includes(String(PORT)) && res());
  server.on("exit", rej);
  setTimeout(() => rej(new Error("preview server did not start")), 15000);
});

let failures = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? "  ok " : "FAIL "} ${msg}`);
  if (!cond) failures++;
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errors = [];
const offsite = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
page.on("request", (r) => {
  const u = r.url();
  if (!u.startsWith(BASE) && !u.startsWith("data:") && !u.startsWith("blob:")) offsite.push(u);
});
const shot = async (name) => SHOTS && page.screenshot({ path: `docs/screens/${name}.png` });
const wait = (ms) => page.waitForTimeout(ms);

await page.goto(BASE + "?fresh&noface");
await page.waitForFunction(() => window.__lh?.ready === true);
await wait(900);

// ---- safe area: logo and PLAY outside the carousel overlay ----
const vp = { w: 390, h: 844 };
const box = async (sel) => page.locator(sel).boundingBox();
const logo = await box(".logo");
const play = await box("#playBtn");
const inTop = (b) => b.y < vp.h * 0.065;
const inLeft = (b) => b.x < vp.w * 0.13 && b.y < vp.h * 0.33;
const inBottom = (b) => b.y + b.height > vp.h * (1 - 0.155);
ok(!inTop(logo) && !inLeft(logo) && !inBottom(logo), `logo outside carousel overlay (${JSON.stringify(logo)})`);
ok(!inTop(play) && !inLeft(play) && !inBottom(play), `PLAY outside carousel overlay (${JSON.stringify(play)})`);
for (const sel of ["#practiceBtn", "#homeBoardBtn", "#helpBtn", "#muteBtn"]) {
  const b = await box(sel);
  ok(!inTop(b) && !inLeft(b) && !inBottom(b), `${sel} outside carousel overlay`);
}
await shot("01-home");

// ---- play the daily ----
const daily = await page.evaluate(() => window.__lh.daily());
console.log(`  daily #${daily.number}: ${daily.start} -> ${daily.end}, par ${daily.par}, route ${daily.route.join(",")}`);
await page.locator("#playBtn").click({ force: true });
await wait(500);
// first daily shows How to play
ok(await page.locator("#help").isVisible(), "how-to-play shows on the first daily");
await wait(1500);
await shot("02-how-to-play");
await page.locator("#helpClose").click({ force: true });
await wait(400);
await shot("03-play-start");

const tapTile = (col) => page.locator(`#ladder .row.active .tile[data-col="${col}"]`).dispatchEvent("pointerdown");
const tapKey = (k) => page.locator(`#keyboard .key[data-k="${k}"]`).dispatchEvent("pointerdown");
async function hop(from, to) {
  const col = [...from].findIndex((c, i) => c !== to[i]);
  await tapTile(col);
  await wait(120);
  await tapKey(to[col]);
  await wait(420);
}
const ladder = () => page.evaluate(() => ({ steps: window.__lh.ladder?.steps ?? [], hints: window.__lh.ladder?.hints ?? 0, solved: window.__lh.ladder?.solved }));

// a letter with no tile selected: prompt, no step
await tapKey("e");
await wait(200);
ok((await ladder()).steps.length === 0, "letter without a selected tile does nothing");

// an invalid word: find a letter that makes a non-word at column 0
const bad = await page.evaluate((start) => {
  for (const c of "zqxjvkw") {
    const w = c + start.slice(1);
    if (!window.__lhWords?.(w)) return w;
  }
  return "q" + start.slice(1);
}, daily.start);
await tapTile(0);
await wait(120);
await tapKey(bad[0]);
await wait(150);
ok(await page.locator("#ladder .row.active.bad").count() === 1, `invalid word ${bad} shakes`);
ok((await page.locator("#bubble").textContent()).includes("isn't a word"), "invalid word bubble");
await shot("04-invalid");
await wait(600);
ok((await ladder()).steps.length === 0, "invalid word not added");

// first route word, then undo it, then hint for the same
const path = [daily.start, ...daily.route, daily.end];
await hop(path[0], path[1]);
ok((await ladder()).steps.length === 1, `valid hop ${path[1]}`);
await page.locator("#undoBtn").click({ force: true });
await wait(350);
ok((await ladder()).steps.length === 0, "undo removes the hop");
const scoreBefore = Number(await page.locator("#liveScore").textContent());
await page.locator("#hintBtn").click({ force: true });
await wait(500);
let l = await ladder();
ok(l.steps.length === 0 && l.hints === 1 && (await page.locator("#ladder .row.active .tile.hinted.sel").count()) === 1, "hint 1 highlights (and selects) the letter to change, plays nothing");
ok(Number(await page.locator("#liveScore").textContent()) <= scoreBefore - 10, "live score drops by 10 for a hint");
ok((await page.locator("#hintCount").textContent()) === "2", "hint badge counts down");
await page.locator("#hintBtn").click({ force: true });
await wait(400);
const glowKey = await page.locator("#keyboard .key.hinted").getAttribute("data-k");
ok((await ladder()).hints === 2 && !!glowKey, `hint 2 on the same word lights its new letter (${glowKey})`);
await wait(700);
await shot("05b-hint");
await tapKey(glowKey);
await wait(450);
l = await ladder();
ok(l.steps.length === 1, `the hinted hop plays (${l.steps[0]})`);
// continue from wherever the hint went, along its shortest path
const rest = await page.evaluate(() => {
  const out = [];
  const L = window.__lh.ladder;
  let cur = L.steps[L.steps.length - 1];
  const used = new Set([L.puzzle.start, ...L.steps]);
  while (cur !== L.puzzle.end) {
    const n = window.__lhHint(cur, L.puzzle.end, used);
    out.push(n);
    used.add(n);
    cur = n;
  }
  return out;
});
let prev = l.steps[0];
for (let i = 0; i < rest.length; i++) {
  if (i === rest.length - 1) await shot("05-play-mid");
  await hop(prev, rest[i]);
  prev = rest[i];
}
await wait(300);
await shot("06-solve");
await wait(1500);
l = await ladder();
ok(l.solved, "daily solved");
ok(await page.locator("#done").isVisible(), "solved panel shows");
const save = await page.evaluate(() => window.__lh.save);
const expect = 100 - 20; // par, two hints; plus a speed bonus
ok(save.total >= expect && save.total <= expect + 20, `Ladder Points ${save.total} (80 + speed bonus)`);
ok((await page.locator("#doneWhy").textContent()).includes("−20 hints"), "results show the breakdown line");
ok(save.streak === 1 && save.lastSolved >= 0 && save.history.length === 1 && save.daily.solved, "streak 1, history saved, daily marked solved");
ok(/\d\d:\d\d:\d\d/.test(await page.locator("#nextClock").textContent()), "next puzzle countdown shows hh:mm:ss");
await wait(1200);
await shot("07-solved");

// ---- leaderboard (desktop stub) ----
await page.locator("#donePrimary").click({ force: true });
await wait(600);
ok((await page.locator("#doneStatus").textContent()).includes(String(save.total)), "leaderboard submit echoes the running total");

// ---- home shows solved state ----
await page.locator("#doneHome").click({ force: true });
await wait(500);
ok((await page.locator("#playSub").textContent()).includes("Completed") && await page.locator("#playSub").isVisible(), "home: daily marked Completed");
ok((await page.locator("#footPoints").textContent()) === String(save.total), "home: Ladder Points total");
await shot("08-home-solved");

// ---- already-solved daily: ladder first, then the results card ----
await page.locator("#playBtn").click({ force: true });
await wait(300);
ok(await page.locator("#ladder.solved").isVisible() && !(await page.locator("#done").isVisible()), "solved daily reopens on the finished ladder");
await wait(900);
ok(await page.locator("#done").isVisible(), "then the results card slides up");
await page.locator("#doneClose").click({ force: true });
await wait(300);
ok(await page.locator("#resultsBtn").isVisible(), "closing results leaves a Results button");
await shot("08b-solved-review");
await page.locator("#backBtn").click({ force: true });
await wait(400);

// ---- practice ----
await page.locator("#practiceBtn").click({ force: true });
await wait(500);
const pr = await page.evaluate(() => window.__lh.ladder.puzzle);
ok(pr.number === 0 && pr.par >= 3 && pr.par <= 6, `practice puzzle ${pr.start}->${pr.end} par ${pr.par}`);
const ppath = [pr.start, ...pr.route, pr.end];
for (let i = 1; i < ppath.length; i++) await hop(ppath[i - 1], ppath[i]);
await wait(1600);
ok(await page.locator("#done").isVisible(), "practice solved panel");
const save2 = await page.evaluate(() => window.__lh.save);
ok(save2.total === save.total && save2.practiceSolved === 1, "practice does not change Ladder Points");
ok(save2.practice.pos === 1, "practice deal position saved");
ok((await page.locator("#donePrimary").textContent()).includes("Next word"), "practice results: Next word");
await shot("09-practice-solved");

// ---- pause on visibilitychange ----
await page.locator("#donePrimary").click({ force: true }); // next practice
await wait(500);
const pr2 = await page.evaluate(() => window.__lh.ladder.puzzle);
ok(pr2.start + pr2.end !== pr.start + pr.end, `next practice is a new pair (${pr2.start}->${pr2.end})`);
await page.evaluate(() => {
  Object.defineProperty(document, "hidden", { value: true, configurable: true });
  Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
});
await wait(400);
ok(await page.locator("#pause").isVisible(), "hidden -> paused");
await page.evaluate(() => {
  Object.defineProperty(document, "hidden", { value: false, configurable: true });
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
});
await shot("10-paused");
await page.locator("#resumeBtn").click({ force: true });
await wait(300);

// ---- the Lens build ignores dev flags: no day stepper, no build info, always today's puzzle ----
await page.goto(BASE + "?debug&day=9&noface");
await page.waitForFunction(() => window.__lh?.ready === true);
ok(!(await page.locator("#devDay").isVisible()) && !(await page.locator("#buildTag").isVisible()), "?debug does nothing in the Lens build");
ok((await page.evaluate(() => window.__lh.daily().number)) === daily.number, "?day does nothing in the Lens build");

// ---- checks over the whole run ----
ok(errors.length === 0, `no console errors ${errors.length ? JSON.stringify(errors.slice(0, 3)) : ""}`);
ok(offsite.length === 0, `no network beyond the Lens ${offsite.length ? JSON.stringify(offsite.slice(0, 3)) : ""}`);
const html = fs.readFileSync("dist/index.html", "utf8");
ok(!/(src|href)="\//.test(html), "index.html uses relative paths");

await browser.close();
server.kill();
console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
