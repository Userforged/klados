# The contract

What your page writes, what Klados does with it, what each side may count on. It is written for whoever produces the HTML: a server template, a framework component, or a person.

Status: agreed, not built yet. While the version is 0.x, a change here is a breaking change and is announced as such. From 1.0 on, it needs a new major version; new optional attributes do not.

## 1. Who does what

| Your page | Klados |
|---|---|
| Writes every match as HTML, in full, inside the tag | Places the matches and the round titles, draws the lines |
| Knows the format and names the drawing | Never guesses a format |
| Decides what a match shows: names, flags, scores, winner, forfeit, « to come » | Never reads, writes or hides it |
| Styles it, with its own CSS | Ships the CSS of the placement only |
| Follows the tournament and updates the HTML | Draws again when the HTML changes |

## 2. The tag

`<klados-<format>-<drawing>>`, one tag per drawing.

| Tag | State |
|---|---|
| `<klados-single-classic>` | first to come: single elimination, from left to right |
| `<klados-double-classic>` | next: double elimination, winners above, losers below |

Give it an `aria-label` that names the bracket; Klados sets the role that goes with it.

## 3. The attributes

Klados reads these five and nothing else. The elements that carry them, and what stands between them, are yours; an ordered list of rounds, each holding an ordered list of matches, reads best without JavaScript.

| Attribute | On | Value |
|---|---|---|
| `data-round` | an element holding the matches of one round | the round's rank in its section, a whole number from 1 |
| `data-section` | the same element | `losers` for the losers' side of a double elimination; absent for the winners' side and in a single elimination |
| `data-match` | an element inside a round | an identifier, any text without spaces, unique inside the tag |
| `data-winner-of` | an element inside a match, one per side | the identifier of the match this side's player won |
| `data-loser-of` | the same | the identifier of the match this side's player lost |

- **A title**: the first heading (`h1` to `h6`) of a round, outside its matches, is placed above the column; when its matches stand under the bracket (third place), just above the first of them. It may be missing.
- **Anything else in a round** stays readable, below the drawing.
- **A match has two sides.** Each result feeds one side at most: a winner plays one next match, and so does a loser.
- **A side** carries at most one of the two origins. A side without origin enters the bracket there. A side whose player is not known yet carries its origin all the same: the bracket is drawn in full from the start.

```html
<klados-single-classic aria-label="Pool A">
  <ol>
    <li data-round="1">
      <h3>Semi-finals</h3>
      <ol>
        <li data-match="1"><p>Goku</p><p>Batman</p></li>
        <li data-match="2"><p>Pikachu</p><p>Frieren</p></li>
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
3. **A line** joins a match to the one its winner plays next. `data-loser-of` draws none.
4. **A match that is not played is not written** (a bye), and it leaves no trace: the side where its player does play carries the origin that player had before it. Someone who has not played yet has none. Someone who lost match 3, then had no opponent, carries `data-loser-of="3"`.
5. **Any shape is accepted**: a number of players that is no power of two, players entering late, several last matches (a pool that qualifies more than one player).
6. **Third place, fifth place…** A match of the winners' side whose two sides both carry `data-loser-of` stands under the rest of the bracket, in the column of its rank, and so do the matches it leads to. Give it a round element of its own, with the rank of the round it is played with: the final's, for third place.
7. **Double elimination.** The grand final belongs to the winners' side, as the round after its final. It stands to the right of both sides, whatever its rank; each side starts at the left edge. A possible second match is one more round, one rank higher, whose two sides come from the first: `data-winner-of` and `data-loser-of`. Write it only when you want it drawn. A bracket may have no winners' side.

## 5. When the HTML is wrong

Klados always shows every match it can.

| Case | Result |
|---|---|
| An origin names a match that is not in the tag | no line; no message, this is how a bracket is cut |
| An origin names a match of the same round or a later one, in the same section | the link is ignored, warning in the console |
| A side of the losers' side carries `data-winner-of` a match of the winners' side | the link is ignored, warning |
| Two sides name the same result of the same match | the first one is linked, the second is read as having no origin, warning |
| The same identifier twice | the first one is linked, the other is placed without any line, warning |
| `data-section` holds another word | read as absent, warning |
| A match outside a round, or a round without a valid rank | left out of the drawing but visible, below it, warning |
| No match at all | nothing drawn, no error |

## 6. Changing the page

- **Any change is allowed**: a text, a class, one match, the whole content. Klados draws again by itself, before the next paint. There is no method to call and no event to listen to.
- **Klados never adds, removes or moves an element of yours.** It writes only the `style` attribute of matches and titles; if your tool erases it, Klados writes it again.
- **The lines are out of reach**, in the tag's shadow root: a tool that rewrites the page's content does not touch them.
- Positions depend on the attributes and on the size of the matches. Changing a name moves nothing as long as the height stays the same.
- If your tool compares the old and the new page, give each match a stable `id`.

## 7. Style

Eight custom properties, set on the tag or above it. All are optional.

| Custom property | Sets | Default |
|---|---|---|
| `--klados-line-color` | the colour of the lines | `currentColor` |
| `--klados-line-width` | their thickness | `1px` |
| `--klados-line-radius` | the rounding of their corners | `0px` |
| `--klados-match-width` | the width of every match, padding and border included | `11.25rem` |
| `--klados-match-gap` | the smallest space between two matches of a round | `0.75rem` |
| `--klados-column-gap` | the space between two rounds | `1.5rem` |
| `--klados-title-gap` | the space between a title and the first match below it | `0.5rem` |
| `--klados-section-gap` | the space between the winners' side and the losers' side | `2rem` |

- They mean the same in every drawing. A drawing that has no use for one ignores it; one that needs its own adds it to this table.
- They change with the page: in a media or container query, a theme, a hover. Klados draws again by itself.
- They are about the drawing only. Whatever concerns a match or a title (background, border, font, colour of the winner) is ordinary CSS on your own elements, and will never have a property here.
- The **height** of a match is yours: Klados measures it, and matches may differ.
- On matches and titles, `position`, `inset`, `translate`, `margin` and `inline-size` belong to Klados: no rule of yours can change them. Everything else is yours. A `transition: all` of yours would animate the placement.
- The rest of Klados' CSS sits in `@layer klados`, so any rule of yours outside a layer wins over it. It removes the margins, padding and markers of the lists that hold rounds and matches.
- Between the tag and a match, no element of yours may have a `position`, a `transform` or an `overflow`: it would shift or cut the matches.
- The tag scrolls sideways when the bracket is wider than its place, with the keyboard too; the page around it does not move. To bring a match into view, call `scrollIntoView()` on it: the tag's own `scrollLeft` stays at zero.
- The drawing goes from left to right whatever the direction of the page.

## 8. Loading

One module and one stylesheet per drawing, on npm:

| File | Import |
|---|---|
| the drawing | `@userforged/klados/dist/single/classic.js` |
| its CSS | `@userforged/klados/dist/single/classic.css` |

Every drawing follows the same pattern: `dist/<format>/<drawing>`. These paths are the real ones in the package, so they work the same with a bundler, a CDN or an import map.

- Load only the drawing shown. Importing the module declares the tag; there is nothing to start.
- **The CSS goes in the `<head>`**. So does the module, named by the page itself: found through another script, it arrives later.
- To avoid any jump while the page appears, let the module hold the first paint: `<script type="module" blocking="render" src="…">`.
- Without JavaScript, or if the module fails, the page shows your HTML as it is.

## 9. The arithmetic

What a complete bracket of *N* players always holds. Use it to check the HTML you write; Klados does not enforce it, since a bracket may be cut, or its players may come from an earlier stage.

`k` is the number of times 2 must be multiplied by itself to reach *N* or more: 3 for 5 to 8 players, 4 for 9 to 16.

| | Single elimination | Double elimination |
|---|---|---|
| Matches | `N − 1`, plus one for third place | winners' side `N − 1`, losers' side `N − 2`, then 1 or 2 grand finals |
| Rounds | `k` | winners' side `k`; losers' side `2k − 2`, or `2k − 3` when `N` is at most three quarters of `2^k` |
| Players without an opponent in round 1 | `2^k − N` | the same |
| Lines | `N − 2` | one fewer than the matches |
| Final ranks | 1, 2, 3-4, 5-8, 9-16… | 1, 2, 3, 4, 5-6, 7-8, 9-12, 13-16… |

- Behind all of it: **every match played gives exactly one defeat**, and a player leaves at the first one, or at the second in double elimination.
- **The second grand final** is played only when the player from the losers' side wins the first: each finalist then has one defeat.
- A player's rank is one more than the number of players who went further, so players out in the same round share it.

## 10. Not covered

- **Round robin and Swiss**: no attribute is defined yet. A round robin table is plain HTML and needs no line.
- Entering results, computing who advances, seeding: Klados draws a bracket, it does not run a tournament.
