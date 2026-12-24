import { type Arrow, Controls, type Go } from './controls.ts';
import { Gestures, type Way } from './gestures.ts';
import { type Kind, Motion, type Point, type Spot, type Spots } from './motion.ts';
import { away, marks, Parts } from './parts.ts';
import { Pinch } from './pinch.ts';
import { hide, OFF, type Place, release, reveal, setPlace, write } from './place.ts';
import { type Match, type Reading, read } from './read.ts';
import { CLOSE, Rounds } from './rounds.ts';
import { calm, Scroll } from './scroll.ts';
import { css } from './sheet.ts';
import { type Line, stroke, type Theme } from './theme.ts';
import { Watch } from './watch.ts';
import { crop, type Fit, NOTHING, READABLE, type Screen, Zoom } from './zoom.ts';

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
    readonly groups: readonly Place[];
    /** The group a match on screen stands in, from 0. */
    readonly groupOf: (element: HTMLElement) => number;
    /** The left end of a match, halfway up; that of a round already passed stands at the end of its line. */
    readonly spot: (match: Match, pen: Pen) => Point | undefined;
}

/** Sizes in pixels, as the browser laid them out. */
export interface Pen {
    readonly width: number;
    readonly gap: number;
    /** The height of the titles. */
    readonly head: number;
    /** The height of a group. */
    readonly pitch: number;
    /** What an arrow of the theme takes between a box and its line. */
    readonly reach: number;
    /** Nothing moves: a line that leaves the screen stops at the edge of the frame. */
    readonly still: boolean;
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

const shared = globalThis.CSSStyleSheet && styled(css);

const Base: typeof HTMLElement = globalThis.HTMLElement ?? class {};

export abstract class KladosElement extends Base {
    /** The name of the view, for its stylesheet: `:state(single-bracket)`, whatever tag wears it. */
    protected abstract readonly view: string;
    protected readonly theme: Theme = {};
    /** The words of `data-section` that mean something to this drawing. */
    protected readonly sections: readonly string[] = [];
    readonly #internals = this.attachInternals();
    readonly #warned = new Set<string>();
    readonly #watch = new Watch(this, () => this.#draw());
    #parts!: Parts;
    #zoom!: Zoom;
    #gestures!: Gestures;
    #controls!: Controls;
    #motion!: Motion;
    /** The zoom before two fingers took hold. */
    #held: { readonly chosen: number; readonly first: number; readonly id: string | undefined } | undefined;
    /** The match an arrow leads to, until its round is on screen. */
    #aim: string | undefined;
    /** Matches on their way out, shown until the movement ends. */
    #leaving: HTMLElement[] = [];
    #rounds!: Rounds;
    #upright!: Scroll;
    /** Where the wheel began to turn. */
    #wheelFrom = { first: 0, group: 0 };
    #screen: Screen = NOTHING;
    /** The rank of the first round on screen: a page may add or remove the rounds before it. */
    #rank = 0;
    #anchor: Anchor = { id: undefined, index: 0, offset: 0 };
    #fit: Fit = { scale: 1, holds: true, head: 0, pitch: 1, groups: 1, last: 0, all: 1 };
    /** The page's elements this drawing wrote on. */
    #placed = new Set<HTMLElement>();
    #laid: Pick<Layout, 'groupOf' | 'spot'> = { groupOf: () => 0, spot: () => undefined };

    protected abstract layout(screen: Screen): Layout;
    /** The points each line goes through, given where the matches show. */
    protected abstract lines(screen: Screen, at: (match: Match) => Spot | undefined, pen: Pen): readonly Line[];

    connectedCallback(): void {
        const known = this.shadowRoot !== null;
        if (!known) this.#build();
        this.#draw();
        addEventListener('click', this.#followLink);
        if (!known) this.#goTo(this.querySelector(':target')); // the browser followed it before the drawing moved everything; moved in its page, the tag keeps the visitor where they are
    }

    disconnectedCallback(): void {
        removeEventListener('click', this.#followLink);
        this.#screen = NOTHING; // asked to move from now on, it does nothing
        this.#rounds.clear();
        this.#motion.stop();
        this.#watch.stop();
        for (const element of this.#placed) release(element);
    }

    #build(): void {
        const root = this.attachShadow({ mode: 'open' });
        root.adoptedStyleSheets = [shared, styled(this.theme.css ?? '')];
        this.#parts = new Parts(this, root);
        this.#zoom = new Zoom(this.#parts, (screen) => this.#layOut(screen));
        this.#controls = new Controls(this.#parts, this.theme, {
            go: (way) => this.go(way),
            can: (way) => this.#can(way),
            follow: ({ way, match, number }) => this[way](match, number),
            arrows: () => this.#arrows(),
        });
        this.#motion = new Motion({
            moves: () => this.#drawLines(),
            ends: () => this.#land(),
        });
        new Pinch(this.#parts.frame, {
            take: (way, x, y) => this.#take(way, x, y),
            seek: (progress) => this.#motion.seek(progress),
            settle: (progress) => this.#release(progress),
        });
        this.#parts.frame.addEventListener('click', (event) => {
            const { detail, target, clientX, clientY } = event;
            // Too small to be read, a link is no more than a spot; the keyboard, which clicks without a pointer, still follows it.
            const pressed = this.#fit.scale < READABLE ? 'button' : 'a, button';
            if (this.theme.farPress !== 'aim' || !detail || !this.#zoom.isFurthest(this.#screen.count) || (target as Element).closest(pressed)) return;
            event.preventDefault();
            this.#zoomTo(this.#zoom.opening, 'camera', this.#nearest(clientX, clientY));
        });
        this.#internals.role = 'region';

        // A redraw may stop a scroll halfway: at rest, it always ends on a whole round and a whole group.
        const held = (): boolean => this.#gestures.active;
        this.#rounds = new Rounds(this.#parts, {
            screen: () => this.#screen,
            held,
            moving: () => this.#motion.running,
            arrives: (column) => this.#arriveOn(column),
            rests: () => this.#reach(),
            turns: () => this.#drawLines(),
        });
        this.#upright = new Scroll(this.#parts.down, 'top', {
            held,
            moves: () => {
                this.#rememberAnchor();
                this.#controls.update();
            },
            rests: (way) => this.#settle(way),
        });
        this.addEventListener('beforematch', ({ target }) => this.#goTo(target));
        // Not on focus: it also comes back with the window, and the page would move under the reader.
        this.addEventListener('keyup', ({ key, ctrlKey, metaKey, target }) => {
            if (key === 'Tab' && !ctrlKey && !metaKey) this.#goTo(target); // Safari reaches links with Option and Tab
        });
        this.#gestures = new Gestures(this.#parts, {
            drawn: () => this.#screen !== NOTHING,
            hasMoreRounds: (way) => this.#rounds.hasMore(way),
            wheelStarts: () => {
                this.#wheelFrom = { first: this.#screen.first, group: this.#group(this.#upright.aim) };
            },
            released: (turned) => {
                this.#rounds.release();
                if (turned) this.#finishTurn(turned);
                this.#rounds.tighten();
                this.#upright.tighten();
            },
        });
    }

    #draw(column?: number, wanted?: string): void {
        this.#motion.stop();
        if (!this.isConnected) return; // a size or a gesture may report after the tag has left the page
        if (!this.#upright.resting) this.#rememberAnchor(); // the browser moves a scroll before it tells of it
        const id = wanted ?? this.#anchor.id;
        const stale = this.#watch.changed(); // asked at each redraw: ours may come before the report of a late stylesheet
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
        else if (this.#parts.room > 0) {
            const first = column ?? Math.min(reading.columns, ...reading.rounds.filter(({ rank }) => rank >= this.#rank).map(({ column: own }) => own));
            for (const state of ['drawn', this.view]) this.#internals.states.add(state); // before that, the tag is no box that a height could fill
            const { room } = this.#parts;
            this.#show(crop(reading, first, this.#zoom.count(reading, stale)), id);
            // The drawing may have brought the page's own scrollbar, which takes its share of the width.
            if (this.#parts.room !== room) this.#show(crop(reading, first, this.#zoom.count(reading, false)), id);
        }
        this.#follow(reading);
    }

    /** Nothing to draw: the page's HTML shows as it is. */
    #clear(): void {
        this.#internals.states.clear();
        this.#screen = NOTHING;
        this.#rounds.clear();
        for (const title of this.#placed) release(title);
        for (const own of [this.#parts.frame, this.#parts.down, this.#parts.board]) own.removeAttribute('style');
    }

    #show(screen: Screen, id: string | undefined): void {
        const rank = screen.rounds.find(({ column }) => column === screen.first)?.rank ?? 0;
        const sameRound = rank === this.#rank;
        const course = this.#rounds.leave(screen, sameRound);
        // On its way up or down, the scroll goes on from there, in another round too.
        const offset = id === this.#anchor.id && (sameRound || !this.#upright.resting) ? this.#anchor.offset : 0;
        const focused = this.querySelector<HTMLElement>('[data-match]:focus-within');
        this.#upright.loosen();
        const fit = this.#zoom.show(screen);
        this.#screen = screen;
        this.#rank = rank;
        this.#fit = fit;
        this.#rounds.show(fit.scale, course);
        this.#parts.down.scrollLeft = 0; // a browser that reaches for a match may have moved it
        this.#upright.jump(this.#stepOf(this.#find(id)) + offset);
        if (focused?.hidden) this.#parts.down.focus({ preventScroll: true }); // gone with its match, the keyboard would scroll no more
        this.#rememberAnchor();
        this.#drawLines();
        this.#gestures.updateOverscroll();
        this.#controls.update();
        this.#controls.point(id);
    }

    /** Lays the screen out at full size, and says how many groups it has. */
    #layOut(screen: Screen): number {
        const layout = this.layout(screen);
        const { board, head: band, body, places, groups } = layout;
        const { room } = this.#parts; // measured before anything is written
        this.#laid = layout;
        this.#internals.states[screen.count === 1 ? 'add' : 'delete']('alone');
        this.#parts.body.removeAttribute('style');
        this.#parts.board.style.cssText = `--_count: ${screen.count}; --_inline: ${room}px`;
        write(this.#parts.board, board);
        write(this.#parts.head, band);
        write(this.#parts.body, body);
        for (const { element } of screen.matches) {
            const place = places.get(element);
            if (place) reveal(element, place);
            else hide(element);
        }
        for (const { title } of screen.rounds) if (title) setPlace(title, places.get(title) ?? { display: 'none' });
        marks(this.#parts.board, 'group', groups);
        return groups.length;
    }

    /** Where the scroll rests on the group of this match. */
    #stepOf(element: HTMLElement | undefined): number {
        return element ? this.#laid.groupOf(element) * this.#step : 0;
    }

    /** From one group to the next, as the scroll counts it. */
    get #step(): number {
        return this.#fit.pitch * this.#fit.scale;
    }

    #group(position = this.#upright.position): number {
        return Math.round(position / this.#step);
    }

    /** Ends a scroll on the next whole group that way, the last one at most: below, the visitor reads what the drawing left out. */
    #settle(way: number, least = way > 0 ? 0 : this.#fit.last): void {
        const { position } = this.#upright;
        if (this.#isOutdated() || position > this.#fit.last * this.#step) return;
        const group = way > 0 ? Math.max(least, Math.ceil((position - CLOSE) / this.#step)) : Math.min(least, Math.floor((position + CLOSE) / this.#step));
        this.#upright.glide(Math.max(0, Math.min(group, this.#fit.last)) * this.#step);
    }

    /** Chromium brings a small turn of the wheel back to where it began: a turn always leads one step further. */
    #finishTurn(way: Way): void {
        const { first, group } = this.#wheelFrom;
        const sameRound = this.#screen.first === first;
        const sign = way === 'left' || way === 'up' ? -1 : 1;
        if (way === 'up' || way === 'down') this.#settle(sign, (sameRound ? group : this.#group()) + sign);
        else if (sameRound) this.#rounds.slide(sign);
    }

    /** The match the visitor was on; the one its winner plays when its round has passed; the one now in its place when it has left the page. */
    #find(id: string | undefined): HTMLElement | undefined {
        const { first } = this.#screen;
        let match = this.#named(id);
        while (match && match.column < first) match = match.next;
        if (match && !match.element.hidden) return match.element;
        const others = this.#onScreen();
        return others[Math.min(this.#anchor.index, others.length - 1)];
    }

    #rememberAnchor(): void {
        if (this.#motion.running) return;
        const matches = this.#onScreen();
        if (!matches[0]?.isConnected || !this.clientWidth) return; // replaced or closed, they no longer say where the visitor is
        if (this.#isOutdated()) return;
        const { bottom } = this.#parts.head.getBoundingClientRect();
        const index = Math.max(
            0,
            matches.findIndex((element) => element.getBoundingClientRect().top > bottom - CLOSE),
        );
        const element = matches[index];
        this.#anchor = { id: element?.dataset.match, index, offset: this.#upright.position - this.#stepOf(element) };
    }

    /** The page changed a size and the browser moved the scroll: a redraw is coming. */
    #isOutdated(): boolean {
        const { head, pitch } = this.#parts.groups;
        return Math.abs(head - this.#fit.head) + Math.abs(pitch - this.#fit.pitch) > 1;
    }

    /** The matches of the rounds on screen, from top to bottom. */
    #onScreen(): HTMLElement[] {
        const { matches, first, count } = this.#screen;
        return matches
            .filter(({ column, element }) => column >= first && column < first + count && !element.hidden)
            .map(({ element }) => ({ element, top: element.getBoundingClientRect().top }))
            .sort((a, b) => a.top - b.top)
            .map(({ element }) => element);
    }

    #drawLines(): void {
        if (this.#screen === NOTHING) return;
        const pen = this.#pen();
        const { corner, radius } = this.#parts;
        const { x, y, scale } = this.#parts.origin;
        const locate = (match: Match): Spot | undefined => {
            const rest = this.#laid.spot(match, pen);
            if (!this.#motion.running || match.element.hidden) return rest && { ...rest, scale: 1 };
            const spot = this.#parts.where(match.element, corner);
            return { x: (spot.x - x) / scale, y: (spot.y - y) / scale, scale: spot.scale / scale };
        };
        const spots = new Map(this.#screen.matches.map((match) => [match, locate(match)])); // a match with two feeders is asked for three times
        const lines = this.lines(this.#screen, (match) => spots.get(match), pen);
        this.#parts.path.setAttribute('d', lines.map((line) => (this.theme.stroke ?? stroke)(line, radius)).join(''));
    }

    #pen(): Pen {
        const { width, gap } = this.#parts.columns;
        return { ...this.#parts.groups, width, gap, reach: this.theme.arrows?.reach ?? 0, still: this.#rounds.still && !this.#motion.running };
    }

    /** What shows now, and where a match out of sight would. */
    #see(): Spots {
        const { corner } = this.#parts;
        const { x, y, scale } = this.#parts.origin;
        const pen = this.#pen();
        const spots = new Map<HTMLElement, Spot>();
        for (const { title } of this.#screen.rounds) if (title && title.style.display !== 'none') spots.set(title, this.#parts.where(title, corner));
        for (const match of this.#screen.matches) {
            const { element } = match;
            const tail = element.hidden && this.#laid.spot(match, pen);
            if (tail) spots.set(element, { x: x + tail.x * scale, y: y + tail.y * scale, scale });
            else if (!element.hidden) spots.set(element, this.#parts.where(element, corner));
        }
        return spots;
    }

    /** Redraws, then leads what showed to what is now laid out, around the match that two fingers hold. Returns how much that one grows on the way. */
    #move(kind: Kind, redraw: () => void, held?: HTMLElement): number {
        const [from, shown] = [this.#see(), this.#shown()];
        redraw();
        if (calm?.matches || this.#screen === NOTHING) return 1;
        const to = this.#see();
        for (const { element } of this.#screen.matches) {
            if (!element.hidden || !shown.has(element) || !to.has(element)) continue;
            reveal(element, OFF);
            this.#leaving.push(element);
        }
        const laid = new Map(to);
        for (const element of this.#leaving) laid.set(element, this.#parts.where(element));
        const visible = [...to].filter(([element]) => !element.hidden);
        const [a, b] = [held && from.get(held), held && to.get(held)];
        const by = a && b ? { x: a.x - b.x, y: a.y - b.y } : { x: 0, y: 0 };
        const spots = new Map(visible.map(([element, { x, y, scale }]) => [element, { x: x + by.x, y: element.dataset.match ? y + by.y : y, scale }]));
        this.#parts.frame.classList.add('moving');
        this.#motion.play(kind, from, spots, laid);
        this.#follow(this.#screen);
        return a && b ? b.scale / a.scale : 1;
    }

    /** The movement is over. */
    #land(): void {
        this.#parts.frame.classList.remove('moving');
        for (const element of this.#leaving) hide(element);
        this.#leaving = [];
        this.#rememberAnchor(); // the visitor may have scrolled meanwhile
        this.#drawLines();
        this.#follow(this.#screen);
        this.#rounds.recentre();
    }

    /** The match to keep stays there: the first on screen, unless told otherwise. */
    #zoomTo(count: number, kind: Kind = 'camera', keep = this.#find(this.#anchor.id)): number {
        const { matches, first } = this.#screen;
        const { column = first } = matches.find(({ element }) => element === keep) ?? {};
        const redraw = (): void => {
            this.#zoom.chosen = count;
            this.#draw(Math.max(first, column - count + 1), keep?.dataset.match);
        };
        return this.#move(kind, redraw, kind === 'held' ? keep : undefined);
    }

    #take(way: number, x: number, y: number): number | undefined {
        const { first, count } = this.#screen;
        const next = this.#zoom.beside(way, count);
        if (!next) return;
        this.#held = { chosen: this.#zoom.chosen, first, id: this.#anchor.id };
        const ratio = this.#zoomTo(next, 'held', this.#nearest(x, y));
        this.#motion.seek(0);
        return ratio;
    }

    #release(progress: number): void {
        this.#move('camera', () => {
            if (progress <= 0.4 && this.#held) {
                this.#zoom.chosen = this.#held.chosen;
                this.#draw(this.#held.first, this.#held.id);
            } else this.#motion.stop();
            this.#held = undefined;
        });
    }

    #shown(): ReadonlySet<HTMLElement> {
        return new Set([...this.#placed].filter(({ hidden }) => !hidden));
    }

    #nearest(x: number, y: number): HTMLElement | undefined {
        return this.#onScreen().sort((a, b) => away(a, { x, y }) - away(b, { x, y }))[0];
    }

    /** One step that way: a round nearer or further, the round or the group beside. Leading nowhere, it does nothing. */
    go(way: Go): void {
        if (this.#screen === NOTHING) return;
        if (way === 'in' || way === 'out') {
            const count = this.#level(way);
            if (count) this.#zoomTo(count);
        } else if (way === 'left' || way === 'right') this.#rounds.turnTo(this.#rounds.heading + (way === 'right' ? 1 : -1));
        else if (way === 'up' || way === 'down') {
            // From where it is going: asked twice in a row, it moves by two.
            const group = this.#group(this.#upright.aim);
            const to = way === 'down' ? group + 1 : Math.min(group - 1, this.#fit.last);
            if (to >= 0 && to <= this.#fit.last) this.#upright.glide(to * this.#step);
        }
    }

    /** To the match this player comes from. Players are counted from 1, in the order of the page. */
    back(match: string, player = 1): void {
        this.#visit(this.#named(match)?.sides[player - 1]?.from);
    }

    /** To the next match of whoever took this place: 1 for the winner, 2 for the loser. */
    forward(match: string, place = 1): void {
        const from = this.#named(match);
        this.#visit(this.#screen.matches.find(({ sides }) => sides.some((side) => from && side.from === from && place === (side.lost ? 2 : 1))));
    }

    #named(id: string | undefined): Match | undefined {
        return this.#screen.matches.find(({ element }) => element.dataset.match === id);
    }

    /** Moves by the fewest rounds that show this match. */
    #visit(to: Match | undefined): void {
        const { first, count } = this.#screen;
        if (!to) return;
        const from = this.#rounds.heading;
        const column = Math.max(Math.min(from, to.column), to.column - count + 1);
        this.#aim = to.element.dataset.match;
        if (column !== from) this.#rounds.turnTo(column);
        else if (column === first) this.#reach();
    }

    /** Its round is on screen: up or down to the match an arrow leads to. */
    #reach(): void {
        if (this.#aim) this.#upright.glide(this.#stepOf(this.#find(this.#aim)));
        this.#aim = undefined;
    }

    #level(way: 'in' | 'out'): number | undefined {
        return this.#zoom.beside(way === 'in' ? -1 : 1, this.#screen.count);
    }

    #can(way: Go): boolean {
        if (way === 'in' || way === 'out') return this.#level(way) !== undefined;
        if (way === 'up' || way === 'down') return way === 'up' ? this.#group() > 0 : this.#group() < this.#fit.last;
        return this.#rounds.hasMore(way);
    }

    /** Beside each player who comes from a round off screen, an arrow to that match; beside each match whose next one is off screen, an arrow to it. */
    #arrows(): readonly Arrow[] {
        const { matches, first, count } = this.#screen;
        return matches.flatMap(({ element, column, sides, next }): Arrow[] => {
            const end = first + count;
            if (element.hidden || column >= end) return [];
            const area = element.style.gridArea;
            const { match = '' } = element.dataset;
            const back = sides.flatMap(({ element: side, from, lost }, index): Arrow[] =>
                from && !lost && from.column < first ? [{ way: 'back', match, number: index + 1, beside: side, area, shift: aside(side, element) }] : [],
            );
            return next && next.column >= end ? [...back, { way: 'forward', match, number: 1, beside: element, area, shift: 0 }] : back;
        });
    }

    #arriveOn(column: number): void {
        this.#move('return', () => {
            this.#draw(column, this.#aim);
            this.#aim = undefined;
        });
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
        const { matches, first, count } = this.#screen;
        const match = matches.find(({ element }) => element.contains(target as Node | null));
        if (!match) return;
        const { element, column } = match;
        const isOnScreen = column >= first && column < first + count;
        const go = (): void => {
            if (!this.#parts.shows(element)) this.#draw(isOnScreen ? undefined : column, element.dataset.match);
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

    #follow({ matches, rounds }: Reading): void {
        const { first, end } = this.#screen;
        const titles = rounds.filter(({ column }) => column >= first && column < end).flatMap(({ title }) => title ?? []);
        const shown = matches.map(({ element }) => element).filter(({ hidden }) => !hidden);
        this.#watch.follow(new Set([this, this.#parts.probe, ...titles, ...shown]));
    }
}

/** How far the middle of a side is from the middle of its match, whatever scales the page. */
export function aside(side: Element, match: HTMLElement): number {
    const { offsetTop, offsetHeight, offsetParent } = side as HTMLElement;
    let top = offsetTop;
    for (let box = offsetParent as HTMLElement | null; box && box !== match; box = box.offsetParent as HTMLElement | null) top += box.offsetTop + box.clientTop;
    return top + (offsetHeight - match.clientHeight) / 2;
}

function styled(own: string): CSSStyleSheet {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(own);
    return sheet;
}

export function define(name: string, element: CustomElementConstructor): void {
    if (globalThis.customElements && !customElements.get(name)) customElements.define(name, element);
}
