import { css as buttonCss, isHidden, type Way, type Zoom } from '../../components/buttons.ts';
import { hide, release, reveal } from '../../components/place.ts';
import { styled } from '../../element.ts';

export interface Round {
    readonly rank: number;
    /** Those of the page that hold its matches. */
    readonly elements: readonly HTMLElement[];
    /** What stands on its tab. */
    readonly words: readonly (Node | string)[];
}

/** A tab, and the rank of its round: `null` for every round. */
interface Tab {
    readonly rank: number | null;
    readonly button: HTMLButtonElement;
}

const look = `
.rounds {
    position: relative; /* what the tabs measure their place from */
    display: flex;
    gap: .25rem;
    overflow-x: auto;
    scrollbar-width: thin;
    margin-block-end: 1rem;
    border-block-end: 1px solid var(--_line);
    font-size: .875rem;
    line-height: 1.2;
}
.rounds button { flex: none; min-block-size: 44px; border-block-end: 3px solid transparent; padding: .25rem .75rem }
.rounds button:hover { background: var(--_fill) }
.rounds button:focus-visible { outline: 2px solid; outline-offset: -2px }
.rounds [aria-current] { border-block-end-color: currentColor; font-weight: 700 }
`;

export const sheets: readonly CSSStyleSheet[] = globalThis.CSSStyleSheet ? [styled(buttonCss), styled(look)] : [];

/** Every round, or one at a time, with a tab for each. */
export class Rounds {
    readonly #host: HTMLElement;
    readonly #bar: HTMLElement;
    readonly #write: (act: () => void) => void;
    #tabs: readonly Tab[] = [];
    #rounds: readonly Round[] = [];
    #hidden: ReadonlySet<HTMLElement> = new Set();
    /** The visitor's choice: a rank, `null` for every round, nothing before they choose. */
    #chosen: number | null | undefined;
    #isNew = true;
    /** What the last draw showed. */
    #shown: number | null | undefined;

    constructor(host: HTMLElement, bar: HTMLElement, write: (act: () => void) => void) {
        this.#host = host;
        this.#bar = bar;
        this.#write = write;
        bar.part.add('rounds');
        // Also the first time it has a size, which may come long after the first draw.
        new ResizeObserver(() => this.#follow()).observe(bar);
        // At once: two frames later, the browser has already scrolled to the wrong place.
        host.addEventListener('beforematch', ({ target }) => {
            this.#write(() => {
                const rank = this.#rankOf(target as Node);
                if (rank !== undefined && this.#current() !== null) this.#choose(rank);
            });
        });
    }

    /** Without rounds, every one is given back and no tab shows. `all` stands on the tab of every round. */
    show(rounds: readonly Round[] = [], all = ''): void {
        this.#rounds = rounds;
        const target = this.#isNew && rounds.length ? this.#host.querySelector(':target') : null;
        const reached = target ? this.#rankOf(target) : undefined;
        if (reached !== undefined && this.#current() !== null) this.#chosen = reached;
        if (rounds.length) {
            this.#isNew = false;
            if (typeof this.#chosen === 'number' && !this.#has(this.#chosen)) this.#chosen = null;
        }
        this.#offer(all);
        this.#apply();
        // Firefox announces no match the page opens on, and the table has just pushed it down.
        if (reached !== undefined) requestAnimationFrame(() => target?.scrollIntoView({ block: 'nearest' }));
    }

    showRound(rank: number): void {
        this.#write(() => {
            if (this.#has(rank)) this.#choose(rank);
        });
    }

    zoom(way: Zoom): void {
        this.#write(() => {
            if (way === 'out' || way === 'min') this.#choose(null);
            else if (this.#current() === null) this.#choose(this.#rounds[0]?.rank);
        });
    }

    move(way: Way): void {
        this.#write(() => {
            const current = this.#current();
            const index = this.#rounds.findIndex(({ rank }) => rank === current);
            const step = { left: -1, right: 1, up: 0, down: 0 }[way];
            if (step && index >= 0) this.#choose(this.#rounds[index + step]?.rank);
        });
    }

    #has(rank: number): boolean {
        return this.#rounds.some((round) => round.rank === rank);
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

    /** A tab stays the same element from one draw to the next, or it would drop the keyboard's focus. */
    #offer(all: string): void {
        const kept = this.#tabs;
        const focused = kept.find(({ button }) => button.matches(':focus'))?.button;
        const offered = this.#rounds.length ? [{ rank: null, words: [all] }, ...this.#rounds] : [];
        this.#tabs = offered.map(({ rank, words }) => {
            const tab = kept.find((one) => one.rank === rank) ?? this.#tab(rank);
            tab.button.replaceChildren(...words);
            return tab;
        });
        for (const tab of kept) if (!this.#tabs.includes(tab)) tab.button.remove(); // before the others take their place: one that moves drops its focus
        for (const [index, { rank, button }] of this.#tabs.entries()) {
            button.hidden = isHidden(this.#host, rank === null ? 'hide-zoom-buttons' : 'hide-move-buttons');
            const there = this.#bar.children[index];
            if (there !== button) this.#bar.insertBefore(button, there ?? null);
        }
        const visible = this.#tabs.filter(({ button }) => !button.hidden);
        this.#bar.hidden = !visible.length;
        if (focused?.hidden || focused?.isConnected === false) visible[0]?.button.focus({ preventScroll: true });
    }

    #tab(rank: number | null): Tab {
        const button = document.createElement('button');
        button.type = 'button';
        button.part.add('button', rank === null ? 'out' : 'round');
        button.addEventListener('click', () => this.#write(() => this.#choose(rank)));
        return { rank, button };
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
        for (const { rank, button } of this.#tabs) {
            button.ariaCurrent = rank === current ? 'true' : null;
            button.part.toggle('current', rank === current); // `::part()` takes no attribute selector
        }
        if (current !== this.#shown) this.#follow();
        this.#shown = current;
    }

    /** The tab of what shows comes in the middle of the row. Not `scrollIntoView`, which would move the page. */
    #follow(): void {
        const button = this.#tabs.find(({ rank }) => rank === this.#current())?.button;
        if (button) this.#bar.scrollLeft = button.offsetLeft - (this.#bar.clientWidth - button.offsetWidth) / 2;
    }
}
