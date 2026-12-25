# Klados

Tournament brackets as web components. You write the matches in HTML; Klados places them and draws the lines between them.

*Klados* (κλάδος) is ancient Greek for « branch ».

> **Status: in development.** Two drawings work in this repository, read from left to right, with their zoom, their arrows and their movements: `<klados-single-bracket>`, a single elimination, and `<klados-double-bracket>`, a double elimination. Nothing is on npm yet.

**[See it live](https://userforged.github.io/klados/)**: every kind of bracket these drawings can show, with the latest code of this repository.

## The idea

- **Your HTML, your style.** A match is whatever you put in it: names, flags, scores, links. Klados never writes it. Use its match box, or draw your own.
- **Only the matches you write.** A whole bracket, a top 8, or two rounds whose winners go on elsewhere: Klados draws what is there and completes nothing.
- **Readable without JavaScript.** The page then shows the matches as a list, round by round.
- **Readable on a phone.** The drawing opens with each match at its own size, on as many rounds as fit, and scrolls from one whole group of matches to the next.
- **Seen from afar or up close.** Two buttons or two fingers zoom by whole rounds, down to a single match, arrows lead from match to match, and your own buttons can do the same through three methods.
- **It follows the page.** Change a score or a match in your HTML: Klados draws again by itself, and the visitor stays on the same matches.
- **You load what you show, and nothing else.** A page downloads the engine, `core.js`, and the one drawing it shows, with its stylesheet: under 20 kB in all, gzipped, without any other dependency. However many drawings Klados offers, the others never cost your visitors a byte.
- **Any stack.** A custom element works in a plain page, a server-rendered one or a framework.

## The HTML

```html
<klados-single-bracket aria-label="Pool A">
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
</klados-single-bracket>
```

What each attribute means, the match for third place, the wrong cases, live updates, the CSS settings and how to load the files: all of it is in **[the contract](CONTRACT.md)**, the only page you need to write the HTML from any backend.

## Styling

Your matches are your elements: style them with your own CSS. The drawing has a few settings of its own, as custom properties:

```css
klados-single-bracket {
  --klados-line-color: teal;
  --klados-line-radius: 0.5rem;
  --klados-match-width: 14rem;
}
```

Write `box="own"` on the tag to draw the whole match box yourself.

## The demo page

Brackets of many sizes and shapes, with the box of Klados and with a site's own, wrong HTML, live updates, the methods and themes. In a clone of this repository, with Node 26 or later:

```sh
npm ci
npm run build
npm run demo
```

Without Node, in a container:

```sh
docker run --rm -it -p 127.0.0.1:8000:8000 -v "$PWD":/work -w /work mcr.microsoft.com/playwright:v1.66.1-noble sh -c 'npm ci --ignore-scripts && npm run build && npm run demo -- --serve=0.0.0.0:8000'
```

Then open <http://127.0.0.1:8000/demo/>. Ctrl+C stops it. After a change in `src/`, build again and reload the page.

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
