import { labels } from '../accessibility/names.ts';
import { reach } from '../accessibility/reach.ts';
import { Camera } from '../animation/camera.ts';
import type { Kind } from '../animation/motion.ts';
import { type Arrow, Arrows, css as arrows } from '../components/arrows.ts';
import { Buttons, css as buttons, HIDING, isAcross, type Way, type Zoom } from '../components/buttons.ts';
import { css as frame, marks, Parts, tall } from '../components/frame.ts';
import { aside, type Line, css as lines, trace } from '../components/lines.ts';
import { hide, release, reveal, setPlace, write } from '../components/place.ts';
import type { Spot } from '../components/point.ts';
import { entitle } from '../components/title.ts';
import { Base, settings, styled } from '../element.ts';
import { Fitting, READABLE, type Rest } from '../navigation/fit.ts';
import { Gestures } from '../navigation/gestures.ts';
import { Groups } from '../navigation/groups.ts';
import { isDressed, Levels, type Step } from '../navigation/levels.ts';
import { Pinch } from '../navigation/pinch.ts';
import { Rounds } from '../navigation/rounds.ts';
import { crop, NOTHING, type Screen } from '../navigation/screen.ts';
import { Visitor } from '../navigation/visitor.ts';
import { READ } from '../reading/competition.ts';
import { type Match, type Reading, read } from '../reading/tree.ts';
import { Watch } from '../reading/watch.ts';
import type { Layout, Pen, Sector } from './layout.ts';
import type { Look } from './look.ts';

/** The settings of every view of rows, those of the match box included. */
const SETTINGS = [
    'font-family',
    'match-width',
    'match-gap',
    'round-gap',
    'title-gap',
    'line-color',
    'line-width',
    'line-radius',
    'edge-color',
    'match-player-height',
    'match-border-color',
    'match-score-background',
    'match-winner-score-background',
];

const shared = globalThis.CSSStyleSheet && styled(frame + buttons + arrows + lines);

const linkOf = (side: HTMLElement, way: 'previous' | 'next'): HTMLElement | null => side.querySelector(`:scope > [data-place=${way}]`);

export abstract class KladosBracket extends Base {
    /** The name of the view, for its stylesheet: `:state(single-classic)`, whatever tag wears it. */
    protected abstract readonly view: string;
    protected readonly look: Look = {};
    /** The words of `data-section` that mean something to this view. */
    protected readonly sections: readonly string[] = [];
    readonly #internals = this.attachInternals();
    readonly #warned = new Set<string>();
    readonly #watch = new Watch(this, () => this.#draw());
    #parts!: Parts;
    #fitting!: Fitting;
    #levels!: Levels;
    #gestures!: Gestures;
    #buttons!: Buttons;
    #arrows!: Arrows;
    #camera!: Camera;
    /** The round and the match on screen before two fingers took hold; the levels keep their own. */
    #held: { readonly first: number; readonly id: string | undefined } | undefined;
    #rounds!: Rounds;
    #groups!: Groups;
    #visitor!: Visitor;
    /** Where the wheel began to turn. */
    #wheelFrom = { first: 0, group: 0 };
    #screen: Screen = NOTHING;
    /** `open-at` counts once: then the visitor stays where they are, whatever the page writes there. */
    #opened = false;
    #fit: Rest = { scale: 1, head: 0, pitch: 1, stops: [0], together: false, sides: [{ start: 0, first: 0, last: 0 }] };
    /** The page's elements this view wrote on. */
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
        if (document.fonts.status === 'loading') this.#awaitFonts();
        document.fonts.addEventListener('loading', this.#awaitFonts);
        if (!known) this.#goTo(this.querySelector(':target')); // the browser followed it before the view moved everything; moved in its page, the tag keeps the visitor where they are
    }

    disconnectedCallback(): void {
        removeEventListener('click', this.#followLink);
        document.fonts.removeEventListener('loading', this.#awaitFonts);
        this.#screen = NOTHING; // asked to move from now on, it does nothing
        this.#rounds.clear();
        this.#camera.stop();
        this.#watch.stop();
        for (const element of this.#placed) release(element);
    }

    #build(): void {
        const root = this.attachShadow({ mode: 'open', slotAssignment: 'manual' });
        root.adoptedStyleSheets = [settings(this.view, SETTINGS), shared, styled(this.look.css ?? '')];
        this.#parts = new Parts(this, root);
        const lay = (screen: Screen): Layout => this.#layOut(screen);
        this.#fitting = new Fitting(this.#parts, lay);
        this.#levels = new Levels(this.#parts, this.#fitting, lay);
        this.#buttons = new Buttons(this.#parts, this.look, {
            zoom: { take: (way) => this.zoom(way), leadsNowhere: (way) => !this.#zooming(way) },
            move: { take: (way) => this.move(way), leadsNowhere: (way) => !this.lead(way) },
        });
        this.#arrows = new Arrows(this.#parts, this.look.arrows, {
            shown: () => this.#arrowed(),
            follow: ({ way, match, number }) => this[way](match, number),
        });
        this.#camera = new Camera(this.#parts, {
            screen: () => this.#screen,
            shown: () => this.#shown(),
            rest: () => this.#rest(),
            moves: () => this.#drawLines(),
            starts: () => this.#follow(this.#screen),
            ends: () => this.#land(),
        });
        new Pinch(this.#parts.frame, {
            take: (way, x, y) => this.#take(way, x, y),
            seek: (progress) => this.#camera.seek(progress),
            settle: (progress) => this.#release(progress),
        });
        this.#parts.frame.addEventListener('click', (event) => {
            if (this.#screen === NOTHING) return;
            const { detail, target, clientX, clientY } = event;
            // Too small to be read, a link is no more than a spot; the keyboard, which clicks without a pointer, still follows it.
            const pressed = this.#fit.scale < READABLE ? 'button' : 'a, button';
            const spot = this.#visitor.nearest(clientX, clientY);
            const section = this.#visitor.sideOf(spot);
            if (this.look.farPress !== 'aim' || !detail || !this.#levels.isFurthest(section) || (target as Element).closest(pressed)) return;
            event.preventDefault();
            this.#zoomTo(this.#levels.start(section), 'camera', spot);
        });
        this.#internals.role = 'region';

        // A redraw may stop a scroll halfway: at rest, it always ends on a whole round and a whole group.
        const held = (): boolean => this.#gestures.active;
        this.#rounds = new Rounds(this.#parts, {
            screen: () => this.#screen,
            held,
            moving: () => this.#camera.running,
            arrives: (column, match) => this.#camera.move('round', () => this.#draw(column, match)),
            turns: () => this.#drawLines(),
        });
        this.#groups = new Groups(this.#parts, {
            fit: () => this.#fit,
            held,
            moves: () => {
                this.#visitor.remember();
                this.#update();
            },
            rests: () => this.#turnSide(),
        });
        this.#visitor = new Visitor(this.#parts, this.#groups, {
            screen: () => this.#screen,
            groupOf: (element) => this.#laid.groupOf(element),
            sides: () => this.#laid.sectors,
            together: () => this.#fit.together,
            moving: () => this.#camera.running,
        });
        reach(this, (target) => this.#goTo(target));
        this.#gestures = new Gestures(this.#parts, {
            drawn: () => this.#screen !== NOTHING,
            hasMoreRounds: (way) => isAcross(way) && this.#rounds.hasMore(this.#step(way)),
            wheelStarts: () => {
                this.#wheelFrom = { first: this.#screen.first, group: this.#groups.group(this.#groups.scroll.aim) };
            },
            released: (turned) => {
                this.#rounds.release();
                if (turned) this.#finishTurn(turned);
                this.#rounds.tighten();
                this.#groups.scroll.tighten();
                this.#turnSide(); // the scroll may have come to rest under the gesture
            },
        });
    }

    #draw(column?: number, wanted?: string): void {
        this.#camera.stop();
        entitle(this, this.#internals);
        if (!this.isConnected) return; // a size or a gesture may report after the tag has left the page
        if (!this.#groups.scroll.resting) this.#visitor.remember(); // the browser moves a scroll before it tells of it
        const stale = this.#watch.changed(); // asked at each redraw: ours may come before the report of a late stylesheet
        const reading = read(this, this.sections, this.#warned);
        const written = new Set([...reading.matches.map(({ element }) => element), ...reading.rounds.flatMap(({ title }) => title ?? [])]);
        for (const left of this.#placed.difference(written)) release(left);
        this.#placed = written;
        if (!reading.matches.length) this.#clear();
        else if (this.#parts.room > 0) {
            const dir = this.getAttribute('direction') === 'left' ? 'rtl' : 'ltr';
            if (this.#parts.frame.dir !== dir) {
                this.#parts.frame.dir = dir;
                this.#rounds.clear(); // turned around, the scroll no longer says how far it was
            }
            if (!reading.sides.has(this.#visitor.section)) this.#visitor.reset(reading.matches[0]?.round.section);
            const { section: side, rank: least } = this.#visitor;
            const here = Math.min(reading.columns, ...reading.rounds.filter(({ rank, section }) => section === side && rank >= least).map(({ column: own }) => own));
            for (const state of ['drawn', 'boxed', this.view]) this.#internals.states.add(state); // before that, the tag is no box that a height could fill
            this.#opened ||= column !== undefined || wanted !== undefined; // the visitor moves already
            const asked = wanted ?? (this.#opened ? undefined : this.getAttribute('open-at'));
            this.#opened ||= isDressed(reading.matches[0]); // without the view's stylesheet, other rounds hold
            const id = asked ?? this.#visitor.id;
            const to = reading.matches.find(({ element }) => element.dataset.match === asked);
            const start = column ?? (wanted === undefined ? to?.column : undefined) ?? here;
            if (to) this.#visitor.turnTo(to.round.section);
            const { room } = this.#parts;
            this.#buttons.offer();
            const show = (again: boolean): void => {
                this.#levels.refresh(reading, again);
                this.#show(crop(reading, this.#levels.level, start, reading.sides.get(this.#visitor.section)), id, here);
            };
            show(stale);
            // The view may have brought the page's own scrollbar, which takes its share of the width.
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
        this.#parts.frame.removeAttribute('dir');
    }

    #show(screen: Screen, id: string | undefined, here: number): void {
        const sameRound = screen.first === here;
        const moved = this.#rounds.leave(sameRound);
        // On its way up or down, the scroll goes on from there, in another round too.
        const offset = id === this.#visitor.id && (sameRound || !this.#groups.scroll.resting) ? this.#visitor.offset : 0;
        const focused = this.querySelector<HTMLElement>('[data-match]:focus-within');
        this.#groups.scroll.loosen();
        const fit = this.#fitting.show(screen, this.#levels.limits);
        this.#screen = screen;
        this.#fit = fit;
        this.#rounds.show(fit.scale, moved);
        this.#parts.down.scrollLeft = 0; // a browser that reaches for a match may have moved it
        this.#groups.scroll.jump(this.#visitor.stepOf(this.#visitor.find(id)) + offset);
        if (focused?.hidden) this.#parts.down.focus({ preventScroll: true }); // gone with its match, the keyboard would scroll no more
        this.#visitor.remember();
        this.#drawLines();
        this.#gestures.updateOverscroll();
        this.#buttons.rename();
        this.#update();
        this.#arrows.point(id);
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

    /** Towards the next round or group (1), or the one before (-1). */
    #step(way: Way): number {
        const by = way === 'left' || way === 'up' ? -1 : 1;
        return isAcross(way) ? by * this.#parts.way : by;
    }

    /** Chromium brings a small turn of the wheel back to where it began: a turn always leads one step further. */
    #finishTurn(way: Way): void {
        const { first, group } = this.#wheelFrom;
        const sameRound = this.#screen.first === first;
        const step = this.#step(way);
        if (!isAcross(way)) this.#groups.settle(step, (sameRound ? group : this.#groups.group()) + step);
        else if (sameRound) this.#rounds.slide(step);
    }

    #drawLines(): void {
        if (this.#screen === NOTHING) return;
        const pen = this.#pen();
        const { corner, radius } = this.#parts;
        const { x, y, scale } = this.#parts.origin;
        const locate = (match: Match): Spot | undefined => {
            const rest = this.#laid.spot(match, pen);
            if (!this.#camera.running || match.element.hidden) return rest && { ...rest, scale: 1 };
            const spot = this.#parts.where(match.element, corner);
            return { x: (spot.x - x) / scale, y: (spot.y - y) / scale, scale: spot.scale / scale };
        };
        const spots = new Map(this.#screen.matches.map((match) => [match, locate(match)])); // a match with two feeders is asked for three times
        trace(
            this.#parts.path,
            this.lines(this.#screen, (match) => spots.get(match), pen),
            radius,
            this.look.stroke,
        );
    }

    #pen(): Pen {
        const { width, gap } = this.#parts.columns;
        const { pitch, sides } = this.#fit;
        return {
            pitch,
            starts: sides.map(({ start }) => start),
            width,
            gap,
            reach: this.#arrows.reach,
            still: this.#rounds.still && !this.#camera.running,
        };
    }

    #rest(): (match: Match) => Spot | undefined {
        const { x, y, scale } = this.#parts.origin;
        const pen = this.#pen();
        return (match) => {
            const tail = this.#laid.spot(match, pen);
            return tail && { x: x + tail.x * scale, y: y + tail.y * scale, scale };
        };
    }

    /** The movement is over. */
    #land(): void {
        this.#visitor.remember(); // the visitor may have scrolled meanwhile
        this.#drawLines();
        this.#follow(this.#screen);
        this.#rounds.recentre();
        this.#update();
        this.#turnSide();
    }

    /** The match to keep stays there: the first on screen, unless told otherwise. */
    #zoomTo(level: Step, kind: Kind = 'camera', keep = this.#visitor.find(this.#visitor.id)): number {
        const { matches, first } = this.#screen;
        const { column = first } = matches.find(({ element }) => element === keep) ?? {};
        const redraw = (): void => {
            this.#levels.choose(level);
            this.#draw(Math.max(first, column - level.count + 1), keep?.dataset.match);
        };
        return this.#camera.move(kind, redraw, kind === 'held' ? keep : undefined);
    }

    #take(way: number, x: number, y: number): number | undefined {
        if (this.#screen === NOTHING) return;
        const spot = this.#visitor.nearest(x, y);
        const next = this.#levels.beside(way, this.#visitor.sideOf(spot));
        if (!next) return;
        this.#levels.hold();
        this.#held = { first: this.#screen.first, id: this.#visitor.id };
        const ratio = this.#zoomTo(next, 'held', spot);
        this.#camera.seek(0);
        return ratio;
    }

    #release(progress: number): void {
        this.#camera.move('camera', () => {
            if (progress <= 0.4 && this.#held) {
                this.#levels.restore();
                this.#draw(this.#held.first, this.#held.id);
            } else this.#camera.stop();
            this.#held = undefined;
        });
    }

    #shown(): ReadonlySet<HTMLElement> {
        return new Set([...this.#placed].filter(({ hidden }) => !hidden));
    }

    /** A step closer or further, or straight to the last one that way. Leading nowhere, it does nothing. */
    zoom(way: Zoom): void {
        this.#zooming(way)?.();
    }

    /** One step that way: the round or the group beside. Leading nowhere, it does nothing. */
    move(way: Way): void {
        if (this.#screen !== NOTHING) this.lead(way)?.();
    }

    #zooming(way: Zoom): (() => void) | undefined {
        if (this.#screen === NOTHING) return;
        const by = way === 'in' || way === 'max' ? -1 : 1;
        const { section } = this.#visitor;
        let level: Step | undefined;
        if (way === 'in' || way === 'out') level = this.#levels.beside(by, section);
        else if (way === 'min' || way === 'max') level = this.#levels.end(by, section);
        return level && (() => this.#zoomTo(level));
    }

    /** The move that way, from where the view is going: asked twice in a row, it moves by two. None when it leads nowhere. */
    protected lead(way: Way): (() => void) | undefined {
        if (this.#screen === NOTHING) return;
        const by = this.#step(way);
        if (isAcross(way)) return this.#rounds.hasMore(by) ? () => this.#rounds.turnTo(this.#screen.first + by) : undefined;
        if (way !== 'up' && way !== 'down') return;
        const stop = this.#groups.beside(by);
        return stop === undefined ? stop : () => this.#groups.scroll.glide(stop);
    }

    /** To the match this player comes from. Players are counted from 1, in the order of the page. */
    back(match: string, player = 1): void {
        if (this.#screen === NOTHING) return;
        this.#visit(this.#visitor.named(match)?.sides[player - 1]?.from);
    }

    /** To the next match of whoever took this place: 1 for the winner, 2 for the loser. */
    forward(match: string, place = 1): void {
        if (this.#screen === NOTHING) return;
        const from = this.#visitor.named(match);
        this.#visit(this.#screen.matches.find(({ sides }) => sides.some((side) => from && side.from === from && place === (side.lost ? 2 : 1))));
    }

    /** Moves by the fewest rounds that show this match. */
    #visit(to: Match | undefined): void {
        const { first, count } = this.#screen;
        if (!to) return;
        const last = Math.max(0, (this.#screen.sides.get(to.round.section) ?? 0) - count);
        const column = Math.min(last, Math.max(Math.min(first, to.column), to.column - count + 1));
        if (column === first) this.#groups.scroll.glide(this.#visitor.stepOf(to.element));
        else this.#rounds.turnTo(column, to.element.dataset.match);
    }

    /** The side of the bracket on screen, unless both are. */
    #sector(position?: number): Sector | undefined {
        return this.#laid.sectors[this.#groups.sideAt(position)];
    }

    /** At rest on the other side: the scroll now ends on the last column of that one. */
    #turnSide(): void {
        const { sides, first, count, columns } = this.#screen;
        const own = sides.get(this.#visitor.section) ?? columns;
        if (own === columns || this.#fit.together || !this.#groups.scroll.resting || this.#camera.running) return;
        if (first + count > own) this.#rounds.turnTo(first);
        else this.#draw(first);
    }

    /** Tells the look which side is on screen, and which ways lead somewhere. */
    #update(): void {
        this.#parts.frame.parentElement?.setAttribute('data-side', this.#sector()?.section ?? '');
        this.#buttons.update();
    }

    /** To the other side, in the same rounds when it has some there, else to its last match: for a view that has two. */
    protected cross(): (() => void) | undefined {
        const here = this.#sector(this.#groups.scroll.goal);
        const across = here ? this.#screen.matches.filter(({ round }) => round.section !== here.section).sort((a, b) => b.column - a.column) : [];
        if (!across.length) return;
        const side = this.#laid.sectors.findIndex((sector) => sector !== here);
        return () => (side < 0 ? this.#visit(across[0]) : this.#groups.scroll.glide(this.#groups.stepOf(side, 0)));
    }

    /**
     * Beside each player who comes from a round off screen, an arrow to that match; beside each match whose next one is off screen, an arrow to it.
     * Beside each player whom the page links to another phase, that link, in place of the arrow that would stand there.
     */
    #arrowed(): readonly Arrow[] {
        const { matches, first, count, sides: columns, end: laid } = this.#screen;
        const end = first + count;
        const isReadable = this.#fit.scale >= READABLE;
        const isOff = (own: Match, { column, round }: Match): boolean => column < first || column >= end || (!this.#fit.together && round.section !== own.round.section);
        return matches.flatMap((own): Arrow[] => {
            const { element, column, sides, next } = own;
            if (element.hidden || column >= end) return [];
            const area = element.style.gridArea;
            const { match = '' } = element.dataset;
            const isLast = laid === end && columns.get(own.round.section) === column + 1;
            const free = { previous: column === first ? 0 : undefined, next: isLast ? end - 1 - column : undefined };
            const row = (side: HTMLElement, index: number) => ({ match, number: index + 1, beside: side, area, shift: aside(side, element) });
            const links = sides.flatMap(({ element: side, from, lost }, index) =>
                (['previous', 'next'] as const).flatMap((way): Arrow[] => {
                    const link = linkOf(side, way);
                    if (!link) return [];
                    const isCrossed = way === 'previous' && from && !lost; // by the line of this player
                    const isShared =
                        way === 'next'
                            ? !!next?.sides.some((other) => linkOf(other.element, 'previous'))
                            : sides.some((other) => other.from?.sides.some(({ element: fed }) => linkOf(fed, 'next')));
                    return [{ ...row(side, index), way, link, free: isReadable && !isCrossed ? free[way] : undefined, isShared }];
                }),
            );
            const back = sides.flatMap(({ element: side, from, lost }, index): Arrow[] => {
                const isTaken = links.some(({ way, beside }) => way === 'previous' && beside === side);
                return from && !lost && isOff(own, from) && !isTaken ? [{ ...row(side, index), way: 'back' }] : [];
            });
            const onward = links.find(({ way }) => way === 'next');
            const shift = onward ? -onward.shift : 0; // level with the other player, when one leaves and the other goes on here
            return [...links, ...back, ...(next && isOff(own, next) ? [{ way: 'forward' as const, match, number: 1, beside: element, area, shift }] : [])];
        });
    }

    /** Not `hashchange`: silent when the same link is followed again, it also comes with the Back button, which puts the page back by itself. */
    readonly #followLink = (event: MouseEvent): void => {
        const link = (event.composedPath()[0] as Element).closest<HTMLAnchorElement>('a[href*="#"]');
        if (!link) return;
        setTimeout(() => {
            if (link.href === location.href) this.#goTo(this.querySelector(':target'));
        });
    };

    /** Not `loadingdone`: Safari never sends it. */
    readonly #awaitFonts = async (): Promise<void> => {
        await document.fonts.ready;
        this.#levels.forget();
        this.#draw();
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
        // The browser scrolls after this event: the view has the last word, then the page follows it.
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
        this.#watch.follow(new Set([this, this.#parts.probe, this.#parts.frame, ...titles, ...shown]), [
            'min-zoom',
            'max-zoom',
            'direction',
            'aria-label',
            'href',
            ...HIDING,
            ...READ,
            ...labels(this.#buttons.words),
        ]);
    }
}
