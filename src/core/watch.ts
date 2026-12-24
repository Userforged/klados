import { LABELS } from './controls.ts';
import { HEADINGS } from './read.ts';

/** What the drawing writes on: the style of anything else is the page's affair. */
const PLACED = `[data-match], ${HEADINGS}`;

/** Calls back when the page changes the drawing's content, at once, or the size of what it follows, at the next frame. */
export class Watch {
    readonly #host: HTMLElement;
    /** The sizes the last drawing left: a report that brings the same ones is our own doing. */
    #sizes = new Map<Element, string>();
    readonly #content: MutationObserver;
    readonly #resize: ResizeObserver;

    constructor(host: HTMLElement, redraw: () => void) {
        this.#host = host;
        this.#content = new MutationObserver((records) => {
            if (records.some(concerns)) redraw();
        });
        this.#resize = new ResizeObserver((entries) => {
            if (entries.some(({ target }) => this.#sizes.get(target) !== size(target))) requestAnimationFrame(redraw);
        });
    }

    /** What was written since the last call is taken as our own, and never calls back. */
    follow(elements: Set<Element>): void {
        this.#content.takeRecords();
        const attributeFilter = ['min-zoom', ...LABELS, 'data-round', 'data-section', 'data-match', 'data-winner-of', 'data-loser-of', 'data-place', 'box', 'style', 'hidden'];
        this.#content.observe(this.#host, { subtree: true, childList: true, attributes: true, attributeFilter });
        for (const old of new Set(this.#sizes.keys()).difference(elements)) this.#resize.unobserve(old);
        for (const element of elements.difference(this.#sizes)) this.#resize.observe(element, { box: 'border-box' });
        this.#sizes = new Map([...elements].map((element) => [element, size(element)]));
    }

    /** Whether what it follows has another size than the last drawing left. */
    changed(): boolean {
        return this.#sizes.entries().some(([element, was]) => was !== size(element));
    }

    stop(): void {
        this.#content.disconnect();
        this.#resize.disconnect();
        this.#sizes.clear();
    }
}

function concerns({ attributeName, target }: MutationRecord): boolean {
    const written = attributeName === 'style' || attributeName === 'hidden';
    return !written || (target as Element).matches(PLACED);
}

/** As laid out, whatever moves or scales it. */
function size(element: Element): string {
    const { width, height, padding, borderWidth } = getComputedStyle(element); // the page decides whether the first two hold the others
    return `${width} ${height} ${padding} ${borderWidth}`;
}
