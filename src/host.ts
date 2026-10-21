// host.ts — Hopper, the game's frog host, in a round frame with a speech bubble. Bounces on a valid word, shakes on an invalid one,
// and celebrates on a solve.

// Hopper, the fallback host: a round little frog, drawn as SVG.
export function frogSvg(): string {
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <ellipse cx="50" cy="88" rx="34" ry="7" fill="rgba(20,80,100,.18)"/>
  <ellipse cx="50" cy="62" rx="38" ry="28" fill="#4cbb5e"/>
  <ellipse cx="50" cy="70" rx="26" ry="16" fill="#c9f2a8"/>
  <circle cx="30" cy="36" r="15" fill="#4cbb5e"/><circle cx="70" cy="36" r="15" fill="#4cbb5e"/>
  <g class="eyes">
  <circle cx="30" cy="35" r="10.5" fill="#fff"/><circle cx="70" cy="35" r="10.5" fill="#fff"/>
  <circle class="pupil" cx="32" cy="37" r="5.5" fill="#23414a"/><circle class="pupil" cx="72" cy="37" r="5.5" fill="#23414a"/>
  <circle cx="34" cy="34.5" r="2" fill="#fff"/><circle cx="74" cy="34.5" r="2" fill="#fff"/>
  </g>
  <ellipse cx="25" cy="58" rx="6" ry="3.6" fill="#ff9cb8" opacity=".75"/><ellipse cx="75" cy="58" rx="6" ry="3.6" fill="#ff9cb8" opacity=".75"/>
  <ellipse class="tongue" cx="50" cy="66" rx="5.5" ry="7" fill="#ff7a9a"/>
  <path d="M38 56 Q50 66 62 56" stroke="#23414a" stroke-width="3.5" fill="none" stroke-linecap="round"/>
  <ellipse cx="38" cy="47" rx="7" ry="3" fill="#fff" opacity=".25"/>
</svg>`;
}

type Mood = "bounce" | "shake" | "party" | "think";

export class Host {
  private bubbleTimer = 0;
  private moodTimer = 0;
  private pokeTimer = 0;

  constructor(private frame: HTMLElement, private face: HTMLElement, private bubble: HTMLElement) {
    this.face.innerHTML = frogSvg();
    this.face.classList.add("frog");
    this.face.querySelector("svg")!.addEventListener("animationend", (e) => {
      if ((e as AnimationEvent).animationName === "jelly") this.endPoke();
    });
  }

  private endPoke(): void {
    this.face.classList.remove("poke");
    clearTimeout(this.pokeTimer);
  }

  /** Tapped on the home screen: wobble, blink, blep. Ignored while a poke is still playing. */
  poke(): boolean {
    if (this.face.classList.contains("poke")) return false;
    this.face.classList.add("poke");
    this.pokeTimer = window.setTimeout(() => this.endPoke(), 1100); // safety net if animationend never fires
    const lines = ["Ribbit!", "Hehe!", "Hop hop!", "Blep!"];
    this.say(lines[Math.floor(Math.random() * lines.length)], 1200);
    return true;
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
