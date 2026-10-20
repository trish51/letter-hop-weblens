// game.ts — pure ladder rules and scoring (no DOM), so they can be tested on their own.
import { Puzzle, isWord, diff, tierOf, hintFrom } from "./words";

export type StepResult = "ok" | "solved" | "notword" | "same" | "notone" | "repeat";

export interface Ladder {
  puzzle: Puzzle;
  /** Words played after the start word. The last one is the end word once solved. */
  steps: string[];
  hints: number;
  /** Time spent on this puzzle while the game was visible. */
  elapsedMs: number;
  solved: boolean;
}

export function newLadder(puzzle: Puzzle): Ladder {
  return { puzzle, steps: [], hints: 0, elapsedMs: 0, solved: false };
}

export const current = (l: Ladder): string => l.steps[l.steps.length - 1] ?? l.puzzle.start;

export function tryStep(l: Ladder, word: string): StepResult {
  if (l.solved) return "same";
  const cur = current(l);
  const d = diff(cur, word);
  if (d === 0) return "same";
  if (d !== 1) return "notone";
  // SOFT words are valid steps; HARD-blocked words are simply not in the list.
  if (!isWord(word) || tierOf(word) === undefined) return "notword";
  if (word !== l.puzzle.end && (word === l.puzzle.start || l.steps.includes(word))) return "repeat";
  l.steps.push(word);
  if (word === l.puzzle.end) {
    l.solved = true;
    return "solved";
  }
  return "ok";
}

export function undo(l: Ladder): string | undefined {
  if (l.solved) return undefined;
  return l.steps.pop();
}

/** Plays the next word on a shortest path for the player. Undefined = no way on from here (undo first). */
export function useHint(l: Ladder): { word: string; result: StepResult } | undefined {
  if (l.solved) return undefined;
  const used = new Set([l.puzzle.start, ...l.steps]);
  const word = hintFrom(current(l), l.puzzle.end, used);
  if (!word) return undefined;
  l.hints++;
  return { word, result: tryStep(l, word) };
}

// ---------- scoring ----------

export const SCORE = {
  base: 100,
  perExtraStep: 10,
  perHint: 15,
  min: 10,
  /** Time bonus: +MAX_BONUS for an instant solve, falling to 0 at BONUS_SECONDS. */
  maxBonus: 20,
  bonusSeconds: 180,
};

export interface ScoreBreakdown {
  base: number;
  extraSteps: number;
  overPar: number; // points lost
  hints: number; // points lost
  timeBonus: number;
  total: number;
}

export function score(l: Ladder): ScoreBreakdown {
  const extraSteps = Math.max(0, l.steps.length - l.puzzle.par);
  const overPar = extraSteps * SCORE.perExtraStep;
  const hints = l.hints * SCORE.perHint;
  const secs = l.elapsedMs / 1000;
  const timeBonus = Math.max(0, Math.round(SCORE.maxBonus * (1 - secs / SCORE.bonusSeconds)));
  const total = Math.max(SCORE.min, SCORE.base - overPar - hints) + timeBonus;
  return { base: SCORE.base, extraSteps, overPar, hints, timeBonus, total };
}
