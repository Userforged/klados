# The contract

What your page writes, what Klados does with it, what each side may count on. It is written for whoever produces the HTML: a server template, a framework component, or a person.

Status: `<klados-single-classic>`, `<klados-double-classic>`, `<klados-single-circle>`, `<klados-robin-crosstable>`, `<klados-robin-standings>` and `<klados-swiss-standings>` are in the repository, not on npm yet. While the version is 0.x, a change here is a breaking change and is announced as such. From 1.0 on, it needs a new major version; new optional attributes do not.

**One HTML serves every format** (§ 3): a page changes view by changing the tag, as long as the format has it. What follows is about the brackets where it speaks of lines, columns and zoom. `<klados-single-circle>` differs where § 8 says so. A round robin adds its ranking, its settings and its wrong cases, in § 9, a Swiss system its own, in § 10; § 1, § 3 and § 6 hold for both.

## 1. Who does what

| Your page | Klados |
|---|---|
| Writes every match as HTML, in full, inside the tag | Places the matches and the round titles, joins them with lines, opens at the size you gave them, zooms and scrolls by whole groups; makes a table of a round robin or a Swiss system |
| Knows the format and names the view | Never guesses a format |
| Decides what a match shows: names, flags, scores, forfeit, « to come » | Never writes it. The tables copy the names and the scores as they are written, never a `data-place` |
| Marks who won, or a draw | Reads these marks: they give the lines of a bracket and the ranking of a table. Never compares two scores |
| Ranks the players itself when the results do not say it all (§ 9) | Shows that ranking as it is written, in place of its own |
| Dresses its matches further with its own CSS | Draws a match box, slices in a circle, or a table your CSS does not reach (§ 9) |
| Follows the tournament and updates the HTML | Draws again when the HTML changes |

**One tag draws one competition**: four pools are four tags, and the knockout after them is a fifth. What stands around them is your page's.

A **group** is a match that leads to no other on screen, with all those on screen that lead to it; small ones share the room of the tallest, one below the other, as many as it holds. The **frame** is the part of the tag where the view shows, and inside which it scrolls.

## 2. The tag

`<klados-<format>-<view>>`, one tag per view: the format says who meets whom, the view how the matches are arranged, how it looks and which buttons it offers. `classic` is the ordinary view of a format, the one to take when in doubt. A round robin has none: take the cross table to show who beat whom, the standings to show who is ahead.

| Tag | State |
|---|---|
| `<klados-single-classic>` | now: single elimination, from left to right, or the other way with `direction` |
| `<klados-double-classic>` | now: double elimination, winners above, losers below, from left to right, or the other way with `direction` |
| `<klados-single-circle>` | now: single elimination, the first round outside, the final in the middle (§ 8) |
| `<klados-robin-crosstable>` | now: round robin, each match where its two players cross (§ 9) |
| `<klados-robin-standings>` | now: round robin, the players from first to last with their figures (§ 9) |
| `<klados-swiss-standings>` | now: Swiss system, the path of each player, round after round (§ 10) |

**A heading directly inside the tag is its title**: it shows above the view, and names the tag for screen readers; when its text alone changes, the name of a bracket or a circle follows at the next change of something else. Without one, or for another name, give the tag an `aria-label`, which wins. Klados sets the role that goes with it. The settings below and the moves are those of the brackets; § 9 gives those of the round robin, § 10 those of the Swiss system.

- `direction="left"` on the tag: the bracket goes from right to left, the first round at the right, the final at the far left. Everything else turns with it: lines, arrows, scroll, the links to another phase (§ 3). `right`, the default, or anything else: from left to right, whatever the direction of the page. The text does not turn: a name, a score, the places of a match stand as they do in the other direction. Not in `<klados-single-circle>`.
- `min-zoom` on the tag: the lowest zoom, as a share of the size you gave your matches, from `0.1`, the default, to `1`.
- `max-zoom` on the tag: the highest zoom, as the same share, from `1`, never larger than the size you gave, to `3`, the default. At `3`, the closest step is always one match. Below, the zoom stops where matches would no longer grow, even with several still on screen.
- `open-at` on the tag: the identifier of a match. The view opens on its round, first on screen, with that match in sight, and on its side in a double elimination, instead of the first round; when fewer rounds are left than the frame holds, those before it show too. It counts for the opening only, so write that match before the tag is drawn: the visitor then stays where they are, whatever the page changes, `open-at` included. A link to a match in the address of the page wins, unless the tag is still hidden then. Not in `<klados-single-circle>`, which opens on the whole bracket.
- `hide-zoom-buttons`, `hide-move-buttons`, `hide-arrows`, on the tag, without a value: hides « − » and « + »; the buttons further up, further down and, in `<klados-double-classic>`, towards the other side; the arrows beside the matches, but for your links to another phase (§ 3). `hide-controls` hides them all. As with any boolean attribute of HTML, a value changes nothing: take the attribute away to show them. Hiding takes nothing else away: fingers, wheel, keyboard, links and the methods below act as before. On a computer, only the buttons zoom, but for a press in the furthest step (§ 7).
- `label-in`, `label-out`, `label-up`, `label-down`, `label-left`, `label-right`, `label-back`, `label-forward`: what a screen reader calls the buttons and the arrows, in English unless you say otherwise. They are read as text, never as HTML. `label-winners`, `label-losers`: the words shown on the button of `<klados-double-classic>` that leads to that side, « Winners » and « Losers » by default. `label-back`, the arrow towards the match a player comes from, is followed by the number of that player: write it as « Previous match, player ».

### The moves

Whatever a visitor can do with a button or an arrow, a script can ask the tag for, once its module is loaded:

| Method | Does |
|---|---|
| `zoom(way)` | `'in'`, `'out'`: one step closer, one step further; `'max'`, `'min'`: the closest and the furthest step, those that repeated presses on « + » and « − » would reach |
| `move(way)` | `'left'`, `'right'`: one round that way, the round before then the round after, or the contrary with `direction="left"`; `'up'`, `'down'`: the group of matches above, below; not in `<klados-single-circle>` |
| `back(match, player = 1)` | shows the match that this player comes from |
| `forward(match, place = 1)` | shows the next match of whoever took this place in this one: `1` the winner, `2` the loser |

- `match` is the identifier you wrote in `data-match`. Players are counted from 1, in the order of the page, those without an origin included.
- `<klados-double-classic>` alone also takes `move('side')`: to the other side of the bracket. It keeps the rounds on screen when that side has some there, and goes to its last match otherwise.
- A match several rounds away is reached in one movement. A method that leads nowhere does nothing, without an error; a button of yours is not told so.
- The buttons and the arrows of the view call these same methods.

## 3. The HTML

```html
<klados-single-classic>
  <h2>Pool A</h2>
  <fieldset data-round="1">
    <legend><h3>Semi-finals</h3></legend>
    <section data-match="1">
      <ul>
        <li data-player="goku" data-winner><span data-place="left">JP</span> <span data-place="above">Kame House</span> Goku <span data-score>2</span></li>
        <li data-player="batman"><span data-place="left">US</span> Batman <span data-score>1</span></li>
      </ul>
    </section>
    <section data-match="2">
      <ul>
        <li data-player="pikachu">Pikachu</li>
        <li data-player="frieren">Frieren</li>
      </ul>
    </section>
  </fieldset>
  <fieldset data-round="2">
    <legend><h3>Final</h3></legend>
    <section data-match="3">
      <ul>
        <li data-player="goku">Goku</li>
        <li data-winner-of="2">Winner of match 2</li>
      </ul>
    </section>
  </fieldset>
  <fieldset data-round="2">
    <legend><h3>Third place</h3></legend>
    <section data-match="4">
      <ul>
        <li data-player="batman">Batman</li>
        <li data-loser-of="2">Loser of match 2</li>
      </ul>
    </section>
  </fieldset>
</klados-single-classic>
```

A competition is a `<section>`: a title, its players, its groups. A group is a `<fieldset>` with its `<legend>`: competitions at the same stage. A round is a group of matches, a match the smallest competition, and the tag stands for the one it draws. This is the writing we advise, since it reads well without JavaScript. Klados reads the attributes, never the names of the elements, but for titles, for the list of a match that names nobody, and for `value` (§ 9): other elements give the same view.

| Attribute | On | Says |
|---|---|---|
| `data-round` | what holds the matches of one round | the round's rank on its side of the bracket, a whole number from 1 |
| `data-section` | the same element | `losers` for the losers' side of a double elimination; absent anywhere else |
| `data-match` | a match | its identifier, any text without spaces, unique inside the tag |
| `data-draw` | the same element | nobody won |
| `data-player` | a side of a match | the identifier of its player, the same in all their matches |
| `data-winner-of` | a side whose player is not known yet | the identifier of the match whose winner comes here |
| `data-loser-of` | the same | the identifier of the match whose loser comes here |
| `data-winner` | a side | this player won |
| `data-score` | an element directly inside a side | their score |
| `data-place="left"` | the same | a flag, a rank, a country, beside the name |
| `data-place="above"` | the same, written before the name | a line above the name, such as a team |
| `data-place="previous"`, `"next"` | a link directly inside a side | the phase this player comes from, the one they go to |
| `data-place="left"`, `"right"` | a direct child of the match | one place shared by both sides: three lines of two characters at most |

- **The sides of a match** are the elements beside the first one that names a player or an origin, itself included. When none does, they are the items of the list (`<ul>`, `<ol>`) the match holds. There are two of them: a match holds nothing else, but for a `data-place`. The attributes go on the whole side, not on the name inside it.
- **The name** is what a side holds outside `data-score` and `data-place`, and `data-stat` in a ranking (§ 9): a text, an image, a link.
- **A side that names nobody** shows its text: « bye », « to come ». An empty identifier names nobody either.
- **The result is what you mark**, never the score. A match is over once it has a winner or a draw, with a score or without. With both marks, it is a draw; with two winners, it has no result.
- **The title of a round**: its first `<legend>` or heading (`h1` to `h6`), outside its matches. A heading inside the `<legend>` lets screen reader users go from round to round, among those on screen. A round may have no title, and a title no match yet.
- **Anything else** directly in the tag stays readable, below the view. A round with no match yet shows whole above its column, its title and what you say there, such as the time of the draw; the circle and the tables show it below. Beside the matches of a round, write nothing else: a bracket has no place for it.

**Lines come from the players.** A player's line starts from the match they played before, once its winner is marked: nothing says where a known player comes from. Until a player is known, their side carries `data-winner-of` or `data-loser-of`, and the bracket is drawn in full from the first day. When you put the name in, mark the result of the match they come from in the same change, and nothing moves. An origin you write always wins over the ones Klados finds, on its side as on any other that would take the same result; written on a side with a known player, it serves the cases it cannot find: a bracket cut at its start or before its end.

In a bracket:

- **The title of a round** is placed above the column, even when the round has no match yet; when its matches stand under the bracket (third place), just above the first of them. When two rounds share a column, the title of the second one goes below the view. Keep that one to a few words: on several lines, it spaces out the whole view.
- **Each result feeds one side at most**: a winner plays one next match, and so does a loser. A side carries one origin at most.

In the match box, that of the two `classic` and of the standings:

- **`data-winner`** turns the name bold, and gives the score the winner's colour. Screen readers do not hear it: when the score does not tell who won, a penalty shoot-out or a forfeit, say it in the name of the winner. A draw without a score shows nothing either: write a score, or a word.
- **The score and the left place** hold two characters or a flag; anything longer is cut, whatever your page sends: the whole text stays in your HTML, for screen readers and for the list without JavaScript. With a font of your own (`font-family`, § 7), in Chinese, Japanese and Korean, or when the match is alone on screen, a third character may still show. Set `lang` on pages in these languages: the places widen to fit.
- **Above** holds a longer text, such as a team; it is cut when it does not fit, and so is a name. With a single match on screen, both show in full.
- **Score and places are optional.** One missing on both sides takes no room, so leave it out rather than empty. One missing on a single side keeps its room, and the names stay aligned.

**From one phase to another**, in the two brackets made of boxes: when a tournament goes on in another bracket, a pool then a top 8, a link in the side of a player leads to them there.

```html
<!-- on the page of the top 8 -->
<li data-player="goku"><a data-place="previous" href="/pools/12?match=31">Pool 12</a> Goku <span data-score>2</span></li>

<!-- on the page of pool 12 -->
<li data-player="goku" data-winner>Goku <span data-score>2</span> <a data-place="next" href="/top-8?match=1">Top 8</a></li>
```

- **Write `previous` in the first match the player has here, `next` in the last one**, for the loser too when they go on.
- **The link and its text are yours**: Klados shows them, and never checks where they lead. For the other page to open on the right match, its server writes `open-at` on the tag (§ 2).
- **It shows as an arrow beside the match**, level with its player, of another colour than those of the view and with a bar against it. Its text stands beside the arrow where the zoom leaves it room, before the first round on screen and after the last one of that side. Elsewhere the arrow stands alone; a screen reader says the text all the same, and so does a pointer that rests on it. No match grows nor moves for it. In the furthest level, once matches show at less than half of their size, no text shows, and a finger or a mouse zooms in on it instead.
- **The arrow is a copy of your link**, in the tag's shadow root: your CSS reaches it through `::part()` only (§ 7), and a listener set on the link does not hear a press on it. To change its text, replace the link: a text edited in place shows at the next change of the page only.
- **The other views leave it out**: it stays in your HTML.
- HTML allows no link inside another: in a match that is a link as a whole, as below, put the link to the match on the names instead.

**A match that opens a page** is a link that carries `data-match` itself: `<a data-match="5" href="/match/5"><ul>…</ul></a>`. The whole box can be pressed, with the keyboard too; in a bracket, where a press in the furthest level zooms back in (§ 7), and once matches show at less than half of their size, a finger or a mouse zooms in on it instead.

## 4. The rules of a bracket

1. **A round is a column.** On one side of the bracket, the rank decides the column, not the position in the page. A rank nobody uses takes no column, so a bracket may start at its third round. Ranks are never compared from one side to the other.
2. **Order.** Follow the lines back from the last matches: the first side of a match always comes from the upper one. Matches whose winner goes nowhere follow the order of the page, from top to bottom.
3. **A line** joins a match to the one its winner plays next, inside one side of the bracket: none goes from the losers' final to the grand final, where an arrow leads when the two are not on screen together. A loser's way draws none, whether it comes from their name or from `data-loser-of`.
4. **A match that is not played is not written** (a bye), and it leaves no trace: the player shows in the next match they play. While they are not known there, that side carries the origin they had before the bye: someone who lost match 3, then has no opponent, is `data-loser-of="3"`. A bye you do write is a match like any other, its winner marked.
5. **Any shape is accepted, and only what you write is drawn.** A number of players that is no power of two, players entering late, a bracket that starts after its first round (a top 8) or stops before its final: a round of 16, then four quarter-finals whose winners go to the next phase. Klados never completes a bracket, and draws no line towards a match you did not write.
6. **Third place, fifth place…** A match of the winners' side whose two sides both come from a defeat stands apart, in the column of its rank and below its title; so does a match whose two sides both come from such matches: third place under the final, fifth place and beyond under the bracket. Give it a round element of its own, with the rank of the round it is played with: the final's, for third place.
7. **Double elimination.** The grand final belongs to the winners' side, as the round after its final. It stands right after that final, on the same row, even when the losers' side goes further; both sides start at the same edge. A possible second match is one more round, one rank higher, whose two sides come from the first. Write it only when you want it drawn. Nothing marks the grand final. Klados takes the matches of a player in this order: on the winners' side up to their first defeat, then on the losers' side, then what remains on the winners' side. One who enters by the losers' side, wins its last match, then shows on the winners' side for the grand final, also comes from the losers' side, when their opponent there is known and has played on the winners' side before; in a bracket that starts later than that, write `data-winner-of`. A bracket may have no winners' side.

## 5. When the HTML is wrong

Klados always shows every match it can. In a bracket, one left out of a round it draws stands after the last row, at the end of the scroll, where no button leads: read the console, and correct the HTML. Each fault gives one warning in the console, never repeated when the page changes.

| Case | Result |
|---|---|
| An origin names a match that is not in the tag | no line; no message, this is how a bracket is cut |
| A match does not have two sides | left out of the view but visible, below it, warning |
| A winner is not marked | no line from that match for its players; no message |
| A match is marked won and drawn, or has two winners | a draw, or no result, for the lines and the ranking; what carries `data-winner` keeps its look; no message |
| Two players share an identifier | their matches are joined as those of one player |
| An origin names a match of the same round or a later one, on the same side of the bracket | the link is ignored, warning in the console |
| In a double elimination, a side of the losers' side carries `data-winner-of` a match of the winners' side | the link is ignored, warning |
| Two sides are written with the same origin | the first one is linked, the second gets no line, warning |
| The same identifier twice | the first one is linked, the other is placed without any line, warning |
| `data-section` holds a word the view does not know; in a single elimination, `losers` is one | read as absent, warning |
| A match outside a round | left out of the view but visible, below it, warning |
| A round without a valid rank | left out with its matches, visible below the view, one warning for them all |
| `open-at` names no match | as without it, no message |
| No match at all | nothing drawn, no error |

## 6. Changing the page

- **Any change is allowed**: a text, a class, one match, the whole content. Klados draws again by itself: before the next paint when the content changes, at the next frame when only a size does. The settings on the tag are followed too, but for `open-at` in a bracket (§ 2). There is no event to listen to, and no method to call for this: those of § 2 only move the view.
- **Klados never adds, removes or moves an element of yours.** It writes only two attributes: `style` on matches and titles, `hidden` on matches; in a round robin, both on players and matches; under the standings of either format, both on rounds too. If your tool erases either, Klados writes it again.
- **In a bracket, `hidden` marks the matches that are off screen**: those of the rounds already passed, those further than the next round, and a match of the next round that finds no room beside the groups on screen. Do not set it on a match, nor on a round of either standings, yourself: Klados removes it. Its value is `until-found`, so the browser's own search still finds these matches, and a link to one (`href="#…"`, the `id` of the match) brings the view to it. A browser that does not know this value hides them plainly. A screen reader reads the rounds on screen and the next one; the others follow as the view scrolls.
- **The visitor stays on the same matches** when the page changes, even when every element is replaced. Klados recognises a match by its `data-match`, and a player by their `data-player`: keep the same identifier for the same one.
- **The lines and the tables are out of reach**, in the tag's shadow root: a tool that rewrites the page's content does not touch them.
- In a bracket, positions depend on the attributes and on the size of the matches. Changing a name or a score moves nothing as long as the height stays the same; nor does marking a winner, unless a later match already names one of its two players (§ 3).
- If your tool compares the old and the new page, give each match a stable `id`.

## 7. Style

Each view has settings of its own: custom properties, set on the tag or above it, all optional. **Their names open with the view, as its tag names it**: `--single-classic-match-gap` for `<klados-single-classic>`, `--swiss-standings-match-gap` for `<klados-swiss-standings>`. The tables of this document give what comes after, `match-gap`; those of the round robin and of the Swiss system are in § 9 and § 10.

```css
:root {
  --single-classic-match-gap: 1rem;
  --double-classic-match-gap: 0.5rem;
}
```

The two `classic`:

| After the name of the view | Sets | Default |
|---|---|---|
| `font-family` | the font of the view | the fixed-width font of the device |
| `match-width` | the width of every match, padding and border included | from `8rem` to `11.25rem`, as wide as two rounds side by side allow |
| `match-gap` | the smallest space between two matches of a round | `0.75rem` |
| `round-gap` | the space between two rounds | from `1.5rem` to `4.5rem`, as the room allows |
| `title-gap` | the space between the title of a round and the first match below it, never less than half of `match-gap` | `0.5rem` |
| `section-gap` | in `<klados-double-classic>` alone, the space between the winners' side and the losers' side | `2rem` |
| `line-color` | the colour of the lines | `currentColor` |
| `line-width` | their thickness | `1px` |
| `line-radius` | the rounding of their corners | `0px` |
| `edge-color` | the edge that lights up when there is nothing further that way | `#e5484d`, a discreet red |
| `match-player-height` | in the match box, the height of each side, the line above included; what does not fit is cut, so leave room for the line above if you write one; one match alone on screen may be taller, to show its names in full | `1.75rem`; `2.5rem` as soon as one side of the view has a line above |
| `match-border-color` | in the match box, its border and the line between the two sides | `light-dark(#c4cad1, #4b535c)` |
| `match-score-background` | in the match box, the background of the score and of the left and right places | `light-dark(#eef0f2, #2a2f36)` |
| `match-winner-score-background` | that of the winner's score; its text takes the background colour of the color scheme | `light-dark(#1f2328, #e6e8eb)` |

`<klados-single-circle>`:

| After `--single-circle-` | Sets | Default |
|---|---|---|
| `font-family` | the font of the view | that of the page |
| `line-color` | the colour of the lines | a grey, `light-dark(#7d8790, #8b949e)` |
| `line-width` | their thickness | `2px` |
| `slice-background` | the background of a slice | `light-dark(#eef0f2, #2a2f36)` |
| `winner-slice-background` | that of the slice of a winner | `light-dark(#c9dffc, #1f3f66)` |
| `upside-down-rotate` | how far a name or an image that would stand upside down is turned | `180deg` |

- A setting acts on one view, and sets one thing. A view offers only those that act on it.
- They change with the page: in a media or container query, a theme, a hover. Klados draws again by itself.
- The colours of the match box and of the tables follow the `color-scheme` of your page: without `color-scheme: light dark`, they stay light.

The rest of this section is about the brackets.

- Any other look of a match or a title (background, border, font, colours) is ordinary CSS on your own elements.
- **Every match has the same height**: twice `match-player-height`, plus its lines. A border or a padding of yours on the matches adds to it; the tallest match of the rounds on screen sets the spacing of all.
- These belong to Klados, no rule of yours can change them: the width of a match; `position`, `inset`, `margin` and the place in the grid of matches and titles; in the match box, also the margins and padding of the sides, scores and places, the height of the sides (`match-player-height` sets it), the width of scores and places, and `white-space` on sides and lines above: a name holds on one line, unless its match is alone on screen. Everything else is yours. Nothing stops these, so leave them alone: `translate`, `transform` and `align-self` on matches and titles, which would shift them out of their place; `max-width` on matches and `max-height` on sides, which hold their size. A `transition: all` of yours would animate the placement.
- The rest of Klados' CSS sits in `@layer klados`, so any rule of yours outside a layer wins over it.
- **The elements between the tag and the matches are opened** once the bracket is drawn (`display: contents`): their own layout, margins, background, `position`, `overflow` or `transform` no longer count. Without JavaScript, they count again.
- **The tag takes the width of its container and never widens it.** Its content gives it no width: in a `display: flex` row, give it one, or `flex: 1`.
- **The zoom goes by rounds.** The view opens at 100 %, each match at the size you gave it, on as many rounds as hold whole in the frame; when not even one match holds, it is shown smaller. Further back, rounds come one by one while matches keep half of their size or more, then all those that hold at the lowest zoom at once. In a double elimination, the rounds that come one by one are those of the winners' side. Closer, they leave one by one, down to a single match, up to three times its size, or to `max-zoom`: one by one, matches for places come after the others of their column.
- **One ladder of steps, the same in and out.** Each step takes the roundest size that costs at most a tenth of what the frame allows: a multiple of 100 %, else of 50 %, 25 %, 10 %, 5 % or 2.5 %, else the exact one. Each one changes what one sees: a step that shows nothing more of the side on screen than a closer one, only smaller, is left out, and so is one, further back than 100 %, that shows fewer matches than the step before it. The step that shows the most is always offered. Two fingers go through the same steps on a touch screen; on a trackpad, they zoom the page.
- **The view always stands on one of these steps.** It opens on the one described above, or on a closer one that shows as much of the first side: larger than 100 %, then. When the frame, a setting or the bracket changes, a step the visitor chose gives way to the one that shows the nearest number of matches. When only the height of the matches changes, as a result may do, the view keeps its number of rounds, or the nearest one still offered. A font that arrives after the view counts as a setting: the opening is found again with it. In the furthest level, pressing a spot may lead back there, at the size the view opens at on that side: the view chooses, `<klados-single-classic>` and `<klados-double-classic>` do.
- **The frame keeps its height** at every zoom and in every round. Give it yours with plain CSS: `height` on the tag, or anything that sets one (`max-height`, a grid row, `flex`); the buttons take their share of it. Without one, it is that of the rounds that hold at 100 %, on the taller side of a double elimination, never more than the window shows, or than 300 pixels in a window shorter than that. A whole bracket of hundreds of players, a lowest zoom and a fixed height do not go together: the view scrolls.
- `display` on the tag may be `block`, `flex` or `none`: the view is the same, or hidden. `hidden` on the tag hides it too.
- The view scrolls inside the tag, with the keyboard too, and rests on whole groups: sideways one round at a time, up and down by one group or more. At its end, the page around it scrolls on if it can.
- **A double elimination shows one side at a time**, until the whole bracket holds in the frame: then both show together, `section-gap` apart. Until then, the scroll goes down from the last group of the winners to the first of the losers. Sideways, each side ends at its own last round, so the losers' side may go further.
- Beside the view, in what the frame leaves empty, the wheel moves the page only. The tag's own `scrollLeft` stays at zero.
- `scrollIntoView()` reaches the matches of the rounds on screen only. It does not reach a hidden match, and may stop one group beside the one you asked for, as may a script that changes the address. A link to the match always brings it in sight (§ 6), and so does the Tab key when the match can take the focus.
- **The look of a round's title** is the same for a `<legend>`, a heading, or a heading in a `<legend>`: bold, a little larger than the text around. Your CSS changes it.
- **The titles stay in sight** above the scroll, on the background of the tag, which is that of the color scheme by default. If your page has a background of its own, give it to the tag too.
- Whoever asks their device for less motion sees each change at once.
- Names keep the direction of the page.

### The buttons and the arrows

Your CSS dresses them through `::part()`, in the three views of a bracket:

```css
klados-single-classic::part(button) { border-radius: 0; background: gold }
klados-single-classic::part(button):hover { background: orange }
klados-single-classic::part(disabled) { opacity: .2 }
klados-single-classic::part(zoom) { order: 1 } /* « − » and « + » go below the bracket */
```

| Part | What it is |
|---|---|
| `button` | every button, the arrows left out |
| `arrow` | every arrow beside a match |
| `previous`, `next` | the arrow of a link to another phase (§ 3), which is no `arrow` |
| `label` | its text |
| `in`, `out`, `up`, `down`, `side`, `back`, `forward` | one of them: `side` leads to the other side of a double elimination, `back` and `forward` are arrows |
| `zoom` | the row that holds « − » and « + », and `side` with them |
| `disabled` | a button that leads nowhere for now |

- Put `:hover`, `:active` or `:focus-visible` after a part. An attribute selector there matches nothing, hence `disabled`.
- **Above or below**: `order: 1` on `zoom`, `up` or `down` puts it under the view, `order: -1` above, under the title of the tag. In the circle, only `zoom` stands there.
- **Hide a button that leads nowhere with `visibility`**, not `display`: the frame would change height during a scroll, and the zoom with it. The settings of § 2 hide a whole block, and win over your `display`.
- **The points drawn in `up`, `down` and the arrows** take their colour from `fill`, and keep their size. A link to another phase takes its own from `color`, arrow and text. `::part(label) { display: none }` leaves the arrow alone everywhere.
- **An arrow stands in the 24 pixels beside the view**: wider, it is cut. Taller than a player, it covers the arrow of the other one. Its place belongs to Klados: `position`, `inset`, `margin`, `translate`, `justify-self`, `align-self`, its cell in the grid.

## 8. The circle

`<klados-single-circle>` has no match box. **Its unit is the player**: each one has a slice of a ring, two neighbours that touch are a match, and the winner moves one ring inwards, down to the final in the middle. It suits players shown by an image, the flag of a country or the crest of a team, better than names; names work too.

```html
<section data-match="1">
  <ul>
    <li data-player="fr" data-winner><img src="fr.svg" alt="France"><span data-score>3</span></li>
    <li data-player="jp"><img src="jp.svg" alt="Japan"><span data-score>1</span></li>
  </ul>
</section>
```

- **One item per player**: an image, directly inside the side, or else a text; next to an image, a text does not show, but a screen reader still reads it. Without a text, give the image an `alt`. It is as large as its slice allows, and a long name gets smaller rather than cut. **One score**: `data-score`, two characters or so, against the border the two opponents share, or at the foot of a slice higher than it is wide. The places do not show. They stay in your HTML.
- **Everything follows the ring**, tilted, but never upside down: what would be is turned back by half a turn. `--single-circle-upside-down-rotate: 0deg` leaves it as the circle puts it, the scores and the final excepted.
- **Scores show all together or not at all**: as soon as those of every match on screen can be read. `score-rounds="3"` on the tag also hides them when more than three rounds show, `score-rounds="0"` always.
- **`data-winner` colours the slice**, and tells where the line to the next match begins.
- **It opens on the whole bracket.** `in` takes the outer round away, `out` brings it back. When there is room, the rings come apart, and a curved line leads each winner to its slice in the next match; before a result, it leaves from between the two players.
- **Pressing a match puts it in the middle**, with those that lead to it, on as many rounds as were on screen at most. `out` then brings back its outer rounds, then puts the next match in the middle, and so on to the whole bracket. Pressing the match in the middle also leads to the next one, or opens its page when the match is a link. `back` and `forward` put the match they lead to in the middle; `zoom('max')` leaves the match in the middle alone, `zoom('min')` shows the whole bracket.
- Between the two buttons stands the title of the round of the match in the middle; the others are there for screen readers only. With `hide-zoom-buttons` or `hide-controls`, the buttons take that title and their row with them; `hide-move-buttons` and `hide-arrows` change nothing here.
- **A bracket that stops before its final** leaves the middle empty, its last matches side by side on the first ring. A player who enters late leaves an empty place outside.
- **Matches for places** (§ 4.6) are small circles of their own, in the lower corners, then in rows below. They show with the whole bracket only, and never go to the middle: what leads to one shows the whole bracket, and a press opens its page when it is a link.
- **Its size**: as wide as the tag, and 85 % of the window high at most, 300 pixels at least, buttons and matches for places not counted. A height you give to the tag is kept, all included.
- **`style`** is also written on the sides, on their image and on their score. Do not use `transform` there.
- `hidden` marks the matches that are off screen; the browser's search and a link put them in the middle.
- Two fingers do not zoom the view.
- A press on a slice belongs to the view: a link or a button inside a side does not receive it. The keyboard reaches a match that is a link, and brings it in sight.
- **With the keyboard**, on one of the two buttons, the up and down arrows put in the middle the match shown above or below it, and the right arrow the next one. When the bracket stops before its final, the right arrow goes from one last match to another. A key that leads nowhere scrolls the page as usual. When the buttons are hidden, the view itself takes the focus for these keys.
- **A background or a border on a match or a side does not show**: `slice-background` and `winner-slice-background` colour the slices. The colour, the font family and the weight of a side are yours; its size and its spacing belong to Klados. A name takes the size of a new font at the next change of the page.
- `min-zoom` and `max-zoom` do not act here: the furthest level is always the whole bracket.

## 9. The round robin

Everyone plays everyone. No match leads to another, so nothing of § 4 applies, nor the lines and the zoom of a bracket: `<klados-robin-crosstable>` and `<klados-robin-standings>` each show a table. Both read the same HTML, so a page changes view by changing the tag. How many matches and rounds to write, who rests and how equal players are parted: § 12.

| Tag | Shows |
|---|---|
| `<klados-robin-crosstable>` | the players down the side and across the top, and each match where its two players cross |
| `<klados-robin-standings>` | the players from first to last, with their rank and their figures, and the matches below, every round or one at a time |

```html
<klados-robin-standings points="3 1 0">
  <h2>Pool A</h2>
  <fieldset data-round="1">
    <legend><h3>Round 1</h3></legend>
    <section data-match="1">
      <ul>
        <li data-player="goku" data-winner>Goku <span data-score>2</span></li>
        <li data-player="batman">Batman <span data-score>1</span></li>
      </ul>
    </section>
  </fieldset>
  <fieldset data-round="2">
    <legend><h3>Round 2</h3></legend>
    <section data-match="2" data-draw>
      <ul>
        <li data-player="goku">Goku <span data-score>1</span></li>
        <li data-player="pikachu">Pikachu <span data-score>1</span></li>
      </ul>
    </section>
  </fieldset>
</klados-robin-standings>
```

The matches are enough. They are written as in § 3, in rounds, titled as you like, or without rounds.

### The ranking

Klados draws it from the results you mark:

- **`points="3 1 0"`** on the tag gives the points of a win, a draw and a loss: three numbers, decimals allowed. Their sum ranks the players, and nothing else does. Without it, the most wins rank first, then the fewest losses.
- **Equal players share a rank**, and the next one counts them: 1, 1, 3. They follow the order of the players (below).
- **The figures**: played, won, drawn, lost, and the points when you give them. A match counts once it is over. One against a side that names nobody, a bye, counts like any other.
- What the results do not say (a tie your rules break, a penalty, a difference of goals), Klados does not guess: write your own ranking.

**Your own ranking** is a list of the players, first to last, marked `data-standings`. It replaces the other one whole, figures included. The matches may then be left out of the standings.

```html
<ol data-standings>
  <li data-player="goku" value="1" data-qualified>Goku <span data-stat="Points">4</span> <span data-stat="Buchholz">12</span></li>
  <li data-player="batman" value="1">Batman <span data-stat="Points">4</span> <span data-stat="Buchholz">12</span></li>
  <li data-player="pikachu" value="3">Pikachu <span data-stat="Points">1</span> <span data-stat="Buchholz">9</span></li>
</ol>
```

| Attribute | On | Says |
|---|---|---|
| `data-standings` | the list | its order is the ranking |
| `value` | a player of that list | their rank, a whole number, as HTML has it on an `<li>` of an `<ol>`. Without it, one more than the player before, as the browser counts: after two players of rank 1, write `value="3"` |
| `data-stat` | an element inside a player of that list | a figure, shown as you write it, with its images and its links: make it a link, or write the links inside. One element per heading: the last five results are five links in one figure. The value is its heading, as it shows, in your language; without JavaScript, the stylesheet writes it before the figure. A word written beside it would join the name |
| `data-qualified` | a player of that list | they go through. A value names the group they belong to: `data-qualified="europa"` |
| `data-short` | a player | a shorter name, which heads the column in the cross table |
| `part` | a player, or a figure of that list | the name by which your CSS reaches their row, or the whole column (« Their look ») |

- **The first figure is the record** of the player: it always shows. When the room is short, the last ones leave first. The columns follow the order in which you first write their headings. Past some fifteen characters, a heading or a figure goes on several lines; an image counts as two.
- **A player whom only your matches name** comes after those of your ranking, without a rank nor figures.

A list of players without `data-standings` says who takes part, and ranks nobody: those who have not played yet then show too, and so does a player it forgets whom a match names. Any element outside the matches with a `data-player` belongs to it.

```html
<ul>
  <li data-player="goku" data-short="GOK">Goku</li>
  <li data-player="frieren" data-short="FRI">Frieren</li>
</ul>
```

**A player written in several places** is described, name, image, link and `data-short`, by your ranking, else by your list of players, else by the first match that names them. The order of the players, that of the cross table, follows the same sources: it never follows the results. A name that is a link, that holds one or that stands in one is a link everywhere it shows.

### The settings

| On the tag | For | Says |
|---|---|---|
| `points` | the standings | see above |
| `show`, `open-at`, `per-page`, `label-out`, `hide-zoom-buttons`, `hide-move-buttons`, `hide-controls` | the standings | how the rounds show, as in § 10. With `show="table"`, every match of two sides that names a player leaves the page, and a link to it leads to the row of the first one named |
| `meetings` | the cross table | how many times two players meet: a whole number, `1` by default and for anything else |
| `home-away` | the cross table | present, each match shows only in the row of the player written first, the one at home |
| `score-separator` | the cross table | what stands between the two scores of a cell, `–` by default: `score-separator=":"` shows « 2:1 » |
| `short-<word>` | both | a heading as it shows. The words: `player`, `rank`, `played`, `won`, `drawn`, `lost`, `points`; under the standings, those of the tabs and the pages, `label-round` included, are in § 10 |
| `label-<word>` | both | the same in full, for screen readers, and under the pointer on a heading; also `label-open`, a match to play, for screen readers only |

They are in English unless you say otherwise, and are read as text, never as HTML. The headings of your own ranking come from `data-stat`.

### The cross table

- **A match that is a link** gives it to its cells. Until a match is over, its score shows without the look of a result; without a score either, it is still to play.
- **A cell** holds the full score, the player of its row first, in the direction of the page: « 2–1 » for Goku, « 1–2 » for Batman. A result without a score shows as `short-won`, `short-drawn` or `short-lost`: W, D or L. A player's own cell is struck.
- **Each match shows in the cells of both players.** Those who meet several times have all their matches there, in the order of the page.
- **A match still to come shows as an open place**, whether you wrote it or not: as many as `meetings` says, less those written.
- **With `home-away`**, a row hosts at most half of the meetings, rounded up. An open place shows while the two players have meetings left and the row has hosted fewer than that; a cell that awaits none is blank. When they meet an odd number of times, both cells may await the same match, until you write who is at home. Nothing says that the rows are those at home: say it beside the table.
- It shows neither ranks, nor figures, nor who qualifies, and does without the rounds and their titles. It is as wide as the tag and 85 % of the window high at most; past that it scrolls inside itself, both ways, the names staying in sight down the side and across the top.

### The standings

- **The columns**: the rank, the name, then the figures.
- **When the room is short**, the figures drawn from the results leave one at a time: `lost`, `drawn`, `won`, `played`. The rank and the points stay; so do the wins, in a game without points.
- **The qualified** stand out, and a line follows each group of them. Two neighbours of different names are of two groups. Each has the same look until you give it yours: a row of the qualified is open to your CSS as the part `qualified`, and under the name you gave.

```css
klados-robin-standings::part(europa) { background: light-dark(#fff1d6, #4a3510) }
```

- **The matches** stand below, in the match box of the brackets (§ 3), one round under the other, those of a round side by side as long as there is room. Without `data-round`, they all share one grid. They are your elements: your CSS reaches them, and their order is yours. A score holds three characters there, rather than two. They keep the title of the round above them.
- **Every round, or one at a time**: a row of tabs right above the matches, the pages of a long round, `showRound()`, `move()` and `zoom()` are those of a Swiss system (§ 10, « The rounds below »). The standings never change. Matches outside a round have no tab and always show; without any round, there is no tab at all.

### Their look

`::part()` reaches, in these two tables:

| Part | For | Is |
|---|---|---|
| `table`, `heading` | both | the table, a heading of a column |
| `row` | both | the row of a player; also `even`, one in two from the second, and the `part` you write on the player |
| `rank` | the standings | the rank in a row |
| `figure` | the standings | a figure in a row |
| `played`, `won`, `drawn`, `lost`, `points`, or the `part` you write on your own figure | the standings | its whole column, heading included |
| `record` | the standings | the figure that always shows, in bold: the points, else the wins, or the first figure of your own ranking; also `record-qualified` |
| `qualified`, and the name of the group | the standings | the row of a player who goes through |
| `rounds`, `pager`, `button` | the standings | the tabs and the pages, as in § 10 |
| `cell` | the cross table | where two players cross, with all their matches |
| `result` | the cross table | the result of a match in a cell: its score, or its letter; also `won`, `drawn` or `lost` |
| `winner` | the cross table | the score of the side that won |
| `played`, and the words of `data-played` | the cross table | that result, when the player of the row says what they played in that match, as in § 10: `<li data-player="goku" data-played="home">`. A match still to play has it too, beside its open place |

**You name a row or a column, your CSS does the rest.** The name is free, and Klados gives it no look. Write a player's where you describe them (« The ranking »), for the cross table too. A column takes the first one you write on a figure under its heading, and every row follows, even one without that figure: a name for some figures alone goes inside them, `<b part="best">9</b>`, as in § 10.

```html
<li data-player="yamcha" part="relegated">Yamcha <span data-stat="Points">6</span> <span data-stat="Goals" part="goals">9</span>
  <span data-stat="Form" part="form"><a href="/match/98"><img src="/lost.svg" alt="Lost"></a> <a href="/match/91"><img src="/won.svg" alt="Won"></a></span></li>
```
```css
klados-robin-standings::part(even) { background: light-dark(#f6f7f8, #1d2126) }
klados-robin-standings::part(relegated) { background: light-dark(#f9d5d5, #5a2529) }
klados-robin-standings::part(form) { inline-size: 6rem }
klados-robin-standings::part(form figure) { font-size: 1.25rem } /* an image is as high as the text */
```

A colour on `even` also covers that of the qualified: write `::part(qualified)` after it.

**Your CSS also says which columns stay when the room is short**: `display: table-cell` keeps one, `display: none` takes one away. A column you keep takes its room from the names: take another one away, or give the table a least width, and it scrolls.

```css
@media (width < 30rem) {
  klados-robin-standings::part(form) { display: table-cell }
  klados-robin-standings::part(goals) { display: none }
}
```

The custom properties, named as § 7 says, `--robin-crosstable-…` or `--robin-standings-…`:

| After the name of the view | For | Sets | Default |
|---|---|---|---|
| `font-family` | both | the font of the view | the fixed-width font of the device |
| `table-border-color` | both | the lines of the table, and the one under the tabs | `light-dark(#c4cad1, #4b535c)` |
| `heading-background` | both | the background of the headings; in the cross table, the names are headings too, and the cells where a player meets themself are filled alike | `light-dark(#eef0f2, #2a2f36)` |
| `player-column-width` | both | the width of the column of the names; in the cross table, some two fifths of the tag at most, or the names would hide the cells of a phone | from the names and the room |
| `row-height` | both | the least height of a row | `2.25rem` |
| `cell-width` | the cross table | the least width of a cell | from the names above |
| `won-cell-background` | the cross table | the background of a win | `light-dark(#cfeeda, #1d4a30)` |
| `drawn-cell-background` | the cross table | that of a draw | `light-dark(#f3ecc8, #494120)` |
| `lost-cell-background` | the cross table | that of a loss | `light-dark(#f9dcdc, #54272a)` |
| `rank-column-width`, `record-column-width` | the standings | the width of the rank, and of the figure in bold | from its texts |
| `stat-column-width` | the standings | that of every other figure | the same |
| `qualified-row-background` | the standings | the background of the rows of the qualified | `light-dark(#eef0f2, #2a2f36)` |
| `qualified-border-color` | the standings | their mark, and the line after them | `light-dark(#1f2328, #e6e8eb)` |
| `match-width` | the standings | the width of a match, below the table | `11.25rem` at least, the room of a line being shared |
| `match-gap`, `title-gap`, `match-player-height`, `match-border-color`, `match-score-background`, `match-winner-score-background` | the standings | the matches below the table, as in § 7, but that `title-gap` has no least value | the same |

In the standings, a width holds as long as every column shows: one value serves a desktop and a phone. When they ask for more than the room, the names keep theirs and the table scrolls sideways.

### What a table changes to the rules above

- **The table is made of copies**, in the tag's shadow root. Your CSS does not reach them, nor do your scripts: a listener set on a match does not hear a press on its cell. An image inside a name or a figure follows, as high as the text, when it is an `<img>` or an SVG complete in itself; one that borrows its drawing from the page (`<use href="#fr">`) or that a class draws does not.
- **What the table shows leaves your list**: Klados writes `hidden` and `style` on the players and the matches that have their place in it. An element of yours that holds players or matches, all of them gone, goes too, with all it holds: put the title of a list in the same element as the list, and what must stay readable outside of it. Leave out a list that is still empty, or its title stays alone.
- **A direct link** to a match (`href="#…"`, its `id`) leads to its cell in the cross table, in the row of the player written first; under the standings, to the match itself. One to a player leads to their row.
- **Any change** of your HTML shows at once, without a movement. The scroll and the keyboard stay where they were.

### When this HTML is wrong

Each fault gives one warning in the console, never repeated.

| Case | Result |
|---|---|
| A match has a side that names nobody | it counts once it is over; no cell in the cross table, where it stays readable below; no message |
| A match does not have two sides, or has the same player twice | it counts for nothing, has no cell, and stays readable below the table |
| A player is twice in one list | the first is kept, the other stays readable below the table |
| Two lists carry `data-standings` | the first one ranks, the second is a list of players |
| In the standings, `points` does not hold three numbers | as without it |
| Two matches with the same identifier | both show |
| More meetings than `meetings` says | all of them show |
| No player at all | nothing drawn, no error |
| Under the standings, a `data-round` that is no whole number from 1 | that round has no tab, and always shows |

## 10. The Swiss system

In each round, everyone meets someone whose results so far are close, and nobody is out after one defeat. `<klados-swiss-standings>` shows one row per player, with their rank, their record and one cell per round, then the matches themselves, round by round. How many rounds and matches to expect: § 12.

```html
<klados-swiss-standings qualified-wins="3" eliminated-losses="3">
  <h2>Swiss stage</h2>
  <fieldset data-round="1">
    <legend><h3>Round 1</h3></legend>
    <section data-match="1">
      <ul>
        <li data-player="goku" data-short="GOK" data-winner>Goku <span data-score>2</span></li>
        <li data-player="batman" data-short="BAT">Batman <span data-score>1</span></li>
      </ul>
    </section>
    <section data-match="2">
      <ul>
        <li data-player="pikachu" data-short="PIK" data-winner>Pikachu</li>
        <li>bye</li>
      </ul>
    </section>
  </fieldset>
  <fieldset data-round="2">
    <legend><h3>Round 2</h3></legend>
    <p>Drawn on Saturday at 18:00</p>
  </fieldset>
</klados-swiss-standings>
```

The matches are enough, written as in § 3 and inside rounds. The lists of players, the site's own ranking, `value`, `data-stat`, `data-qualified` and `data-short` are those of § 9, and so is `points`. What a table changes to the rules above (§ 9) holds here too, but for this: a link to a match leads to the match below, or to its cell when the table is alone.

### What the table shows

- **A cell** holds the score, the player of its row first, and the opponent under it: the image their name holds, and their `data-short`, else their name. Its colour says a win, a loss or a draw, and screen readers always hear it. A result without a score shows as `short-won`, `short-drawn` or `short-lost`. A match under way shows its score without that colour, a match to come its opponent alone. A match that is a link gives it to its two cells; a player who has a page is a link in their own row; with a `data-short`, a name that holds several keeps the first one.
- **A player without an opponent** is a match like any other, whose other side names nobody: the cell shows the text of that side, « bye » or « to come ». Mark what a rest is worth: `data-winner` on the player for a win, on the other side for a loss, `data-draw` on the match for a half. The cell then shows `short-won`, `short-drawn` or `short-lost` over that text. Unmarked, it counts for nothing.
- **An empty cell** is a round in which no match names the player: gone, not there yet, or already through.
- **A round without a match yet** has its column, empty. Columns follow the ranks of the rounds. **Rounds of one rank are one round**, as when you write one group per record: they share a column, headed by the first title, and show together. A player who has several matches there sees them all.
- **The heading of a round** is the text of its title, or `short-round` and its rank, « R2 », when the room is short or without a title. A `data-short` on the title takes the place of both, at every width: `<legend data-short="R2"><small>Dec 26</small> Round 2</legend>`. Screen readers hear the title.

### The record and the ranking

- **The record** counts the matches that are over: wins, losses, then draws as soon as anybody has one, « 2–1 » or « 2–1–1 ».
- **The most wins rank first**, then the fewest losses; with `points`, their sum alone, in a column after the record, which always shows. Equal players share a rank: only the rules of your event part them.
- **Your own ranking** (`data-standings`, § 9) replaces that order, those ranks and the points counted. Write the record, or the points, as the first figure: it takes the place of the record counted. The others stand after the rounds. Without any figure, the record stays the one counted.

### Who is through, who is out

A line closes each group of the qualified, and a word beside the record says it to screen readers, `label-qualified` or `label-eliminated`. Any other sign is yours to draw (« Its look »).

- `qualified-wins="3"` and `eliminated-losses="3"`, on the tag: the number of wins that qualifies, the number of losses that eliminates. Whole numbers from 1; anything else is as if it were not there. The first eight of a ranking are not a number of wins: say them in your own ranking.
- `data-qualified` and `data-eliminated`, on a player of your own ranking, say it for that player and win over these numbers.
- The value of `data-qualified` names the group.

### The rounds below

The matches stand under the table, or above it, as they do under the standings of a round robin (§ 9). A row of tabs, right above them, shows every round, « All », or one alone. With a single round, there is no « All »: its tab stands alone, and it has its pages. The table never changes.

- **A tab says the title of its round as you wrote it**, a date or an image included, but for its links; « Round 2 » without a title. The one that shows stands out, and screen readers hear it. When the room is short, the row scrolls sideways and keeps that tab in sight.
- **A long round goes page by page** with `per-page`, once it shows alone: a row under its matches says which ones show, « 1–8 of 22 », and leads to the page before and the page after. It leaves when the round holds on the smallest page. « All » has no pages. A round opens on its first page, and a new page is read from its top.
- **`per-page="8 4"` offers several sizes**: the first one until the visitor chooses. What they were looking at stays on the page.
- The rounds and the matches off screen carry `hidden="until-found"`: the browser's own search and a link to one of these matches bring them back, on the right page. The search does not reach the other pages of matches written `<li><a data-match>`, nor a group of a round, with its title, when the page shows none of its matches. What the tag holds outside the rounds always shows.
- The visitor's choice stays when the page changes, as long as a round of that rank does.

### The settings

| On the tag | Says |
|---|---|
| `show` | what shows, in that order: `table rounds` by default and for anything else, `rounds table`, or `table` or `rounds` alone. The keyboard and screen readers follow the same order. What the tag holds outside the rounds goes with them. The table alone has no tabs, and takes the matches it shows out of your list; a round without a match yet stays below it, with what you say there; the rounds alone show no ranking and no list of players, yours included |
| `open-at` | the identifier of a match: the view opens on its round, alone, and on its page. It holds until the visitor chooses: unlike that of a bracket, it is followed when it changes |
| `per-page` | how many matches of a round show at a time, whole numbers from 1. Without any, all of them |
| `points`, `qualified-wins`, `eliminated-losses` | see above |
| `opponent` | `rank`: a cell names the opponent by their rank, before the result, on one line, « 14 2–1 ». Screen readers hear the name too. One who is not in the table, because you show the first players only, gives theirs on their side of the match: `<li data-rank="149">Mario</li>`, without `data-player`, or they would have a row too. An opponent without a rank keeps their name, as with anything else |
| `score-separator` | as in § 9. The record keeps its dash |
| `large-record` | present, the record stands right after the rank, in large; when Klados counts points, they take its place there, and the record leaves |
| `hide-zoom-buttons`, `hide-move-buttons`, `hide-controls` | hides « All »; the tabs of the rounds and the two buttons that turn the pages; all of them, the row of the pages included |
| `label-out` | the word on the tab of every round, « All » by default |
| `short-<word>`, `label-<word>` | as in § 9. The words: `rank`, `player`, `record`, `points`, `round`, `won`, `drawn`, `lost`; for screen readers alone, `label-open`, a match to play, `label-qualified` and `label-eliminated`; under a round, `up` and `down`, « Previous » and « Next », `size`, « Show », and `pages`, « of » between the matches shown and their number, « Pagination » for screen readers |

Three methods, whether the tabs are hidden or not. A way that leads nowhere does nothing.

| Method | Does |
|---|---|
| `showRound(13)` | shows the round of that rank, its `data-round`, alone |
| `move('left')`, `move('right')` | the round before, the round after, once one shows alone |
| `move('up')`, `move('down')` | the page before, the page after, in that round |
| `zoom('out')`, `zoom('in')` | every round; the first one alone. `'min'` and `'max'` do the same |

### When the room is short

The table follows its own width, not that of the window:

1. The name of each player gives way to their `data-short`, and the rounds to « R1 », « R2 ».
2. The figures after the rounds leave, the last one first. Your CSS may keep one, as in § 9; with many rounds nothing else can make room for it, so give the table a least width too, some 18rem and 2rem per round: `klados-swiss-standings::part(table) { min-inline-size: 36rem }` for nine.
3. Each cell keeps its result alone: `short-won`, `short-drawn` or `short-lost`; « – » when the other side names nobody and you marked nothing; a ring for a match that is not over.
4. Then the rounds scroll sideways, and the names stay in sight.

The rank, the name, the record and the points counted always stay. Screen readers hear a cell in full at every width.

### Its look

Klados says what is true, your CSS how it shows. `::part()` reaches:

| Part | Is |
|---|---|
| `table` | the table: a `max-inline-size` keeps it narrower than the rounds below |
| `heading` | a heading of the table |
| `row` | the row of a player; also `qualified`, with the name of the group, or `eliminated`; also `even`, one in two from the second, and the `part` you write on the player (§ 9) |
| `rank` | the rank in a row |
| `record` | the record in a row; also `record-qualified` or `record-eliminated` |
| `figure` | a figure in a row |
| `points`, or the `part` you write on your own figure | its whole column, heading included, as in § 9 |
| `cell` | a round in a row, empty or not |
| `result` | the result in a cell: its score, or its letter when the room is short; also `won`, `drawn` or `lost` |
| `winner` | in a cell, the score of the side that won |
| `opponent` | the opponent in a cell |
| `played`, and the words of `data-played` | that result, when the player of the row says what they played in that match. It carries the attribute too, for `content: attr(data-played)`, which Safari shows empty until [its fix](https://github.com/WebKit/WebKit/pull/76287) reaches everyone: until then, one rule per word |
| `rounds` | the row of the tabs |
| `pager` | the row of the pages; in it, `shown`, « 1–8 of 22 », and `sizes`, the numbers offered |
| `button` | every tab and every button; also `out`, the tab of every round, `round`, `size`, `up` or `down`; also `current`, the tab or the size that shows, or `disabled`, when it leads nowhere. An `outline` on a tab goes inwards (`outline-offset: -3px`): the row scrolls, and cuts what stands outside it |

**What a player played** is a word of your game, on their side of the match: `data-played="white"`, `data-played="ryu"`, `data-played="home"`. Klados shows nothing of it and gives it to the cell, where your CSS draws it by its name, in one rule per word:

```html
<li data-player="goku" data-played="white" data-winner>Goku</li>
```
```css
klados-swiss-standings::part(white)::before { content: "□ " / "White " }
klados-swiss-standings::part(record-qualified)::after { content: " ✓" / ""; color: green }
```


The text after the slash is what screen readers say, nothing when empty. In a short room, a cell that keeps its result alone keeps its parts, but for a match to play, which shows its ring.

A custom property set on a row reaches its cells: with it, the rank takes the colour of the group.

```css
klados-swiss-standings::part(qualified) { --mark: green }
klados-swiss-standings::part(rank) { border-inline-start: 6px solid var(--mark, transparent) }
```

A `part` that you write inside a name or a figure, on a photo or on a second line, follows it into the table, and one inside the title of a round into its tab: `<small part="about">Kame House</small>` obeys `klados-swiss-standings::part(about)`. Its text counts as part of the name; with a `data-short`, the short form leaves it out.

The custom properties, after `--swiss-standings-`, are those of the standings of a round robin (§ 9), but the qualified have no background: colour their rows by `::part()`, with an opaque colour, since the rounds pass behind the name; `qualified-border-color` is the line after them alone. To them add `won-cell-background`, `drawn-cell-background` and `lost-cell-background`, those of the cross table, and:

| After `--swiss-standings-` | Sets | Default |
|---|---|---|
| `cell-background` | the background of a cell without a result | `light-dark(#eef0f2, #2a2f36)` |
| `points-column-width`, `round-column-width` | the width of the points, and of every round | from its texts and the room |
| `stat-column-width` | that of every figure after the rounds | the same |
| `row-height` | the least height of a row | `2.875rem` |

Klados does not count what your CSS adds: a letter or a small square fits, for a word widen the column. When the player column has a width too, what is left of the room is shared among all of them. One value serves every screen: it holds as long as the column shows in full. Once the names are short, theirs follows the room again, and so does that of the rounds once a cell keeps its result alone. To go further, write a media query, or a width that follows that of the table: `clamp(4rem, 8cqi, 7rem)`.

### When this HTML is wrong

What § 9 says of a round robin holds here too, but for this:

| Case | Result |
|---|---|
| A match has a side that names nobody | a cell with the text of that side; it counts once it is over |
| A match outside a round, or in a round without a rank | it counts, has no cell, and stays readable below, warning |
| `open-at` names no match, or one outside a round | as without it |

## 11. Loading

One module and one stylesheet per view, on npm once published:

| File | Import |
|---|---|
| the single elimination | `@userforged/klados/dist/single/classic.js` |
| its CSS | `@userforged/klados/dist/single/classic.css` |
| the double elimination | `@userforged/klados/dist/double/classic.js` |
| its CSS | `@userforged/klados/dist/double/classic.css` |
| the single elimination, as a circle | `@userforged/klados/dist/single/circle.js` |
| its CSS | `@userforged/klados/dist/single/circle.css` |
| the round robin, as a cross table | `@userforged/klados/dist/robin/crosstable.js` |
| its CSS | `@userforged/klados/dist/robin/crosstable.css` |
| the round robin, as standings | `@userforged/klados/dist/robin/standings.js` |
| its CSS | `@userforged/klados/dist/robin/standings.css` |
| the Swiss system | `@userforged/klados/dist/swiss/standings.js` |
| its CSS | `@userforged/klados/dist/swiss/standings.css` |

Every view follows the same pattern: `dist/<format>/<view>`. These paths are the real ones in the package, so they work the same with a bundler, a CDN or an import map.

- **One script and one stylesheet per view, complete**: neither asks for another file. If you host them, you may put them where you like.
- Load only the view shown. Importing the module declares the tag; there is nothing to start.
- **The CSS goes in the `<head>`**. So does the module, named by the page itself: found through another script, it arrives later.
- To avoid any jump while the page appears, let the module hold the first paint: `<script type="module" blocking="render" src="…">`.
- Without JavaScript, or if the module fails, the page shows your HTML as it is.

## 12. The arithmetic

What a complete tournament of *N* players always holds. Use it to check the HTML you write; Klados does not enforce it.

### A bracket

It may hold less when it is cut, or when its players come from an earlier stage.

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

### A round robin

`M` is the number of times two players meet, the `meetings` of § 9. In a round, everyone plays one match at most.

| | *N* even | *N* odd |
|---|---|---|
| Matches | `M × N × (N − 1) / 2` | the same |
| Matches of each player | `M × (N − 1)` | the same |
| Rounds | `M × (N − 1)` | `M × N` |
| Matches in a round | `N / 2` | `(N − 1) / 2` |
| Players who rest in a round | none | one |

| Players | Meetings | Matches | Rounds |
|---|---|---|---|
| 8 | 1 | 28 | 7 |
| 8 | 2 | 56 | 14 |
| 5 | 1 | 10 | 5 |

- **Who rests, when *N* is odd**: the one player whom no match of the round names. Each rests `M` times in all. Do not write a match for them.
- **A schedule that works for any odd *N***: number the players from 1 to *N* and stand them in a circle. In round `r`, player `r` rests; the player just before them meets the one just after, the second before meets the second after, and so on. With 5 players:

| Round | Matches | Rests |
|---|---|---|
| 1 | 5–2, 4–3 | 1 |
| 2 | 1–3, 5–4 | 2 |
| 3 | 2–4, 1–5 | 3 |
| 4 | 3–5, 2–1 | 4 |
| 5 | 4–1, 3–2 | 5 |

- **When *N* is even**, leave the last player out of the circle: each round, they meet the one who would rest.
- **To meet again**, play the same rounds once more, home and away exchanged if the game has them.

### A Swiss system

- **With a number of rounds fixed in advance**: `N / 2` matches a round; when *N* is odd, `(N − 1) / 2` and a rest, which you write as a match (§ 10).
- **With an exit at `W` wins or `L` losses**, without draws, everyone meeting someone of the same record: `W + L − 1` rounds at most, and nobody leaves before the smaller of the two numbers. With 16 players and 3 of each: 8, 8, 8, 6 and 3 matches, 33 in all, 8 players through and 8 out.

### Equal players

**Players who are equal** on points, or on wins, are usually parted by one of these, then by the next one if they still are:

- the matches they played against each other, counted as a small table of their own when they are more than two;
- the difference between what they scored and what they conceded, over all their matches;
- what they scored;
- the number of matches won;
- the strength of those they beat: the sum of the points of these opponents, for instance;
- one more match between them, or a draw of lots.

Which ones, and in which order, changes from one competition to the next: its rules say it, and your site applies them. Write the result as your own ranking (§ 9). Two who stay equal carry the same `value`.

## 13. Not covered

- A match of more than two players, the games of a match, a whole event of several stages: the HTML of § 3 will write them alike, Klados draws none of them yet: leave the games out of the tag.
- Entering results, parting equal players, deciding who advances, seeding, making a schedule: Klados shows a tournament, it does not run one.
