import { HEADINGS } from '../reading/competition.ts';

/** The slots show nothing by themselves: the tag's own heading in the first one, which it names, and all the rest in the last one, but for what a bracket places. */
export function entitle(host: HTMLElement, internals: ElementInternals): void {
    const slots = [...(host.shadowRoot?.querySelectorAll<HTMLSlotElement>('slot:not(table *)') ?? [])]; // a table may copy one from a player's name
    const board = slots.find((slot) => slot.matches('.board > *'));
    const title = host.querySelector(`:scope > :is(${HEADINGS}):not([data-round])`);
    const rest = [...host.childNodes].filter((node): node is Element | Text => node !== title && (node instanceof Element || node instanceof Text));
    const placed = board ? rest.filter(holdsRounds) : [];
    give(slots.at(0), title ? [title] : []);
    give(board, placed);
    give(slots.at(-1), board ? rest.filter((node) => !placed.includes(node)) : rest);
    // Not `ariaLabelledByElements`: WebKit then drops the role.
    internals.ariaLabel = title && !host.hasAttribute('aria-label') ? title.textContent.trim() : null;
}

function holdsRounds(node: Element | Text): boolean {
    return node instanceof Element && (node.matches('[data-round]') || node.querySelector('[data-round]') !== null);
}

/** Only what changed: given the same nodes, WebKit lays the whole page out again. */
function give(slot: HTMLSlotElement | undefined, nodes: readonly (Element | Text)[]): void {
    const now = slot?.assignedNodes() ?? [];
    if (now.length !== nodes.length || nodes.some((node, index) => node !== now[index])) slot?.assign(...nodes);
}
