# Klados: instructions for coding agents

Klados places the matches of a tournament and draws the lines between them, or makes a table of them, from HTML the page already holds. Four files, each with its own job:

- `CONTRACT.md`: what a page writes and what it may count on. It wins over the README, this file and the code. Read it before any work, and never change a behaviour without changing it in the same pull request. A case it does not settle: ask the maintainers, write the answer there, then code.
- `AGENTS.md`: what the code must do to keep that contract, and how to work here.
- `DECISIONS.md`: what was decided, why, and what was discarded. Read it before proposing another approach; add a dated line when a decision is taken.
- `skills/klados/SKILL.md`: what an agent that builds a site with Klados reads, not you. It says the usual case of the contract and sends to its sections for the rest: a pull request that changes in `CONTRACT.md` what it says, or the number of a section, changes it too. A line stays there only if an agent does worse without it.

## Where the project stands

Update this section when it stops being true.

- There: one HTML for every format, and six views, `<klados-single-classic>`, `<klados-double-classic>`, `<klados-single-circle>`, `<klados-robin-crosstable>`, `<klados-robin-standings>` and `<klados-swiss-standings>`. In the two brackets: matches placed, lines, match box, zoom by rounds with its buttons and two fingers, one match alone, scroll by whole groups, pointed arrows from match to match, the page's own links to another phase as arrows of another colour, movements, methods (`zoom`, `move`, `back`, `forward`), buttons and arrows that a site hides by attributes and dresses through `::part()`, a frame of fixed height, lit edges, live updates, wrong HTML, a page to try each. The circle has its own zoom, by rounds and by centre, its lines and its movements; its buttons are hidden and dressed the same way. The two views of the round robin are tables, without zoom nor movement. That of the Swiss system is one too. Both standings have their rounds below or above them, every one or a single one, by tabs.
- Not there: npm release, React component.
- Order of work: 1. a Swiss system by record (#47); 2. the first npm release; 3. the rest, one pull request per capability a visitor can see: a single elimination drawn up or down (#11), from both sides (#10), by its players (#62), then a React wrapper.
- `main` is meant to take only pull requests whose `check` job is green: it waits for the package and for the three browsers, each cut in three parts, every part on a machine of its own.
- The look of a new view is chosen on images attached to its issue.

## Rules

1. **The page reads as a list without JavaScript.** The stylesheet alone positions nothing and hides nothing: every rule waits for a state set once the view has answered: `:state(drawn)`, `:state(tabled)` for a table, or one that comes with them (`boxed`, `matched`, the name of the view). One exception, which hides nothing: in the site's own ranking, the heading of a figure is written before it (`src/table/page.css`).
2. **The light DOM belongs to the page.** Never add, move, wrap or remove a node there. Write two attributes only: `style` on matches and titles, a `<legend>` included (in the circle, also on the sides, their image and their score), `hidden` on matches; in a round robin, both on players and matches; under either standings, on rounds too. Lines, tables, frame and helpers live in the shadow root: a page refreshed by its server deletes whatever it does not know.
3. **Never assume a perfect tree.** In 550 real pools, 245 have matches without feeders in late rounds, 327 have several last matches, 184 have a first round that is no power of two. Never compute a place from a power of two, nor from half the previous round; to split a tree in two halves, walk back from the two sides of the final.
4. **Read the results the page marks, never a score.** `data-winner` and `data-draw` give the lines of a bracket and the ranking of a table; `reading/competition.ts` settles two marks that contradict each other. A score is a text: never compare, count nor correct it, and never guess a result from it. A player is their `data-player`, never their name. The tables copy names, scores and the figures of the site's own ranking as they are written; what the results do not say, equal players to part for instance, is for the site to write. The circle also reads `data-winner` by itself, to colour its slices and start its lines. A result moves nothing, unless a box changes height or a later match already names one of its two players.
5. **No state at module level** (registry, cache, counter), no `instanceof` between views. Each view carries its own copy of what it shares: two copies can live on one page.
6. **What HTML or CSS can do is not coded.** Use what every current browser has had for 12 months; something newer only where its absence costs nothing, as with `hidden="until-found"`. The compiler refuses JavaScript newer than ES2025. The linter refuses most of the CSS newer than the year named in `biome.json` (`useBaseline`): `2025` until the end of December 2027, then `2026`, and so on. A green lint proves nothing for the CSS written in the `.ts` files, nor for some functions and container queries (`if()`, `sibling-index()`, `scroll-state()`): check those by hand.
7. **No runtime dependency, and a ceiling on the weight**, held by a test, for each view with all it needs: 21.3 kB for the single elimination, 21.8 kB for the double, 11.1 kB for the circle, 6.3 kB for the cross table, 9.5 kB for the standings, 12.2 kB for the Swiss system, JavaScript, gzipped. They are alarms, not targets: clear code comes first.
8. **One engine.** A framework gets a thin wrapper around the element, never its own view code.

## Shape of the code

The source has one folder per subject, and the views, each complete in the folder of its format. A folder holds how a thing is done; when it is done is decided by `bracket/element.ts` for the brackets, by `table/element.ts` for the tables, and by the circle for itself. No view knows another: that two of them look alike is a coincidence, not a debt, and a fix made in two files is fine. The build joins each view with what it imports, and nothing else: a page loads one script and one stylesheet.

| Part | Decides | Where |
|---|---|---|
| Subjects | reading the page, which matches are for places, the rounds on screen, zoom, scroll, movements, edges, font | `src/reading/`, `src/navigation/`, `src/animation/`, `src/accessibility/`, `src/components/` |
| Engine of the brackets | what is on screen, the order of a redraw, what a view of rows answers | `src/bracket/` |
| Base of the tables | the life of the tag, the order of a redraw, the copies, what leaves the page's list; the words; what two tables obey alike: the box of a match in a cell, the grid of the matches below | `src/table/` |
| Component | the match box, for the views that take it | `src/components/` |
| Arrangement, in a view | the place of each match, the sides of the bracket, their groups, the points each line goes through | `src/<format>/<view>.ts`, or the folder of that name, `src/<format>/<view>.css` |
| Look, in a view | the buttons and arrows, their look and their words, the stroke of a line, what a press in the furthest level does | `classic` in each `classic.ts`; what one may bring: `src/bracket/look.ts` |
| Table, in a view | what each cell holds, the columns, the look | `src/robin/<view>.ts`, `src/swiss/<view>.ts` or the folder of that name |

The look of the match box, the font and the lit edge, all in `src/components/`, are the same in both brackets until a second look redraws one of them (`REFACTOR-WHEN` in `src/bracket/look.ts`).

```text
src/element.ts             what every view starts from, the declaration of a tag, a sheet from its text, the settings of a view handed to the shared code
src/reading/competition.ts what every format writes: rounds, matches, sides, results; nothing judged, no fault
src/reading/tree.ts        a bracket from it: columns, the match each side comes from, matches for places, faults
src/reading/ranking.ts     the tables from it, `readPool()` for the cross table, `readStandings()` and `readSwiss()` for the two standings: the lists of players, the matches that count, the ranking, the rounds, faults
src/reading/faults.ts      the warning given once per fault
src/reading/watch.ts       the observers: when to redraw; each view says what it follows
src/accessibility/calm.ts  whether the visitor asked for less motion
src/accessibility/names.ts the names of buttons and arrows, in the language of the page
src/accessibility/reach.ts the browser's search or the Tab key reached a match
src/components/frame.ts    what the shadow root is made of, its CSS, and what is measured on it
src/components/buttons.ts  wires the buttons of a look: action, name, parts, whether they lead somewhere; the blocks the page hides
src/components/arrows.ts   the arrows beside the matches, the page's links to another phase among them: where they stand, name, focus, those in sight
src/components/lines.ts    the path of the lines, the default stroke, square corners rounded on request; how far a side is from the middle of its match
src/components/title.ts    which node of the page shows in which slot, and the name of the tag
src/components/place.ts    the only code of the brackets and the tables that writes on the page's elements: places, `hidden`; the circle has its own, `circle/drawing.ts`
src/components/point.ts    a point, and the size of what shows there
src/components/page.css    on the page's elements: opened wrappers, the base of a match, matches off screen
src/components/box.css     the match box, taken by the two brackets and the two standings; the build copies it into their stylesheets; `:state(boxed)`, set by the views that take it, keeps it from a circle on the same page
src/navigation/screen.ts   what is on screen: the rounds, the matches, how many columns the scroll may reach
src/navigation/fit.ts      at what size a screen holds in the frame, where its scroll rests on each side; the height of the frame
src/navigation/levels.ts   the levels of the zoom: those on offer, between `min-zoom` and `max-zoom`, the one it opens on, the one the visitor chose
src/navigation/groups.ts   the scroll from group to group, and the group it is on
src/navigation/visitor.ts  the visitor's place, kept through redraws; the matches around it
src/navigation/rounds.ts   the scroll from round to round: its three positions, where it leads, when a round has come
src/navigation/scroll.ts   one direction of the scroll: where it is, when it rests
src/navigation/gestures.ts finger, wheel, keys; the edge they push past
src/navigation/pinch.ts    two fingers
src/animation/camera.ts    from one screen to the next: what showed, what shows, the matches on their way out
src/animation/motion.ts    the movements, from where things showed to where they are
src/bracket/element.ts     `KladosBracket`: the life of the tag, the order of a redraw, the moves; joins the parts above
src/bracket/layout.ts      what a view of rows answers to the engine
src/bracket/look.ts        what a look may bring
src/table/element.ts       `KladosTable`: what the tables have in common
src/table/cells.ts         the box of a match in a cell, its link, the colours of a result; taken by the cross table and the Swiss system
src/table/matches.css      on the page's elements: the grid of the matches under a table, taken by the two standings; `:state(matched)`, set by both
src/table/matches.ts       the same grid in the shadow root, for matches directly in the tag
src/table/rounds/element.ts `KladosRounds`: a table and its rounds, what the two standings have in common; the cross table does without
src/table/rounds/rounds.ts every round or one at a time: the tabs, the round chosen, `hidden` on the others; knows nothing of the table
src/table/rounds/pager.ts  the row under a round shown page by page; `rounds.ts` counts, it only shows
src/table/words.ts         the words of a table, short and in full, in English
src/table/page.css         on the page's elements: what the table shows leaves the list, the headings of the site's own figures without a table; imported by the stylesheet of each table
src/<format>/<view>.ts     one view: its rows or its cells, its look, its answers to the engine or to `KladosTable`, its registration
src/<format>/<view>/       the parts of a view too long for one file: they ship inside it, never as scripts of their own
src/swiss/standings/widths.ts the width of each column from its texts, and what gives way as the room gets short
src/<format>/<view>.css    starts with @import "../components/page.css", then the match box if it takes it; width of a match, centring, titles, leftovers; for a table, @import "../table/page.css"; the standings add the match box and `../table/matches.css`
demo/<format>-<view>.html  a view to try: its HTML, its CSS; playground.js, colour.js, scheme.js and page.css serve them all
demo/themes/               a file per theme of a page, `<view>-<site>.js`
demo/styles/               the stylesheets the themes name, `<site>-<family>.css`
demo/tournaments/          a file per tournament, what a tag holds: the pages and the themes each name one
test/*.test.ts             lines, geometry, cells, ranking and weight, run by Node
test/*.browser.ts          real browsers, run by Playwright; what they share is in test/page.ts
test/brackets.js           writes brackets of any size for the tests
```

- **One reader, then one derivation per family**: `tree.ts` for the brackets and the circle, `ranking.ts` for the tables, both from `competition.ts`; neither knows the other, so that no view ships what it does not use.
- **What may import what**: `reading/` and `accessibility/` import nothing from another folder; `components/` may import those two; `navigation/` and `animation/` may import those three, never each other; `bracket/` may import them all; a view of a bracket, all of these. `table/` may import `reading/`, `accessibility/` and `components/`, never `bracket/`, `navigation/` nor `animation/`; a table, `table/` and what it may import. `element.ts` imports nothing; `bracket/`, `table/` and the views import it. `circle.ts` leaves `bracket/`, `navigation/` and `animation/` alone. A subject never knows a view, nor `bracket/`, nor `table/`. The linter refuses circles, types included (`noImportCycles`); the review holds the rest.
- Tag, source and import share their words: `klados-single-classic`, `src/single/classic.ts`, `@userforged/klados/dist/single/classic.js`. Another look of the same arrangement is another view, with a word of its own; `classic` is the ordinary one of a format.
- **A view offers only the settings, the words and the moves that act on it**: what one view alone can use is declared in its own files, and `CONTRACT.md` § 7, § 9 and § 10 say which.
- A view made of rows of boxes extends `KladosBracket` and answers (the circle and the tables do not, see below):
  - `view`: its name, which its stylesheet waits for: `:state(single-classic)`, never the tag, or a page that extends the class under its own tag would lose its places. Its settings open with it too.
  - `look`: none by default, hence square lines and no button.
  - `sections`: the words of `data-section` it knows, none by default.
  - `layout(screen)`: CSS declarations, for the board, the whole view, each match and title shown, and for each side of the bracket on screen (`sectors`, one or two) the band behind its titles and its groups. A match it leaves out is hidden. With them, `groupOf` (the side and the group a match stands in) and `spot` (its end towards the round before, halfway up, in pixels and by arithmetic; that of a round already passed is the end of its line, where a movement begins or ends).
  - `lines(screen, at, pen)`: the points of each line, from where `at()` says a match shows, at rest as during a movement.
- A look is HTML, CSS and choices: `css`, `above` and `below` the frame, `arrows` (`back`, `forward`, `previous`, `next`, and the `reach` they take on the line), `stroke` (the path of one line), `farPress` (`'aim'`: in the furthest level, a press zooms back on that spot, to the level its side opens at; the engine does it, the look only asks). `<button data-move="down" aria-label="Further down">`, or `data-zoom="in"`, is enough: the engine wires the action, adds the parts (`button` and its way), puts the page's `label-…` in place of the name, sets `aria-disabled` and the part `disabled` when it leads nowhere, and hides it with its block, `hide-zoom-buttons` or `hide-move-buttons` according to the attribute. Only the row of the zoom is for the look to name: `part="zoom"`, which also hides it once all its buttons are. Whether a button leads somewhere and what it does come from one place, so that they never disagree: private to the engine for the zoom, `lead(way)` for the moves; a view that has a move of its own overrides `lead()`, as the double elimination does for `side`, with the engine's `cross()`. A word shown on a button goes in `<span data-label="losers">Losers</span>`: `label-losers` replaces it, as text. `.all[data-side]` tells the look which side is on screen. That HTML comes from the look's code, never from the page.
- The engine never knows a row: it sets marks where the view says a group stands, and measures them. A view never scrolls, animates nor listens to a gesture.
- What places the matches is a pure function (`rows()` in each `classic.ts`, `arrange()` in `circle/wheel.ts`, `cells()` in `robin/crosstable.ts` and in `swiss/standings.ts`), without DOM: that is what lets Node test it.
- **Nothing inside is public.** A site adapts a view with its attributes, its CSS properties and `::part()`; a new view is a contribution to this repository. What a site may count on: the HTML, the settings, the methods, the parts named in `CONTRACT.md` and the address of the files. The package also holds the types of the inner modules, which those of the views need: they are not an entrance.

### Finding the lines

`origins()`, in `reading/tree.ts`, gives the match each known player comes from. Rather no line than a wrong one.

- **Written origins first**: they take their result before any found one, on whatever side. One that breaks a rule of `CONTRACT.md` § 5 is reported; a found one is dropped in silence, since the page wrote nothing wrong.
- **A walk per player**: their matches of the winners' side up to the first defeat, then those of the losers' side, then what remains. Each match comes from the one before, only if that one has a winner.
- **On both sides, with a result missing on the winners' side before their last match there**, nothing says when they changed sides: the two parts are walked apart.
- **The grand final** (`comesFromLosers()`) is told by its players: whoever won in the last column of the losers' side, and shows on the winners' side in its last column only, against someone seen there before; or in the last two against the same opponent, having won the first. Columns that name nobody do not count.

### Placing an elimination tree

This method gave no overlap, no match off centre and no line through a box on about 550 real pools. Each of the two brackets holds its own `rows()`, which counts in half rows (a match takes two, a title inside the view one) and works on one screen at a time: a feeder in a round already passed does not count.

- **Groups**: a match on screen whose next match is not on screen heads a group. All groups take the height of the tallest, so that the scroll stops every so many rows; smaller trees share one, as many as it holds.
- **Shared by halves**: from the head back, a match with two feeders gives half of its rows to each, first side above; with a single one, all of them. A match then stands at the mean of its feeders, whatever the shape of the tree.
- The matches of the next rounds follow at the mean of their feeders, below what their column already holds. One that ends up below the last group stays hidden until its round is on screen.
- **Matches for places** (`forPlaces()`) are trees of their own. Each goes down by the fewest half rows that leave it, titles included, under what stands in its columns, the lines that cross them included. They belong to the last group; when they need more room, every group grows.
- **One match on screen**: each match of the round is a group of its own, centred in it, title included; those for places come after the others.
- **Different heights**: rows are equal (`1fr`), as tall as the tallest box. A height per row left 22 parents out of 33 off centre.

For the double elimination:

- **Two sides, one above the other**, each with its own ranks, columns, titles, rows and stops. Their groups have the same height, but for the last one of each. « Same round or later » is checked inside a side only: in 168 pools out of 179, the losers' final has the same rank as the grand final or a higher one.
- **The grand final** is one more round of the winners' side, right after its final, although the losers' side often goes further right. The winner of the losers' final goes there without a line: for the placement, a tree ends where its winner leaves for the other side (`after()`).
- **Matches for places** exist on the winners' side only: on the losers' side, every player has lost a match, and the rule would send them all below the bracket.
- **The titles of one side cover those of the other** as they scroll: the second band and its titles stand above the first, and both bands take the height of the taller.

### The circle

`src/single/circle.ts` stands apart: `KladosSingleCircle` does not extend `KladosBracket`, whose scroll and zoom are made for rows of boxes. It takes `read()`, `forPlaces()` and `Watch` from `reading/`, `hide()` and `release()` from `components/place.ts`, `entitle()` from `components/title.ts`, `isHidden()` from `components/buttons.ts`, `define()` from `element.ts`, `calm`, `reach()` and `named()` from `accessibility/`. Its own two parts stand beside it: `circle/wheel.ts`, what is computed, without DOM; `circle/drawing.ts`, the shadow root and what is written on the page's elements. The view itself keeps the centre, the rounds asked for and the clock of a movement. None of what follows in « Keeping the contract in the browser » about scrolls, levels or arrows holds for it.

- **`wheel()`** gives each match its share of the turn, once and for all: half of its share goes to each side, hence to the match it comes from. **`arrange()`** opens that wheel around the centre and gives a `Piece` per match, those off screen included: folded up at its edge, or beyond the corners of the frame. Both are pure, Node tests them.
- **A `Piece` holds numbers only.** `between()` mixes two of them, and that is the whole of a movement: `Drawing.show()` draws any moment of it, the end included. To make something move, put it in the piece.
- **Four paths for all the slices, one per thickness for the lines**: an element per slice took most of each frame. Names, images and scores are the page's own elements; each is laid out once per movement, at its largest, then only transformed.
- **A line ends on the slice of the next match as it is now**, not as it will be: that is what keeps it whole while everything moves.
- **The buttons stand in the flow**, `.bar` beside `.box`, which holds the circle: the geometry knows nothing of them, and a site gives them any height, or puts them below with `order`. The title of the round is an element of the page, laid out in `.box`: `align()` puts it level with the buttons. When the bar changes ends, no size changes: an `IntersectionObserver`, whose root is cut at mid-height, tells it.
- **`.room`, the empty box that measures the circle, takes the arrow keys** when the bar is hidden, with a `tabindex` for that time only. `Watch` follows its size, since taller buttons take from the circle.
- **`Watch.forget()`** closes each frame: `hidden` changes on matches during a movement, and Klados would react to itself.
- Known limits: a name is measured when the view is made, so a page font that arrives or changes later may leave it a little too large or too small; images that load one by one during a movement stretch it; 1,000 players show slices too thin for any name; a change of the height of the window alone redraws nothing.

### The tables

`KladosTable` (`src/table/element.ts`) is the base of the round robin and of the Swiss system. They share it because they obey one contract for one HTML, `CONTRACT.md` § 3, § 9 and § 10: a fix in one alone would make them contradict each other. A view answers `states`, `sheets` and `draw(faults)`: it reads the page with its own reader, and gives the table, if it has one to show, and `places`; nothing at all without players. Of « Keeping the contract in the browser », only `!important`, the observers, the settings, the slots and the name concern them.

- **`:state(tabled)`, never `:state(drawn)`**: the stylesheet of a bracket opens the wrappers of every match inside a `drawn` element, and may be on the same page.
- **`places`**, one map from an element of the page to its row or cell, serves everything: what is in it is hidden, what is not stays readable below, a direct link follows it. A match missing from it shows twice; one put there without a cell is lost. An entry without a place says so on purpose: the player leaves the list and nothing leads to them, as with `show="rounds"`, which has no table. The matches of a Swiss system are in it only when the table shows alone: otherwise they stay below, and links are left to the browser.
- **The table is made again whole at each redraw.** A link is found again by its `data-key`, else the frame takes the focus. Every link copied from the page goes through `keyed()`, which also takes off the `hidden` and the style that the last draw wrote on the original.
- **The matches under the standings are the page's own, laid out by CSS alone**: `src/table/matches.css` makes a grid of whatever directly holds matches, whatever the reader says of rounds. For matches directly in the tag, the slot is that grid: the stylesheet tells it by a private property, since Chromium ignores `:host(:has())`.
- **In a stylesheet of the page, a `:has()` that is not on the subject of its rule comes after a test of the tag**: `:is(:state(matched) *):has(…) > …`. Chromium reads a rule from its right end: without that test, it asks the question of every parent of the page, two seconds beside 8,000 siblings.
- **The ranking comes from the results or from the site, never from both**: a list marked `data-standings` replaces the figures counted, whole. In a Swiss system, the record counted stays when that list holds no figure. The order of the players, that of the cross table, never follows the results.
- **A column of the standings is known by its position**, never by its heading: a text of the page would otherwise enter a stylesheet. It is as wide as its longest text, up to 10rem, then wraps, or one long value would push the names out. An image counts as two letters (`lettersOf()`): its own size is known too late.
- **A name that the page writes goes to the whole row or column** (`playerRow()`, `figureCell()`), the heading and the cells of players without that figure included: a site hides a column with it, and a cell left behind would shift its row.
- **Copies are cloned nodes or text**, never HTML put together. In a Swiss system, the short face of each player is made once, then cloned into every cell where they are the opponent.
- **Any text and any attribute redraws, no size does**: CSS alone follows the width, hence a container query per figure in the standings. `follow()` ends the redraw: it drops our own records (`takeRecords()`), or Klados reacts to itself.
- **A direct link** to a cell acts two frames after `beforematch`: the browser scrolls and drops the focus after its announcement, and the table has been made again meanwhile, so `places` is read then, not before. Firefox announces nothing when the page opens on the link: `:target` is looked for at the first connection.
- **The height of the headings goes to `scroll-padding`** at each redraw, since a name on several lines makes them taller: without it, a cell reached stops under them.
- **Klados draws no sign of a game.** What a player played, whether they are through: a part says it, the site's CSS draws it. Before adding a setting for a look, see whether a part is enough.
- **A background of the qualified belongs to the row**, not to its cells, or it would cover the site's `::part()`.
- **Under either standings, `hidden` goes on the round**, so that its title and what the site says there go with its matches. Only `Rounds` knows which: it gives them all back when the tag leaves the page, when there is nothing to draw, and before the table shows alone.
- **A match of another page is in `places` without a place**, or the redraw under way would give it back. Every round keeps to a page, those out of sight included: the browser's search then announces the match it found, and not its round alone. Under a table that has its matches below, such a match is never `display: none` by itself, which the search does not enter; what holds it is, once it holds nothing that shows.
- **A tab is kept from one redraw to the next**, only its words are made again, or the keyboard would lose its place. The tabs are plain buttons with `aria-current`: the role `tab` has no word for « every round ».
- **`show` orders the shadow tree itself**, never by the CSS `order`, which the keyboard and screen readers do not follow. The frame alone moves, never the slot, and only when the order changes.
- **What Klados writes between two redraws goes through `write()`**: it first draws what the page has just changed (`Watch.catchUp()`), then drops its own records. Dropping them alone would lose a score changed in the same script.
- **A link or the search that reaches a hidden round chooses it inside `beforematch`**, at once: two frames later, as for a cell, the browser has already scrolled to the wrong place. When the page opens on the link, `:target` wins over `open-at`.
- **The columns that stay in sight inherit the background of their row**, or the rounds would show through them, and a colour given to the row by the site's `::part()` would stop beside them.
- **In a Swiss system, the widths are counted from the number of characters**, and `fit()` writes them as container queries. They give way in the order of `CONTRACT.md` § 10: names and titles take their short form, the figures leave from the last, the cells keep the result alone, then the rounds scroll. A cell asks for its longest word, 5rem at most: one long name without a `data-short` would take the scores from everyone.
- **Both forms of a name or a cell stay in one link**, one of them out of sight: with a link each, the keyboard could stand on the hidden one.
- **No sheet of the shadow root opens with `table` or `th`**: `minify.js` knows one by a first line that starts with `.` or `:`, and would leave it as it is.

### Keeping the contract in the browser

- **What Klados owns is `!important`, inside `@layer klados`**: that beats the site's unlayered CSS, its `!important` included, which a layer alone loses to. Mark only what an ordinary rule of a site breaks. The places are written inline with the same priority, which also tells them from the site's own inline style, never to be touched. A `::part()` rule of a site beats the sheets of the shadow root, and an inline style there, unless they are `!important`: so is what hides a button (`[hidden]`, a view not drawn yet) and what places an arrow, its inline `grid-area` and `translate` included. The rest of a button is the site's to change: leave it ordinary. For the same reason, the colour of the points is a `fill` on the button, which their `svg` inherits: no `::part()` reaches inside one.
- **Slots are assigned by hand** (`entitle()`), first of all at each redraw, even with nothing to draw: a slot shows nothing it was not given. The first one takes the title of the tag. The last one takes the rest: in a bracket, it stands after the frame, for what is directly in the tag and holds no round, and scrolls by itself in a tag of fixed height, while the slot of the board takes the rounds. A slot is assigned again only when its nodes change, or WebKit lays the whole page out again.
- **What holds the two sides of a match** is told by one rule written three times, in `reading/competition.ts`, `components/box.css` and `single/circle.css`: change them together. It is opened, as the wrappers are. A drawn `<legend>` never is: it is a title, and has a place of its own. A round with no match yet is not opened either: whole, it is the title of its column (`reading/competition.ts`, `components/page.css`).
- **Observers**: the one on the content ignores `style` and `hidden` on anything but matches and titles, and drops its own records at the end of a redraw (`takeRecords()`), or Klados reacts to itself. The one on sizes ignores a size the last view left, and redraws at the next frame, or Safari reports a loop to the site. It follows the frame rather than each button: in a tag of fixed height, buttons that a late stylesheet makes taller take from the frame, whatever the look brings, and nothing else changes size.
- **Sizes against content**: once drawn, the tag has `contain: inline-size`, or it widens a flexible container. At zero width (closed tab) nothing is drawn; the size that comes back starts it.
- **Measuring**: sizes come from `getComputedStyle`, which no `zoom`, no movement and no page that scales the view (a dialog that grows) changes. Only « where does it show » reads `getBoundingClientRect`, in `Parts.where()`, which divides by the computed width to find the scale. A computed size leaves the padding and border out when the page sets `box-sizing: content-box`: titles are therefore forced to `border-box`, and `watch.ts` compares padding and border too.
- **The levels of the zoom** (`levels.ts`, sizes in `fit.ts`): for each number of rounds, the largest scale at which they hold in the width and one group at least in the height, taken down to the roundest number that costs a tenth at most (`round()`, `SHARES`, `KEPT`). The natural one is the most rounds that hold at 100 %, on the longest side; then one round more at a time down to 50 %, then only the furthest is looked for, at 10 % or `min-zoom` at least: all rounds first, since they most often hold, then halves. One round holds as many matches as the frame does; `alone` is the level of a single match. Each level knows the matches it shows before any scroll (`seen`). Closer than the natural one, matches grow up to `max-zoom`, 3 at most; below 3, `alone` is offered only if its match is larger than at the level before, or it would only show less. One that shows fewer than a closer one, or is no smaller than the next, is dropped; one that shows nothing more of a side is skipped for whoever looks at that side (`covers()`, `#largest()`); the opening is the natural level once that rule is applied to the first side (`start()`).
- **What shows is always a level** (`level`): the one the visitor chose, else the opening; when it is no longer offered, the nearest in number of matches, or in number of rounds when only the height of the matches changed (`search` is the same), as with a result. What was asked for is kept, so that a phone turned back finds its level again; after a result, what shows takes its place, or the next one could change the number of rounds.
- **The search is what costs** (`refresh()`): each level tried lays the whole page out, several times, since borders do not shrink and browsers round each row. It is made again when the width of the tag, its height, that of a match, that of the buttons around the frame, a gap, `min-zoom`, `max-zoom`, the rounds, the matches or the links between them change, when a font of the page arrives (`#awaitFonts()`), or when the view's own stylesheet arrives late (the least width it gives a match tells it, hence it stays in the view's stylesheet; `position` does not, a match that leaves the screen changes it). When a page replaces its elements, or one changes size, the page is placed once at full size: same heights and same places (`#survey`), the levels stay. A test counts the layouts of 128 players. No row grows for an arrow, or the heights would depend on what the last view showed.
- **One side at a time**: until the whole bracket holds, the frame shows one side of a double elimination, whole groups only. `fit.ts` measures where the scroll rests (`stops`, a list, and for each of the `sides` its first and its last) and leaves enough room after the last group of the first for the second to fill the frame. Below 100 %, the rounds added one by one are those of the first side; past them comes the furthest level (`far`). When both sides show, the visitor's place keeps the side they came from.
- **Sideways, each side has its own end**: `Screen.columns` is that of the side the visitor is on. Reaching the other side redraws only when it has another number of columns (`#turnSide()`), and at rest only: a redraw would stop a scroll halfway. A scroll that rests under a turning wheel or during a movement says nothing, so `#turnSide()` is asked again once they end.
- **Rounded rows**: browsers round each row of a scaled grid. What they leave of the view's height is cut off, or Firefox scrolls past the last group (1,024 players); the height is never enlarged, or Chromium cuts a match (128 players).
- **The frame's height** is found with the levels: that of the rounds of the natural level, on the taller side, 85 % of the window at most, buttons included, and never less than 300 px; `fit.ts` then reads the one the browser gives, since the site may set the tag's. The frame keeps the height it asked for, not the one it got, or nothing would change size the day the site takes its own back. The height of the window alone redraws nothing: on a phone, the address bar would make the view jump.
- **Settings** may be set above the tag: give defaults with `var(--single-circle-…, default)`, never by declaring the property on the tag. Each opens with the name of its view. Code that several views share cannot know that name: it reads `var(--_site-…, default)`, which `settings()` (`src/element.ts`) declares on the tag from the view's own. `SETTINGS`, `TABLE`, `CELLS` and `MATCHES` list the ones that code reads: one that is not listed is never set. `getComputedStyle` returns them as written (`calc(2rem + 1px)`): the hidden `.probe` gives them in pixels, and its size signals a change, which no mutation does. One that a single view can use is read by that view's stylesheet, which hands it to the engine as a private property: `--_section-gap`, from the double elimination.
- **A redraw** (`#draw()`, then `#show()`): stop the movement, note the visitor's place, read the page, hide the blocks the page asks to, choose the level, lay out, size the frame, put the scrolls back, draw the lines, set the arrows, observe again. The place is read from the scroll itself, since a browser moves a scroll before it tells of it, or from where Klados sent it: a page updated during a move shows its end at once.
- **A stylesheet that arrives after the script**: each redraw asks `Watch.changed()` whether a size is new, since ours may come before the observer's report, and would take the new sizes for its own.
- **Movements** (`Camera.move()`): note what shows, redraw at once, then lead each thing from where it was to where it is with Web Animations, which write no attribute; the lines are drawn again at each frame. The page is always laid out at its end state. Matches that leave are shown until the end, then hidden. A round asked for, by a button, an arrow or a method, is one such movement: onwards, the round that is left goes first, then the others close up; back, they spread, then it comes in. Only a gesture scrolls sideways. Two fingers hold a movement halfway (`seek()`). Whoever asks for less motion gets the redraw alone. Cancel only our own animations, never those of a match.
- **Scroll**: `.across` goes sideways, `.down` inside it goes up and down, so one gesture moves in one direction only. `.across` holds three positions at most: the round before, this one, the next. A redraw made during a scroll, because the page changed, turns the stops off until the scroll and the gesture are over (`loosen()`, `tighten()`), or browsers jump to the nearest one. While the wheel turns one way, the other direction is locked: a turn is never quite straight.
- **A round is laid out before its scroll ends** (`#landing` in `rounds.ts`), within 15 % of a round and while still nearing: the last pixels are the slowest, and the visitor would wait for them. The three positions and the width of the scroll stay as they are until the scroll and the movement are over (`recentre()`), or what is left of the scroll would carry the view one round too far, or back. Never under a finger or a turning wheel. In a frame that has changed width, the browser moves that scroll by itself: what it says is worth nothing until the next redraw (`#room`), or a wider window would lose the final.
- **Where Klados sends a scroll, it rests**, unless the visitor takes it over (`#sent`, `#aim`, `goal`): two scrolls at once stop each other, and browsers go back to the nearest stop. At rest, one that is elsewhere glides into place, or goes at once if that glide is lost too, and that counts as a move, since Safari may tell of its end before the scroll itself. After a jump, the aim is where the browser put it: a stop may hold it a few pixels beside, and the correction would be asked for ever.
- **A turn of the wheel** counts from where the view last rested or was sent (`aim`), since the browser scrolls first. A fraction of a pixel left to scroll keeps the wheel from the page: `.down` is one pixel taller than the frame.
- **Arrows** stand in the board, in the grid area of their match, and only towards a match off screen that a winner comes from or goes to. Each redraw makes them again: the focus goes to the same arrow, else to that of the match reached, else to `.down`. The Tab key stops only on those in sight, or 128 players would make dozens of stops. `aria-disabled` rather than `disabled`, which drops the focus. With `hide-arrows`, none is made and `reach` is 0: the lines go up to the boxes.
- **A link to another phase** (`data-place="previous"`, `"next"`) is hidden by the match box, which would cut it, and copied into the board as one more arrow: the copy has no listener of the page. Two of them may meet in the gap between two rounds, the loser of a match who leaves and the player without an opponent they would have met: each then takes half of it. CSS alone decides whether its name shows: the link takes the room that `free` and `--_edge` give it, and a name that does not hold goes to a second line, which is cut. Such a name stands where the frame is clipped, to hide the next round: the clip opens on a side only when one is there (`.clear`) and no round is laid out beyond.
- **`:state(alone)`**: one match at a time; the match box then shows its names in full.
- **Lines**: `.board > svg` stays one pixel wide on screen, since browsers draw nothing of a smaller one; the stroke never gets thinner than a pixel either.
- **Matches off screen** are `hidden="until-found"`: the browser's search and links reach them, and `beforematch` tells the engine to go there. Never `display: none` where that value is known. A link, the search or the Tab key may leave the match beside the frame: `#goTo()` has the last word.
- **The visitor's place** (`Visitor`) is one thing: the first match on screen, by its identifier, since a page may replace every element at once, its side and the rank of its round. Never a rank alone: a side may have titles and no match, and both sides may show. If the match has left the page, the one now at the same place takes over. A zoom asks the side of the match it keeps. Groups are measured again once zoomed: browsers round otherwise, and the error adds up from group to group.
- **The direction of the bracket** is the `dir` of `.frame`, `rtl` for `direction="left"`, and nothing else holds it: the grid, the margins and the scroll follow by themselves, and CSS that cannot (`clip-path`, `scale`) asks `:dir()`. Across, the engine and the views count from the edge of the first round, never from the left: `Parts.where()`, `Scroll.position`, the stops, `spot` and `lines()` know no direction. Left and right exist at the edges only: the ways of a gesture, of a key and of `move()` (`#step()`), and the keyframes (`motion.ts`).
- **Keyboard and names**: `.down` has `tabindex="0"`, Safari does not focus a scroll by itself. The slot gets the page's direction back from that of the frame, or right-to-left names break. `ElementInternals` gives the tag the role `region`, which `aria-label` needs, without an attribute. Without an `aria-label`, the name is the text of the title, copied to its `ariaLabel`: with `ariaLabelledByElements`, WebKit drops the role.
- **Wrong HTML**: link by identifier but place by element, since duplicates are placed too. A match left out flows below the rows, because `.body` holds every cell of the grid. Warn once per fault, not at each redraw.

Known limits:

- What a bracket leaves out of a round stands below its last group, at the end of the scroll: no button leads there, and only the first rounds let the scroll reach it.
- Beside a match whose winner goes on off screen while the loser leaves for another phase, the line starts level with the middle of the match, not with the arrow of the winner.
- A title, or the text of a link to another phase, edited in place changes a bracket at its next redraw only: the observer of a bracket follows no text.
- A result redraws the bracket: with 1,024 players, 180 to 500 ms according to the engine. One that adds a link searches the levels again.
- The levels are found on the longest side: on the other one, a match may show larger than foreseen.
- Chromium: a turn of the wheel down while the view slides sideways may be lost.
- Safari: a turn sideways that ends askew may also go down one group; a turn sideways then down in the same fraction of a second may lose the first.
- A page update during a pinch snaps to the level under way.
- A second press made while the view still moves is lost when the page replaces every match before the movement ends.
- A `max-height` of the page that kept the two sides of a double elimination apart, once lifted, changes nothing until the next redraw.
- A bracket cut before its final is sized for one of its trees at the furthest level, not for all of them.
- 128 players show whole only in a window tall enough: at 390 × 844 and 1280 × 800, not at 390 × 664 nor 1366 × 650.

### Adding a view

1. `src/<format>/<view>.ts`, which starts from a copy of the closest view if one helps, and extends `KladosTable` for a table: export the class, and the function that places the matches there or from the view's own folder, declare the tag in `HTMLElementTagNameMap`, call `define()`, which does nothing when the name is taken.
2. Its `.css`, its geometry and browser tests, its weight in `test/weight.test.ts`, its line in `test/views.browser.ts`, its page to try, its tag in `CONTRACT.md`, `README.md` and `skills/klados/SKILL.md`, a line in `CHANGELOG.md`.

**Its page to try** starts from a copy of `demo/single-classic.html`; add it to the header of the others, under its format: a format with several views opens a menu.

- Each page writes its own tag and CSS, in two text fields: only the attributes and the properties that change this view, at their default. One added, removed or given another default in the contract changes them too. What has no fixed default stands in a comment: the attributes below the tag, since HTML knows no comment inside one.
- The CSS ends with a few rules on the page's own HTML: they show what needs no property.
- **A theme is one module, `demo/themes/<view>-<site>.js`**, a list of fields: `label`, on its button; `text`, shown under it, which says what the theme is; `original`, the address to compare with, that of the same event when there is one; `css`, a file of `demo/styles/`; `tournament`; `settings`, the attributes of the tag, as they are written in HTML. The page names its themes in `data-themes`, in the order of the buttons; `playground.js` loads them when the panel opens.
- **Its stylesheet, in `demo/styles/`, is one per site and per family of views**: `wikipedia-bracket.css` for the single and the double elimination, `wikipedia-robin.css` for the two tables of the round robin. Not one per site: Liquipedia draws the matches of a Swiss system otherwise than those of its brackets, and the CSS field shows the whole file.
- **A tournament is one file, `demo/tournaments/<event>.html`**, which holds what goes inside the tag, title included, and nothing about a view nor a look. A page names its own in `data-tournament` on its HTML field, a theme in `tournament`; `playground.js` puts it in the tag. Several may name the same one. Nothing checks that a view can show it, and no control lets a visitor choose. A second file for the same event only when the original asks for another HTML, as Liquipedia does with its lists by record.
- **What a theme shows**: the look of a site or a library that visitors know, in light and in dark, on the tournament of the page, or on another when the original shows what that one has not: logos, the colour of the pieces, half points. None of the originals has buttons, so most themes bring `hide-controls`. A theme only where the original draws that format in the same way: jQuery Bracket has no round robin, and Wikipedia arranges its Swiss otherwise. It is written here: colours and sizes are read on the original, never recalled; no image, no font, no code is taken: where the original shows the logo of a team, the CSS draws a crest with its initials. For a font that is sold, the closest free one, by an `@font-face` in the file: `playground.js` gives the text to a `CSSStyleSheet`, which ignores `@import`.
- **Flags come from jsDelivr**, `https://cdn.jsdelivr.net/npm/flag-icons@7/flags/4x3/fr.svg`. They have no size of their own: `page.css` gives them one in the matches.
- `scheme.js` is the switch between light and dark, in the header of every page: the device's choice until the visitor makes one, kept from page to page.
- `playground.js` knows no setting: it copies the tag, its attributes and its content, and the CSS. `colour.js` colours both texts, with patterns rather than a parser: a rare writing may take the wrong colour. It writes a `span` per word: `CSS.highlights`, used before, froze Safari.
- Never take HTML or settings from the address of the page: a link could then run a script in someone else's browser.

`package.json` does not change: the build and the export patterns cover new files. A new format, a new folder, is added to the patterns of its `build`, and to the formats of `test/weight.test.ts`. Keep exactly one folder between `dist/` and the view, or `sideEffects` misses it and bundlers drop the import.

**Adding a format** starts in `CONTRACT.md`, agreed with the maintainers, before any code: it is written as in § 3, and adds only what that HTML cannot say.

## Commands

Without Node on the host, use the image named in `.github/workflows/ci.yml`:

```sh
docker run --rm -v "$PWD":/work -w /work mcr.microsoft.com/playwright:v1.66.1-noble sh -c 'npm ci --ignore-scripts && npm run lint && npm run build && npm test'
```

- `npm run demo` serves the repository on port 8000; the README says how to open it from a container. `npm test` starts the same server: it fails when the port is taken.
- Rootless Docker: no `-u` flag, the container's root is already you. With ordinary Docker, the files it creates belong to root.
- Build before `npm test` and before the demo: weight, browsers, `publint` and the demo pages read `dist/`. Geometry alone needs no build: `node --test test/rows.test.ts`.
- `main` is built and put online at each merge, with the demo pages: <https://userforged.github.io/klados/>.
- When a browser test fails in CI, the run keeps its images: one artifact per browser and part, `test-results-Chrome-1` for instance.
- `npm run lint` only checks; `npx biome check --write` fixes. `tsc` covers `src/` only: a type error in a test goes unnoticed.
- `@playwright/test` and the image tag in the workflow carry the same version: change both together. Dependabot leaves them out, and brings the rest in at most two pull requests a month, npm security fixes aside.
- `.npmrc` refuses package versions less than 7 days old: that is usually why an install finds no matching version.

## Tests

- **What earns a test**: what the code of Klados decides, never what JavaScript, CSS or the browser do by themselves. Break the line a test guards: green, it proves nothing; red along with another, it is one too many; delete it in both cases. A browser quirk that our code works around is ours. A fault found before delivery gets a test only when it is both serious and invisible.
- **Lines** (`tree.test.ts`, B1): small brackets written by hand, one per rule of `origins()`, each the shortest that a broken rule makes lie. To change these rules, try them first on random brackets played match after match, kept out of the repository.
- **Geometry** (`rows.test.ts`): rules, not coordinates, on every range of rounds of 1,500 random brackets: no overlap, no line through a box on screen, each match at the mean of its feeders, none cut by the next group, places under the bracket.
- **Cells** (`robin.test.ts`): on 2,000 random pools, one to four meetings, home and away or not, each match stands in the cells the contract says, beside the right number of open places.
- **Ranking** (`robin.test.ts`, B2): one round robin written by hand, with and without points, a bye, a draw and equal players in it.
- **Cells of a Swiss system** (`swiss.test.ts`): one written by hand, with a rest, a draw and a match to play.
- **Arithmetic**: on complete brackets of every size from 2 to 128, the counts of `CONTRACT.md` § 12 hold for what is drawn (matches, columns, lines). Never use them to refuse or complete a bracket.
- **Browser** (`bracket.browser.ts`), in three engines: the boxes really drawn, round by round; list readable without JavaScript; nothing written but `style` and `hidden`; each row of the contract's table of wrong HTML that the view can meet; content added or replaced; a result that moves nothing; panels, scales and settings of the page around; every level of the zoom up to 1,024 players; the frame's height; the methods, the arrows, the links to another phase and the names of the buttons; what a site hides stays hidden whatever its `::part()` rules say; each movement ends where a view made at once stands; two fingers; one screenshot per view.
- **Every view** (`views.browser.ts`), in the same three: what is added to the tag shows, drawn or not, the title above the view and the rest below it; every setting the shared code reads comes from the view, and two views on one page keep to their own.
- **Tables** (`robin.browser.ts`), in the same three: every player and every match in the table or readable below, wrong HTML included; markup in a name, a heading or a group shows as written; after a change, the keyboard on the same link, the scroll where it was, and no redraw by itself; a direct link; no stop of the keyboard on a hidden match; the matches of a round on one line under the standings; one screenshot per view.
- **Swiss system** (`swiss.browser.ts`), in the same three: records, who is through, what was played and cells of one written by hand; whatever `show` and the tabs say, every match and player shows or stands in a round they reach, wrong HTML included; nothing written is left once the tag is emptied or taken off the page; a change keeps the round and the focus; a link opens the round of its match; one screenshot.
- **Nothing cut**: a view 0.02 px too short erased the bottom border of its last matches while every overlap check was green. The height of the frame is rounded up: keep it so.
- **Screenshots** are made and compared only in the Playwright image, fonts differ elsewhere: `npx playwright test --update-snapshots`, then look at the image before committing it.
- A test reads the shadow root by `.all`, `.frame`, `.across`, `.down`, `.head`, `.group`, `.board > svg > path`, `[data-zoom]`, `[data-move]`, `.room`, `.back` and `.forward`, and a table by its rows, its cells, `.stack` and `[part]`: renaming one breaks it. It goes from round to round, since the scroll holds three positions. Only Chromium lets a test move a finger.
- **Short loop**: while working, Chromium alone, about 2 minutes in two containers side by side (`npx playwright test --project='Desktop Chrome' --fully-parallel --workers=4 --shard=1/2 --output=/tmp/results`, then `2/2`), or the tests of the part touched (`-g 'B8'`). The three engines run once at the end, before the pull request. One browser suite at a time on the machine.
- **Faster**: the browser suite takes about 7 minutes with `npm test`, about 3 with two shards per engine, in containers side by side: `npx playwright test --project='Desktop Chrome' --fully-parallel --shard=1/2 --workers=2 --output=/tmp/results`, and so on. Without `--output`, they erase each other's `test-results`.
- Players in examples, tests and screenshots are pop-culture characters (Goku, Batman, Pikachu, Frieren…), never real players. The pages to try are the exception: each shows a real event, its public results only, players by the name they compete under.

## Build and import traps

- Each view ships as one file: `tsc` writes the types only, `esbuild` joins each `src/<format>/<view>.ts` with all it imports. The build names the folders of the formats: `dist/*/*.js` would also take a subject's.
- What a module does when it loads ships with every view that uses anything of that module. An import made only for that effect is dropped: `sideEffects` names the views alone.
- `minify.js` minifies what `esbuild` wrote, with `esbuild` too: the CSS and the HTML found in the JavaScript first, then the JavaScript. It knows a sheet by its template literal, which opens on a line of its own with a selector (`.` or `:`), and HTML by a line that opens with `<`: written otherwise, they ship with their spaces and comments. A constant inside a sheet is a plain name, `${EDGE}`, never an expression.
- Between source files, import by relative path with the `.ts` extension. Importing `@userforged/klados/…` from inside the package breaks the plain script tag.
- Symfony AssetMapper finds imports by reading the text of `.js` files: write the path of a dynamic `import()` in full, one built at run time is a dead link, and output `.js`, never `.mjs`. It also ignores `exports` for CSS and asks for `dist/<format>/<view>.css`: the layout of `dist/` is public.
- The modules must load in Node: extend `globalThis.HTMLElement ?? class {}`, touch no browser global at import time without a guard.

## Release

1. A pull request bumps the version (`npm version <level> --no-git-tag-version`) and `CHANGELOG.md`. It is squashed: tag the commit on `main`, `v` plus the version.
2. The tag runs the checks, then CI sends the package to npm's staging area. A maintainer approves it with two-factor authentication.

- With the first version, take « Not on npm yet » out of `skills/klados/SKILL.md`, `README.md` and `CONTRACT.md`.
- The very first version is published by hand: npm accepts a trusted publisher only for a package that exists. The trust names the file `ci.yml` and the environment `npm`: renaming either breaks releases. It expires without a successful release within 48 hours.
- Create the `npm` environment on GitHub, with a required reviewer, before the first tag: GitHub creates a missing one without any protection. Never tag the version published by hand, CI would send it again.
- The job that holds the publishing identity installs no dependency, and actions are pinned by commit hash. Keep both.

Do not add a `CLAUDE.md`: Claude Code would read it instead of this file.
