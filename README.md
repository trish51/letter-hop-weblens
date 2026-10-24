<p align="center">
  <img src="docs/icon.png" width="140" alt="Letter Hop icon: Hopper the frog sitting on a lily pad in a sunny pond" />
</p>

<h1 align="center">Letter Hop</h1>

<p align="center">
  <b>A daily word-ladder puzzle on a sunny lily pond, right inside Snapchat.</b><br />
  Built as a Snapchat <b>Web Lens</b> for the Web Lens Game Challenge.
</p>

<p align="center">
  <b><a href="https://www.snapchat.com/lens/5157a641318c4753aaa05a826552db09">▶ Play Letter Hop on Snapchat</a></b>
</p>
<p align="center">
  <img src="docs/snapcode.png" width="180" alt="Snapcode for Letter Hop: scan in Snapchat to play" /><br />
  <i>Scan with the Snapchat camera to play.</i>
</p>

<p align="center">
  <img src="docs/preview.gif" width="270" alt="Gameplay: the home screen, the animated how-to, a daily puzzle from BOIL to LADY with a wrong word and a hint, the results card, then a practice puzzle on the sunset pond" />
  <br /><sub><a href="docs/preview.mp4">Watch the full 30-second gameplay video (MP4, 720×1280)</a></sub>
</p>

## How it plays

Get from the **start word** to the **goal word** by changing **one letter at a time**. Every hop has to be a real 4-letter word.

**Tap a letter** on your word, then **tap its new letter** on the keyboard. The new word drops into your ladder: the letter you changed shows **yellow**, and any letter already in its goal spot shows **green**, so you can watch the green fill up as you get closer. Finish in as few hops as you can: **par** is the shortest ladder there is.

- **One puzzle a day.** Everyone gets the same start and goal words, and a new pair arrives at midnight UTC.
- **Live score:** you start at 100, −10 for each hint and each hop over par (never below 10), plus a speed bonus of up to +20 that drains over the first 3 minutes. The score at the top is what you'd get if you finished right now, and a "−10" floats up whenever something costs points.
- **Ladder Points:** your daily scores add up, and that running total goes to the Lens's **Snapchat leaderboard**.
- **Streaks:** solve on consecutive days to build your 🔥 streak.
- **Hints (3 per puzzle):** the first hint lights up the letter to change, and a second one on the same word lights up its new letter. Hints follow a shortest path from wherever you are, whatever route you took. **Undo** takes back your last hop.
- **Practice:** unlimited extra puzzles on a sunset pond, so it never feels like the daily. They don't touch your points. They come from a separate pool of 2,000 pairs dealt in a shuffled order per player, so nothing repeats until you've played them all, and practice never shows a daily pair.
- **Hopper the frog** hosts: he hops on good words, shakes on wrong ones and parties when you solve. Tap him on the home screen.
- **Your Bitmoji** sits next to your stats and celebrates with you on the results card.
- **Saved progress:** points, streaks, history and an unfinished daily are kept with Snapchat's storage.

## Screenshots

| Home | How to play | First puzzle | Mid-puzzle | Not a word |
|:---:|:---:|:---:|:---:|:---:|
| <img src="docs/screens/01-home.png" width="150" alt="Home screen with the animated Letter Hop logo, Hopper and the Daily button" /> | <img src="docs/screens/02-how-to-play.png" width="150" alt="Animated how-to: tapping a letter on DARE" /> | <img src="docs/screens/03-play-start.png" width="150" alt="First puzzle, with Hopper coaching: tap a letter to change it" /> | <img src="docs/screens/05-play-mid.png" width="150" alt="A ladder in progress, the word being edited shown large" /> | <img src="docs/screens/04-invalid.png" width="150" alt="An invalid word shaking red" /> |

| Hint | Solved | Results | Home, daily completed | Practice |
|:---:|:---:|:---:|:---:|:---:|
| <img src="docs/screens/05b-hint.png" width="150" alt="A hint lighting up the letter to change and its new letter on the keyboard" /> | <img src="docs/screens/06-solve.png" width="150" alt="The solved ladder turning green with confetti" /> | <img src="docs/screens/07-solved.png" width="150" alt="Results card: Par, hops, time, streak, points, breakdown and path" /> | <img src="docs/screens/08-home-solved.png" width="150" alt="Home screen with the Daily button marked Completed" /> | <img src="docs/screens/09-practice-solved.png" width="150" alt="Practice results with Next word and Home" /> |

## Built with

- **TypeScript + DOM/CSS**, with a **Canvas 2D** pond backdrop, bundled with **Vite**. No game engine, no images: the pond, Hopper and the icon are all drawn in code. The whole Lens is about 270 KB.
- **Snapchat Web Lens API** (`@snap/web-lens-api` 0.1.2) for the leaderboard, Bitmoji and storage. Every call fails soft, so the game also runs in a normal browser.
- **Word data built offline:** `scripts/build_words.mjs` filters the public-domain ENABLE list to 4-letter words, ranks them by how common they are (SCOWL), removes offensive words, and uses a breadth-first search to find each puzzle's par and its shortest route.

## Word data

`npm run words` rebuilds `src/generated/words.json` from `data/source`:

| Output | What |
|---|---|
| **Allowed words** | 3,859 four-letter words accepted as hops: ENABLE plus common modern words from SCOWL |
| **Start/goal words** | 670 common, family-friendly words |
| **Daily pairs** | 400 pairs with par 4–7, every letter different between start and goal, and a par-length route made only of common words (so hints never show an obscure word) |
| **Practice pairs** | 2,000 pairs with par 3–6, never overlapping the daily list |

`scripts/blocklist.mjs` keeps offensive and adult words out entirely (plus every 4-letter word in the LDNOOBW list), and keeps borderline words accepted as hops but never shown as a start word, goal word or hint.

## Develop

```bash
npm install
npm run dev        # visit the network URL on your phone
npm test           # headless Playwright run of the built Lens (add --shots to refresh docs/screens)
npm run zip        # builds dist/ and writes letter-hop-weblens.zip (index.html at the zip root)
npm run words      # rebuild the word lists and puzzles
```

Other scripts:

- **Preview build:** `npx vite build --config vite.preview.config.ts` makes a single-file build with dev tools, for sharing a playable preview.
- **Videos:** `node scripts/record.mjs` records the gameplay video and the Lens preview clip from the preview build into `art/video`.
- **Icon:** `node scripts/make_icon.mjs` renders `art/icon/lens-icon-512.png`.

### Release vs debug

Set `DEBUG` in `src/config.ts`:

- **`false` (release):** players see only today's puzzle and a "Leaderboard best" line when Snapchat confirms a score.
- **`true`:** shows the build number, every leaderboard and storage step, the puzzle number, and ◀ ▶ buttons to step between dailies.

The dev URL flags (`?debug`, `?day=N`, `?skipintro`) only exist in the dev server and the preview build. `npm run zip` compiles them out, so nothing a player can do turns dev mode on.

Other flags:
- `?carousel` draws the areas Snapchat's Lens carousel covers.
- `?inset=120` simulates a top overlay.
- `?fresh` starts as a new player.
- `?noface` hides the Bitmoji.

## Layout

| File | What |
|---|---|
| `src/main.ts` | Game flow: home, play, results, practice, coaching, saving, leaderboard |
| `src/game.ts` | Pure ladder rules: valid hops, undo, hints, scoring |
| `src/words.ts` | Word list, ladder graph, BFS, daily and practice puzzles, hints |
| `src/demo.ts` | The animated how-to |
| `src/host.ts` | Hopper: speech bubble, reactions, tap animation |
| `src/bg.ts` | The pond backdrop (canvas) |
| `src/snap.ts` | Web Lens API: storage, leaderboard, Bitmoji (all fail soft) |
| `src/audio.ts` | Synthesized sound effects |
| `src/config.ts` | Release / debug switch and build number |
| `scripts/` | Word build, blocklist, tests, zip, video recorder, icon |

## Credits

- **Words:** [ENABLE](https://github.com/dolph/dictionary) (public domain) and [SCOWL](http://wordlist.aspell.net/) by Kevin Atkinson (licence in `data/source/SCOWL-Copyright.txt`). Offensive-word filter: [LDNOOBW](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words) (CC BY 4.0).
- **Fonts:** Fredoka and Nunito (SIL Open Font License), bundled from npm `@fontsource`.
