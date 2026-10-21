// demo.ts — the animated "How to play": a tiny ladder that plays itself with a tapping finger.
//   1. tap a letter on the word (it lights up)
//   2. tap a new letter on the keyboard (the word hops down a row)
//   3. keep hopping until you reach the goal word
// Uses the same .row / .tile styles as the real ladder, so it looks exactly like the game.

const START = "dare";
const MID = "date";
const GOAL = "gate";
const KEYS = "bdgrst";
const CAPTIONS = ["Tap a letter to change it", "Pick its new letter", "Hop until you reach the goal!"];

function row(word: string, cls: string, label: string, changedAt = -1, sel = -1): string {
  const plain = cls.includes("start") || cls.includes("end");
  const tiles = [...word]
    .map((c, i) => {
      const match = !plain && c === GOAL[i] ? " match" : ""; // green: already in its goal spot
      return `<div class="tile${i === changedAt ? " changed" : ""}${match}${i === sel ? " sel" : ""}" data-col="${i}" style="--i:${i}">${c}</div>`;
    })
    .join("");
  return `<div class="row ${cls}">${label ? `<span class="lbl">${label}</span>` : ""}${tiles}</div>`;
}

export class Demo {
  private timers: number[] = [];
  private running = false;

  constructor(
    private box: HTMLElement,
    private ladder: HTMLElement,
    private keys: HTMLElement,
    private finger: HTMLElement,
    private caption: HTMLElement,
    private dots: HTMLElement,
  ) {
    keys.innerHTML = [...KEYS].map((k) => `<span class="key" data-k="${k}">${k.toUpperCase()}</span>`).join("");
  }

  start(): void {
    this.stop();
    this.running = true;
    this.loop();
  }

  stop(): void {
    this.running = false;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.finger.className = "finger";
  }

  private at(ms: number, fn: () => void): void {
    this.timers.push(window.setTimeout(() => this.running && fn(), ms));
  }

  private step(n: number): void {
    this.caption.textContent = CAPTIONS[n];
    [...this.dots.children].forEach((d, i) => d.classList.toggle("on", i === n));
  }

  /** At `moveAt` ms moves the finger over the element `get()` returns; taps it at `tapAt` ms. */
  private point(get: () => Element | null, moveAt: number, tapAt: number): void {
    this.at(moveAt, () => {
      const el = get();
      if (!el) return;
      const b = this.box.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      this.finger.style.transform = `translate(${r.left - b.left + r.width / 2}px, ${r.top - b.top + r.height * 0.62}px)`;
      this.finger.classList.add("show");
    });
    this.at(tapAt, () => {
      this.finger.classList.remove("tap");
      void this.finger.offsetWidth;
      this.finger.classList.add("tap");
    });
  }

  private render(rows: string): void {
    this.ladder.innerHTML = rows;
  }

  private loop(): void {
    this.timers = [];
    const tile = (col: number) => this.ladder.querySelector(`.row.active .tile[data-col="${col}"]`);
    const key = (k: string) => this.keys.querySelector(`[data-k="${k}"]`);
    const press = (k: string) => {
      const el = key(k);
      el?.classList.add("down");
      this.at(260, () => el?.classList.remove("down"));
    };

    // 1: tap the R
    this.step(0);
    this.render(row(START, "start", "START") + row(START, "active", "") + row(GOAL, "end", "GOAL"));
    this.finger.classList.remove("show");
    this.point(() => tile(2), 500, 1300);
    this.at(1400, () => this.render(row(START, "start", "START") + row(START, "active", "", -1, 2) + row(GOAL, "end", "GOAL")));

    // 2: pick T -> DATE hops down
    this.at(2300, () => this.step(1));
    this.point(() => key("t"), 2400, 3200);
    this.at(3300, () => {
      press("t");
      this.render(row(START, "start", "START") + row(MID, "step", "1", 2) + row(MID, "active", "") + row(GOAL, "end", "GOAL"));
    });

    // 3: D -> G reaches the goal
    this.at(4300, () => this.step(2));
    this.point(() => tile(0), 4300, 5000);
    this.at(5100, () => this.render(row(START, "start", "START") + row(MID, "", "1", 2) + row(MID, "active", "", -1, 0) + row(GOAL, "end", "GOAL")));
    this.point(() => key("g"), 5500, 6200);
    this.at(6300, () => {
      press("g");
      this.render(row(START, "start", "START") + row(MID, "", "1", 2) + row(GOAL, "end step", "GOAL", 0));
      this.ladder.classList.add("solved");
    });
    this.at(6700, () => this.finger.classList.remove("show"));
    this.at(8600, () => {
      this.ladder.classList.remove("solved");
      this.loop();
    });
  }
}
