// bg.ts — the synthwave backdrop: a low-res pixel canvas (striped sun, mountains, scrolling grid,
// twinkling stars), scaled up with nearest-neighbour so it reads as 16-bit art.

const W = 160; // logical pixels across; height follows the screen's aspect

export class Backdrop {
  private ctx: CanvasRenderingContext2D;
  private h = 284;
  private stars: { x: number; y: number; p: number }[] = [];
  private t = 0;
  private running = true;
  private lastFrame = 0;
  /** 0..1: how much the sun glows (pulses on a solve). */
  glow = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    this.resize();
    window.addEventListener("resize", () => this.resize());
    requestAnimationFrame((t) => this.frame(t));
  }

  resize(): void {
    const aspect = window.innerHeight / Math.max(1, window.innerWidth);
    this.h = Math.round(W * aspect);
    this.canvas.width = W;
    this.canvas.height = this.h;
    let seed = 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    this.stars = Array.from({ length: 70 }, () => ({ x: Math.floor(r() * W), y: Math.floor(r() * this.h * 0.55), p: r() * 6.28 }));
    this.draw();
  }

  setRunning(on: boolean): void {
    this.running = on;
  }

  private frame(now: number): void {
    requestAnimationFrame((t) => this.frame(t));
    if (!this.running) return;
    // ~30 fps is plenty for a backdrop and saves battery
    if (now - this.lastFrame < 33) return;
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.t += dt;
    this.glow = Math.max(0, this.glow - dt * 0.5);
    this.draw();
  }

  private draw(): void {
    const { ctx, h } = this;
    const horizon = Math.round(h * 0.62);

    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, "#0b0320");
    sky.addColorStop(0.55, "#2a0b52");
    sky.addColorStop(1, "#6b1670");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, horizon);

    // stars
    for (const s of this.stars) {
      const a = 0.35 + 0.65 * Math.max(0, Math.sin(this.t * 1.7 + s.p));
      ctx.fillStyle = `rgba(244,240,255,${a.toFixed(2)})`;
      ctx.fillRect(s.x, s.y, 1, 1);
    }

    // striped sun
    const r = 30;
    const cx = W / 2;
    const cy = horizon - 8;
    const sun = ctx.createLinearGradient(0, cy - r, 0, cy + r);
    sun.addColorStop(0, "#ffd319");
    sun.addColorStop(0.5, "#ff8a3d");
    sun.addColorStop(1, "#ff2a6d");
    if (this.glow > 0) {
      ctx.fillStyle = `rgba(255,120,80,${(this.glow * 0.35).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 10 + this.glow * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = sun;
    for (let y = -r; y < r; y++) {
      const band = y > 0 ? Math.floor((y + this.t * 4) % 7) : 9;
      const gap = y > 0 && band < Math.ceil((y / r) * 3.2);
      if (gap) continue;
      const half = Math.floor(Math.sqrt(r * r - y * y));
      ctx.fillRect(cx - half, cy + y, half * 2, 1);
    }

    // mountains (two layers, stepped)
    this.ridge(horizon, 22, 0.09, 3.1, "#3a0f5e");
    this.ridge(horizon, 12, 0.17, 1.3, "#1b0636");

    // ground + grid
    ctx.fillStyle = "#12042a";
    ctx.fillRect(0, horizon, W, h - horizon);
    ctx.fillStyle = "#ff2a6d";
    const depth = h - horizon;
    const scroll = (this.t * 0.6) % 1;
    for (let i = 0; i < 14; i++) {
      const z = (i + 1 - scroll) / 14; // 0..1, far..near
      const y = horizon + Math.round(depth * z * z);
      ctx.globalAlpha = 0.25 + z * 0.6;
      ctx.fillRect(0, y, W, 1);
    }
    ctx.globalAlpha = 0.55;
    for (let i = -12; i <= 12; i++) {
      const x0 = cx + i * 4;
      const x1 = cx + i * 40;
      const steps = depth;
      for (let s = 0; s < steps; s += 1) {
        const f = s / steps;
        ctx.fillRect(Math.round(x0 + (x1 - x0) * f), horizon + s, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
    // horizon glow line
    ctx.fillStyle = "#ff6fb0";
    ctx.fillRect(0, horizon, W, 1);
  }

  private ridge(base: number, height: number, freq: number, seed: number, color: string): void {
    const { ctx } = this;
    ctx.fillStyle = color;
    for (let x = 0; x < W; x += 2) {
      const n = Math.sin(x * freq + seed) * 0.5 + Math.sin(x * freq * 2.3 + seed * 2) * 0.3 + Math.sin(x * freq * 5.1) * 0.2;
      const top = Math.round(base - height * (0.45 + 0.55 * Math.abs(n)));
      ctx.fillRect(x, top, 2, base - top);
    }
  }
}
