import { Gestures, type Way } from './gestures.ts';
import { hide, type Place, release, reveal, setPlace, write } from './place.ts';
import { type Reading, read } from './read.ts';
import { Scroll } from './scroll.ts';
import { css, EDGE, SLACK } from './sheet.ts';
import { Watch } from './watch.ts';

export interface Screen extends Reading {
    /** The first column on screen. */
    readonly first: number;
    /** How many columns are on screen. */
    readonly count: number;
    /** The column after the last one laid out: one more than the screen shows is ready for the next gesture. */
    readonly end: number;
}

/**
 * Where everything goes. Two properties are there to be used: `--_width`, the width of a match,
 * and `--_gap`, the space between two rounds.
 */
export interface Layout {
    /** The box that holds the matches. */
    readonly board: Place;
    /** The band behind the titles, which stays in sight. */
    readonly head: Place;
    /** All that the drawing occupies: whatever the page holds besides goes below. */
    readonly body: Place;
    /** The matches and the titles; the others are hidden. */
    readonly places: ReadonlyMap<HTMLElement, Place>;
    readonly rounds: readonly Place[];
    readonly groups: readonly Place[];
}

export interface Pen {
    readonly box: (element: Element) => DOMRect;
    readonly gap: number;
    readonly radius: number;
    /** Nothing moves: a line that leaves the screen stops at the edge of the frame. */
    readonly still: boolean;
}

/** What the page's sizes allow for a screen, chosen at full size. */
interface Choice {
    readonly scale: number;
    /** How many groups the frame holds. */
    readonly groups: number;
    /** The last group the frame can start on. */
    readonly last: number;
}

/** Measured once scaled: smaller, the browser rounds otherwise, and over thirty groups a tenth of a pixel each adds up. */
interface Fit extends Choice {
    /** The height of the titles. */
    readonly head: number;
    /** The height of a group. */
    readonly pitch: number;
}

/** Where the visitor is. */
interface Anchor {
    /** The first match on screen, by its identifier: a page may replace every element at once. */
    readonly id: string | undefined;
    /** Its place from top to bottom, for the day that match leaves the page. */
    readonly index: number;
    /** How far the scroll is from its group: a gesture is under way, or the visitor reads below the drawing. */
    readonly offset: number;
}

/** A popup that opens from nothing is measured from this scale on, or once it stops growing: seen again after this delay, in milliseconds. */
const MEASURABLE = 0.2;
const RETRY = 100;
/** Below this scale, names are no longer easy to read. */
const READABLE = 0.85;
/** The share of the window's height that the frame may take, and what it may always take, in pixels. */
const TALLEST = 0.8;
const ALWAYS = 300;
/** How far from its round or its group a scroll may rest, in pixels: browsers round. */
const CLOSE = 2;

const sheet = globalThis.CSSStyleSheet && new CSSStyleSheet();
sheet?.replaceSync(css);

const shadow = `
<div class="frame">
    <div class="across" tabindex="-1">
        <div class="down" tabindex="0">
            <div class="board">
                <div class="body"></div>
                <div class="head"></div>
                <div class="probe"></div>
                <svg width="1" height="1"><path /></svg>
                <slot></slot>
            </div>
        </div>
    </div>
    <div class="light"></div>
</div>`;

const Base: typeof HTMLElement = globalThis.HTMLElement ?? class {};

export abstract class KladosElement extends Base {
    /** The words of `data-section` that mean something to this drawing. */
    protected readonly sections: readonly string[] = [];
    readonly #internals = this.attachInternals();
    readonly #warned = new Set<string>();
    readonly #watch = new Watch(this, () => this.#draw());
    #frame!: HTMLElement;
    #across!: HTMLElement;
    #down!: HTMLElement;
    #board!: HTMLElement;
    #body!: HTMLElement;
    #head!: HTMLElement;
    #probe!: HTMLElement;
    #path!: SVGPathElement;
    #gestures!: Gestures;
    #sideways!: Scroll;
    #upright!: Scroll;
    /** Where the wheel began to turn. */
    #wheelFrom = { first: 0, group: 0 };
    #screen: Screen | undefined;
    /** How many rounds the drawing opened on, and for what: a result never changes it; another width, a setting or other rounds do. */
    #opened = { reason: '', tallest: ALWAYS, count: 0 };
    /** The rank of the first round on screen: a page may add or remove the rounds before it. */
    #rank = 0;
    #waiting = 0;
    /** How much the page around scaled the drawing when it was last looked at. */
    #scale = 1;
    #still = true;
    #anchor: Anchor = { id: undefined, index: 0, offset: 0 };
    #fit: Fit = { scale: 1, head: 0, pitch: 1, groups: 1, last: 0 };
    /** The page's elements this drawing wrote on. */
    #placed = new Set<HTMLElement>();

    protected abstract layout(screen: Screen): Layout;
    protected abstract lines(screen: Screen, pen: Pen): string;

    connectedCallback(): void {
        const known = this.shadowRoot !== null;
        if (!known) this.#build();
        this.#draw();
        addEventListener('click', this.#followLink);
        if (!known) this.#goTo(this.querySelector(':target')); // the browser followed it before the drawing moved everything; moved in its page, the tag keeps the visitor where they are
    }

    disconnectedCallback(): void {
        removeEventListener('click', this.#followLink);
        this.#watch.stop();
        this.#still = true;
        for (const element of this.#placed) release(element);
    }

    #build(): void {
        const root = this.attachShadow({ mode: 'open' });
        if (sheet) root.adoptedStyleSheets = [sheet];
        root.innerHTML = shadow;
        const find = <T extends Element>(selector: string): T => root.querySelector<T>(selector) as T;
        this.#frame = find('.frame');
        this.#across = find('.across');
        this.#down = find('.down');
        this.#board = find('.board');
        this.#body = find('.body');
        this.#head = find('.head');
        this.#probe = find('.probe');
        this.#path = find('path');
        this.#internals.role = 'region';

        // A redraw may stop a scroll halfway: at rest, it always ends on a whole round and a whole group.
        const held = (): boolean => this.#gestures.active;
        this.#sideways = new Scroll(this.#across, 'left', {
            held,
            moves: () => this.#scrolled(),
            rests: (way) => {
                if (!this.#arrive()) this.#slide(way);
            },
        });
        this.#upright = new Scroll(this.#down, 'top', {
            held,
            moves: () => this.#rememberAnchor(),
            rests: (way) => this.#settle(way),
        });
        this.addEventListener('beforematch', ({ target }) => this.#goTo(target));
        // Not on focus: it also comes back with the window, and the page would move under the reader.
        this.addEventListener('keyup', ({ key, ctrlKey, metaKey, target }) => {
            if (key === 'Tab' && !ctrlKey && !metaKey) this.#goTo(target); // Safari reaches links with Option and Tab
        });
        this.#gestures = new Gestures(
            { frame: this.#frame, across: this.#across, down: this.#down },
            {
                drawn: () => this.#screen !== undefined,
                hasMoreRounds: (way) => this.#hasMoreRounds(way),
                wheelStarts: () => {
                    this.#wheelFrom = { first: this.#screen?.first ?? 0, group: this.#group };
                },
                released: (turned) => {
                    if (this.#sideways.resting) this.#arrive();
                    if (turned) this.#finishTurn(turned);
                    for (const scroll of [this.#sideways, this.#upright]) scroll.tighten();
                },
            },
        );
    }

    #draw(column?: number, id = this.#anchor.id): void {
        clearTimeout(this.#waiting);
        if (!this.isConnected) return; // a size or a gesture may report after the tag has left the page
        if (this.#isOpening()) {
            this.#waiting = setTimeout(() => this.#draw(column, id), RETRY);
            return;
        }
        const faults = new Set<string>();
        const reading = read(this, this.sections, faults);
        for (const fault of faults.difference(this.#warned)) {
            console.warn(`<${this.localName}> ${fault}`, this);
            this.#warned.add(fault);
        }
        const written = new Set([...reading.matches.map(({ element }) => element), ...reading.rounds.flatMap(({ title }) => title ?? [])]);
        for (const left of this.#placed.difference(written)) release(left);
        this.#placed = written;
        if (!reading.matches.length) this.#clear();
        else if (this.#room() > 0) {
            const first = column ?? reading.rounds.reduce((least, round) => (round.rank >= this.#rank ? Math.min(least, round.column) : least), reading.columns);
            const room = this.#room();
            this.#show(crop(reading, first, this.#count(reading)), id);
            // The drawing may have brought the page's own scrollbar, which takes its share of the width.
            if (this.#room() !== room) this.#show(crop(reading, first, this.#count(reading)), id);
        }
        this.#follow(reading);
    }

    #isOpening(): boolean {
        const before = this.#scale;
        const { x, y } = this.#around();
        this.#scale = Math.min(x, y);
        return this.#room() > 0 && this.#scale < MEASURABLE && (!this.#scale || this.#scale !== before);
    }

    /** Nothing to draw: the page's HTML shows as it is. */
    #clear(): void {
        this.#internals.states.delete('drawn');
        this.#screen = undefined;
        for (const title of this.#placed) release(title);
        for (const own of [this.#frame, this.#down, this.#board]) own.removeAttribute('style');
    }

    /** The width of the tag, its padding left out. */
    #room(): number {
        const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(this);
        return this.clientWidth - Number.parseFloat(paddingInlineStart) - Number.parseFloat(paddingInlineEnd);
    }

    #count(reading: Reading): number {
        const { paddingInlineStart: width, marginInlineEnd: gap } = getComputedStyle(this.#probe);
        const reason = [this.#room(), reading.columns, reading.matches.length, width, gap].join();
        if (reason !== this.#opened.reason) {
            this.#opened = { reason, tallest: Math.max(ALWAYS, innerHeight * TALLEST), count: 0 };
            this.#opened.count = this.#opening(reading);
        }
        return this.#opened.count;
    }

    /** Two rounds, or more when the screen has room for them with names still easy to read. */
    #opening(reading: Reading): number {
        let count = Math.min(2, reading.columns);
        while (count < reading.columns && this.#layOut(crop(reading, 0, count + 1)).scale >= READABLE) count++;
        return count;
    }

    #show(screen: Screen, id: string | undefined): void {
        const rank = screen.rounds.find(({ column }) => column === screen.first)?.rank ?? 0;
        const sameRound = rank === this.#rank;
        const moved = sameRound && !this.#still && this.#screen ? this.#sideways.position - this.#stop(this.#screen.first) : 0;
        const offset = sameRound && id === this.#anchor.id ? this.#anchor.offset : 0;
        const focused = this.querySelector<HTMLElement>('[data-match]:focus-within');
        for (const scroll of [this.#sideways, this.#upright]) scroll.loosen();
        const choice = this.#layOut(screen);
        this.#screen = screen;
        this.#rank = rank;
        this.#board.style.setProperty('--_room', `${this.#room() / choice.scale - 2 * EDGE}px`);
        this.#board.style.zoom = `${choice.scale}`;
        this.#fit = { ...choice, ...this.#groups() };
        this.#frameRounds(screen, this.#fit);
        this.#sideways.jump(this.#stop(screen.first) + moved);
        this.#still = this.#column() === screen.first;
        this.#down.scrollLeft = 0; // a browser that reaches for a match may have moved it
        this.#upright.jump(this.#groupOf(this.#find(id)) + offset);
        if (focused?.hidden) this.#down.focus({ preventScroll: true }); // gone with its match, the keyboard would scroll no more
        this.#rememberAnchor();
        this.#drawLines();
        this.#gestures.updateOverscroll();
    }

    /** Lays the screen out at full size, and finds the scale that makes it fit. */
    #layOut(screen: Screen): Choice {
        const { board, head: band, body, places, rounds, groups } = this.layout(screen);
        this.#internals.states.add('drawn');
        this.#board.style.cssText = `--_count: ${screen.count}`;
        write(this.#board, board);
        write(this.#head, band);
        write(this.#body, body);
        for (const { element } of screen.matches) {
            const place = places.get(element);
            if (place) reveal(element, place);
            else hide(element);
        }
        for (const { title } of screen.rounds) if (title) setPlace(title, places.get(title) ?? { display: 'none' });
        replace(this.#board, '.round, .group', [...rounds.map((place) => mark('round', place)), ...groups.map((place) => mark('group', place))]);

        const last = this.#boxes('.round')[screen.count - 1] as DOMRect;
        const { head, pitch } = this.#groups();
        const { tallest } = this.#opened;
        const scale = Math.min(1, this.#room() / (last.right + 2 * EDGE), tallest / (head + pitch));
        const fitting = Math.floor((tallest / scale - head) / pitch);
        const shown = Math.max(1, Math.min(groups.length, fitting));
        return { scale, groups: shown, last: groups.length - shown };
    }

    /** Sizes the frame, and gives the sideways scroll the only three positions a gesture may reach: the round before, this one, the next. */
    #frameRounds({ first, count, columns, end }: Screen, { scale, head, pitch, groups }: Fit): void {
        const rounds = this.#boxes('.round');
        const left = (column: number): number => (rounds[column]?.left ?? 0) * scale;
        const right = (column: number): number => (rounds[column]?.right ?? 0) * scale;
        const before = Math.max(0, first - 1);

        const width = right(first + count - 1) - left(first) + 2 * EDGE * scale;
        const height = Math.ceil((head + groups * pitch) * scale) + 1;
        this.#board.style.setProperty('--_bottom', `${this.#ruler()(this.#body).bottom}px`);
        this.#frame.style.cssText = `--_scale: ${scale}; inline-size: ${width}px; block-size: ${height}px`;
        this.#down.style.scrollPaddingBlockStart = `${head * scale}px`;
        this.#down.style.inlineSize = `${right(end - 1) - left(before)}px`;
        this.#board.style.marginInlineStart = `${-left(before) / scale}px`;

        this.#across.classList.toggle('last', end === columns);
        const stops: HTMLElement[] = [];
        for (let column = before; column <= Math.min(first + 1, columns - count); column++) {
            const stop = mark('stop', { left: `${left(column) - left(before)}px` });
            stop.dataset.column = `${column}`;
            stops.push(stop);
        }
        replace(this.#across, '.stop', stops);
    }

    /** Where the sideways scroll rests with this column first. */
    #stop(column: number): number {
        return this.#across.querySelector<HTMLElement>(`.stop[data-column="${column}"]`)?.offsetLeft ?? 0;
    }

    /** Where the scroll rests on the group of this match. */
    #groupOf(element: HTMLElement | undefined): number {
        const { head, pitch } = this.#fit;
        const top = element ? this.#ruler()(element).top : 0;
        return Math.floor((Math.max(0, top - head) + CLOSE) / pitch) * this.#step;
    }

    /** From one group to the next, as the scroll counts it. */
    get #step(): number {
        return this.#fit.pitch * this.#fit.scale;
    }

    get #group(): number {
        return Math.round(this.#upright.position / this.#step);
    }

    /** Ends a scroll on the next whole group that way, the last one at most: below, the visitor reads what the drawing left out. */
    #settle(way: number, least = way > 0 ? 0 : this.#fit.last): void {
        const { position } = this.#upright;
        if (this.#isOutdated() || position > this.#fit.last * this.#step) return;
        const group = way > 0 ? Math.max(least, Math.ceil((position - CLOSE) / this.#step)) : Math.min(least, Math.floor((position + CLOSE) / this.#step));
        this.#upright.glide(Math.max(0, Math.min(group, this.#fit.last)) * this.#step);
    }

    /** Ends a slide on the round that way, when there is one. */
    #slide(way: number): void {
        const first = this.#screen?.first ?? 0;
        const column = way * (this.#sideways.position - this.#stop(first)) >= 0 ? first + way : first;
        this.#sideways.glide(this.#stop(this.#hasMoreRounds(way > 0 ? 'right' : 'left') ? column : first));
    }

    /** Chromium brings a small turn of the wheel back to where it began: a turn always leads one step further. */
    #finishTurn(way: Way): void {
        const { first, group } = this.#wheelFrom;
        const sameRound = this.#screen?.first === first;
        const sign = way === 'left' || way === 'up' ? -1 : 1;
        if (way === 'up' || way === 'down') this.#settle(sign, (sameRound ? group : this.#group) + sign);
        else if (sameRound) this.#slide(sign);
    }

    /** The match the visitor was on; the one its winner plays when its round has passed; the one now in its place when it has left the page. */
    #find(id: string | undefined): HTMLElement | undefined {
        const { matches = [], first = 0 } = this.#screen ?? {};
        let match = matches.find(({ element }) => element.dataset.match === id);
        while (match && match.column < first) match = match.next;
        if (match && !match.element.hidden) return match.element;
        const others = this.#onScreen();
        return others[Math.min(this.#anchor.index, others.length - 1)];
    }

    #rememberAnchor(): void {
        const matches = this.#onScreen();
        if (!matches[0]?.isConnected || !this.clientWidth) return; // replaced or closed, they no longer say where the visitor is
        if (this.#isOutdated()) return;
        const { bottom } = this.#head.getBoundingClientRect();
        const index = Math.max(
            0,
            matches.findIndex((element) => element.getBoundingClientRect().top > bottom - CLOSE),
        );
        const element = matches[index];
        this.#anchor = { id: element?.dataset.match, index, offset: this.#upright.position - this.#groupOf(element) };
    }

    /** The page changed a size and the browser moved the scroll: a redraw is coming. */
    #isOutdated(): boolean {
        const { head, pitch } = this.#groups();
        return Math.abs(head - this.#fit.head) + Math.abs(pitch - this.#fit.pitch) > 1;
    }

    /** The matches of the rounds on screen, from top to bottom. */
    #onScreen(): HTMLElement[] {
        const { matches = [], first = 0, count = 0 } = this.#screen ?? {};
        return matches
            .filter(({ column, element }) => column >= first && column < first + count && !element.hidden)
            .map(({ element }) => ({ element, top: element.getBoundingClientRect().top }))
            .sort((a, b) => a.top - b.top)
            .map(({ element }) => element);
    }

    #drawLines(): void {
        if (!this.#screen) return;
        const { paddingInlineEnd, inlineSize } = getComputedStyle(this.#probe);
        const pen = { box: this.#ruler(), gap: Number.parseFloat(paddingInlineEnd), radius: Number.parseFloat(inlineSize), still: this.#still };
        this.#path.setAttribute('d', this.lines(this.#screen, pen));
    }

    /** The column the sideways scroll is on, unless it is between two. */
    #column(): number | undefined {
        const stops = [...this.#across.querySelectorAll<HTMLElement>('.stop')];
        const stop = stops.find(({ offsetLeft }) => Math.abs(offsetLeft - this.#sideways.position) < SLACK + CLOSE);
        return stop && Number(stop.dataset.column);
    }

    #scrolled(): void {
        const still = this.#column() === this.#screen?.first;
        if (still === this.#still) return;
        this.#still = still;
        this.#drawLines();
    }

    /** At rest on another round, that round becomes the first. Not before: what is left of the movement would carry the new drawing further. */
    #arrive(): boolean {
        const column = this.#column();
        if (column === undefined) return false;
        if (column !== this.#screen?.first) this.#draw(column);
        return true;
    }

    #hasMoreRounds(way: Way): boolean {
        if (!this.#screen) return false;
        const { first, count, columns } = this.#screen;
        return (way === 'left' && first > 0) || (way === 'right' && first + count < columns);
    }

    /** Not `hashchange`: silent when the same link is followed again, it also comes with the Back button, which puts the page back by itself. */
    readonly #followLink = ({ target }: MouseEvent): void => {
        const link = (target as Element).closest<HTMLAnchorElement>('a[href*="#"]');
        if (!link) return;
        setTimeout(() => {
            if (link.href === location.href) this.#goTo(this.querySelector(':target'));
        });
    };

    /** The browser's search, a link or the keyboard reached a match. Left alone, the browser may rest on the group beside it. */
    #goTo(target: EventTarget | null): void {
        const { matches = [], first = 0, count = 0 } = this.#screen ?? {};
        const match = matches.find(({ element }) => element.contains(target as Node | null));
        if (!match) return;
        const { element, column } = match;
        const isOnScreen = column >= first && column < first + count;
        const go = (): void => {
            if (!this.#isInSight(element)) this.#draw(isOnScreen ? undefined : column, element.dataset.match);
        };
        go();
        // The browser scrolls after this event: the drawing has the last word, then the page follows it.
        requestAnimationFrame(() =>
            requestAnimationFrame(() => {
                go();
                element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            }),
        );
    }

    #isInSight(element: HTMLElement): boolean {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        const frame = this.#frame.getBoundingClientRect();
        const titles = this.#head.getBoundingClientRect().bottom;
        return !element.hidden && left >= frame.left && right <= frame.right && top >= titles && bottom <= frame.bottom;
    }

    #follow({ matches, rounds }: Reading): void {
        const { first = 0, end = 0 } = this.#screen ?? {};
        const titles = rounds.filter(({ column }) => column >= first && column < end).flatMap(({ title }) => title ?? []);
        const shown = matches.map(({ element }) => element).filter(({ hidden }) => !hidden);
        this.#watch.follow(new Set([this, this.#probe, ...titles, ...shown]));
    }

    /** Where the groups start, below the titles, and how far each is from the next. */
    #groups(): Pick<Fit, 'head' | 'pitch'> {
        const groups = this.#boxes('.group');
        const [first, last] = [groups[0], groups.at(-1)] as [DOMRect, DOMRect];
        return { head: first.top, pitch: (last.bottom - first.top) / groups.length };
    }

    #boxes(selector: string): DOMRect[] {
        return [...this.#board.querySelectorAll(selector)].map(this.#ruler());
    }

    /** How much the page around scales the drawing, on each axis: a dialog that grows, a menu that unfolds. */
    #around(): { readonly x: number; readonly y: number } {
        const { width, height } = this.#frame.getBoundingClientRect();
        const own = getComputedStyle(this.#frame);
        return { x: width / Number.parseFloat(own.width), y: height / Number.parseFloat(own.height) };
    }

    /** Measures from the corner of the board, at full size, whatever scales the drawing or the page around it. */
    #ruler(): (element: Element) => DOMRect {
        const zoom = Number(this.#board.style.zoom || 1);
        const { x, y } = this.#around();
        const origin = this.#board.getBoundingClientRect();
        return (element) => {
            const box = element.getBoundingClientRect();
            return new DOMRect((box.x - origin.x) / x / zoom, (box.y - origin.y) / y / zoom, box.width / x / zoom, box.height / y / zoom);
        };
    }
}

function crop(reading: Reading, first: number, count: number): Screen {
    const start = Math.max(0, Math.min(first, reading.columns - count));
    return { ...reading, first: start, count, end: Math.min(reading.columns, start + count + 1) };
}

function mark(name: string, place: Place): HTMLElement {
    const element = document.createElement('div');
    element.className = name;
    write(element, place);
    return element;
}

function replace(parent: HTMLElement, selector: string, marks: readonly HTMLElement[]): void {
    for (const old of parent.querySelectorAll(selector)) old.remove();
    parent.append(...marks);
}

export function define(name: string, element: CustomElementConstructor): void {
    if (globalThis.customElements && !customElements.get(name)) customElements.define(name, element);
}
