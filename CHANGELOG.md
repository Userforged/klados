# Changelog

What changes for the users of `@userforged/klados`. While the version is 0.x, a change in [the contract](CONTRACT.md) is a breaking change.

## Unreleased

First version, not on npm yet.

- `<klados-single-bracket>`: a single elimination, from left to right, drawn from the matches in your HTML. Late entries, a cut bracket, matches for third place and beyond are drawn too.
- Lines from each match to the one its winner plays next.
- A match box with places for a flag, a score and a team, and a colour for the winner; or your own box, with `box="own"`.
- The drawing opens at a readable size and scrolls by whole groups, with a finger, a wheel or the keyboard. An edge lights up when nothing remains that way.
- It follows every change of your HTML, and the visitor stays on the same matches.
- The browser's own search and links reach the matches that are off screen, where the browser knows `hidden="until-found"`.
- Wrong HTML never loses a match: the console says what is wrong.
- Thirteen custom properties for the colours, the lines, the gaps, the width of a match and the font.
