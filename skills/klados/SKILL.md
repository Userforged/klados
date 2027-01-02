---
name: klados
description: Shows a tournament on a web page with Klados (@userforged/klados), web components that draw brackets and standings from HTML. Use whenever a page must show a single or double elimination bracket, a round robin, a group stage, a cross table, league standings or a Swiss system, or when the code holds a <klados-…> tag, even if the user only says « show the bracket », « who plays whom » or « the group table ». Covers the choice of the view, the HTML to write from any backend or framework, live updates, styling and checking the result.
license: MIT
---

# Klados

Klados draws a tournament from the HTML inside its tag. Your work is to write that HTML, from a template or a component: every match, its two sides, who won. Klados places the matches, draws the lines, ranks the players, zooms and scrolls.

There is no data to hand over in JavaScript: no `matches` property, no JSON, no call to start, no event to listen to.

## 1. Choose the tag

| The event | Tag |
|---|---|
| Single elimination | `<klados-single-classic>` |
| The same, as a circle: players shown by a flag or a crest rather than a name | `<klados-single-circle>` |
| Double elimination | `<klados-double-classic>` |
| Round robin, group, league: who is ahead | `<klados-robin-standings>` |
| The same: who beat whom | `<klados-robin-crosstable>` |
| Swiss system | `<klados-swiss-standings>` |

One tag holds one stage. Groups then a bracket: one tag per group, one for the bracket. All formats share one HTML, so another view of a format is another tag around the same content. Both views on one page: write the matches in each tag, with other `id`s in the second.

## 2. Load it

One script and one stylesheet per view, both in the `<head>`, only for the views on the page. The path follows the tag: `<klados-FORMAT-VIEW>` is `dist/FORMAT/VIEW.js` and `dist/FORMAT/VIEW.css`.

```html
<link rel="stylesheet" href="…/dist/single/classic.css">
<script type="module" blocking="render" src="…/dist/single/classic.js"></script>
```

With a bundler, import both paths, `@userforged/klados/dist/single/classic.js` and `.css`. The package has no root entry: `import '@userforged/klados'` fails. Each file is complete and may be copied anywhere.

**Not on npm yet**: `npm install` fails. Download the two files of the view into the site, from `https://userforged.github.io/klados/dist/single/classic.js` and `.css`. Do not load them from that address: it follows the latest code, and changes without notice.

## 3. Write the matches

```html
<klados-single-classic>
  <h2>Top 4</h2>
  <fieldset data-round="1">
    <legend><h3>Semi-finals</h3></legend>
    <section data-match="1" id="match-1">
      <ul>
        <li data-player="goku" data-winner><span data-place="left">JP</span> Goku <span data-score>2</span></li>
        <li data-player="batman"><span data-place="left">US</span> Batman <span data-score>1</span></li>
      </ul>
    </section>
    <section data-match="2" id="match-2">
      <ul>
        <li data-player="pikachu">Pikachu</li>
        <li data-player="frieren">Frieren</li>
      </ul>
    </section>
  </fieldset>
  <fieldset data-round="2">
    <legend><h3>Final</h3></legend>
    <section data-match="3" id="match-3">
      <ul>
        <li data-player="goku">Goku</li>
        <li data-winner-of="2">Winner of match 2</li>
      </ul>
    </section>
  </fieldset>
  <fieldset data-round="2">
    <legend><h3>Third place</h3></legend>
    <section data-match="4" id="match-4">
      <ul>
        <li data-player="batman">Batman</li>
        <li data-loser-of="2">Loser of match 2</li>
      </ul>
    </section>
  </fieldset>
</klados-single-classic>
```

Klados reads the attributes, not the elements. Keep these elements all the same: without JavaScript, the page shows them as a list.

- **`data-player` is an identity**: a database id or a slug, the same in all the matches of that player, never the name shown. Lines and rankings follow it.
- **Mark every result yourself**: `data-winner` on the side that won, or `data-draw` on the match. Klados never reads a score: when your data holds scores alone, compare them yourself, by the rules of the event. A finished match without a mark gets no line and counts in no ranking, and nothing warns you.
- **An attribute counts by its presence, whatever its value.** `data-winner="false"` is a win. React and Vue write exactly that for `false`: pass `won ? '' : undefined`. The same goes for `data-draw`, `data-qualified` and `data-eliminated`.
- **A player not known yet**: put `data-winner-of` or `data-loser-of`, with the identifier of the match they will come from, in place of `data-player`. Do it for every match to come, and the whole bracket is drawn from the first day. Once the match is over, mark its winner and write the name in the next match in the same update.
- **A match has exactly two sides**, side by side in one parent, each carrying its attributes itself. `data-score` and `data-place` are direct children of the side. A `data-place` holds a flag or two characters on the `left`, or a team `above` the name. No score, no flag: leave the element out rather than empty. Nothing else goes in a match.
- **`data-round` is a whole number from 1**, on the one element that holds the matches of the round. Its name goes in the `<legend>`. A round to come may hold its title alone. In a bracket, write nothing else beside its matches: a date or « best of 5 » goes in the `<legend>`, kept short.
- **`data-match` is unique in the tag, without spaces, and stays the same** from one update to the next. Give the match an `id` too, unique in the whole page: links and tools that compare two pages use it.
- **Order**: the first side of a match is the one that comes from the upper match.
- **A match that opens a page** is the link itself: `<a data-match="5" id="match-5" href="/match/5"><ul>…</ul></a>`.

### A player without an opponent

| Format | Write |
|---|---|
| Elimination (a bye) | nothing, even when your data has a match for it: the player appears in the next match they play. Not known yet, they carry there the origin they had before the bye, `data-loser-of="3"`, never the identifier of the bye |
| Round robin, odd number of players | nothing |
| Swiss system | a match whose other side has no `data-player`, `<li>bye</li>`, with `data-winner` on the player when the rest is worth a win |

### In a bracket

- **Third place**: a round of its own, with the rank of the final, as above.
- **`open-at="13"`** on the tag opens on the round of that match rather than on the first one: useful once the event is under way. Not in the circle, which shows everything.
- **Only a part of the event**, a top 8 for instance: write those matches and nothing else. An origin that names a match you left out draws no line and does no harm.
- **Several phases, one page each** (pools, then a top 8): put a link directly in the side of a player, `<a data-place="previous" href="/pools/12?match=31">Pool 12</a>` in their first match of the page, `data-place="next"` in their last one. It shows as an arrow beside the match. The other page reads the match in its address and writes it in `open-at`. Not in the circle, nor in a match that is a link itself: HTML allows no link inside a link.
- **Double elimination**: the rounds of the losers' side carry `data-section="losers"` and count from 1 again, whatever your data calls them (−1, −2…). A rank nobody uses takes no column. Someone who drops there is `data-loser-of` a match of the winners' side; there, `data-winner-of` only names a match of the losers' side.
- **The grand final** is one more round of the winners' side, without `data-section`, its rank one more than the winners' final. Its sides come from the two finals, both by `data-winner-of`. A second grand final is one more round again, its sides `data-winner-of` and `data-loser-of` the first: write it only when it is to be shown.
- **In the circle**, a player is one image directly inside the side, with an `alt`, or one name.

### In a round robin or a Swiss system

- **The ranking comes from the results**: by wins, or by points with `points="3 1 0"` on the tag, for a win, a draw and a loss; `points="1 0.5 0"` for chess.
- **Equal players share a rank.** When the event has a tie-break, a penalty or a goal difference, compute the ranking on your side and write it in the tag, first to last. It replaces the other one whole, `points` included, so write every figure to show, the one that ranks first. A figure keeps its images and its links:

```html
<ol data-standings>
  <li data-player="goku" value="1" data-qualified>Goku <span data-stat="Points">6</span> <span data-stat="Diff">+4</span></li>
  <li data-player="batman" value="2">Batman <span data-stat="Points">6</span> <span data-stat="Diff">+1</span></li>
</ol>
```

- **A player is described once**: the table takes their name, image, link, `data-short` and `part` from your ranking, else from your list of players, else from the first match that names them. What you write in a later place is lost there.
- **Players who have no match yet** show once they are in a list: `<ul><li data-player="frieren">Frieren</li></ul>`, directly in the tag.
- **`data-short="GOK"`** on a player gives the name used where room is short: write it as soon as names are long or there is a cross table.
- **Swiss**: `qualified-wins="3"` and `eliminated-losses="3"` on the tag say who is through and who is out. With a fixed number of rounds, leave them out and mark `data-qualified` in your own ranking.
- **Long rounds**, under either standings: `open-at="42"` opens on the round of that match alone, any match of the round being played; `per-page="8"` cuts a round into pages while it shows alone; `show="table"` keeps the table alone.
- **Cross table**: `meetings="2"` when players meet twice, `home-away` when it matters who hosts: the side written first is at home.

## 4. Update it

Change the HTML in any way, one score or everything at once: Klados draws again and the visitor stays on the same matches, as long as `data-match` and `data-player` keep their values.

Klados writes two attributes on your elements, `style` and `hidden`, on matches, players, titles and rounds, in the circle on all that a side holds. Leave both to it there: to filter matches out, take them out of the HTML.

## 5. Style it

**In both `classic`, and for the matches under the standings, the matches are your elements**: background, border and colours are ordinary CSS. Their place and their width are not: no `margin`, `position`, `width` or `transform` on a match, but the settings below. **The tables are copies in a shadow root**: only the settings and `::part()` reach them. A listener set on a match does not hear a press on its copy: make the match or the name a link. **In the circle**, only the color, the family and the weight of the text are yours, and only a whole match can be a link.

**The settings are custom properties that open with the name of the view**: `line-color` below is `--single-classic-line-color` for `<klados-single-classic>`. There is none in `--klados-…`. The usual ones:

| View | Settings |
|---|---|
| All | `font-family` |
| Both `classic` | `line-color`, `line-width`, `line-radius`, `round-gap` |
| Both `classic`, both standings | `match-width`, `match-gap`, `match-player-height`, `match-border-color`, `match-score-background`, `match-winner-score-background` |
| Circle | `line-color`, `line-width`, `slice-background`, `winner-slice-background` |
| All tables | `table-border-color`, `heading-background`, `row-height`, `player-column-width` |
| Both standings | `qualified-border-color`; `qualified-row-background` in the round robin alone |
| Cross table, Swiss system | `won-cell-background`, `drawn-cell-background`, `lost-cell-background` |

To look at home on a page:

- **Font**: every view except the circle writes in a fixed-width font. Name the font of the page, `--single-classic-font-family: Georgia, serif`: `inherit` is ignored without a word.
- **Dark mode** follows `color-scheme`: without `color-scheme: light dark`, or `dark`, on the page, Klados stays light.
- **Background**: Klados paints that of the color scheme, white or nearly black. On any other, give yours to the tag of a bracket, to `::part(table)` of a round robin, to `::part(row)` of a Swiss system, and to `[data-match]`. Keep it opaque: titles and names stay above what scrolls.
- **A row or a column of a table**: write a `part` with a name of yours on the player or on the figure of your own ranking, `<li data-player="yamcha" part="relegated">`, then `klados-robin-standings::part(relegated) { background: … }`. One row in two is `::part(even)`.
- **The qualified, the buttons**: `klados-swiss-standings::part(qualified)`, `::part(button)`, `::part(arrow)`. `hide-controls` on the tag hides all the buttons, arrows and tabs.
- **Width**: the tag takes that of its container and never widens it. In a flex row, give it `flex: 1`.

**The words are in English.** On a page in another language, translate all those of the view, by attributes on the tag. `short-…` is what shows and `label-…` the same in full, for screen readers: one does not set the other.

| View | Attributes |
|---|---|
| The three brackets | `label-in`, `label-out` (zoom) |
| Both `classic`, besides | `label-up`, `label-down` (further up, further down), `label-forward` (next match), `label-back` (« Previous match, player », a number follows) |
| Double elimination, besides | `label-winners`, `label-losers` |
| All tables | `short-` and `label-` with `player`, `won`, `drawn`, `lost`; `label-open` (a match to play) |
| Both standings | `short-` and `label-` with `rank`, `points`; `label-out` (« All », a tab), `label-round`; with `per-page`, `short-` and `label-` with `pages`, `size`, `up`, `down` |
| Round robin standings | `short-played`, `label-played` |
| Swiss system | `short-` and `label-` with `record`, `round`; `label-qualified`, `label-eliminated` |

## 6. Check it

1. **Count.** *N* players: *N* − 1 matches in a single elimination, one more for third place; 2*N* − 2 in a double, one more with a second grand final; *N*(*N* − 1) / 2 in a round robin, times the number of meetings.
2. **Open the page and read the console.** Most faults in the HTML give one warning, which starts with the name of the tag. A match that Klados could not place stands below the view.
3. **Look at the lines**: every winner has one to their next match, except from the losers' final to the grand final. A missing line gives no warning: the winner is not marked, the two matches do not name the same `data-player`, or `data-winner-of` names no match of the tag.
4. **Look at it at 390 pixels wide**, and once with JavaScript off: every match must read as a list.

## 7. When this page does not say

An ordinary page needs nothing more than the sections above. For the rest, the contract settles everything: each attribute, method, custom property, part and wrong case. Read the copy of the installed version, `node_modules/@userforged/klados/CONTRACT.md`, else <https://raw.githubusercontent.com/Userforged/klados/main/CONTRACT.md>. It is long: `grep -n '^## '`, then read the section.

| Looking for | § |
|---|---|
| Attributes of a bracket's tag, `zoom()` and the other methods | 2 |
| Every attribute of the HTML; what goes where in a match | 3 |
| Order, lines, places, double elimination; what each fault gives | 4, 5 |
| Custom properties and parts of a bracket, its height, its zoom | 7 |
| The circle | 8 |
| Round robin: ranking, attributes, custom properties, parts | 9 |
| Swiss system: the same, rounds, pages | 10 |
| How many matches and rounds; a round robin schedule; usual tie-breaks | 12 |

What is not in the contract does not exist: do not guess an attribute, nor reach into the shadow root. Klados shows a tournament, it does not run one: seeding, schedules, tie-breaks, who advances and the entry of results are the site's work, and the games inside a match are not drawn.
