import { reach } from '../accessibility/reach.ts';
import { hide, release } from '../components/place.ts';
import { entitle } from '../components/title.ts';
import { Base, styled } from '../element.ts';
import { report } from '../reading/faults.ts';
import type { Column, Player, Value } from '../reading/ranking.ts';
import { Watch } from '../reading/watch.ts';
import { type Form, WORDS, type Word } from './words.ts';

const css = `
:host { display: block }
:host(:state(tabled)) {
    container-type: inline-size;
    --_border: var(--_site-table-border-color, light-dark(#c4cad1, #4b535c));
    --_heading: var(--_site-heading-background, light-dark(#eef0f2, #2a2f36));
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
.frame, .rounds, .pager, slot { font-family: var(--_site-font-family, ui-monospace, "SF Mono", Menlo, Consolas, "Roboto Mono", "DejaVu Sans Mono", monospace) }
.frame:focus-visible, a:focus-visible { outline: 2px solid }
a:focus-visible { outline-offset: -2px }
table { border-collapse: separate; border-spacing: 0; background: Canvas; color: CanvasText }
th, td { box-sizing: border-box; padding: 0; border: 0 solid var(--_border); border-block-end-width: 1px; font-weight: 400; text-align: center }
thead th { padding: .25rem .1875rem; background: var(--_heading); block-size: 2rem; overflow-wrap: anywhere; hyphens: auto }
.name { padding: .25rem .625rem; text-align: start; overflow-wrap: anywhere }
.label { display: block }
:is(.label, [part~=figure]) :is(img, svg) { block-size: 1em; inline-size: auto; vertical-align: -.125em }
a { color: inherit; text-decoration: none }
.sr { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; white-space: nowrap; clip-path: inset(50%) }
`;

/** The settings that this base reads. */
export const TABLE: readonly string[] = ['font-family', 'table-border-color', 'heading-background'];

const base = globalThis.CSSStyleSheet && styled(css);

/** What a view makes of a pool. */
export interface Built {
    /** Without one, the frame is empty and out of the way. */
    readonly table?: HTMLTableElement;
    /** From an element of the page to where the table shows it: with or without a place there, it leaves the page's list. */
    readonly places: ReadonlyMap<HTMLElement, HTMLElement | undefined>;
}

export abstract class KladosTable extends Base {
    /** What the stylesheet of the view waits for: its name, `:state(robin-standings)`, whatever tag wears it; `boxed` if it takes the match box, `matched` if it lays the matches out below. */
    protected abstract readonly states: readonly string[];
    protected abstract readonly sheets: readonly CSSStyleSheet[];
    readonly #warned = new Set<string>();
    readonly #internals = this.attachInternals();
    readonly #watch = new Watch(this, () => this.#draw(), { written: '*', texts: true });
    protected readonly frame: HTMLDivElement = element('div', 'frame');
    #places: Built['places'] = new Map();

    /** Reads the page and makes of it what it shows: nothing without players. A fault joins `faults`. */
    protected abstract draw(faults: Set<string>): Built | undefined;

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

    /** Writes on the page between two redraws: what the page has just changed is drawn first, and what is written here redraws nothing. */
    protected write(act: () => void): void {
        this.#watch.catchUp();
        act();
        this.#watch.forget();
    }

    protected word(word: Word, form: Form): string {
        return this.getAttribute(`${form}-${word}`) ?? WORDS[word][form];
    }

    /** The name as the page wrote it, or the short one, in the link the page gave it. */
    protected copy({ id, source, short }: Player, isShort = false): HTMLElement {
        const name = bare(source);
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
        const th = header('col', className, unread('', this.word(word, 'short')), element('span', 'sr', label));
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
        this.frame.tabIndex = 0; // it may scroll
        root.append(element('slot', 'title'), this.frame, element('slot'));
        this.#internals.role = 'region';
        reach(this, (target) => this.#goTo(target));
    }

    #draw(): void {
        entitle(this, this.#internals);
        const faults = new Set<string>();
        const built = this.draw(faults);
        if (built) this.#show(built);
        else this.#clear();
        report(this, faults, this.#warned);
        this.#watch.follow(new Set());
    }

    #show({ table, places }: Built): void {
        const focused = this.shadowRoot?.activeElement as HTMLElement | null;
        const isLost = focused !== this.frame && this.frame.contains(focused);
        for (const state of ['tabled', ...this.states]) this.#internals.states.add(state);
        this.frame.replaceChildren(...(table ? [table] : []));
        this.frame.hidden = !table;
        this.#hide(places);
        this.frame.style.scrollPaddingBlockStart = `${table?.tHead?.offsetHeight ?? 0}px`; // or what the keyboard reaches stops under the headings
        if (isLost) this.#refocus(focused?.dataset.key);
    }

    /** Nothing to draw: the page's HTML shows as it is. */
    #clear(): void {
        this.#internals.states.clear();
        this.frame.replaceChildren();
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
        const again = [...this.frame.querySelectorAll<HTMLElement>('[data-key]')].find(({ dataset }) => dataset.key === key);
        (again ?? this.frame).focus({ preventScroll: true });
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

/** Shows, but is not read aloud: what is stands beside it. */
export function unread(className: string, ...content: readonly (Node | string)[]): HTMLElement {
    const made = element('span', className, ...content);
    made.ariaHidden = 'true';
    return made;
}

export function header(scope: 'col' | 'row', className: string, ...content: readonly (Node | string)[]): HTMLTableCellElement {
    const th = element('th', className, ...content);
    th.scope = scope;
    if (scope === 'col') th.part.add('heading');
    return th;
}

/** Opens an element to the site's CSS under these names too, a space between two. */
export function addParts<Made extends HTMLElement>(made: Made, names: string): Made {
    made.setAttribute('part', `${made.part} ${names}`.trim());
    return made;
}

export function playerRow({ source }: Player, ...cells: readonly HTMLTableCellElement[]): HTMLTableRowElement {
    return addParts(element('tr', '', ...cells), source.part.value);
}

export function figureCell(value: Value, { heading, part }: Column, { id }: Player, className = ''): HTMLTableCellElement {
    const cell = addParts(element('td', className), `figure ${part}`);
    if (typeof value === 'string') {
        cell.append(value);
        return cell;
    }
    const copy = value.cloneNode(true) as HTMLElement;
    copy.removeAttribute('part'); // its column has it
    cell.append(...(copy.matches('a, img, svg') ? [copy] : copy.childNodes));
    for (const [index, link] of cell.querySelectorAll('a').entries()) keyed(link, 'figure', id, heading, index);
    return cell;
}

/** What a figure takes on its line: an image, as high as the text, counts as two letters. */
export function lettersOf(value: Value): string {
    if (typeof value === 'string') return value;
    const copy = element('span', '', value.cloneNode(true)); // the figure may itself be an image
    for (const image of copy.querySelectorAll('img, svg')) image.replaceWith('xx');
    return copy.textContent.trim().replace(/\s+/g, ' ');
}

export function tableOf(headings: readonly HTMLTableCellElement[], rows: readonly HTMLTableRowElement[]): HTMLTableElement {
    for (const [index, row] of rows.entries()) row.part.add('row', ...(index % 2 ? ['even'] : []));
    const table = element('table', '', element('thead', '', element('tr', '', ...headings)), element('tbody', '', ...rows));
    table.part.add('table');
    return table;
}

/** For each link copied from the page: it carries what the last draw wrote on the original, and its key finds it again once the table is made anew. */
export function keyed(link: HTMLElement, ...key: readonly unknown[]): void {
    release(link);
    link.dataset.key = JSON.stringify(key);
}

/** A copy of a player or a side, without its score, its figures nor its place. */
export function bare(source: HTMLElement): HTMLElement {
    const copy = source.cloneNode(true) as HTMLElement;
    for (const other of copy.querySelectorAll('[data-score], [data-stat], [data-place]')) other.remove();
    return copy;
}

export function unlinked(name: HTMLElement): HTMLElement {
    for (const link of name.querySelectorAll('a')) link.replaceWith(...link.childNodes);
    return name;
}

function within(link: Element, words: readonly (Node | string)[]): Element {
    const copy = link.cloneNode(false) as Element;
    copy.append(...words);
    return copy;
}
