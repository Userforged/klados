# Klados

Tournament brackets as web components. You write the matches in HTML; Klados places them and draws the lines between them.

*Klados* (κλάδος) is ancient Greek for « branch ».

> **Status: design stage.** Nothing is published on npm yet. This page describes the first drawing, a single elimination read from left to right; its HTML may still change until 1.0.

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
        <li data-match="1"><p>Ana</p><p>Bob</p></li>
        <li data-match="2"><p>Chloe</p><p>David</p></li>
      </ol>
    </li>
    <li data-round="2">
      <h3>Final</h3>
      <ol>
        <li data-match="3">
          <p data-winner-of="1">Ana</p>
          <p data-winner-of="2">David</p>
        </li>
      </ol>
    </li>
  </ol>
</klados-single-classic>
```

| Attribute | On | Meaning |
|---|---|---|
| `data-round` | a round | its rank, from 1 |
| `data-match` | a match | its number, unique in the bracket |
| `data-winner-of`, `data-loser-of` | a side of a match | the match this player comes from |

A side that names a match absent from the page is placed without its line, so a bracket can be cut at any round.

A tag is named `klados-<format>-<drawing>`: the format says who meets whom, the drawing says how it looks.

## The settings

| Custom property | Sets |
|---|---|
| `--klados-line-color` | the colour of the lines |
| `--klados-line-width` | their thickness |
| `--klados-column-gap` | the space between two rounds |
| `--klados-match-gap` | the space between two matches |

## Development

Node 26 or later.

```sh
npm ci
npm run lint
npm run build
npm test
```

The tests compare screenshots: run them in the Playwright image named in [the workflow](.github/workflows/ci.yml), fonts differ elsewhere.

## Licence

[MIT](LICENSE)
