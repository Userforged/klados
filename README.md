# Klados

Tournament brackets, round robins and Swiss systems as web components. You write the matches in HTML, the same way for every format; Klados places them and draws the lines between them, or makes a table of them.

*Klados* (κλάδος) is ancient Greek for « branch ».

> **Status: in development.** Six views work in this repository. Three draw a bracket, with their zoom and their movements: `<klados-single-classic>`, a single elimination read from left to right or from right to left, `<klados-double-classic>`, a double elimination, and `<klados-single-circle>`, a single elimination as a circle, made for flags and crests. Two show a round robin as a table: `<klados-robin-crosstable>`, who beat whom, and `<klados-robin-standings>`, the players from first to last. One shows a Swiss system: `<klados-swiss-standings>`, the path of each player, round after round. Nothing is on npm yet.

**Try it**: [single elimination](https://userforged.github.io/klados/demo/single-classic.html), [double elimination](https://userforged.github.io/klados/demo/double-classic.html), [circle](https://userforged.github.io/klados/demo/single-circle.html), [cross table](https://userforged.github.io/klados/demo/robin-crosstable.html), [standings](https://userforged.github.io/klados/demo/robin-standings.html), [Swiss system](https://userforged.github.io/klados/demo/swiss-standings.html). Change the HTML and the CSS of a view, and see it follow. They run the latest code of this repository.

## The idea

- **Your HTML, your style.** Names, flags, scores, links: Klados never writes them, and your own CSS dresses them. The tables show copies of them, coloured by custom properties.
- **Only the matches you write.** A whole bracket, a top 8, or two rounds whose winners go on elsewhere: Klados draws what is there and completes nothing. In a cross table, a match still to come shows as an open place.
- **You mark who won, Klados does the rest.** The lines of a bracket and the ranking of a table come from the players and the results you mark; Klados never compares two scores. When your rules part equal players, write your own ranking: it is shown as it is.
- **Readable without JavaScript.** The page then shows the matches as a list, round by round, and your own ranking, if you write one, as another.
- **Readable on a phone.** A bracket opens with each match at its own size, on as many rounds as fit, and scrolls from one whole group of matches to the next. In a table, the names stay in sight: the cross table scrolls beside them, the standings drop the least useful figures, and a Swiss system comes down to a win or a loss per round.
- **Seen from afar or up close.** In a bracket, two buttons or two fingers zoom by whole rounds, down to a single match, arrows lead from match to match, your links from one phase to another, and your own buttons can do the same through four methods, beside those of the view or in their place.
- **It follows the page.** Change a score or a match in your HTML: Klados draws again by itself, and the visitor stays on the same matches.
- **You load what you show, and nothing else.** A page downloads one script and one stylesheet, those of the view it shows: under 22 kB in all, gzipped, for a bracket, under 12 kB for the circle, 13 kB for the Swiss system, under 11 kB for a round robin, without any dependency. However many views Klados offers, the others never cost your visitors a byte.
- **Any stack.** A custom element works in a plain page, a server-rendered one or a framework.

## The HTML

```html
<klados-single-classic>
  <h2>Pool A</h2>
  <fieldset data-round="1">
    <legend><h3>Semi-finals</h3></legend>
    <section data-match="1">
      <ul>
        <li data-player="goku" data-winner>Goku <span data-score>2</span></li>
        <li data-player="batman">Batman <span data-score>1</span></li>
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
</klados-single-classic>
```

Goku's line starts from the match he won. The other side has no player yet, so it says which match they will come from. A round robin and a Swiss system are written the same way: their matches are enough to rank the players. In a Swiss system, `qualified-wins="3"` and `eliminated-losses="3"` on the tag say who is through and who is out.

What each attribute means, the match for third place, a ranking of your own, the wrong cases, live updates, the CSS settings and how to load the files: all of it is in **[the contract](CONTRACT.md)**, the only page you need to write the HTML from any backend.

## Styling

In a bracket, your matches are your elements: style them with your own CSS. Each view has a few settings of its own, as custom properties:

```css
klados-single-classic {
  --single-classic-line-color: teal;
  --single-classic-line-radius: 0.5rem;
  --single-classic-match-width: 14rem;
}
```

Any other look of a match in a bracket, its background, its border or its fonts, is ordinary CSS on your own elements.

The arrows of a bracket, its buttons, and the tabs of the standings, are drawn by Klados: `::part()` dresses them, and attributes hide them, all at once with `hide-controls` or block by block.

```css
klados-single-classic::part(button) {
  border-radius: 0;
  background: gold;
}
```

## With a coding agent

A skill teaches your agent to write the HTML, load the files and check the result:

```sh
npx skills add Userforged/klados
```

It is one file, [skills/klados/SKILL.md](skills/klados/SKILL.md), in the open [Agent Skills](https://agentskills.io) format. The npm package holds it too, with the contract: `npx skills sync` then gives your agent those of the version you installed.

## The demo pages

One page per view, `demo/single-classic.html`, `demo/double-classic.html`, `demo/single-circle.html`, `demo/robin-crosstable.html`, `demo/robin-standings.html` and `demo/swiss-standings.html`: its HTML and its CSS, to change and see.

In a clone of this repository, with Node 26 or later:

```sh
npm ci
npm run build
npm run demo
```

Without Node, in a container:

```sh
docker run --rm -it -p 127.0.0.1:8000:8000 -v "$PWD":/work -w /work mcr.microsoft.com/playwright:v1.66.1-noble sh -c 'npm ci --ignore-scripts && npm run build && npm run demo -- --serve=0.0.0.0:8000'
```

Then open <http://127.0.0.1:8000/demo/single-classic.html>. Ctrl+C stops it. After a change in `src/`, build again and reload the page.

## Development

```sh
npm ci
npm run lint
npm run build
npm test
```

The tests compare a screenshot: run them in the Playwright image named in [the workflow](.github/workflows/ci.yml), fonts differ elsewhere. They need port 8000, so stop the demo first.

[AGENTS.md](AGENTS.md) explains how the code is built and how to add a view, [DECISIONS.md](DECISIONS.md) why it is so, [CHANGELOG.md](CHANGELOG.md) what changes for you.

## Licence

[MIT](LICENSE)
