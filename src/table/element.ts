import { reach } from '../accessibility/reach.ts';
import { hide, release } from '../components/place.ts';
import { entitle } from '../components/title.ts';
import { Base, styled } from '../element.ts';
import { report } from '../reading/faults.ts';
import { type Player, type Pool, readPool } from '../reading/ranking.ts';
import { Watch } from '../reading/watch.ts';
import { type Form, WORDS, type Word } from './words.ts';

const css = `
:host { display: block }
:host(:state(tabled)) {
    container-type: inline-size;
    --_line: var(--klados-box-line, light-dark(#c4cad1, #4b535c));
    --_fill: var(--klados-box-fill, light-dark(#eef0f2, #2a2f36));
}
:host([hidden]:not([hidden="until-found" i])) { display: none }
:host(:not(:state(tabled))) .frame { display: none }
.title { display: block }
.frame {
    position: relative;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    font-size: .875rem;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
}
.frame, slot { font-family: var(--klados-font, ui-monospace, "SF Mono", Menlo, Consolas, "Roboto Mono", "DejaVu Sans Mono", monospace) }
.frame:focus-visible, a:focus-visible { outline: 2px solid }
a:focus-visible { outline-offset: -2px }
table { border-collapse: separate; border-spacing: 0; background: Canvas; color: CanvasText }
th, td { box-sizing: border-box; padding: 0; border: 0 solid var(--_line); border-block-end-width: 1px; font-weight: 400; text-align: center }
thead th { padding: .25rem .1875rem; background: var(--_fill); block-size: 2rem; overflow-wrap: anywhere; hyphens: auto }
.name { padding: .25rem .625rem; text-align: start; overflow-wrap: anywhere }
.label { display: block }
.label :is(img, svg) { block-size: 1em; inline-size: auto; vertical-align: -.125em }
a { color: inherit; text-decoration: none }
.sr { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; white-space: nowrap; clip-path: inset(50%) }
`;

const base = globalThis.CSSStyleSheet && styled(css);

/** What a view makes of a pool. */
export interface Built {
    readonly table: HTMLTableElement;
    /** From an element of the page to where the table shows it. */
    readonly places: ReadonlyMap<HTMLElement, HTMLElement>;
}

export abstract class KladosTable extends Base {
    /** What the stylesheet of the view waits for: its name, `:state(robin-standings)`, whatever tag wears it; `boxed` if it takes the match box. */
    protected abstract readonly states: readonly string[];
    protected abstract readonly sheets: readonly CSSStyleSheet[];
    /** Whether the keyboard stops on the frame by itself: it does where the frame may scroll. */
    protected abstract readonly tabStop: 0 | -1;
    readonly #warned = new Set<string>();
    readonly #internals = this.attachInternals();
    readonly #watch = new Watch(this, () => this.#draw(), { written: '*', texts: true });
    readonly #frame: HTMLDivElement = element('div', 'frame');
    #places: Built['places'] = new Map();

    /** A fault that only this view can see joins `faults`. */
    protected abstract table(pool: Pool, faults: Set<string>): Built;

    connectedCallback(): void {
        const isFirst = !this.shadowRoot;
        if (isFirst) this.#build();
        this.#draw();
        if (isFirst) this.#goTo(this.querySelector(':target')); // Firefox announces no match the page opens on
    }

    disconnectedCallback(): void {
        this.#watch.stop();
        this.#hide(new Map());
    }

    protected word(word: Word, form: Form): string {
        return this.getAttribute(`${form}-${word}`) ?? WORDS[word][form];
    }

    /** The name as the page wrote it, or the short one, in the link the page gave it. */
    protected copy({ id, source, short }: Player, isShort = false): HTMLElement {
        const name = source.cloneNode(true) as HTMLElement;
        for (const other of name.querySelectorAll('[data-score], [data-stat], [data-place]')) other.remove();
        const shortened = isShort ? short : undefined;
        const words = shortened === undefined ? [...name.childNodes] : [shortened];
        const link = this.#linkAround(source) ?? (shortened === undefined ? null : name.querySelector('a[href]'));
        const box = element('span', 'label', ...(link ? [within(link, words)] : words));
        for (const [index, own] of box.querySelectorAll('a').entries()) keyed(own, 'player', id, isShort, index);
        return box;
    }

    /** A heading in a few letters, named in full for screen readers. */
    protected heading(word: Word, className: string): HTMLTableCellElement {
        const label = this.word(word, 'label');
        const short = element('span', '', this.word(word, 'short'));
        short.ariaHidden = 'true';
        const th = header('col', className, short, element('span', 'sr', label));
        th.title = label;
        return th;
    }

    /** A link around a match names no one. */
    #linkAround(source: Element): Element | null {
        const link = source.closest('a[href]:not([data-match], :has([data-match]))');
        return this.contains(link) ? link : null;
    }

    #build(): void {
        const root = this.attachShadow({ mode: 'open', slotAssignment: 'manual' });
        root.adoptedStyleSheets = [base, ...this.sheets];
        this.#frame.tabIndex = this.tabStop;
        root.append(element('slot', 'title'), this.#frame, element('slot'));
        this.#internals.role = 'region';
        reach(this, (target) => this.#goTo(target));
    }

    #draw(): void {
        entitle(this, this.#internals);
        const faults = new Set<string>();
        const pool = readPool(this, faults);
        if (pool.players.length) this.#show(this.table(pool, faults));
        else this.#clear();
        report(this, faults, this.#warned);
        this.#watch.follow(new Set());
    }

    #show({ table, places }: Built): void {
        const { scrollLeft, scrollTop } = this.#frame;
        const focused = this.shadowRoot?.activeElement as HTMLElement | null;
        for (const state of ['tabled', ...this.states]) this.#internals.states.add(state);
        this.#frame.replaceChildren(table);
        this.#hide(places);
        this.#frame.style.scrollPaddingBlockStart = `${table.tHead?.offsetHeight}px`; // or what the keyboard reaches stops under the headings
        this.#frame.scrollTo({ left: scrollLeft, top: scrollTop, behavior: 'instant' });
        if (focused && focused !== this.#frame) this.#refocus(focused.dataset.key);
    }

    /** Nothing to draw: the page's HTML shows as it is. */
    #clear(): void {
        this.#internals.states.clear();
        this.#frame.replaceChildren();
        this.#hide(new Map());
    }

    /** What the table shows leaves the page's list; what it shows no more comes back. */
    #hide(places: Built['places']): void {
        const listed = this.querySelectorAll<HTMLElement>('[data-player]:not([data-match] *), [data-match]'); // some may be copies from a table drawn before
        for (const left of new Set([...this.#places.keys(), ...listed])) if (!places.has(left)) release(left);
        for (const placed of places.keys()) hide(placed);
        this.#places = places;
    }

    #refocus(key: string | undefined): void {
        const again = [...this.#frame.querySelectorAll<HTMLElement>('[data-key]')].find(({ dataset }) => dataset.key === key);
        (again ?? this.#frame).focus({ preventScroll: true });
    }

    /** The browser's search, a link or the keyboard reached an element of the page: the table shows where it stands. */
    #goTo(target: EventTarget | null): void {
        if (!target) return;
        // The browser scrolls and drops the focus after its announcement; the table has been made again meanwhile.
        requestAnimationFrame(() =>
            requestAnimationFrame(() => {
                const [, place] = [...this.#places].find(([own]) => own.contains(target as Node)) ?? [];
                if (!place) return;
                place.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                const link = place.matches('a') ? place : place.querySelector('a');
                link?.focus({ preventScroll: true });
            }),
        );
    }
}

export function element<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, className = '', ...content: readonly (Node | string)[]): HTMLElementTagNameMap[Tag] {
    const made = document.createElement(tag);
    made.className = className;
    made.append(...content);
    return made;
}

export function header(scope: 'col' | 'row', className: string, ...content: readonly (Node | string)[]): HTMLTableCellElement {
    const th = element('th', className, ...content);
    th.scope = scope;
    return th;
}

export function tableOf(headings: readonly HTMLTableCellElement[], rows: readonly HTMLTableRowElement[]): HTMLTableElement {
    return element('table', '', element('thead', '', element('tr', '', ...headings)), element('tbody', '', ...rows));
}

/** For each link copied from the page: it carries what the last draw wrote on the original, and its key finds it again once the table is made anew. */
export function keyed(link: HTMLElement, ...key: readonly unknown[]): void {
    release(link);
    link.dataset.key = JSON.stringify(key);
}

function within(link: Element, words: readonly (Node | string)[]): Element {
    const copy = link.cloneNode(false) as Element;
    copy.append(...words);
    return copy;
}
