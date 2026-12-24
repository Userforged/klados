# Klados: instructions for coding agents

Klados places the matches of a tournament and draws the lines between them, from HTML the page already holds. Three files, each with its own job:

- `CONTRACT.md`: what a page writes and what it may count on. It wins over the README, this file and the code. Read it before any work, and never change a behaviour without changing it in the same pull request. A case it does not settle: ask the maintainers, write the answer there, then code.
- `AGENTS.md`: what the code must do to keep that contract, and how to work here.
- `DECISIONS.md`: what was decided, why, and what was discarded. Read it before proposing another approach; add a dated line when a decision is taken.

## Where the project stands

Update this section when it stops being true.

- There: the engine and the first drawing, `<klados-single-bracket>`: matches placed, lines, match box, opening size, scroll by whole groups, lit edges, live updates, wrong HTML, demo page.
- Not there: zoom buttons, two fingers, one match alone, arrows from match to match with their pointed shape, movements. No npm release, no React component.
- Order of work: 1. what is not there yet, in one pull request that starts by cutting out the style floor, then the first npm release; 2. double elimination; 3. the rest: round robin, Swiss, other drawings (mirrored to the centre, circular, top-down, bottom-up…), a React wrapper.
- `main` is meant to take only pull requests whose `check` job is green.
- The look of a new drawing is chosen on images attached to its issue.

## Rules

1. **The page reads as a list without JavaScript.** The stylesheet alone positions nothing and hides nothing: every rule waits for `:state(drawn)`, set once the drawing has answered.
2. **The light DOM belongs to the page.** Never add, move, wrap or remove a node there. Write two attributes only: `style` on matches and titles, `hidden` on matches. Lines, frame and helpers live in the shadow root: a page refreshed by its server deletes whatever it does not know.
3. **Never assume a perfect tree.** In 550 real pools, 245 have matches without feeders in late rounds, 327 have several last matches, 184 have a first round that is no power of two. Never compute a place from a power of two, nor from half the previous round; to split a tree in two halves, walk back from the two sides of the final.
4. **Never read a name, a score or a winner in JavaScript.** CSS alone dresses `data-place` and `data-winner`. A result moves nothing, unless a box changes height.
5. **No state at module level** (registry, cache, counter), no `instanceof` between drawings. Some CDNs copy the core into each drawing: two copies can live on one page.
6. **What HTML or CSS can do is not coded.** Use what every current browser has had for 12 months; something newer only where its absence costs nothing, as with `hidden="until-found"`. The compiler refuses JavaScript newer than ES2025. The linter refuses most of the CSS newer than the year named in `biome.json` (`useBaseline`): `2025` until the end of December 2027, then `2026`, and so on. A green lint proves nothing for the CSS written in `src/core/sheet.ts`, nor for some functions and container queries (`if()`, `sibling-index()`, `scroll-state()`): check those by hand.
7. **No runtime dependency, and a ceiling on the weight**, held by a test: 8 kB for the engine, 1.75 kB for a drawing, JavaScript, gzipped. They are alarms, not targets: clear code comes first.
8. **One engine.** A framework gets a thin wrapper around the element, never its own drawing code.

## Shape of the code

Three floors, each ignoring the one above:

| Floor | Decides | Where |
|---|---|---|
| Engine | reading the page, the rounds on screen, size, scroll, edges, match box | `src/core.ts`, `src/core/`, `src/core.css` |
| View | the place of each match, the groups, the path of the lines | `src/single/bracket.ts`, `src/single/bracket.css` |
| Style | how a view and its controls look | none yet: its pieces wait in `src/core.css`, `src/core/sheet.ts` (lit edge, font, stroke) and `elbow()` |

```text
src/core.ts                the public door: what a drawing may import, and nothing else
src/core/read.ts           HTML in; rounds, matches, links and faults out
src/core/screen.ts         KladosElement and define(): what is on screen, size, stops, the visitor's place, order of a redraw
src/core/place.ts          the only code that writes on the page's elements: places, `hidden`
src/core/sheet.ts          the CSS inside the shadow root: frame, two scrolls, lines, lit edges
src/core/scroll.ts         one direction of the scroll: where it is, when it rests
src/core/watch.ts          the observers: when to redraw
src/core/gestures.ts       finger, wheel, keys; the edge they push past
src/core.css               on the page's elements: the match box, matches off screen
src/<format>/<view>.ts     one drawing: its rows, its answers to the engine, its registration
src/<format>/<view>.css    starts with @import "../core.css"; opened wrappers, centring, titles, leftovers
demo/                      demo page; brackets.js writes brackets of any size for it and for the tests
test/*.test.ts             geometry and weight, run by Node
test/*.browser.ts          real browsers, run by Playwright
```

- Tag, source and import share their words: `klados-single-bracket`, `src/single/bracket.ts`, `@userforged/klados/dist/single/bracket.js`. A second style of a view adds a third word to the tag.
- A drawing extends `KladosElement` and answers three questions:
  - `layout(screen)`: CSS declarations, for the board, the band behind the titles, each match and title shown, each round and each group. A match it leaves out is hidden.
  - `lines(screen, pen)`: one SVG path, from the boxes that `pen.box()` measures.
  - `sections`: the words of `data-section` it knows, none by default.
- The engine never knows a row: it sets marks where the drawing says a round or a group stands, and measures them. A drawing never scrolls nor listens to a gesture.
- What places the matches is a pure function (`rows()` in `src/single/bracket.ts`), without DOM: that is what lets Node test it.
- `core.ts` is public: third parties build drawings on it from their own package, with their own tag. Keep it small, a change there is a breaking change.

### Placing an elimination tree

This method gave no overlap, no match off centre and no line through a box on about 550 real pools. `rows()` counts in half rows (a match takes two, a title inside the drawing one) and works on one screen at a time: a feeder in a round already passed does not count.

- **Groups**: a match on screen whose next match is not on screen heads a group. All groups take the height of the tallest, so that the scroll stops every so many rows.
- **Shared by halves**: from the head back, a match with two feeders gives half of its rows to each, first side above; with a single one, all of them. A match then stands at the mean of its feeders, whatever the shape of the tree.
- The matches of the next rounds follow at the mean of their feeders, below what their column already holds. One that ends up below the last group stays hidden until its round is on screen.
- **Matches for places** (`forPlaces()`) are trees of their own. Each goes down by the fewest half rows that leave it, titles included, under what stands in its columns, the lines that cross them included. They belong to the last group; when they need more room, every group grows.
- **Different heights**: rows are equal (`1fr`), as tall as the tallest box. A height per row left 22 parents out of 33 off centre.

For the double elimination, not written yet:

- `read()` checks the word of `data-section` but does not keep it: ranks, columns and the test « same round or later » are common to all rounds. `CONTRACT.md` § 4 and § 5 want them per section.
- **Grand final**: a match outside the losers' section fed by one inside it, and any match fed by a grand final. Its column comes after the last column of both sides, on the row of the winners' final, or of the losers' final when there is no winners' side. Its rank cannot decide: in 168 pools out of 179, the losers' final has the same rank or a higher one. Both its lines are drawn.
- Both drawings will need `rows()`, and a drawing never imports another one: it then moves behind `core.ts` (see the build traps).

### Keeping the contract in the browser

- **What Klados owns is `!important`, inside `@layer klados`**: that beats the site's unlayered CSS, its `!important` included, which a layer alone loses to. Mark only what an ordinary rule of a site breaks. The places are written inline with the same priority, which also tells them from the site's own inline style, never to be touched.
- **Observers**: the one on the content ignores `style` and `hidden` on anything but matches and titles, and drops its own records at the end of a redraw (`takeRecords()`), or Klados reacts to itself. The one on sizes ignores a size the last drawing left, and redraws at the next frame, or Safari reports a loop to the site.
- **Sizes against content**: once drawn, the tag has `contain: inline-size`, or it widens a flexible container. How many rounds are on screen is chosen again only when the width of the tag, of a match or of the gap changes, or the number of rounds or matches. The height of the window alone redraws nothing: on a phone, the address bar would make the drawing jump. At zero width (closed tab) nothing is drawn; the size that comes back starts it.
- **A page that scales the drawing** (a dialog that grows): measure through `#ruler()`, which takes out that scale and the drawing's own `zoom`.
- **Settings** may be set above the tag: give defaults with `var(--klados-…, default)`, never by declaring the property on the tag. `getComputedStyle` returns them as written (`calc(2rem + 1px)`): the hidden `.probe` gives them in pixels, and its size signals a change, which no mutation does.
- **Scroll**: `.across` goes sideways, `.down` inside it goes up and down, so one gesture moves in one direction only. `.across` holds three positions at most: the round before, this one, the next. Only once at rest on another round does the engine redraw around it: earlier, what is left of the movement carries the new drawing one round too far. Never under a finger or a turning wheel. A redraw made during a scroll, because the page changed, turns the stops off until the scroll and the gesture are over (`loosen()`, `tighten()`), or browsers jump to the nearest one. While the wheel turns one way, the other direction is locked: a turn is never quite straight.
- **Matches off screen** are `hidden="until-found"`: the browser's search and links reach them, and `beforematch` tells the engine to go there. Never `display: none` where that value is known. A link, the search or the Tab key may leave the match beside the frame: `#goTo()` has the last word.
- **The visitor's place** is kept by the identifier of the first match on screen, since a page may replace every element at once. If it has left the page, the match now at the same place takes over. Groups are measured again once zoomed: browsers round otherwise, and the error adds up from group to group.
- **Keyboard and names**: `.down` has `tabindex="0"`, Safari does not focus a scroll by itself. The frame is `direction: ltr`; the slot gets the page's direction back, or right-to-left names break. `ElementInternals` gives the tag the role `region`, which `aria-label` needs, without an attribute.
- **Wrong HTML**: link by identifier but place by element, since duplicates are placed too. What is left out flows below the rows, because `.body` holds every cell of the grid. Warn once per fault, not at each redraw.

### Adding a drawing

1. `src/<format>/<view>.ts`: export the layout function and the class, declare the tag in `HTMLElementTagNameMap`, call `define()`, which does nothing when the name is taken.
2. Its `.css`, its geometry and browser tests, its weight in `test/weight.test.ts`, its brackets on the demo page, its tag in `CONTRACT.md` and `README.md`, a line in `CHANGELOG.md`.

`package.json` does not change: the export patterns cover new files. Keep exactly one folder between `dist/` and the drawing, or `sideEffects` misses it and bundlers drop the import.

**Adding a format** starts with its attributes in `CONTRACT.md`, agreed with the maintainers, before any code. For round robin and Swiss, read `@react-brackets/core` (MIT) first.

## Commands

Without Node on the host, use the image named in `.github/workflows/ci.yml`:

```sh
docker run --rm -v "$PWD":/work -w /work mcr.microsoft.com/playwright:v1.66.1-noble sh -c 'npm ci --ignore-scripts && npm run lint && npm run build && npm test'
```

- `npm run demo` serves the repository on port 8000; the README says how to open it from a container. `npm test` starts the same server: it fails when the port is taken.
- Rootless Docker: no `-u` flag, the container's root is already you. With ordinary Docker, the files it creates belong to root.
- Build before `npm test` and before the demo: weight, browsers, `publint` and the demo page read `dist/`. Geometry alone needs no build: `node --test test/rows.test.ts`.
- `main` is built and put online at each merge, with the demo page: <https://userforged.github.io/klados/>.
- When a browser test fails in CI, the run keeps its images: artifact `test-results`.
- `npm run lint` only checks; `npx biome check --write` fixes. `tsc` covers `src/` only: a type error in a test goes unnoticed.
- `@playwright/test` and the image tag in the workflow carry the same version: change both together. Dependabot leaves them out, and brings the rest in at most two pull requests a month, npm security fixes aside.
- `.npmrc` refuses package versions less than 7 days old: that is usually why an install finds no matching version.

## Tests

- **Geometry** (`rows.test.ts`): rules, not coordinates, on every view of 1,500 random brackets: no overlap, no line through a box on screen, each match at the mean of its feeders, none cut by the next group, places under the bracket.
- **Arithmetic**: on complete brackets of every size from 2 to 128, the counts of `CONTRACT.md` § 9 hold for what is drawn (matches, columns, lines). Never use them to refuse or complete a bracket.
- **Browser** (`bracket.browser.ts`), in three engines: the boxes really drawn, round by round; list readable without JavaScript; nothing written but `style` and `hidden`; each row of the contract's table of wrong HTML that the drawing can meet; content added, removed, replaced, `style` erased; a result that moves nothing; nothing written at rest; panels, scales and settings of the page around; one screenshot per drawing.
- **Nothing cut**: a drawing 0.02 px too short erased the bottom border of its last matches while every overlap check was green. The height of the frame is rounded up: keep it so.
- **Screenshots** are made and compared only in the Playwright image, fonts differ elsewhere: `npx playwright test --update-snapshots`, then look at the image before committing it.
- A test reads the shadow root by `.frame`, `.across`, `.down`, `.group` and `path`: renaming one breaks it. It goes from round to round, since the scroll holds three positions. Only Chromium lets a test move a finger.
- Players in examples, tests and screenshots are pop-culture characters (Goku, Batman, Pikachu, Frieren…), never real players.

## Build and import traps

- The engine ships as one file: the build joins `src/core.ts` and what it imports into `dist/core.js`, then deletes `dist/core/*.js`. A drawing imports `../core.ts` only: an import from `../core/` works in the tests on the source and is a dead link once built.
- Between source files, import by relative path with the `.ts` extension. Importing `@userforged/klados/…` from inside the package breaks the plain script tag.
- No dynamic `import()`, and output in `.js`, never `.mjs`: Symfony AssetMapper leaves dead links otherwise. It also ignores `exports` for CSS and asks for `dist/<format>/<view>.css`: the layout of `dist/` is public.
- The modules must load in Node: extend `globalThis.HTMLElement ?? class {}`, touch no browser global at import time without a guard.

## Release

1. A pull request bumps the version (`npm version <level> --no-git-tag-version`) and `CHANGELOG.md`. It is squashed: tag the commit on `main`, `v` plus the version.
2. The tag runs the checks, then CI sends the package to npm's staging area. A maintainer approves it with two-factor authentication.

- The very first version is published by hand: npm accepts a trusted publisher only for a package that exists. The trust names the file `ci.yml` and the environment `npm`: renaming either breaks releases. It expires without a successful release within 48 hours.
- Create the `npm` environment on GitHub, with a required reviewer, before the first tag: GitHub creates a missing one without any protection. Never tag the version published by hand, CI would send it again.
- The job that holds the publishing identity installs no dependency, and actions are pinned by commit hash. Keep both.

Do not add a `CLAUDE.md`: Claude Code would read it instead of this file.
