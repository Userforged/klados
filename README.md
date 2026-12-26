# Klados

Tournament brackets as web components. You write the matches in HTML; Klados places them and draws the lines between them.

*Klados* (κλάδος) is ancient Greek for « branch ».

> **Status: in development.** Three drawings work in this repository, with their zoom and their movements: `<klados-single-classic>`, a single elimination read from left to right, `<klados-double-classic>`, a double elimination, and `<klados-single-circle>`, a single elimination as a circle, made for flags and crests. Nothing is on npm yet.

**Try it**: [single elimination](https://userforged.github.io/klados/demo/single-classic.html), [double elimination](https://userforged.github.io/klados/demo/double-classic.html), [circle](https://userforged.github.io/klados/demo/single-circle.html). Change the settings and the HTML of a bracket, and see it follow. Or see [every case](https://userforged.github.io/klados/demo/) these drawings can show. All of them run the latest code of this repository.

## The idea

- **Your HTML, your style.** Names, flags, scores, links: Klados never writes them, and your own CSS dresses them.
- **Only the matches you write.** A whole bracket, a top 8, or two rounds whose winners go on elsewhere: Klados draws what is there and completes nothing.
- **Readable without JavaScript.** The page then shows the matches as a list, round by round.
- **Readable on a phone.** The drawing opens with each match at its own size, on as many rounds as fit, and scrolls from one whole group of matches to the next.
- **Seen from afar or up close.** Two buttons or two fingers zoom by whole rounds, down to a single match, arrows lead from match to match, and your own buttons can do the same through three methods.
- **It follows the page.** Change a score or a match in your HTML: Klados draws again by itself, and the visitor stays on the same matches.
- **You load what you show, and nothing else.** A page downloads the engine, `core.js`, and the one drawing it shows, with its stylesheet: under 20 kB in all, gzipped, for a bracket, under 25 kB for the circle, without any other dependency. However many drawings Klados offers, the others never cost your visitors a byte.
- **Any stack.** A custom element works in a plain page, a server-rendered one or a framework.

## The HTML

```html
<klados-single-classic aria-label="Pool A">
  <ol>
    <li data-round="1">
      <h3>Semi-finals</h3>
      <ol>
        <li data-match="1">
          <p data-winner>Goku <span data-place="right">2</span></p>
          <p>Batman <span data-place="right">1</span></p>
        </li>
        <li data-match="2"><p>Pikachu</p><p>Frieren</p></li>
      </ol>
    </li>
    <li data-round="2">
      <h3>Final</h3>
      <ol>
        <li data-match="3">
          <p data-winner-of="1">Goku</p>
          <p data-winner-of="2">to come</p>
        </li>
      </ol>
    </li>
  </ol>
</klados-single-classic>
```

What each attribute means, the match for third place, the wrong cases, live updates, the CSS settings and how to load the files: all of it is in **[the contract](CONTRACT.md)**, the only page you need to write the HTML from any backend.

## Styling

Your matches are your elements: style them with your own CSS. The drawing has a few settings of its own, as custom properties:

```css
klados-single-classic {
  --klados-line-color: teal;
  --klados-line-radius: 0.5rem;
  --klados-match-width: 14rem;
}
```

Any other look of a match in a bracket, its background, its border or its fonts, is ordinary CSS on your own elements.

## The demo pages

- `demo/single-classic.html`, `demo/double-classic.html`, `demo/single-circle.html`: one drawing each, its settings and its HTML, to try.
- `demo/`: brackets of many sizes and shapes, with the look of Klados and with a site's own, wrong HTML, live updates, the methods and themes.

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

Then open <http://127.0.0.1:8000/demo/single-classic.html> or <http://127.0.0.1:8000/demo/>. Ctrl+C stops it. After a change in `src/`, build again and reload the page.

## Development

```sh
npm ci
npm run lint
npm run build
npm test
```

The tests compare a screenshot: run them in the Playwright image named in [the workflow](.github/workflows/ci.yml), fonts differ elsewhere. They need port 8000, so stop the demo first.

[AGENTS.md](AGENTS.md) explains how the code is built and how to add a drawing, [DECISIONS.md](DECISIONS.md) why it is so, [CHANGELOG.md](CHANGELOG.md) what changes for you.

## Licence

[MIT](LICENSE)
