import { Buttons, css as buttonCss, type Way, type Zoom } from '../../components/buttons.ts';
import { hide, release, reveal } from '../../components/place.ts';
import { styled } from '../../element.ts';

/** The elements of the page that hold the matches of one round. */
export interface Round {
    readonly rank: number;
    readonly elements: readonly HTMLElement[];
}

const look = `
.zoom { display: flex; justify-content: center; gap: 8px; margin-block-end: 1rem }
.zoom button { inline-size: 44px; block-size: 44px }
[data-zoom] {
    border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
    border-radius: 8px;
    font: 600 1.25rem / 1 system-ui;
}
.zoom [aria-disabled=true] { opacity: .3 }
.zoom button:not([aria-disabled=true]):hover { background: color-mix(in srgb, currentColor 10%, transparent) }
.zoom svg { display: block; inline-size: 12px; block-size: 20px; margin: auto; fill: currentColor }
`;

export const sheets: readonly CSSStyleSheet[] = globalThis.CSSStyleSheet ? [styled(buttonCss), styled(look)] : [];

const arrow = (path: string): string => `<svg viewBox="0 0 12 20" aria-hidden="true"><path d="${path}" /></svg>`;

const bar = `<div class="zoom" part="zoom"><button data-move="left" aria-label="Previous round">${arrow('M11 1.5 1.5 10l9.5 8.5z')}</button><button data-zoom="out" aria-label="Every round">−</button><button data-zoom="in" aria-label="One round at a time">+</button><button data-move="right" aria-label="Next round">${arrow('M1 1.5 10.5 10 1 18.5z')}</button></div>`;

/** Every round, or one at a time, under the frame of a table, with the buttons that choose. */
export class Rounds {
    readonly #host: HTMLElement;
    readonly #bar: HTMLElement;
    readonly #buttons: Buttons;
    readonly #write: (act: () => void) => void;
    #rounds: readonly Round[] = [];
    #hidden: ReadonlySet<HTMLElement> = new Set();
    /** The visitor's choice: a rank, `null` for every round, nothing before they choose. */
    #chosen: number | null | undefined;
    #isNew = true;

    constructor(host: HTMLElement, frame: HTMLElement, write: (act: () => void) => void) {
        this.#host = host;
        this.#write = write;
        this.#buttons = new Buttons(
            { host, frame, down: frame },
            { below: bar },
            {
                zoom: { take: (way) => this.zoom(way), leadsNowhere: (way) => this.#zoomed(way) === undefined },
                move: { take: (way) => this.move(way), leadsNowhere: (way) => this.#moved(way) === undefined },
            },
        );
        this.#bar = frame.nextElementSibling as HTMLElement;
        // At once: two frames later, the browser has already scrolled to the wrong place.
        host.addEventListener('beforematch', ({ target }) => {
            this.#write(() => {
                const rank = this.#rankOf(target as Node);
                if (rank !== undefined && this.#current() !== null) this.#choose(rank);
            });
        });
    }

    /** Without rounds, every one is given back and no button shows. */
    show(rounds: readonly Round[] = []): void {
        this.#rounds = rounds;
        const target = this.#isNew && rounds.length ? this.#host.querySelector(':target') : null;
        const reached = target ? this.#rankOf(target) : undefined;
        if (reached !== undefined && this.#current() !== null) this.#chosen = reached;
        if (rounds.length) {
            this.#isNew = false;
            if (typeof this.#chosen === 'number' && !rounds.some(({ rank }) => rank === this.#chosen)) this.#chosen = null;
        }
        this.#bar.hidden = !rounds.length;
        this.#buttons.offer();
        this.#buttons.rename();
        this.#apply();
        // Firefox announces no match the page opens on, and the table has just pushed it down.
        if (reached !== undefined) requestAnimationFrame(() => target?.scrollIntoView({ block: 'nearest' }));
    }

    zoom(way: Zoom): void {
        this.#write(() => this.#choose(this.#zoomed(way)));
    }

    move(way: Way): void {
        this.#write(() => this.#choose(this.#moved(way)));
    }

    /** The rank that shows alone, `null` for every round. */
    #current(): number | null {
        if (this.#chosen !== undefined) return this.#chosen;
        const id = this.#host.getAttribute('open-at');
        if (id === null) return null;
        const match = [...this.#host.querySelectorAll<HTMLElement>('[data-match]')].find(({ dataset }) => dataset.match === id);
        return (match && this.#rankOf(match)) ?? null;
    }

    #rankOf(node: Node): number | undefined {
        return this.#rounds.find(({ elements }) => elements.some((element) => element.contains(node)))?.rank;
    }

    /** Where a way leads: nowhere when undefined. */
    #zoomed(way: Zoom): number | null | undefined {
        const isOne = this.#current() !== null;
        if (way === 'in' || way === 'max') return isOne ? undefined : this.#rounds[0]?.rank;
        return isOne ? null : undefined;
    }

    #moved(way: Way): number | undefined {
        const current = this.#current();
        const index = this.#rounds.findIndex(({ rank }) => rank === current);
        const step = { left: -1, right: 1, up: 0, down: 0 }[way];
        return index < 0 || !step ? undefined : this.#rounds[index + step]?.rank;
    }

    #choose(rank: number | null | undefined): void {
        if (rank === undefined) return;
        this.#chosen = rank;
        this.#apply();
    }

    #apply(): void {
        const current = this.#current();
        const hidden = new Set(this.#rounds.flatMap(({ rank, elements }) => (current === null || rank === current ? [] : elements)));
        for (const element of this.#hidden) if (!hidden.has(element)) release(element);
        for (const element of this.#rounds.flatMap(({ elements }) => elements)) if (!hidden.has(element)) reveal(element, {});
        for (const element of hidden) hide(element);
        this.#hidden = hidden;
        this.#buttons.update();
    }
}
