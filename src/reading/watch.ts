import { TITLES } from './competition.ts';

interface Follow {
    /** What the view writes on: the style of anything else is the page's affair. */
    readonly written: string;
    /** Whether a text changed in place counts: it does for a view that measures its texts itself. */
    readonly texts: boolean;
}

/** Calls back when the page changes the view's content, at once, or the size of what it follows, at the next frame. */
export class Watch {
    readonly #host: HTMLElement;
    /** The sizes the last view left: a report that brings the same ones is our own doing. */
    #sizes = new Map<Element, string>();
    readonly #content: MutationObserver;
    readonly #resize: ResizeObserver;
    readonly #texts: boolean;
    readonly #read: (records: readonly MutationRecord[]) => void;

    constructor(host: HTMLElement, redraw: () => void, { written, texts }: Follow = { written: `[data-match], [data-round], ${TITLES}`, texts: false }) {
        this.#host = host;
        this.#texts = texts;
        this.#read = (records) => {
            if (records.some((record) => concerns(record, written))) redraw();
        };
        this.#content = new MutationObserver(this.#read);
        this.#resize = new ResizeObserver((entries) => {
            if (entries.some(({ target }) => this.#sizes.get(target) !== size(target))) requestAnimationFrame(redraw);
        });
    }

    /** What was written since the last call is taken as our own, and never calls back. Without `attributes`, a change of any of them does. */
    follow(elements: Set<Element>, attributes?: readonly string[]): void {
        this.#content.takeRecords();
        const only = attributes && { attributeFilter: ['style', 'hidden', ...attributes] };
        this.#content.observe(this.#host, { subtree: true, childList: true, attributes: true, ...only, characterData: this.#texts });
        for (const old of new Set(this.#sizes.keys()).difference(elements)) this.#resize.unobserve(old);
        for (const element of elements.difference(this.#sizes)) this.#resize.observe(element, { box: 'border-box' });
        this.#sizes = new Map([...elements].map((element) => [element, size(element)]));
    }

    /** The same, while a movement goes on. */
    forget(): void {
        this.#content.takeRecords();
    }

    /** Redraws at once if the page has just changed, rather than once its script is over. */
    catchUp(): void {
        this.#read(this.#content.takeRecords());
    }

    /** Whether what it follows has another size than the last view left. */
    changed(): boolean {
        return this.#sizes.entries().some(([element, was]) => was !== size(element));
    }

    stop(): void {
        this.#content.disconnect();
        this.#resize.disconnect();
        this.#sizes.clear();
    }
}

function concerns({ attributeName, target }: MutationRecord, written: string): boolean {
    const isOurs = attributeName === 'style' || attributeName === 'hidden';
    return !isOurs || (target as Element).matches(written);
}

/** As laid out, whatever moves or scales it. */
function size(element: Element): string {
    const { width, height, padding, borderWidth } = getComputedStyle(element); // the page decides whether the first two hold the others
    return `${width} ${height} ${padding} ${borderWidth}`;
}
