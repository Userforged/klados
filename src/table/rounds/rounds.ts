import { css as buttonCss, isHidden, type Way, type Zoom } from '../../components/buttons.ts';
import { hide, release, reveal } from '../../components/place.ts';
import { styled } from '../../element.ts';
import type { Form, Word } from '../words.ts';
import { button as buttonOf, Pager, look as pagerLook } from './pager.ts';

export interface Round {
    readonly rank: number;
    /** Those of the page that hold its matches. */
    readonly elements: readonly HTMLElement[];
    readonly matches: readonly HTMLElement[];
    /** What stands on its tab. */
    readonly words: readonly (Node | string)[];
}

/** A round alone, and which of its pages, from 0; every round when the rank is `null`. */
interface Place {
    readonly rank: number | null;
    readonly page: number;
}

const EVERY: Place = { rank: null, page: 0 };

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
    border-block-end: 1px solid var(--_border);
    font-size: .875rem;
    line-height: 1.2;
}
.rounds button { flex: none; min-block-size: 44px; border-block-end: 3px solid transparent; padding: .25rem .75rem }
.rounds button:hover { background: color-mix(in srgb, currentColor 7%, transparent) }
.rounds button:focus-visible { outline: 2px solid; outline-offset: -2px }
.rounds [aria-current] { border-block-end-color: currentColor; font-weight: 700 }
`;

export const sheets: readonly CSSStyleSheet[] = globalThis.CSSStyleSheet ? [styled(buttonCss), styled(look), styled(pagerLook)] : [];

/** Every round, or one at a time, with a tab for each, and page by page when the site says how many matches a page holds. */
export class Rounds {
    readonly #host: HTMLElement;
    readonly #bar: HTMLElement;
    readonly #pager: Pager;
    readonly #write: (act: () => void) => void;
    #tabs: readonly Tab[] = [];
    #rounds: readonly Round[] = [];
    #hidden: ReadonlySet<HTMLElement> = new Set();
    /** The matches of the other pages. */
    #off: ReadonlySet<HTMLElement> = new Set();
    /** The visitor's choice, nothing before they choose. */
    #chosen: Place | undefined;
    #size: number | undefined;
    #isNew = true;
    /** What the last draw showed. */
    #shown: number | null | undefined;

    constructor(host: HTMLElement, bar: HTMLElement, word: (word: Word, form: Form) => string, write: (act: () => void) => void) {
        this.#host = host;
        this.#bar = bar;
        this.#write = write;
        this.#pager = new Pager(host, word, { turn: (step) => this.move(step < 0 ? 'up' : 'down'), resize: (size) => this.#resize(size) });
        bar.part.add('rounds');
        // Also the first time it has a size, which may come long after the first draw.
        new ResizeObserver(() => this.#follow()).observe(bar);
        // At once: two frames later, the browser has already scrolled to the wrong place.
        host.addEventListener('beforematch', ({ target }) => {
            this.#write(() => {
                const place = this.#placeOf(target as Node);
                if (place && this.#current().rank !== null) this.#choose(place);
            });
        });
    }

    get pager(): HTMLElement {
        return this.#pager.element;
    }

    /** What the pages leave out: hidden here, and to leave hidden in the redraw under way. */
    get off(): ReadonlySet<HTMLElement> {
        return this.#off;
    }

    /** Without rounds, every one is given back and no tab shows. `all` stands on the tab of every round. */
    show(rounds: readonly Round[] = [], all = ''): void {
        this.#rounds = rounds;
        const target = this.#isNew && rounds.length ? this.#host.querySelector(':target') : null;
        const reached = target ? this.#placeOf(target) : undefined;
        if (reached && this.#current().rank !== null) this.#chosen = reached;
        if (rounds.length) {
            this.#isNew = false;
            if (this.#chosen && !this.#has(this.#chosen.rank)) this.#chosen = EVERY;
        }
        this.#offer(all);
        this.#apply();
        // Firefox announces no match the page opens on, and the table has just pushed it down.
        if (reached) requestAnimationFrame(() => target?.scrollIntoView({ block: 'nearest' }));
    }

    showRound(rank: number): void {
        this.#write(() => {
            if (this.#has(rank)) this.#choose({ rank, page: 0 });
        });
    }

    zoom(way: Zoom): void {
        this.#write(() => {
            const [first] = this.#rounds;
            if (way === 'out' || way === 'min') this.#choose(EVERY);
            else if (first && this.#current().rank === null) this.#choose({ rank: first.rank, page: 0 });
        });
    }

    move(way: Way): void {
        this.#write(() => {
            const { rank, page } = this.#current();
            const index = this.#rounds.findIndex((round) => round.rank === rank);
            const round = this.#rounds[index];
            if (!round) return;
            if (way === 'left' || way === 'right') {
                const next = this.#rounds[index + (way === 'left' ? -1 : 1)];
                if (next) this.#choose({ rank: next.rank, page: 0 });
                return;
            }
            const first = round.matches[(page + (way === 'up' ? -1 : 1)) * this.#perPage];
            if (first) this.#turnTo(first);
        });
    }

    /** The match that led the page still shows. */
    #resize(size: number): void {
        this.#write(() => {
            const { rank, page } = this.#current();
            const first = this.#rounds.find((round) => round.rank === rank)?.matches[page * this.#perPage];
            this.#size = size;
            if (first) this.#turnTo(first);
        });
    }

    /** On a phone, a page is taller than the screen: the next one is read from its top. */
    #turnTo(match: HTMLElement): void {
        const place = this.#placeOf(match);
        if (!place) return;
        this.#choose(place);
        this.#rounds.find(({ rank }) => rank === place.rank)?.matches[place.page * this.#perPage]?.scrollIntoView({ block: 'nearest' });
    }

    /** The numbers of matches a page may hold, the first one until the visitor chooses. */
    get #sizes(): readonly number[] {
        const written = (this.#host.getAttribute('per-page') ?? '').split(/\s+/).map(Number);
        return [...new Set(written)].filter((size) => Number.isInteger(size) && size > 0);
    }

    /** Without a limit, the whole round is one page. */
    get #perPage(): number {
        const sizes = this.#sizes;
        return sizes.find((size) => size === this.#size) ?? sizes[0] ?? Number.POSITIVE_INFINITY;
    }

    #has(rank: number | null): boolean {
        return rank === null || this.#rounds.some((round) => round.rank === rank);
    }

    /** A round without another stands for every round: its tab is the only one, and it has its pages. */
    #current(): Place {
        const place = this.#chosen ?? this.#opening();
        const [only, another] = this.#rounds;
        return place.rank === null && only && !another ? { rank: only.rank, page: 0 } : place;
    }

    #opening(): Place {
        const id = this.#host.getAttribute('open-at');
        const match = id === null ? undefined : [...this.#host.querySelectorAll<HTMLElement>('[data-match]')].find(({ dataset }) => dataset.match === id);
        return (match && this.#placeOf(match)) ?? EVERY;
    }

    #placeOf(node: Node): Place | undefined {
        const round = this.#rounds.find(({ elements }) => elements.some((element) => element.contains(node)));
        if (!round) return undefined;
        const index = round.matches.findIndex((match) => match.contains(node));
        return { rank: round.rank, page: index < 0 ? 0 : Math.floor(index / this.#perPage) };
    }

    /** A tab stays the same element from one draw to the next, or it would drop the keyboard's focus. */
    #offer(all: string): void {
        const kept = this.#tabs;
        const focused = kept.find(({ button }) => button.matches(':focus'))?.button;
        const offered = [...(this.#rounds.length > 1 ? [{ rank: null, words: [all] }] : []), ...this.#rounds];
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
        return { rank, button: buttonOf(rank === null ? 'out' : 'round', () => this.#write(() => this.#choose({ rank, page: 0 }))) };
    }

    #choose(place: Place): void {
        this.#chosen = place;
        this.#apply();
    }

    #apply(): void {
        const { rank: current } = this.#current();
        const hidden = new Set(this.#rounds.flatMap(({ rank, elements }) => (current === null || rank === current ? [] : elements)));
        for (const element of this.#hidden) if (!hidden.has(element)) release(element);
        for (const element of this.#rounds.flatMap(({ elements }) => elements)) if (!hidden.has(element)) reveal(element, {});
        for (const element of hidden) hide(element);
        this.#hidden = hidden;
        this.#page();
        for (const { rank, button } of this.#tabs) {
            button.ariaCurrent = rank === current ? 'true' : null;
            button.part.toggle('current', rank === current); // `::part()` takes no attribute selector
        }
        if (current !== this.#shown) this.#follow();
        this.#shown = current;
    }

    /** Every round keeps to one of its pages, those out of sight included: the browser's search then says which match it found, and not its round alone. */
    #page(): void {
        const current = this.#current();
        const size = this.#perPage;
        const off = new Set<HTMLElement>();
        let paged: Parameters<Pager['show']>[0];
        for (const { rank, matches } of current.rank === null ? [] : this.#rounds) {
            const last = Math.max(0, Math.ceil(matches.length / size) - 1);
            const page = rank === current.rank ? Math.min(current.page, last) : 0;
            for (const [index, match] of matches.entries()) if (Math.floor(index / size) !== page) off.add(match);
            if (rank !== current.rank) continue;
            const sizes = this.#sizes;
            if (page !== current.page) this.#chosen = { rank, page }; // the page lost its last matches
            if (matches.length > Math.min(...sizes)) paged = { page, size, sizes, total: matches.length };
        }
        for (const match of this.#off) if (!off.has(match)) release(match);
        for (const match of off) hide(match);
        this.#off = off;
        const focused = this.pager.querySelector<HTMLElement>(':focus');
        this.#pager.show(paged);
        if (focused && (!focused.isConnected || focused.closest('[hidden]'))) this.#tabs.find(({ rank }) => rank === current.rank)?.button.focus({ preventScroll: true });
    }

    /** The tab of what shows comes in the middle of the row. Not `scrollIntoView`, which would move the page. */
    #follow(): void {
        const button = this.#tabs.find(({ rank }) => rank === this.#current().rank)?.button;
        if (button) this.#bar.scrollLeft = button.offsetLeft - (this.#bar.clientWidth - button.offsetWidth) / 2;
    }
}
