# The contract

What your page writes, what Klados does with it, what each side may count on. It is written for whoever produces the HTML: a server template, a framework component, or a person.

Status: `<klados-single-classic>`, `<klados-double-classic>` and `<klados-single-circle>` are in the repository, not on npm yet. While the version is 0.x, a change here is a breaking change and is announced as such. From 1.0 on, it needs a new major version; new optional attributes do not.

`<klados-single-circle>` reads the same HTML, and what follows holds for it too, except where § 8 says otherwise.

## 1. Who does what

| Your page | Klados |
|---|---|
| Writes every match as HTML, in full, inside the tag | Places the matches and the round titles, joins them with lines, opens at the size you gave them, zooms and scrolls by whole groups |
| Knows the format and names the drawing | Never guesses a format |
| Decides what a match shows: names, flags, scores, winner, forfeit, « to come » | Never writes it, and reads none of it: its CSS dresses what you mark (§ 3) |
| Dresses its matches further with its own CSS | Draws a match box, or slices in a circle |
| Follows the tournament and updates the HTML | Draws again when the HTML changes |

A **group** is a match that leads to no other on screen, with all those on screen that lead to it; small ones share the room of the tallest, one below the other, as many as it holds. The **frame** is the part of the tag where the drawing shows, and inside which it scrolls.

## 2. The tag

`<klados-<format>-<drawing>>`, one tag per drawing: the format says who meets whom, the drawing how the matches are arranged, how it looks and which buttons it offers. `classic` is the ordinary drawing of a format, the one to take when in doubt.

| Tag | State |
|---|---|
| `<klados-single-classic>` | now: single elimination, from left to right |
| `<klados-double-classic>` | now: double elimination, winners above, losers below, from left to right |
| `<klados-single-circle>` | now: single elimination, the first round outside, the final in the middle (§ 8) |

- Give it an `aria-label` that names the bracket; Klados sets the role that goes with it.
- `min-zoom` on the tag: the lowest zoom, as a share of the size you gave your matches, from `0.1`, the default, to `1`. The closest is always one match.
- `label-in`, `label-out`, `label-up`, `label-down`, `label-left`, `label-right`, `label-back`, `label-forward`: what a screen reader calls the buttons and the arrows, in English unless you say otherwise. They are read as text, never as HTML. `label-winners`, `label-losers`: the words shown on the button of `<klados-double-classic>` that leads to that side, « Winners » and « Losers » by default. `label-back`, the arrow towards the match a player comes from, is followed by the number of that player: write it as « Previous match, player ».

### The moves

Whatever a visitor can do with a button or an arrow, a script can ask the tag for, once its module is loaded:

| Method | Does |
|---|---|
| `go(way)` | one step: `'in'` or `'out'` for the zoom, `'left'` or `'right'` for the rounds, `'up'` or `'down'` for the groups; `<klados-single-circle>` takes `'in'` and `'out'` only |
| `back(match, player = 1)` | shows the match that this player comes from |
| `forward(match, place = 1)` | shows the next match of whoever took this place in this one: `1` the winner, `2` the loser |

- `match` is the identifier you wrote in `data-match`. Players are counted from 1, in the order of the page, those without an origin included.
- `<klados-double-classic>` alone also takes `go('side')`: to the other side of the bracket. It keeps the rounds on screen when that side has some there, and goes to its last match otherwise.
- A match several rounds away is reached in one movement. A move that leads nowhere does nothing.

## 3. The attributes

Klados reads these five to build the drawing. The elements that carry them, and what stands between them, are yours; an ordered list of rounds, each holding an ordered list of matches, reads best without JavaScript.

| Attribute | On | Value |
|---|---|---|
| `data-round` | an element holding the matches of one round | the round's rank in its section, a whole number from 1 |
| `data-section` | the same element | `losers` for the losers' side of a double elimination; absent for the winners' side and in a single elimination |
| `data-match` | an element inside a round | an identifier, any text without spaces, unique inside the tag |
| `data-winner-of` | an element inside a match, one per side | the identifier of the match this side's player won |
| `data-loser-of` | the same | the identifier of the match this side's player lost |

- **A title**: the first heading (`h1` to `h6`) of a round, outside its matches, is placed above the column, even when the round has no match yet; when its matches stand under the bracket (third place), just above the first of them. When two rounds share a column, the title of the second one goes below the drawing. Keep that one to a few words: on several lines, it spaces out the whole drawing. A title may be missing.
- **Anything else in a round** stays readable, below the drawing, provided it sits in an element of its own: a bare text beside the matches cannot be placed.
- **A match has two sides.** Each result feeds one side at most: a winner plays one next match, and so does a loser.
- **A side** carries at most one of the two origins. A side without origin enters the bracket there. A side whose player is not known yet carries its origin all the same: the bracket is drawn in full from the start.

The next ones dress the match box. Its CSS reads them; its script only looks at `data-place`, to tell a place from a player.

| Attribute | On | Says |
|---|---|---|
| `data-place="left"`, `"right"` | an element directly inside a side | its place, on that side of the name |
| `data-place="above"` | the same, written before the name | a line above the name |
| `data-place="left"`, `"right"` | a direct child of the match | one place shared by both sides: three lines of two characters at most |
| `data-winner` | a side | the name turns bold, its right place takes the winner's colour |

- **The two sides** are the direct children of the match that carry no `data-place`. Write no other element there.
- **Left and right** hold two characters or a flag; anything longer is cut, whatever your page sends: the whole text stays in your HTML, for screen readers and for the list without JavaScript. With a font of your own (`--klados-font`), in Chinese, Japanese and Korean, or when the match is alone on screen, a third character may still show. Set `lang` on pages in these languages: the places widen to fit.
- **Above** holds a longer text, such as a team; it is cut when it does not fit, and so is a name. With a single match on screen, both show in full.
- **Every place is optional.** One missing on both sides takes no room, so leave it out rather than empty. One missing on a single side keeps its room, and the names stay aligned.

**A match that opens a page** is a link that carries `data-match` itself: `<li><a data-match="5" href="/match/5"><p>Goku</p><p>Batman</p></a></li>`. The whole box can be pressed, with the keyboard too; where a press in the furthest view zooms back in (§ 7), and once matches show at less than half of their size, a finger or a mouse zooms in on it instead.

```html
<klados-single-classic aria-label="Pool A">
  <ol>
    <li data-round="1">
      <h3>Semi-finals</h3>
      <ol>
        <li data-match="1">
          <p data-winner><span data-place="left">JP</span> <span data-place="above">Kame House</span> Goku <span data-place="right">2</span></p>
          <p><span data-place="left">US</span> Batman <span data-place="right">1</span></p>
        </li>
        <li data-match="2"><p>Pikachu</p><p>Frieren</p><span data-place="right">TV</span></li>
      </ol>
    </li>
    <li data-round="2">
      <h3>Final</h3>
      <ol>
        <li data-match="3"><p data-winner-of="1">Goku</p><p data-winner-of="2">to come</p></li>
      </ol>
    </li>
    <li data-round="2">
      <h3>Third place</h3>
      <ol>
        <li data-match="4"><p data-loser-of="1">Batman</p><p data-loser-of="2">to come</p></li>
      </ol>
    </li>
  </ol>
</klados-single-classic>
```

## 4. The rules of a bracket

1. **A round is a column.** Inside a section, the rank decides the column, not the position in the page. A rank nobody uses takes no column, so a bracket may start at its third round. Ranks are never compared from one section to the other.
2. **Order.** Follow the lines back from the last matches: the first side of a match always comes from the upper one. Matches whose winner goes nowhere follow the order of the page, from top to bottom.
3. **A line** joins a match to the one its winner plays next, inside one side of the bracket: none goes from the losers' final to the grand final, where an arrow leads when the two are not on screen together. `data-loser-of` draws none.
4. **A match that is not played is not written** (a bye), and it leaves no trace: the side where its player does play carries the origin that player had before it. Someone who has not played yet has none. Someone who lost match 3, then had no opponent, carries `data-loser-of="3"`.
5. **Any shape is accepted, and only what you write is drawn.** A number of players that is no power of two, players entering late, a bracket that starts after its first round (a top 8) or stops before its final: a round of 16, then four quarter-finals whose winners go to the next phase. Klados never completes a bracket, and draws no line towards a match you did not write.
6. **Third place, fifth place…** A match of the winners' side whose two sides both carry `data-loser-of` stands apart, in the column of its rank and below its title; so does a match whose two sides both come from such matches: third place under the final, fifth place and beyond under the bracket. Give it a round element of its own, with the rank of the round it is played with: the final's, for third place.
7. **Double elimination.** The grand final belongs to the winners' side, as the round after its final. It stands right after that final, on the same row, even when the losers' side goes further right; each side starts at the left edge. A possible second match is one more round, one rank higher, whose two sides come from the first: `data-winner-of` and `data-loser-of`. Write it only when you want it drawn. A bracket may have no winners' side.

## 5. When the HTML is wrong

Klados always shows every match it can. Each fault gives one warning in the console, never repeated when the page changes.

| Case | Result |
|---|---|
| An origin names a match that is not in the tag | no line; no message, this is how a bracket is cut |
| An origin names a match of the same round or a later one, in the same section | the link is ignored, warning in the console |
| In a double elimination, a side of the losers' side carries `data-winner-of` a match of the winners' side | the link is ignored, warning |
| Two sides name the same result of the same match | the first one is linked, the second is read as having no origin, warning |
| The same identifier twice | the first one is linked, the other is placed without any line, warning |
| `data-section` holds a word the drawing does not know; in a single elimination, `losers` is one | read as absent, warning |
| A match outside a round | left out of the drawing but visible, below it, warning |
| A round without a valid rank | left out with its matches, visible below the drawing, one warning for them all |
| No match at all | nothing drawn, no error |

## 6. Changing the page

- **Any change is allowed**: a text, a class, one match, the whole content. Klados draws again by itself: before the next paint when the content changes, at the next frame when only a size does. `min-zoom` and the names of the buttons are followed too. There is no event to listen to, and no method to call for this: those of § 2 only move the drawing.
- **Klados never adds, removes or moves an element of yours.** It writes only two attributes: `style` on matches and titles, `hidden` on matches. If your tool erases either, Klados writes it again.
- **`hidden` marks the matches that are off screen**: those of the rounds already passed, those further than the next round, and a match of the next round that finds no room beside the groups on screen. Do not set it on a match yourself: Klados removes it. Its value is `until-found`, so the browser's own search still finds these matches, and a link to one (`href="#…"`, the `id` of the match) brings the drawing to it. A browser that does not know this value hides them plainly. A screen reader reads the rounds on screen and the next one; the others follow as the drawing scrolls.
- **The visitor stays on the same matches** when the page changes, even when every element is replaced. Klados recognises a match by its `data-match`: keep the same identifier for the same match.
- **The lines are out of reach**, in the tag's shadow root: a tool that rewrites the page's content does not touch them.
- Positions depend on the attributes and on the size of the matches. Changing a name moves nothing as long as the height stays the same.
- If your tool compares the old and the new page, give each match a stable `id`.

## 7. Style

Fifteen custom properties, set on the tag or above it. All are optional.

| Custom property | For | Sets | Default |
|---|---|---|---|
| `--klados-line-color` | every drawing | the colour of the lines | `currentColor`; in the circle, a grey, `light-dark(#7d8790, #8b949e)` |
| `--klados-line-width` | every drawing | their thickness | `1px`; in the circle, `2px` |
| `--klados-line-radius` | the two `classic` | the rounding of their corners | `0px` |
| `--klados-match-width` | the two `classic` | the width of every match, padding and border included | from `8rem` to `11.25rem`, as wide as two rounds side by side allow |
| `--klados-match-gap` | the two `classic` | the smallest space between two matches of a round | `0.75rem` |
| `--klados-column-gap` | the two `classic` | the smallest space between two rounds, stretched up to three times when there is room | `1.5rem` |
| `--klados-title-gap` | the two `classic` | the space between a title and the first match below it, never less than half of `--klados-match-gap` | `0.5rem` |
| `--klados-section-gap` | `<klados-double-classic>` | the space between the winners' side and the losers' side | `2rem` |
| `--klados-font` | every drawing | the font of the drawing | the fixed-width font of the device; in the circle, that of the page |
| `--klados-limit-color` | the two `classic` | the edge that lights up when there is nothing further that way | `#e5484d`, a discreet red |
| `--klados-winner-color` | the two `classic` | in the match box, the background of the winner's right place; its text takes the background colour of the color scheme | `light-dark(#1f2328, #e6e8eb)` |
| `--klados-box-line` | the two `classic` | in the match box, its border and the line between the two sides | `light-dark(#c4cad1, #4b535c)` |
| `--klados-box-fill` | every drawing | the background of the left and right places of a match box; in the circle, that of a slice | `light-dark(#eef0f2, #2a2f36)` |
| `--klados-slice-winner` | `<klados-single-circle>` | the slice of a winner | `light-dark(#c9dffc, #1f3f66)` |
| `--klados-flip` | `<klados-single-circle>` | how far a name or an image that would stand upside down is turned | `180deg` |

- A drawing offers only the settings that act on it: the second column says which. One made for several drawings means the same in all of them; a drawing that needs its own adds it to this table.
- They change with the page: in a media or container query, a theme, a hover. Klados draws again by itself.
- The colours of the match box follow the `color-scheme` of your page: without `color-scheme: light dark`, they stay light.
- Any other look of a match or a title (background, border, font, colours) is ordinary CSS on your own elements.
- **Every match has the same height**, taller as soon as one side of the drawing has a line above. A border or a padding of yours on the matches adds to it; the tallest match of the rounds on screen sets the spacing of all.
- These belong to Klados, no rule of yours can change them: the width of a match; `position`, `inset`, `margin` and the place in the grid of matches and titles; in the match box, also the margins and padding of the sides and places, the height of the sides, the width of the places, and `white-space` on sides and lines above: a name holds on one line, unless its match is alone on screen. Everything else is yours. Nothing stops these, so leave them alone: `translate`, `transform` and `align-self` on matches and titles, which would shift them out of their place; `max-width` on matches and `max-height` on sides, which hold their size. A `transition: all` of yours would animate the placement.
- The rest of Klados' CSS sits in `@layer klados`, so any rule of yours outside a layer wins over it.
- **The elements between the tag and the matches are opened** once the bracket is drawn (`display: contents`): their own layout, margins, background, `position`, `overflow` or `transform` no longer count. Without JavaScript, they count again.
- **The tag takes the width of its container and never widens it.** Its content gives it no width: in a `display: flex` row, give it one, or `flex: 1`.
- **The zoom goes by rounds.** The drawing opens at 100 %, each match at the size you gave it, on as many rounds as hold whole in the frame; when not even one match holds, it is shown smaller. Further back, rounds come one by one while matches keep half of their size or more, then all those that hold at the lowest zoom at once. In a double elimination, the rounds that come one by one are those of the winners' side. Closer, they leave one by one, down to a single match, up to three times its size: one by one, matches for places come after the others of their column.
- **One ladder of steps, the same in and out.** Each step takes the roundest size that costs at most a tenth of what the frame allows: a multiple of 100 %, else of 50 %, 25 %, 10 %, 5 % or 2.5 %, else the exact one. Each one changes what one sees: a step that shows nothing more of the side on screen than a closer one, only smaller, is left out, and so is one, further back than 100 %, that shows fewer matches than the step before it. The view that shows the most is always offered. Two fingers go through the same steps on a touch screen; on a trackpad, they zoom the page.
- **The drawing always stands on one of these steps.** It opens on the one described above, or on a closer one that shows as much of the first side: larger than 100 %, then. When the frame, a setting or the bracket changes, a step the visitor chose gives way to the one that shows the nearest number of matches. When only the height of the matches changes, as a result may do, the drawing keeps its number of rounds, or the nearest one still offered. In the furthest view, pressing a spot may lead back there, at the size the drawing opens at on that side: the drawing chooses, `<klados-single-classic>` and `<klados-double-classic>` do.
- **The frame keeps its height** at every zoom and in every round. Give it yours with plain CSS: `height` on the tag, or anything that sets one (`max-height`, a grid row, `flex`); the buttons take their share of it. Without one, it is that of the rounds that hold at 100 %, on the taller side of a double elimination, never more than the window shows, or than 300 pixels in a window shorter than that. A whole bracket of hundreds of players, a lowest zoom and a fixed height do not go together: the drawing scrolls.
- `display` on the tag may be `block`, `flex` or `none`: the drawing is the same, or hidden. `hidden` on the tag hides it too.
- The drawing scrolls inside the tag, with the keyboard too, and rests on whole groups: sideways one round at a time, up and down by one group or more. At its end, the page around it scrolls on if it can.
- **A double elimination shows one side at a time**, until the whole bracket holds in the frame: then both show together, `--klados-section-gap` apart. Until then, the scroll goes down from the last group of the winners to the first of the losers. Sideways, each side ends at its own last round, so the losers' side may go further right.
- Beside the drawing, in what the frame leaves empty, the wheel moves the page only. The tag's own `scrollLeft` stays at zero.
- `scrollIntoView()` reaches the matches of the rounds on screen only. It does not reach a hidden match, and may stop one group beside the one you asked for, as may a script that changes the address. A link to the match always brings it in sight (§ 6), and so does the Tab key when the match can take the focus.
- **The titles stay in sight** above the scroll, on the background of the tag, which is that of the color scheme by default. If your page has a background of its own, give it to the tag too.
- Whoever asks their device for less motion sees each change at once.
- The drawing goes from left to right whatever the direction of the page; names keep the direction of the page.

## 8. The circle

`<klados-single-circle>` has no match box. **Its unit is the player**: each one has a slice of a ring, two neighbours that touch are a match, and the winner moves one ring inwards, down to the final in the middle. It suits players shown by an image, the flag of a country or the crest of a team, better than names; names work too.

```html
<li data-match="1">
  <p data-winner><img src="fr.svg" alt="France"><span data-place="right">3</span></p>
  <p><img src="jp.svg" alt="Japan"><span data-place="right">1</span></p>
</li>
```

- **One item per player**: an image, directly inside the side, or else a text; next to an image, a text does not show, but a screen reader still reads it. Without a text, give the image an `alt`. It is as large as its slice allows, and a long name gets smaller rather than cut. **One score**: `data-place="right"`, two characters or so, against the border the two opponents share, or at the foot of a slice higher than it is wide. The other places do not show. They stay in your HTML.
- **Everything follows the ring**, tilted, but never upside down: what would be is turned back by half a turn. `--klados-flip: 0deg` leaves it as the circle puts it, the scores and the final excepted.
- **Scores show all together or not at all**: as soon as those of every match in the view can be read. `score-rounds="3"` on the tag also hides them when more than three rounds show, `score-rounds="0"` always.
- **`data-winner` colours the slice**, and tells where the line to the next match begins: this drawing does read it, § 1 notwithstanding.
- **It opens on the whole bracket.** `in` takes the outer round away, `out` brings it back. When there is room, the rings come apart, and a curved line leads each winner to its slice in the next match; before a result, it leaves from between the two players.
- **Pressing a match puts it in the middle**, with those that lead to it, on as many rounds as were on screen at most. `out` then brings back its outer rounds, then puts the next match in the middle, and so on to the whole bracket. Pressing the match in the middle also leads to the next one, or opens its page when the match is a link. `back` and `forward` put the match they lead to in the middle; `go()` takes `'in'` and `'out'` only.
- Between the two buttons stands the title of the round of the match in the middle; the others are there for screen readers only.
- **A bracket that stops before its final** leaves the middle empty, its last matches side by side on the first ring. A player who enters late leaves an empty place outside.
- **Matches for places** (§ 4.6) are small circles of their own, in the lower corners, then in rows below. They show with the whole bracket only, and never go to the middle: what leads to one shows the whole bracket, and a press opens its page when it is a link.
- **Its size**: as wide as the tag, and 85 % of the window high at most, 300 pixels at least, buttons and matches for places not counted. A height you give to the tag is kept, all included.
- **`style`** is also written on the sides, on their image and on their score. Do not use `transform` there.
- `hidden` marks the matches the view leaves out; the browser's search and a link put them in the middle.
- Two fingers do not zoom the drawing.
- A press on a slice belongs to the drawing: a link or a button inside a side does not receive it. The keyboard reaches a match that is a link, and brings it in sight.
- **With the keyboard**, on one of the two buttons, the up and down arrows put in the middle the match shown above or below it, and the right arrow the next one. When the bracket stops before its final, the right arrow goes from one last match to another. A key that leads nowhere scrolls the page as usual.
- **A background or a border on a match or a side does not show**: `--klados-box-fill` and `--klados-slice-winner` colour the slices. The colour, the font family and the weight of a side are yours; its size and its spacing belong to Klados. A name takes the size of a new font at the next change of the page.
- The table of § 7 says which properties act here. `min-zoom` does not: the furthest view is always the whole bracket.

## 9. Loading

One module and one stylesheet per drawing, on npm once published:

| File | Import |
|---|---|
| the single elimination | `@userforged/klados/dist/single/classic.js` |
| its CSS | `@userforged/klados/dist/single/classic.css` |
| the double elimination | `@userforged/klados/dist/double/classic.js` |
| its CSS | `@userforged/klados/dist/double/classic.css` |
| the single elimination, as a circle | `@userforged/klados/dist/single/circle.js` |
| its CSS | `@userforged/klados/dist/single/circle.css` |

Every drawing follows the same pattern: `dist/<format>/<drawing>`. These paths are the real ones in the package, so they work the same with a bundler, a CDN or an import map.

- One shared file, `dist/core.js`, comes with each drawing: the module imports it by itself. If you host the files, keep the folders as they are.
- Load only the drawing shown. Importing the module declares the tag; there is nothing to start.
- **The CSS goes in the `<head>`**. So does the module, named by the page itself: found through another script, it arrives later.
- To avoid any jump while the page appears, let the module hold the first paint: `<script type="module" blocking="render" src="…">`.
- Without JavaScript, or if the module fails, the page shows your HTML as it is.

## 10. The arithmetic

What a complete bracket of *N* players always holds. Use it to check the HTML you write; Klados does not enforce it, since a bracket may be cut, or its players may come from an earlier stage.

`k` is the number of times 2 must be multiplied by itself to reach *N* or more: 3 for 5 to 8 players, 4 for 9 to 16.

| | Single elimination | Double elimination |
|---|---|---|
| Matches | `N − 1`, plus one for third place | winners' side `N − 1`, losers' side `N − 2`, then 1 or 2 grand finals |
| Rounds | `k` | winners' side `k`; losers' side `2k − 2`, or `2k − 3` when `N` is at most three quarters of `2^k` |
| Players without an opponent in round 1 | `2^k − N` | the same |
| Lines | `N − 2` | two fewer than the matches; one fewer with 2 players |
| Final ranks | 1, 2, 3-4, 5-8, 9-16… | 1, 2, 3, 4, 5-6, 7-8, 9-12, 13-16… |

- Behind all of it: **every match played gives exactly one defeat**, and a player leaves at the first one, or at the second in double elimination.
- **The second grand final** is played only when the player from the losers' side wins the first: each finalist then has one defeat.
- A player's rank is one more than the number of players who went further, so players out in the same round share it.

## 11. Not covered

- **Round robin and Swiss**: no attribute is defined yet. A round robin is a grid, which Klados does not draw yet.
- Entering results, computing who advances, seeding: Klados draws a bracket, it does not run a tournament.
