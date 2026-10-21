// config.ts — release / debug switch.
//
// DEBUG = false  -> the build players get: no build number, no error codes. The leaderboard line
//                  only appears when Snapchat confirms a score.
// DEBUG = true   -> test builds: BUILD under the home buttons, every leaderboard and storage step
//                  (errors and Snapchat's replies) on screen.
//
// DEV TOOLS (?debug and ?day=N in the URL) only exist in test builds: the dev server (npm run dev)
// and the single-file preview (vite.preview.config.ts). The Lens build (npm run zip) compiles them
// out (__DEV_TOOLS__ = false), so with DEBUG = false nothing a player can do turns dev mode on.
export const DEBUG = false;
export const BUILD = 7;

declare const __DEV_TOOLS__: boolean;
export const DEV_TOOLS = __DEV_TOOLS__;

const params = new URLSearchParams(location.search);
export const debugOn = DEBUG || (DEV_TOOLS && params.has("debug"));

/** Dev URL flags (desktop testing only; Snapchat never passes a query string). */
export const dev = {
  /** ?day=N  play puzzle #N instead of today's. */
  day: DEV_TOOLS && params.has("day") ? Number(params.get("day")) : undefined,
  /** ?inset=120  simulate a top overlay of N px. */
  inset: params.get("inset"),
  /** ?carousel  draw Snapchat's Lens-carousel overlay areas on top of the game. */
  carousel: params.has("carousel"),
  /** ?fresh  ignore the saved game (start as a new player). */
  fresh: params.has("fresh"),
  /** ?noface  use the fallback host even when a Bitmoji is available (clean screenshots). */
  noface: params.has("noface"),
  /** ?skipintro  (test builds) skip the how-to and first-play coaching, for recordings. */
  skipintro: DEV_TOOLS && params.has("skipintro"),
};

