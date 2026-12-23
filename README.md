# Klados

Tournament brackets as web components. You write the matches in HTML; Klados places them and draws the lines between them.

*Klados* (κλάδος) is ancient Greek for « branch ».

> **Status: design stage.** The contract is agreed, the code is not written yet and nothing is on npm. First to come: a single elimination read from left to right.

## The idea

- **Your HTML, your style.** A match is whatever you put in it: names, flags, scores, links. Klados never looks at it.
- **Readable without JavaScript.** The page then shows the matches as a list, round by round.
- **You load what you show.** Each drawing is a module and a stylesheet of its own. No runtime dependency.
- **Any stack.** A custom element works in a plain page, a server-rendered one or a framework.

## The HTML

```html
<klados-single-classic>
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
        <li data-match="3">
          <p data-winner-of="1">Goku</p>
          <p data-winner-of="2">Frieren</p>
        </li>
      </ol>
    </li>
  </ol>
</klados-single-classic>
```

What each attribute means, the double elimination, the wrong cases, live updates, the CSS settings and how to load the files: all of it is in **[the contract](CONTRACT.md)**, the only page you need to write the HTML from any backend.

## Styling

Your matches are your elements: style them with your own CSS. The drawing has a few settings of its own, as custom properties:

```css
klados-single-classic {
  --klados-line-color: teal;
  --klados-line-radius: 0.5rem;
  --klados-match-width: 14rem;
}
```

## Development

Node 26 or later.

```sh
npm ci
npm run lint
npm run build
npm test
```

The tests compare screenshots: run them in the Playwright image named in [the workflow](.github/workflows/ci.yml), fonts differ elsewhere.

[AGENTS.md](AGENTS.md) explains how the code is built and how to add a drawing, [DECISIONS.md](DECISIONS.md) why it is so.

## Licence

[MIT](LICENSE)
