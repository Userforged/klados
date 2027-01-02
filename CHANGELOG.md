# Changelog

What changes for the users of `@userforged/klados`. While the version is 0.x, a change in [the contract](CONTRACT.md) is a breaking change.

## Unreleased

First version, not on npm yet.

- One way to write a tournament for every format: rounds, matches, players and scores. A page changes view by changing the tag.
- A heading directly inside the tag is its title: it shows above the view, and names it for screen readers.
- `<klados-single-classic>`: a single elimination, from left to right, drawn from the matches in your HTML. Late entries, a cut bracket, matches for third place and beyond are drawn too.
- `<klados-double-classic>`: a double elimination, winners above, losers below, each side with its own rounds and titles. The grand final, and its second match if you write one, stand right after the winners' final. The view shows one side at a time until the whole bracket holds; a button leads to the other side, and so does `move('side')`.
- `<klados-single-circle>`: a single elimination as a circle, the final in the middle. Each player has a slice, best filled with an image, a flag or a crest; scores show as soon as they can all be read. A press puts a match in the middle, two buttons add and remove rounds, the arrow keys lead from match to match from there, and the rings come apart when there is room for their lines.
- `<klados-robin-crosstable>`: a round robin as a cross table, each match where its two players cross, with the full score and a colour for a win, a draw and a loss. `meetings` says how many times two players meet, and a match still to come shows as an open place. With `home-away`, each match stands in the row of the player at home only. The names stay in sight while the table scrolls.
- `<klados-robin-standings>`: a round robin as standings, from the same HTML: the ranking is drawn from the results you mark, by wins, or by points with `points="3 1 0"`. A list marked `data-standings` puts your own ranking in its place, with the figures you want. Those who go through stand out, group by group, each open to your CSS with `::part()`. When the room is short, some figures leave, never the one that ranks. The matches stand below, round by round.
- In both tables of a round robin, `::part()` reaches the cells, the results, the rank and the figure that ranks, `data-played` marks a result of the cross table, and custom properties set the width of the columns and the height of the rows.
- `<klados-swiss-standings>`: a Swiss system, one row per player with their rank, their record and one cell per round, the score over the opponent, coloured for a win, a draw or a loss. `qualified-wins` and `eliminated-losses` say who is through and who is out; `points` and `data-standings` rank as in a round robin. When the room is short, a cell keeps its result alone, then the rounds scroll beside the names.
- That table says what is true, your CSS how it shows: `::part()` reaches its headings, its rows, their ranks, their cells, the score of the winner, the records of the qualified and of the eliminated, and each result, under the word of your game that `data-played` gives it, a colour, a character, a deck. A custom property sets the width of each column, another the height of the rows. `opponent="rank"` names opponents by their rank, `data-rank` giving that of one who is not in the table, `large-record` puts the record, or the points, in large after the rank.
- Under the standings of a round robin or a Swiss system, the matches show every round or one at a time, with a tab for each round, or your own buttons through `showRound(13)`, `move()` and `zoom()`. `per-page="8 4"` cuts a long round into pages, of eight matches or of four as the visitor chooses. `open-at` opens on the round of a match. `show` puts the rounds before the table, or keeps one of the two.
- In a table, a match or a name that is a link stays one. A figure of your own ranking keeps its images and its links, such as the last five results.
- `part` on a player or on a figure of your own ranking names their row or the whole column, which your CSS then colours, widens, keeps or takes away when the room is short. One row in two is named `even`.
- Every setting of style is a custom property that opens with the name of its view, then says what it sets: `--single-classic-match-gap`, `--swiss-standings-round-column-width`. Set on the page, it acts on that view alone.
- `short-…` and `label-…` attributes put the headings of a table in your language.
- Lines from each match of a bracket to the one its winner plays next, found from the players and the results you mark. While a player is not known, their side says which match they will come from, so the bracket is drawn in full from the first day.
- In the two brackets made of boxes and under both standings, a match box with places for a flag, a score and a team, and a colour for the winner; the rest of its look is your own CSS.
- These two open with each match at the size you gave it, on as many rounds as hold, and scroll by whole groups, with a finger, a wheel or the keyboard. An edge lights up when nothing remains that way.
- `open-at` opens these two on the round of a match, and on its side in a double elimination: on the day of the semi-finals, visitors land on them.
- `direction="left"` draws these two from right to left, the final at the far left: two brackets can face each other on a page. Names and scores read as before.
- A zoom of these two by whole rounds, on round sizes, from the whole bracket, when the frame can hold it, to a single match, with two buttons or two fingers. `min-zoom` sets how far back it goes, `max-zoom` how large matches grow.
- Arrows beside their matches lead to those off screen: the one a player comes from, the one the winner plays next.
- A link of yours in the side of a player, `data-place="previous"` or `"next"`, leads to them in another phase, from a top 8 back to their pool: it shows as an arrow of another colour, with its text where there is room.
- Four methods for your own buttons, in the brackets: `zoom()`, `move()`, `back()` and `forward()`; the circle has no `move()`.
- In the brackets and both standings, `hide-zoom-buttons` and `hide-move-buttons` hide the buttons block by block, `hide-arrows` the arrows of a bracket, `hide-controls` all of them. Fingers, wheel, keyboard and methods act as before.
- The buttons and the arrows are open to your CSS with `::part()`.
- In the brackets, movements show where each match goes, except for whoever asks their device for less motion.
- The frame of a bracket keeps its height at every zoom; set yours with plain CSS.
- `label-…` attributes name the buttons and arrows in your language.
- Every view follows each change of your HTML, and the visitor stays on the same matches.
- The browser's own search and links reach the matches off screen, in a bracket or in a round of a Swiss system, where the browser knows `hidden="until-found"`.
- Wrong HTML never loses a match, nor a player of a table: the console says what is wrong.
- One script and one stylesheet per view, each complete: nothing else to load.
- A skill for coding agents, `skills/klados/SKILL.md`: which view to take, the HTML to write, how to check it. The package holds it, and the contract with it.
- Nineteen custom properties for the colours, the lines, the gaps, the width of a match, the height of a player and the font. The contract says which view each one is for.
