# Changelog

What changes for the users of `@userforged/klados`. While the version is 0.x, a change in [the contract](CONTRACT.md) is a breaking change.

## Unreleased

First version, not on npm yet.

- `<klados-single-classic>`: a single elimination, from left to right, drawn from the matches in your HTML. Late entries, a cut bracket, matches for third place and beyond are drawn too.
- `<klados-double-classic>`: a double elimination, winners above, losers below, each side with its own rounds and titles. The grand final, and its second match if you write one, stand right after the winners' final. The view shows one side at a time until the whole bracket holds; a button leads to the other side, and so does `go('side')`.
- `<klados-single-circle>`: a single elimination as a circle, the final in the middle. Each player has a slice, best filled with an image, a flag or a crest; scores show as soon as they can all be read. A press puts a match in the middle, two buttons add and remove rounds, the arrow keys lead from match to match from there, and the rings come apart when there is room for their lines.
- Lines from each match to the one its winner plays next.
- A match box with places for a flag, a score and a team, and a colour for the winner; the rest of its look is your own CSS.
- The view opens with each match at the size you gave it, on as many rounds as hold, and scrolls by whole groups, with a finger, a wheel or the keyboard. An edge lights up when nothing remains that way.
- A zoom by whole rounds, on round sizes, from the whole bracket, when the frame can hold it, to a single match, with two buttons or two fingers. `min-zoom` sets how far back it goes.
- Arrows beside the matches lead to those off screen: the one a player comes from, the one the winner plays next.
- Three methods for your own buttons: `go()`, `back()` and `forward()`.
- Movements show where each match goes, except for whoever asks their device for less motion.
- The frame keeps its height at every zoom; set yours with plain CSS.
- `label-…` attributes name the buttons and arrows in your language.
- It follows every change of your HTML, and the visitor stays on the same matches.
- The browser's own search and links reach the matches that are off screen, where the browser knows `hidden="until-found"`.
- Wrong HTML never loses a match: the console says what is wrong.
- One script and one stylesheet per view, each complete: nothing else to load.
- Fifteen custom properties for the colours, the lines, the gaps, the width of a match and the font. The contract says which view each one is for.
