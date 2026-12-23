# Klados: instructions for coding agents

Klados places the matches of a tournament and draws the lines between them, from HTML the page already holds. Three files, each with its own job:

- `CONTRACT.md`: what a page writes and what it may count on. It wins over the README, this file and the code. Read it before any work, and never change a behaviour without changing it in the same pull request. A case it does not settle: ask the maintainers, write the answer there, then code.
- `AGENTS.md`: what the code must do to keep that contract, and how to work here.
- `DECISIONS.md`: what was decided, why, and what was discarded. Read it before proposing another approach; add a dated line when a decision is taken.

## Where the project stands

Update this section when it stops being true.

- Only the tooling exists: no `src/`, no `test/`, no `CHANGELOG.md`, no npm release, no React component. The paths below are the shape to build.
- `npm run build` and `npm test` fail for lack of input, and `main` is meant to take only pull requests whose `check` job is green. So the first pull request must bring the first drawing whole: module, stylesheet, geometry test, browser test.
- Order of work: 1. single elimination, left to right; 2. double elimination; 3. the rest: round robin, Swiss, other drawings (mirrored to the centre, circular, top-down, bottom-up…), a React wrapper.
- The look of a new drawing is chosen on images attached to its issue. The first one is the exception: its look is the contract's defaults, shown on a demo page in its pull request.

## Rules

1. **The page reads as a list without JavaScript.** The stylesheet alone positions nothing and hides nothing: if the script fails, the bracket must still show.
2. **The light DOM belongs to the page.** Never add, move, wrap or remove a node there, nor write a class or an attribute other than `style`. Lines, scroll container and helpers live in the shadow root: a page refreshed by its server deletes whatever it does not know.
3. **Never assume a perfect tree.** In 550 real pools, 245 have matches without feeders in late rounds, 327 have several last matches, 184 have a first round that is no power of two. Never compute a place from a power of two, nor from half the previous round; to split a tree in two halves, walk back from the two sides of the final.
4. **Never read a name, a score or a winner.** A result moves nothing, unless a box changes height.
5. **No state at module level** (registry, cache, counter), no `instanceof` between drawings. Some CDNs copy the core into each drawing: two copies can live on one page.
6. **No runtime dependency, light by design.** Target: under 2 kB gzipped per drawing, core included.
7. **One engine.** A framework gets a thin wrapper around the element, never its own drawing code.

## Shape of the code

```text
src/core.ts                  types, reading the HTML, measuring, lines, base element, define()
src/core.css                 rules shared by the drawings
src/<format>/<drawing>.ts    one pure layout function, one element class, its registration
src/<format>/<drawing>.css   starts with @import "../core.css"
test/*.test.ts               geometry and weight, run by Node
test/*.browser.ts            real browsers, run by Playwright
```

- Tag, source and import share the same two words: `klados-single-classic`, `src/single/classic.ts`, `@userforged/klados/dist/single/classic.js`.
- The layout function is pure: matches with their measured heights in, positions and lines out, no DOM. That is what lets Node test it.
- `core` is public: third parties build drawings on it from their own package, with their own tag. Keep it small, a change there is a breaking change.

### Placing an elimination tree

This method gave no overlap and no line through a box on about 550 real pools:

- A feeder counts only if it is present, named by `data-winner-of`, and in the same section. The grand final is the exception: it is placed apart (below), and both its lines are drawn.
- Start from the matches that feed nobody, in page order, and walk back, first side first. A match without feeders takes the next free row, any other sits at the mean of its feeders.
- Do not go round by round: a late match without feeders then lands on a row that a fed one also gets.
- **Grand final**: a match outside the losers' section fed by one inside it, and any match fed by a grand final. Its column comes after the last column of both sides, on the row of the winners' final, or of the losers' final when there is no winners' side. Its rank cannot decide: in 168 pools out of 179, the losers' final has the same rank or a higher one.
- Different heights: giving every row the height of the tallest box keeps each parent centred, on a taller page. Letting each row take its own height left 22 parents out of 33 off centre.

### Keeping the contract in the browser

- **Owned properties** (`position`, `inset`…) must beat the site's unlayered CSS, which `@layer klados` alone loses to. Write them inline with `style.setProperty(name, value, 'important')`, since a site's own `!important` beats a plain inline style, only on the matches and titles you place, and leave the site's other inline declarations alone.
- **Redrawing**: a `MutationObserver` on added and removed nodes, the five attributes and `style` (a refresh may erase it), then `takeRecords()` after writing, or it reacts to itself. A `ResizeObserver` on matches and titles catches text, fonts and containers. Heights are zero in a closed tab: draw when they come back.
- **Settings** may be set above the tag: give defaults with `var(--klados-…, default)`, never by declaring the property on the tag. `getComputedStyle` returns them as written (`calc(2rem + 1px)`). A hidden box in the shadow root, sized with the gaps and observed, gives pixels and also signals a change of setting, which no mutation does.
- **Scrolling**: the scroll container needs `tabindex="0"`, Safari does not focus it by itself. It is `direction: ltr`; give the slotted content the page's direction back, or right-to-left names break.
- **`aria-label`** on the tag has no valid role to name: set `role` to `region` through `ElementInternals`, which writes no attribute.
- **Wrong HTML**: key matches by element, not by identifier, since duplicates are placed too. Matches left out stay in the flow, below the height of the drawing. Warn once per fault, not at each redraw.

### Adding a drawing

1. `src/<format>/<drawing>.ts`: export the layout function and the class, declare the tag in `HTMLElementTagNameMap`, call `define()`, which does nothing when the name is taken.
2. Its `.css`, its geometry and browser tests, its tag in `CONTRACT.md` and `README.md`, a line in `CHANGELOG.md`.

`package.json` does not change: the export patterns cover new files. Keep exactly one folder between `dist/` and the drawing, or `sideEffects` misses it and bundlers drop the import. A drawing never imports another one: shared code goes to `core`.

**Adding a format** starts with its attributes in `CONTRACT.md`, agreed with the maintainers, before any code. For round robin and Swiss, read `@react-brackets/core` (MIT) first.

## Commands

Without Node on the host, use the image named in `.github/workflows/ci.yml`:

```sh
docker run --rm -v "$PWD":/work -w /work mcr.microsoft.com/playwright:v1.66.1-noble sh -c 'npm ci --ignore-scripts && npm run lint && npm run build && npm test'
```

- Rootless Docker: no `-u` flag, the container's root is already you. With ordinary Docker, the files it creates belong to root.
- Build before `npm test`: the weight, browser and package checks read `dist/`. Geometry alone needs no build: `node --test test/layout.test.ts`.
- `npm run lint` only checks; `npx biome check --write` fixes. `tsc` covers `src/` only: a type error in a test goes unnoticed.
- `@playwright/test` and the image tag in the workflow carry the same version: change both together.
- `.npmrc` refuses package versions less than 7 days old: that is usually why an install finds no matching version.

## Tests

- **Arithmetic**: on complete brackets of every size from 2 to 128, the counts of `CONTRACT.md` § 9 hold for what is drawn (matches, columns, lines). Never use them to refuse or complete a bracket.
- **Nothing cut**: a drawing 0.02 px too short erased the bottom border of its last matches while every overlap check was green. Round the size of the drawing up, and test that no match goes past it.
- **Geometry**: check rules, not only coordinates. Every match has a finite position; no two boxes overlap; no line crosses a foreign box or goes backwards; the order rules of the contract hold. Use each irregular shape of the contract, with boxes of different heights.
- **Browser**: list readable without JavaScript; each row of the contract's table of wrong HTML; content added, removed, replaced, `style` erased; a result that moves nothing; keyboard scrolling; one screenshot per drawing.
- **Screenshots** are made and compared only in the Playwright image, fonts differ elsewhere: `npx playwright test --update-snapshots`, then look at each image before committing it.
- Players in examples, tests and screenshots are pop-culture characters (Goku, Batman, Pikachu, Frieren…), never real players.

## Build and import traps

- Between source files, import by relative path with the `.ts` extension. Importing `@userforged/klados/…` from inside the package breaks the plain script tag.
- No dynamic `import()`, and output in `.js`, never `.mjs`: Symfony AssetMapper leaves dead links otherwise. It also ignores `exports` for CSS and asks for `dist/<format>/<drawing>.css`: the layout of `dist/` is public.
- The modules must load in Node: extend `globalThis.HTMLElement ?? class {}`, touch no browser global at import time.

## Release

1. A pull request bumps the version (`npm version <level> --no-git-tag-version`) and `CHANGELOG.md`. It is squashed: tag the commit on `main`, `v` plus the version.
2. The tag runs the checks, then CI sends the package to npm's staging area. A maintainer approves it with two-factor authentication.

- The very first version is published by hand: npm accepts a trusted publisher only for a package that exists. The trust names the file `ci.yml` and the environment `npm`: renaming either breaks releases. It expires without a successful release within 48 hours.
- Create the `npm` environment on GitHub, with a required reviewer, before the first tag: GitHub creates a missing one without any protection. Never tag the version published by hand, CI would send it again.
- The job that holds the publishing identity installs no dependency, and actions are pinned by commit hash. Keep both.

Do not add a `CLAUDE.md`: Claude Code would read it instead of this file.
