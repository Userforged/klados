import { styled } from '../element.ts';

const css = `
:host(:state(matched)) slot:not(.title) {
    display: var(--_rest, contents);
    grid-template-columns: var(--_columns);
    gap: var(--_match-gap);
}
::slotted(:not([data-match])) { grid-column: 1 / -1 }
`;

/** The settings of the matches under a table: those of their grid, then those of their box. */
export const MATCHES: readonly string[] = [
    'match-width',
    'match-gap',
    'title-gap',
    'match-player-height',
    'match-border-color',
    'match-score-background',
    'match-winner-score-background',
];

/** The grid of the matches under a table, in the shadow root: matches directly in the tag stand in their slot. */
export const matchesSheet: CSSStyleSheet = globalThis.CSSStyleSheet && styled(css);
