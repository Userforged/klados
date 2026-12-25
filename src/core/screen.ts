import { type Arrow, Controls, type Go } from './controls.ts';
import { Gestures, type Way } from './gestures.ts';
import { type Kind, Motion, type Point, type Spot, type Spots } from './motion.ts';
import { away, marks, Parts, tall } from './parts.ts';
import { Pinch } from './pinch.ts';
import { hide, OFF, type Place, release, reveal, setPlace, write } from './place.ts';
import { type Match, type Reading, read } from './read.ts';
import { CLOSE, Rounds } from './rounds.ts';
import { calm, Scroll } from './scroll.ts';
import { css } from './sheet.ts';
import { type Line, stroke, type Theme } from './theme.ts';
import { Watch } from './watch.ts';
import { crop, type Level, NOTHING, READABLE, type Rest, type Screen, Zoom } from './zoom.ts';

/**
 * Where everything goes. Two properties are there to be used: `--_width`, the width of a match,
 * and `--_gap`, the space between two rounds.
 */
export interface Layout {
    /** The box that holds the matches. */
    readonly board: Place;
    /** The sides of the bracket on screen, one below the other: a single one in most formats, two at most. */
    readonly sectors: readonly Sector[];
    /** All that the drawing occupies: whatever the page holds besides goes below. */
    readonly body: Place;
    /** The matches and the titles; the others are hidden. */
    readonly places: ReadonlyMap<HTMLElement, Place>;
    /** The side and the group a match on screen stands in, from 0. */
    readonly groupOf: (element: HTMLElement) => readonly [side: number, group: number];
    /** The left end of a match, halfway up; that of a round already passed stands at the end of its line. */
    readonly spot: (match: Match, pen: Pen) => Point | undefined;
}

/** One side of a bracket: the band behind its titles, which stays in sight, and its groups. */
export interface Sector {
    readonly section: string | undefined;
    readonly head: Place;
    readonly groups: readonly Place[];
}

/** Sizes in pixels, as the browser laid them out. */
export interface Pen {
    readonly width: number;
    readonly gap: number;
    /** Where the rows of each side begin. */
    readonly starts: readonly number[];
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
    /** The side of the bracket: it may have no match yet. */
    readonly section: string | undefined;
}

const shared = globalThis.CSSStyleSheet && styled(css);

const Base: typeof HTMLElement = globalThis.HTMLElement ?? class {};

export abstract class KladosElement extends Base {
    /** The name of the drawing, for its stylesheet: `:state(single-classic)`, whatever tag wears it. */
    protected abstract readonly drawing: string;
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
    #held: { readonly chosen: Level | undefined; readonly first: number; readonly id: string | undefined } | undefined;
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
    /** The side it belongs to, whose columns the scroll may reach: ranks are never compared from one side to the other. */
    #section: string | undefined;
    #anchor: Anchor = { id: undefined, index: 0, offset: 0, section: undefined };
    #fit: Rest = { scale: 1, head: 0, pitch: 1, stops: [0], together: false, sides: [{ start: 0, first: 0, last: 0 }] };
    /** The page's elements this drawing wrote on. */
    #placed = new Set<HTMLElement>();
    #laid: Pick<Layout, 'groupOf' | 'spot' | 'sectors'> = { sectors: [], groupOf: () => [0, 0], spot: () => undefined };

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
            if (this.#screen === NOTHING) return;
            const { detail, target, clientX, clientY } = event;
            // Too small to be read, a link is no more than a spot; the keyboard, which clicks without a pointer, still follows it.
            const pressed = this.#fit.scale < READABLE ? 'button' : 'a, button';
            if (this.theme.farPress !== 'aim' || !detail || !this.#zoom.isFurthest(this.#section) || (target as Element).closest(pressed)) return;
            event.preventDefault();
            const spot = this.#nearest(clientX, clientY);
            this.#zoomTo(this.#zoom.start(this.#named(spot?.dataset.match)?.round.section), 'camera', spot);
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
                this.#update();
            },
            rests: (way) => {
                this.#settle(way);
                this.#turnSide();
            },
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
                this.#turnSide(); // the scroll may have come to rest under the gesture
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
            if (!reading.sides.has(this.#section)) {
                this.#section = reading.matches[0]?.round.section; // the side the visitor was on has left the page, or was never there
                this.#rank = 0;
            }
            const first =
                column ?? Math.min(reading.columns, ...reading.rounds.filter(({ rank, section }) => section === this.#section && rank >= this.#rank).map(({ column: own }) => own));
            for (const state of ['drawn', this.drawing]) this.#internals.states.add(state); // before that, the tag is no box that a height could fill
            const { room } = this.#parts;
            const from = this.#section;
            const { section } = (wanted && reading.matches.find(({ element }) => element.dataset.match === wanted)?.round) || this.#anchor;
            if (reading.sides.has(section)) this.#section = section;
            const show = (again: boolean): void => {
                this.#zoom.refresh(reading, again);
                this.#show(crop(reading, this.#zoom.level, first, reading.sides.get(this.#section)), id, from);
            };
            show(stale);
            // The drawing may have brought the page's own scrollbar, which takes its share of the width.
            if (this.#parts.room !== room) show(false);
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

    #show(screen: Screen, id: string | undefined, from: string | undefined): void {
        const rank = this.#rankOf(screen);
        const sameRound = from === this.#section ? rank === this.#rank : screen.first === this.#screen.first;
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
        this.#controls.rename();
        this.#update();
        this.#controls.point(id);
    }

    /** Lays the screen out at full size. */
    #layOut(screen: Screen): Layout {
        const layout = this.layout(screen);
        const { sectors, body, places } = layout;
        const { room, board } = this.#parts; // measured before anything is written
        this.#laid = layout;
        this.#internals.states[screen.alone ? 'add' : 'delete']('alone');
        this.#parts.body.removeAttribute('style');
        board.style.cssText = `--_count: ${screen.count}; --_inline: ${room}px`;
        write(board, layout.board);
        write(this.#parts.body, body);
        for (const { element } of screen.matches) {
            const place = places.get(element);
            if (place) reveal(element, place);
            else hide(element);
        }
        for (const { title } of screen.rounds) if (title) setPlace(title, places.get(title) ?? { display: 'none' });
        const heads = marks(
            board,
            'head',
            sectors.map(({ head }) => head),
        );
        const groups = marks(
            board,
            'group',
            sectors.flatMap(({ groups: own }) => own),
        );
        let from = 0;
        this.#parts.heads = heads;
        this.#parts.sides = sectors.map(({ groups: own }) => {
            from += own.length;
            return groups.slice(from - own.length, from);
        });
        // The titles of one side cover those of the other, and keep their height whatever space is left above them.
        const tallest = Math.max(...heads.map(tall));
        if (heads.length > 1) for (const head of heads) head.style.minBlockSize = `${tallest}px`;
        return layout;
    }

    /** Where the scroll rests on the group of this match; on the first one of the visitor's side when it has none. */
    #stepOf(element: HTMLElement | undefined): number {
        const [side, group] = element ? this.#laid.groupOf(element) : [this.#laid.sectors.findIndex(({ section }) => section === this.#section), 0];
        const { first, last } = this.#fit.sides[side] ?? { first: 0, last: 0 };
        return this.#stop(Math.min(first + group, last));
    }

    #stop(index: number): number {
        return this.#fit.stops[index] ?? 0;
    }

    get #last(): number {
        return this.#fit.stops.length - 1;
    }

    /** The stop nearest to this position. */
    #group(position = this.#upright.position): number {
        const far = this.#fit.stops.map((stop) => Math.abs(stop - position));
        return far.indexOf(Math.min(...far));
    }

    /** Ends a scroll on the next whole group that way, the last one at most: below, the visitor reads what the drawing left out. */
    #settle(way: number, least = way > 0 ? 0 : this.#last): void {
        const { position } = this.#upright;
        if (this.#isOutdated() || position > this.#stop(this.#last)) return;
        const { stops } = this.#fit;
        const next = stops.findIndex((stop) => stop >= position - CLOSE);
        const group =
            way > 0
                ? Math.max(least, next)
                : Math.min(
                      least,
                      stops.findLastIndex((stop) => stop <= position + CLOSE),
                  );
        this.#upright.glide(this.#stop(Math.max(0, Math.min(group, this.#last))));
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
        const isHere = (section: string | undefined): boolean => this.#fit.together || section === this.#section;
        if (match && !match.element.hidden && isHere(match.round.section)) return match.element;
        const others = this.#onScreen(isHere);
        return others[Math.min(this.#anchor.index, others.length - 1)];
    }

    #rememberAnchor(): void {
        if (this.#motion.running) return;
        const here = this.#sector();
        const side = here ? here.section : this.#section; // with both on screen, the one the visitor came from
        const matches = this.#onScreen((section) => section === side);
        if (matches[0]?.isConnected === false || !this.clientWidth) return; // replaced or closed, they no longer say where the visitor is
        if (this.#isOutdated()) return;
        if (!matches[0]) {
            this.#anchor = { ...this.#anchor, offset: 0, section: side };
            return;
        }
        const { bottom } = this.#parts.head.getBoundingClientRect();
        const index = Math.max(
            0,
            matches.findIndex((element) => element.getBoundingClientRect().top > bottom - CLOSE),
        );
        const element = matches[index];
        const id = element?.dataset.match;
        this.#anchor = { id, index, offset: this.#upright.position - this.#stepOf(element), section: side };
    }

    /** The page changed a size and the browser moved the scroll: a redraw is coming. */
    #isOutdated(): boolean {
        return Math.abs(this.#parts.band - this.#fit.head) + Math.abs(this.#parts.pitch - this.#fit.pitch) > 1;
    }

    /** The matches of the rounds on screen, from top to bottom. */
    #onScreen(isHere: (section: string | undefined) => boolean = () => true): HTMLElement[] {
        const { matches, first, count } = this.#screen;
        return matches
            .filter(({ column, element, round }) => column >= first && column < first + count && !element.hidden && isHere(round.section))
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
        const { pitch, sides } = this.#fit;
        return { pitch, starts: sides.map(({ start }) => start), width, gap, reach: this.theme.arrows?.reach ?? 0, still: this.#rounds.still && !this.#motion.running };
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
        this.#turnSide();
    }

    /** The match to keep stays there: the first on screen, unless told otherwise. */
    #zoomTo(level: Level, kind: Kind = 'camera', keep = this.#find(this.#anchor.id)): number {
        const { matches, first } = this.#screen;
        const { column = first } = matches.find(({ element }) => element === keep) ?? {};
        const redraw = (): void => {
            this.#zoom.chosen = level;
            this.#draw(Math.max(first, column - level.count + 1), keep?.dataset.match);
        };
        return this.#move(kind, redraw, kind === 'held' ? keep : undefined);
    }

    #take(way: number, x: number, y: number): number | undefined {
        const next = this.#screen === NOTHING ? undefined : this.#zoom.beside(way, this.#section);
        if (!next) return;
        this.#held = { chosen: this.#zoom.chosen, first: this.#screen.first, id: this.#anchor.id };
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
            const level = this.#zoom.beside(way === 'in' ? -1 : 1, this.#section);
            if (level) this.#zoomTo(level);
        } else if (way === 'left' || way === 'right') this.#rounds.step(way === 'right' ? 1 : -1);
        else if (way === 'up' || way === 'down') {
            // From where it is going: asked twice in a row, it moves by two.
            const group = this.#group(this.#upright.aim);
            const to = way === 'down' ? group + 1 : group - 1;
            if (to >= 0 && to <= this.#last) this.#upright.glide(this.#stop(to));
        } else if (way === 'side') this.#cross();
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
        const last = Math.max(0, (this.#screen.sides.get(to.round.section) ?? 0) - count);
        const column = Math.min(last, Math.max(Math.min(from, to.column), to.column - count + 1));
        this.#aim = to.element.dataset.match;
        if (column !== from) this.#rounds.turnTo(column);
        else if (column === first) this.#reach();
    }

    /** Its round is on screen: up or down to the match an arrow leads to. */
    #reach(): void {
        const { first, count } = this.#screen;
        const to = this.#named(this.#aim); // it may be on the other side, or off screen after all, when the visitor turned back on the way
        if (to && to.column >= first && to.column < first + count) this.#upright.glide(this.#stepOf(to.element));
        this.#aim = undefined;
    }

    /** The side of the bracket on screen, unless both are. */
    #sector(group = this.#group()): Sector | undefined {
        const { together, sides } = this.#fit;
        return together ? undefined : this.#laid.sectors[sides.findIndex(({ first, last }) => group >= first && group <= last)];
    }

    /** The matches of the other side, unless both are on screen. */
    #across(here = this.#sector()): readonly Match[] {
        return here ? this.#screen.matches.filter(({ round }) => round.section !== here.section) : [];
    }

    /** At rest on the other side: the scroll now ends on the last column of that one. */
    #turnSide(): void {
        const here = this.#sector();
        if (!here || here.section === this.#section || !this.#upright.resting || this.#motion.running) return;
        const { sides, first, count, columns } = this.#screen;
        const own = sides.get(here.section) ?? columns;
        if (own === columns) {
            this.#section = here.section;
            this.#rank = this.#rankOf(this.#screen);
        } else if (first + count > own) this.#arriveOn(first);
        else this.#draw(first);
    }

    /** The rank of the first round on screen, on the side where the visitor is. */
    #rankOf({ rounds, first }: Screen): number {
        const here = rounds.filter(({ column }) => column === first);
        return (here.find(({ section }) => section === this.#section) ?? here[0])?.rank ?? 0;
    }

    /** Tells the theme which side is on screen, and which ways lead somewhere. */
    #update(): void {
        const group = this.#group();
        const here = this.#sector(group);
        this.#parts.frame.parentElement?.setAttribute('data-side', here?.section ?? '');
        this.#controls.update({
            in: this.#zoom.beside(-1, this.#section) !== undefined,
            out: this.#zoom.beside(1, this.#section) !== undefined,
            left: this.#rounds.hasMore('left'),
            right: this.#rounds.hasMore('right'),
            up: group > 0,
            down: group < this.#last,
            side: this.#across(here).length > 0,
        });
    }

    /** To the other side, in the same rounds when it has some there, else to its last match. */
    #cross(): void {
        const here = this.#sector(this.#group(this.#upright.aim));
        if (!here) return;
        const beside = this.#fit.sides[this.#laid.sectors.findIndex((sector) => sector !== here)];
        if (beside) this.#upright.glide(this.#stop(beside.first));
        else this.#visit([...this.#across(here)].sort((a, b) => b.column - a.column)[0]);
    }

    /** Beside each player who comes from a round off screen, an arrow to that match; beside each match whose next one is off screen, an arrow to it. */
    #arrows(): readonly Arrow[] {
        const { matches, first, count } = this.#screen;
        const end = first + count;
        const isOff = (own: Match, { column, round }: Match): boolean => column < first || column >= end || (!this.#fit.together && round.section !== own.round.section);
        return matches.flatMap((own): Arrow[] => {
            const { element, column, sides, next } = own;
            if (element.hidden || column >= end) return [];
            const area = element.style.gridArea;
            const { match = '' } = element.dataset;
            const back = sides.flatMap(({ element: side, from, lost }, index): Arrow[] =>
                from && !lost && isOff(own, from) ? [{ way: 'back', match, number: index + 1, beside: side, area, shift: aside(side, element) }] : [],
            );
            return next && isOff(own, next) ? [...back, { way: 'forward', match, number: 1, beside: element, area, shift: 0 }] : back;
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
        this.#watch.follow(new Set([this, this.#parts.probe, ...titles, ...shown]), this.#controls.labels);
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
