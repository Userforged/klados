import { styled } from '../element.ts';

const css = `
:host(:state(matched)) slot:not(.title) {
    display: var(--_rest, contents);
    grid-template-columns: var(--_columns);
    gap: var(--_match-gap);
}
::slotted(:not([data-match])) { grid-column: 1 / -1 }
`;

/** The grid of the matches under a table, in the shadow root: matches directly in the tag stand in their slot. */
export const matchesSheet: CSSStyleSheet = globalThis.CSSStyleSheet && styled(css);
