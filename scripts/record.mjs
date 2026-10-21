// record.mjs — records scripted playthroughs of the preview build as 720x1280, 30 fps MP4s.
//   npx vite build --config vite.preview.config.ts && node scripts/record.mjs
// Writes art/video/letter-hop-gameplay.mp4 (~30 s, for GitHub) and letter-hop-preview.mp4 (~7 s,
// the Snapchat Lens preview). Frames come from Chrome's screencast (exact timestamps), then ffmpeg
// turns them into a constant 30 fps H.264 file. A ring is drawn wherever the script taps.
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT = "art/video";
const PORT = 4185;
fs.mkdirSync(OUT, { recursive: true });
const server = spawn("node_modules/.bin/vite", ["preview", "--outDir", "dist-preview", "--port", String(PORT), "--strictPort"], { stdio: "pipe" });
process.on("exit", () => server.kill());
await new Promise((r) => server.stdout.on("data", (d) => String(d).includes(String(PORT)) && r()));
const browser = await chromium.launch();

const TAP_JS = `(() => {
  const css = document.createElement('style');
  css.textContent = '.rec-tap{position:fixed;z-index:9999;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;pointer-events:none;background:rgba(255,255,255,.55);box-shadow:0 0 0 3px rgba(35,65,74,.75);animation:rectap .45s ease-out forwards}@keyframes rectap{from{transform:scale(.6);opacity:1}to{transform:scale(1.35);opacity:0}}';
  document.head.appendChild(css);
  window.__recTap = (x, y) => { const d = document.createElement('div'); d.className = 'rec-tap'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 500); };
})()`;

async function record(name, url, script) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const dir = path.join(OUT, "frames-" + name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir);
  await page.goto(`http://localhost:${PORT}/${url}`);
  await page.waitForFunction(() => window.__lh?.ready === true);
  await page.evaluate(TAP_JS);
  await page.waitForTimeout(400);

  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on("Page.screencastFrame", async (f) => {
    const file = path.join(dir, String(frames.length).padStart(5, "0") + ".jpg");
    fs.writeFileSync(file, Buffer.from(f.data, "base64"));
    frames.push({ file, t: f.metadata.timestamp });
    await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 720, maxHeight: 1280, everyNthFrame: 1 });
  const t0 = Date.now();
  const at = async (ms) => { const w = t0 + ms - Date.now(); if (w > 0) await page.waitForTimeout(w); };

  const tap = async (sel) => {
    const b = await page.locator(sel).first().boundingBox();
    if (!b) {
      await page.screenshot({ path: path.join(OUT, "fail.png") });
      const st = await page.evaluate(() => ({ steps: window.__lh.ladder?.steps, solved: window.__lh.ladder?.solved }));
      throw new Error(`not visible: ${sel} ${JSON.stringify(st)}`);
    }
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    await page.evaluate(([x, y]) => window.__recTap(x, y), [x, y]);
    await page.mouse.click(x, y);
  };
  await script({ page, at, tap });
  await cdp.send("Page.stopScreencast");
  await ctx.close();

  // ffconcat with each frame's real duration -> constant 30 fps
  const list = frames.map((f, i) => `file '${path.resolve(f.file)}'\nduration ${(i + 1 < frames.length ? frames[i + 1].t - f.t : 0.5).toFixed(4)}`).join("\n");
  fs.writeFileSync(path.join(dir, "list.txt"), "ffconcat version 1.0\n" + list + `\nfile '${path.resolve(frames[frames.length - 1].file)}'\n`);
  const out = path.join(OUT, `letter-hop-${name}.mp4`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", path.join(dir, "list.txt"),
    "-vf", "fps=30,scale=720:1280:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-movflags", "+faststart", "-an", out]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`${out}: ${frames.length} frames, ${((frames[frames.length - 1].t - frames[0].t)).toFixed(1)} s`);
}

/** Plays hops along a list of words: tap the letter that changes, then its key. */
async function hops(ctx, words, from, startMs, perHop, beforeKey) {
  const { page, at, tap } = ctx;
  let cur = from, t = startMs;
  for (const w of words) {
    const col = [...cur].findIndex((c, i) => c !== w[i]);
    await at(t);
    await tap(`#ladder .row.active .tile[data-col="${col}"]`);
    await at(t + beforeKey);
    await tap(`#keyboard .key[data-k="${w[col]}"]`);
    cur = w;
    t += perHop;
  }
  return t;
}

// ~30 s: home, the how-to, the daily (with a wrong word and an undo), results, then practice
await record("gameplay", "?day=1&fresh", async (ctx) => {
  const { page, at, tap } = ctx;
  await at(1800); await tap("#hostFace");
  await at(3200); await tap("#playBtn");
  await at(7600); await tap("#helpClose");
  const p = await page.evaluate(() => window.__lh.daily());
  const path1 = [...p.route, p.end]; // boil -> bowl, bows, lows, laws, lads, lady
  let t = await hops(ctx, path1.slice(0, 2), p.start, 8400, 1250, 600);
  // a wrong word first (BOWS -> ZOWS shakes), then a hint: it lights the letter to change
  await at(t); await tap('#ladder .row.active .tile[data-col="0"]');
  await at(t + 550); await tap('#keyboard .key[data-k="z"]');
  await at(t + 1700); await tap("#hintBtn");
  const rest = await page.evaluate(() => {
    const L = window.__lh.ladder, out = [], used = new Set([L.puzzle.start, ...L.steps]);
    let cur = L.steps[L.steps.length - 1];
    while (cur !== L.puzzle.end) { const n = window.__lhHint(cur, L.puzzle.end, used); out.push(n); used.add(n); cur = n; }
    return { cur: L.steps[L.steps.length - 1], out };
  });
  const hcol = [...rest.cur].findIndex((c, i) => c !== rest.out[0][i]);
  await at(t + 2900); await tap(`#keyboard .key[data-k="${rest.out[0][hcol]}"]`);
  t += 3900;
  t = await hops(ctx, rest.out.slice(1), rest.out[0], t, 1150, 550);
  await at(t + 4200); // celebration + results card
  await page.screenshot({ path: path.join(OUT, "dbg-done.png") });
  await tap("#doneHome");
  await at(t + 5600); await tap("#practiceBtn");
  await page.waitForTimeout(250);
  const q = await page.evaluate(() => { const l = window.__lh.ladder; if (!l) throw new Error("no practice ladder; screens: " + [...document.querySelectorAll(".screen:not(.hidden)")].map((e) => e.id)); return l.puzzle; });
  t = await hops(ctx, [...q.route, q.end].slice(0, 4), q.start, t + 6600, 1150, 550);
  await at(Math.max(t + 1800, 30000));
});

// ~7 s: the Snapchat Lens preview. Home, then straight into a daily solve and the results card.
await record("preview", "?day=1&fresh&skipintro", async (ctx) => {
  const { page, at, tap } = ctx;
  await at(900); await tap("#playBtn");
  const p = await page.evaluate(() => window.__lh.daily());
  await hops(ctx, [...p.route, p.end], p.start, 1500, 560, 260);
  await at(7000);
});

await browser.close();
process.exit(0);
