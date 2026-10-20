// host.ts — the on-screen host: the player's 2D Bitmoji in a pixel frame (or Hopper the frog when
// there is no Bitmoji), with a speech bubble. Bounces on a valid word, shakes on an invalid one,
// and celebrates on a solve.

// Hopper, the fallback host: 16x16 pixel art, one character per pixel.
const FROG = [
  "................",
  "..kkk......kkk..",
  ".kwwbk....kwwbk.",
  ".kwbbkkkkkkwbbk.",
  "kggggggggggggggk",
  "kggggggggggggggk",
  "kgpgggggggggggpk",
  "kggddddddddddggk",
  ".kggggggggggggk.",
  ".kgllllllllllgk.",
  "kgllllllllllllgk",
  "kgllllllllllllgk",
  ".kgllllllllllgk.",
  "kkggkkggggkkggkk",
  "kgg..kkkkkk..ggk",
  "kkk..........kkk",
];
const FROG_COLORS: Record<string, string> = {
  k: "#05010f", g: "#3dffa2", l: "#b8ffd9", w: "#f4f0ff", b: "#05010f", p: "#ff6fb0", d: "#0b5a3c",
};

export function frogSvg(): string {
  let rects = "";
  FROG.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c !== ".") rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${FROG_COLORS[c]}"/>`;
    }),
  );
  return `<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">${rects}</svg>`;
}

type Mood = "bounce" | "shake" | "party" | "think";

export class Host {
  private bubbleTimer = 0;
  private moodTimer = 0;
  isBitmoji = false;

  constructor(private frame: HTMLElement, private face: HTMLElement, private bubble: HTMLElement) {
    this.face.innerHTML = frogSvg();
    this.face.classList.add("frog");
  }

  /** Swaps Hopper for the player's Bitmoji. */
  setBitmoji(img: HTMLImageElement): void {
    img.alt = "Your Bitmoji";
    img.draggable = false;
    this.face.innerHTML = "";
    this.face.classList.remove("frog");
    this.face.appendChild(img);
    this.isBitmoji = true;
  }

  /** Moves the host (frame + bubble) into another container. */
  mount(parent: HTMLElement): void {
    if (this.frame.parentElement !== parent) parent.appendChild(this.frame);
  }

  say(text: string, ms = 2200, tone: "" | "good" | "bad" | "gold" = ""): void {
    this.bubble.textContent = text;
    this.bubble.className = "bubble show " + tone;
    clearTimeout(this.bubbleTimer);
    if (ms > 0) this.bubbleTimer = window.setTimeout(() => this.bubble.classList.remove("show"), ms);
  }

  quiet(): void {
    this.bubble.classList.remove("show");
  }

  mood(m: Mood): void {
    const el = this.frame;
    el.classList.remove("bounce", "shake", "party", "think");
    void el.offsetWidth; // restart the CSS animation
    el.classList.add(m);
    clearTimeout(this.moodTimer);
    if (m !== "party") this.moodTimer = window.setTimeout(() => el.classList.remove(m), 700);
  }

  calm(): void {
    this.frame.classList.remove("bounce", "shake", "party", "think");
  }
}

const GOOD = ["Nice hop!", "Hop!", "Good one!", "Keep going!", "Ribbit!", "Smooth!"];
const CLOSE = ["So close!", "One more?", "Almost there!"];
export function cheer(stepsLeft: number | undefined): string {
  if (stepsLeft === 1) return CLOSE[Math.floor(Math.random() * CLOSE.length)];
  return GOOD[Math.floor(Math.random() * GOOD.length)];
}
