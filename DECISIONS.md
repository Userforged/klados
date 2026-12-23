# Decisions

One line per decision: what, why, what was discarded. Newest at the end of each section. « Measured » means tried on real brackets or in real browsers before the first commit. A decision changes by a new dated line, not by a silent edit.

## Origin

- **2026-12-23, a library of its own.** Klados was born for Éphémère, an events platform and its first user. Nothing in it may depend on that site: its needs come in through `CONTRACT.md`, like anyone's.
- **2026-12-23, build rather than adopt.** About 50 npm packages were examined. None takes the page's own HTML, offers drawings as separate modules, and handles irregular brackets with good semantics. The closest, `@react-brackets/core` (MIT), computes positions only, and its layout collided on a real double elimination without explicit byes. Discarded: building on it (the useful part is about 100 lines), contributing to it, forking. To be read again for round robin and Swiss.
- **2026-12-23, MIT.** The least friction for users. Discarded: Apache-2.0 (duty to state changes), MPL-2.0 (questions from cautious users).
- **2026-12-23, scoped name `@userforged/klados`.** No confusion with a similar name, room for a second package.

## Shape

- **2026-12-22, positions computed by JavaScript in the browser.** Only the browser knows the height of a match. Discarded: computing them on the server; CSS alone, which needs each round to be half of the previous one; CSS anchor positioning, too recent to be the only means.
- **2026-12-22, matches in the light DOM, lines in the shadow root.** The site styles its matches with its own CSS. Measured: lines inserted in the light DOM disappeared at the first refresh by a server component, and stayed in the shadow root. Discarded: everything in the shadow root, which closes the matches to the site's CSS.
- **2026-12-23, HTML in, no JSON.** The page is readable without JavaScript, by search engines and screen readers, and any backend can write it. Discarded: a data property, the habit of most packages, which leaves the page empty without JavaScript.
- **2026-12-23, two axes, one tag and one module per drawing.** Format says who meets whom, drawing how it looks. The server knows which one it shows, so the page names one file. Measured: drawn after about 200 ms, against 514 ms when a loader chooses in the browser. The bytes saved are small today, about 180; the split is made now because leaving a single file later would break every user. Discarded: a `drawing` attribute with a registry (state shared between copies of the core), one package per format, one file for everything.
- **2026-12-23, third parties can add a drawing from their own package.** Hence a public `core` and no closed list of drawings.
- **2026-12-23, a React wrapper later, never a second engine.** A courtesy to React users, in a file of its own, with React as an optional peer dependency.

## Contract

- **2026-12-23, a bye leaves no trace, but the origin of its player stays.** In 550 real pools, 3,606 sides hold a player who had lost, then had no opponent. Written « without origin », they would read as newcomers, and the arithmetic of the bracket would be wrong.
- **2026-12-23, the arithmetic is given, not enforced.** It holds on every generated bracket of 2 to 128 players. On the same real pools: one defeat per match, never more than two per player, `N − 2` matches on the losers' side of all 181 complete double eliminations. But 363 pools stop before a grand final, and 227 receive players straight into the losers' side: refusing what is not « complete » would refuse most real pools.
- **2026-12-23, tried blind before the first line of code.** One agent wrote pages from `CONTRACT.md` alone, another an engine from `CONTRACT.md` alone. Joined untouched: 22 pages, 20 of them real brackets up to 188 matches, every line present and no overlap in Chromium, Firefox and WebKit. Both reported the same three weak sentences on the grand final and the order, since rewritten.
- **2026-12-23, eight custom properties, about the drawing only.** Same name, same meaning in every drawing. Discarded for now: dashed lines, and a colour for the winner's path, which would make Klados read results.
- **2026-12-23, the height of a match is measured, its width is a setting.** With a fixed height, taller matches overflowed onto their neighbours. The default of `11.25rem` cut 13 names out of 794 in real pools; `8rem` cut 154.
- **2026-12-23, the losers' side is written, not guessed (`data-section`).** In the first round of the losers' side both players come from a defeat, exactly as in a match for third place.
- **2026-12-23, byes are not written.** Showing them added 26 empty boxes to one real pool. Discarded: filler matches, which other packages need to keep a regular tree.
- **2026-12-23, wrong HTML never hides a match.** The page shows what it can and warns in the console; an origin that is absent is normal, since that is how a bracket is cut.
- **2026-12-23, no method, no event.** The element watches its content and draws again. A page refreshed by any tool then needs no code for Klados.
- **2026-12-23, the tag scrolls sideways by itself.** The page around it does not move.
- **2026-12-23, `blocking="render"` against the jump at load.** Browsers paint before modules run, even preloaded ones. Measured in Chromium: layout shift from 0.25 to 0.002, for a later first paint. Discarded: reserving the height in CSS from a number of rows, impossible once heights are measured; hiding the tag until it is defined, which loses the bracket if the script fails.

## Code and packaging

- **2026-12-23, real paths, `dist` included.** Symfony AssetMapper ignores `exports` for CSS: a shorter path answers 404 there. One path for everyone beats a pretty one. Discarded: publishing `dist` as the root of the package, one more step to get wrong.
- **2026-12-23, CSS in its own file, in `@layer klados`.** Loaded in the head, it applies without JavaScript, and the site's unlayered rules win. Discarded: a sheet inside the script (arrives with it), CSS module scripts (fail under Symfony AssetMapper).
- **2026-12-23, shared code imported by relative path.** It works for a script tag, a bundler and tests on the source. Price: some CDNs repeat the core in each drawing. Discarded: the package importing itself by name.
- **2026-12-23, `tsc`, then `esbuild` to minify file by file; ES modules only, `es2024`.** Output stays one to one with the source, so a new drawing needs no configuration. Discarded: tsdown and Vite (more than needed), CommonJS, source maps.
- **2026-12-23, `node --test`, Playwright, Biome, `publint`.** Discarded: Vitest (more dependencies for the same checks), jsdom and happy-dom (no layout), ESLint (its TypeScript plugin does not accept TypeScript 7 yet).
- **2026-12-23, 2 kB gzipped per drawing.** A target, not a measure of need: the trial engine, single and double together, weighed 1.4 kB.
- **2026-12-23, no Custom Elements Manifest.** To be looked at again when attributes multiply.
- **2026-12-23, releases by tag, staged by CI, approved by a person.** npm is ending direct publishing with tokens that skip two-factor authentication. The changelog is written by hand. Discarded: semantic-release (publishes at every merge), release-please and Changesets (made for more contributors or packages); to be looked at again at the second regular contributor.
