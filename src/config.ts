// config.ts — release / debug switch.
//
// DEBUG = false  -> the build players get: no build number, no error codes. The leaderboard line
//                  only appears when Snapchat confirms a score.
// DEBUG = true   -> test builds: BUILD under the home buttons, every leaderboard and storage step
//                  (errors and Snapchat's replies) on screen.
// Any build can also be switched into debug from the URL with ?debug (desktop testing).
export const DEBUG = false;
export const BUILD = 2;

const params = new URLSearchParams(location.search);
export const debugOn = DEBUG || params.has("debug");

/** Dev URL flags (desktop testing only; Snapchat never passes a query string). */
export const dev = {
  /** ?day=N  play puzzle #N instead of today's. */
  day: params.has("day") ? Number(params.get("day")) : undefined,
  /** ?inset=120  simulate a top overlay of N px. */
  inset: params.get("inset"),
  /** ?carousel  draw Snapchat's Lens-carousel overlay areas on top of the game. */
  carousel: params.has("carousel"),
  /** ?fresh  ignore the saved game (start as a new player). */
  fresh: params.has("fresh"),
  /** ?noface  use the fallback host even when a Bitmoji is available (clean screenshots). */
  noface: params.has("noface"),
};

