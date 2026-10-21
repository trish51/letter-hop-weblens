// bg.ts — the Lily Pond backdrop: a soft, storybook pond drawn on a full-resolution canvas.
// Static layers (sky, hills, water) are painted once per resize into a cache; each frame only adds
// the moving parts (clouds, shimmer, bobbing lily pads, swaying reeds).

type Ctx = CanvasRenderingContext2D;

function rng(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** day = the daily and home; the others are candidate looks for practice. */
export type Variant = "day" | "dusk" | "night" | "mono";

interface Look {
  sky: [string, string];
  sun: string;
  halo: string;
  water: [string, string, string];
  /** multiplied over the whole frame after drawing (tints pads, clouds and reeds to match) */
  tint?: string;
  stars?: boolean;
}
const LOOKS: Record<Variant, Look> = {
  day: { sky: ["#7fcdf2", "#d8f4fc"], sun: "#fff1a6", halo: "255,244,190", water: ["#7fd6e4", "#4cb5d0", "#2b8db4"] },
  // practice option A: the same pond at sunset
  dusk: { sky: ["#ff9a7a", "#ffd9a0"], sun: "#ffe08a", halo: "255,190,120", water: ["#f2b38f", "#c9839a", "#7a6aa6"], tint: "#ffe2cc" },
  // practice option B: the pond by moonlight
  night: { sky: ["#1c2a5a", "#4a5f9a"], sun: "#f4f1d0", halo: "220,225,255", water: ["#3d5a8a", "#2c4373", "#1c2c55"], tint: "#8f9fd0", stars: true },
  // practice option C: black and white (the colours come from a CSS filter on the canvas)
  mono: { sky: ["#7fcdf2", "#d8f4fc"], sun: "#fff1a6", halo: "255,244,190", water: ["#7fd6e4", "#4cb5d0", "#2b8db4"] },
};

interface Pad { x: number; y: number; r: number; rot: number; flower: 0 | 1 | 2; ph: number }

export class Backdrop {
  private ctx: Ctx;
  private cache = document.createElement("canvas");
  private w = 390;
  private h = 844;
  private dpr = 1;
  private t = 0;
  private running = true;
  private lastFrame = 0;
  private pads: Pad[] = [];
  /** 0..1: celebration sparkle (on a solve). */
  glow = 0;
  private variant: Variant = "day";

  setVariant(v: Variant): void {
    if (v === this.variant) return;
    this.variant = v;
    this.canvas.dataset.look = v;
    this.paintStatic();
    this.draw();
  }

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    this.resize();
    window.addEventListener("resize", () => this.resize());
    requestAnimationFrame((t) => this.frame(t));
  }

  resize(): void {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    for (const c of [this.canvas, this.cache]) {
      c.width = Math.round(this.w * this.dpr);
      c.height = Math.round(this.h * this.dpr);
    }
    const r = rng(42);
    const { w, h } = this;
    const s = Math.min(w, 480) / 390;
    // lily pads: spread over the water, bigger nearer the bottom
    const spots: [number, number, number, 0 | 1 | 2][] = [
      [0.1, 0.4, 0.9, 1], [0.86, 0.43, 0.7, 0], [0.62, 0.5, 0.55, 0], [0.9, 0.58, 1.0, 2], [0.07, 0.6, 1.0, 0],
      [0.3, 0.72, 0.8, 0], [0.88, 0.76, 1.2, 1], [0.12, 0.86, 1.3, 2], [0.55, 0.9, 1.1, 0], [0.95, 0.95, 1.4, 0],
    ];
    this.pads = spots.map(([fx, fy, k, f]) => ({
      x: fx * w, y: fy * h, r: 30 * s * k * (0.7 + fy * 0.5), rot: r() * Math.PI * 2, flower: f, ph: r() * 6.28,
    }));
    this.paintStatic();
    this.draw();
  }

  setRunning(on: boolean): void {
    this.running = on;
  }

  private frame(now: number): void {
    requestAnimationFrame((t) => this.frame(t));
    if (!this.running) return;
    if (now - this.lastFrame < 40) return; // ~25 fps is plenty for a backdrop
    const dt = Math.min(0.2, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.t += dt;
    this.glow = Math.max(0, this.glow - dt * 0.45);
    this.draw();
  }

  private get shore(): number {
    return Math.round(this.h * 0.3);
  }

  // ---------- static layers ----------

  private paintStatic(): void {
    const ctx = this.cache.getContext("2d")!;
    const { w, h, shore } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const look = LOOKS[this.variant];
    const sky = ctx.createLinearGradient(0, 0, 0, shore);
    sky.addColorStop(0, look.sky[0]);
    sky.addColorStop(1, look.sky[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, shore + 2);

    // sun
    const sx = w * 0.8, sy = h * 0.075, sr = Math.min(w, 480) * 0.075;
    const halo = ctx.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 3);
    halo.addColorStop(0, `rgba(${look.halo},0.9)`);
    halo.addColorStop(1, `rgba(${look.halo},0)`);
    ctx.fillStyle = halo;
    ctx.fillRect(sx - sr * 3, sy - sr * 3, sr * 6, sr * 6);
    ctx.fillStyle = look.sun;
    circle(ctx, sx, sy, sr);

    // hills with rounded trees
    hills(ctx, w, shore, shore * 0.36, 1.3, "#8fd48a");
    trees(ctx, w, shore - shore * 0.16, 7, "#6cc070", "#5aae60", 3);
    hills(ctx, w, shore, shore * 0.2, 2.6, "#5fb867");
    trees(ctx, w, shore - shore * 0.05, 11, "#4ea85a", "#3f9550", 9);
    // grassy bank
    ctx.fillStyle = "#7ccb6f";
    ctx.beginPath();
    ctx.moveTo(0, shore - 4);
    for (let x = 0; x <= w; x += 8) ctx.lineTo(x, shore - 4 + Math.sin(x * 0.05) * 2);
    ctx.lineTo(w, shore + 6);
    ctx.lineTo(0, shore + 6);
    ctx.fill();

    // water
    const water = ctx.createLinearGradient(0, shore, 0, h);
    water.addColorStop(0, look.water[0]);
    water.addColorStop(0.35, look.water[1]);
    water.addColorStop(1, look.water[2]);
    ctx.fillStyle = water;
    ctx.fillRect(0, shore + 4, w, h - shore);
    // bank reflection
    ctx.fillStyle = "rgba(60,150,90,0.25)";
    ctx.fillRect(0, shore + 4, w, 10);
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillRect(0, shore + 4, w, 2);
  }

  // ---------- each frame ----------

  private draw(): void {
    const { ctx, w, h, t, shore } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.cache, 0, 0);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const s = Math.min(w, 480) / 390;

    // clouds drifting
    for (let i = 0; i < 3; i++) {
      const speed = 4 + i * 2;
      const span = w + 220 * s;
      const x = ((i * 170 * s + t * speed) % span) - 110 * s;
      puff(ctx, x, shore * (0.18 + i * 0.17), (0.75 + (i % 2) * 0.35) * s);
    }

    // shimmer on the water
    const r = rng(9);
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineCap = "round";
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 26; i++) {
      const y = shore + 20 + r() * (h - shore - 20);
      const len = (14 + r() * 26) * s;
      const x = ((r() * w + t * (5 + r() * 6)) % (w + 60)) - 30;
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 1.5 + i);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // lily pads
    for (const p of this.pads) {
      const bob = Math.sin(t * 1.1 + p.ph) * 1.5;
      lilyPad(ctx, p.x, p.y + bob, p.r, p.rot + Math.sin(t * 0.4 + p.ph) * 0.05, p.flower);
    }

    // reeds on both banks
    reeds(ctx, -4 * s, shore + 26 * s, s, t, 1);
    reeds(ctx, w + 4 * s, shore + 30 * s, s, t + 1.3, -1);

    // practice looks: tint everything to match the sky
    const look = LOOKS[this.variant];
    if (look.tint) {
      ctx.globalCompositeOperation = "multiply";
      ctx.fillStyle = look.tint;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";
    }
    if (look.stars) {
      const r2 = rng(5);
      ctx.fillStyle = "#fffbe0";
      for (let i = 0; i < 40; i++) {
        const x = r2() * w, y = r2() * shore * 0.75;
        ctx.globalAlpha = 0.4 + 0.6 * Math.max(0, Math.sin(t * 1.3 + i));
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.globalAlpha = 1;
    }

    // celebration sparkles
    if (this.glow > 0) {
      const rs = rng(77);
      for (let i = 0; i < 26; i++) {
        const x = rs() * w, y = shore + rs() * (h - shore);
        const a = this.glow * Math.max(0, Math.sin(t * 6 + i));
        ctx.globalAlpha = a;
        sparkle(ctx, x, y, (5 + rs() * 6) * s);
      }
      ctx.globalAlpha = 1;
    }
  }
}

// ---------- drawing helpers ----------

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function hills(ctx: Ctx, w: number, base: number, height: number, seed: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, base);
  for (let x = 0; x <= w; x += 6) {
    const n = 0.55 + 0.25 * Math.sin(x * 0.012 + seed) + 0.2 * Math.sin(x * 0.031 + seed * 2);
    ctx.lineTo(x, base - height * n);
  }
  ctx.lineTo(w, base);
  ctx.closePath();
  ctx.fill();
}

function trees(ctx: Ctx, w: number, y: number, n: number, light: string, dark: string, seed: number): void {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = (i + 0.3 + r() * 0.4) * (w / n);
    const rad = 10 + r() * 12;
    ctx.fillStyle = dark;
    circle(ctx, x + rad * 0.25, y + rad * 0.15, rad);
    ctx.fillStyle = light;
    circle(ctx, x, y, rad * 0.92);
    circle(ctx, x - rad * 0.7, y + rad * 0.35, rad * 0.65);
    circle(ctx, x + rad * 0.75, y + rad * 0.4, rad * 0.6);
  }
}

function puff(ctx: Ctx, x: number, y: number, k: number): void {
  const parts: [number, number, number][] = [[0, 10, 18], [22, 0, 24], [48, 8, 20], [66, 14, 14], [30, 16, 18]];
  ctx.fillStyle = "rgba(170,215,235,0.6)";
  for (const [dx, dy, r] of parts) circle(ctx, x + dx * k, y + (dy + 4) * k, r * k);
  ctx.fillStyle = "#ffffff";
  for (const [dx, dy, r] of parts) circle(ctx, x + dx * k, y + dy * k, r * k);
}

function lilyPad(ctx: Ctx, x: number, y: number, r: number, rot: number, flower: 0 | 1 | 2): void {
  const sq = 0.5; // perspective squash
  const cut = 0.32; // the notch
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, sq);
  // soft shadow in the water
  ctx.fillStyle = "rgba(20,80,100,0.22)";
  ctx.beginPath();
  ctx.arc(3, 9, r, rot + cut, rot + Math.PI * 2 - cut);
  ctx.lineTo(3, 9);
  ctx.fill();
  // underside rim
  ctx.fillStyle = "#3f9a45";
  ctx.beginPath();
  ctx.arc(0, 5, r, rot + cut, rot + Math.PI * 2 - cut);
  ctx.lineTo(0, 5);
  ctx.fill();
  // top
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  g.addColorStop(0, "#8fe07a");
  g.addColorStop(1, "#5cbf55");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, rot + cut, rot + Math.PI * 2 - cut);
  ctx.lineTo(0, 0);
  ctx.fill();
  // veins
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 2;
  for (let k = 1; k < 6; k++) {
    const a = rot + cut + (k * (Math.PI * 2 - cut * 2)) / 6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
    ctx.stroke();
  }
  ctx.restore();
  if (flower) lotus(ctx, x + r * 0.2, y - r * 0.12, r * 0.42, flower === 1 ? "#ff9cc2" : "#ffffff", flower === 1 ? "#f06d9e" : "#f2d6e4");
}

function lotus(ctx: Ctx, x: number, y: number, r: number, light: string, dark: string): void {
  const petals: [number, number][] = [[-1, 0.15], [1, 0.15], [-0.55, -0.15], [0.55, -0.15], [0, -0.3]];
  for (const [dx, dy] of petals) {
    ctx.save();
    ctx.translate(x + dx * r * 0.55, y + dy * r);
    ctx.rotate(dx * 0.7);
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.ellipse(0, 1.5, r * 0.32, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.3, r * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = "#ffd84a";
  circle(ctx, x, y + r * 0.1, r * 0.2);
}

function reeds(ctx: Ctx, x0: number, y0: number, s: number, t: number, dir: 1 | -1): void {
  const stems: [number, number, boolean][] = [[6, 78, true], [16, 60, false], [26, 92, true], [36, 52, false], [46, 70, true]];
  ctx.lineCap = "round";
  for (const [dx, len, cat] of stems) {
    const bx = x0 + dir * dx * s;
    const sway = Math.sin(t * 0.9 + dx) * 4 * s;
    const tx = bx + sway + dir * 6 * s, ty = y0 - len * s;
    ctx.strokeStyle = "#3f9a45";
    ctx.lineWidth = 3.5 * s;
    ctx.beginPath();
    ctx.moveTo(bx, y0);
    ctx.quadraticCurveTo(bx, y0 - len * s * 0.6, tx, ty);
    ctx.stroke();
    if (cat) {
      ctx.fillStyle = "#9a6338";
      ctx.beginPath();
      ctx.ellipse(tx, ty + 12 * s, 5 * s, 13 * s, sway * 0.02, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.beginPath();
      ctx.ellipse(tx - 1.5 * s, ty + 9 * s, 1.6 * s, 7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // a long leaf
      ctx.strokeStyle = "#57b55a";
      ctx.lineWidth = 5 * s;
      ctx.beginPath();
      ctx.moveTo(bx, y0);
      ctx.quadraticCurveTo(bx + dir * 4 * s, y0 - len * s * 0.5, tx + dir * 10 * s, ty + 18 * s);
      ctx.stroke();
    }
  }
  // the bank tuft they grow from
  ctx.fillStyle = "#4fae55";
  ctx.beginPath();
  ctx.ellipse(x0 + dir * 24 * s, y0 + 2 * s, 34 * s, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

function sparkle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.fillStyle = "#fff8c8";
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}
