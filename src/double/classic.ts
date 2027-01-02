import { KladosBracket } from '../bracket/element.ts';
import type { Layout, Pen, Sector } from '../bracket/layout.ts';
import type { Look } from '../bracket/look.ts';
import type { Way } from '../components/buttons.ts';
import { aside, type Line } from '../components/lines.ts';
import type { Place } from '../components/place.ts';
import type { Point, Spot } from '../components/point.ts';
import { define } from '../element.ts';
import type { Screen } from '../navigation/screen.ts';
import { forPlaces, type Match } from '../reading/tree.ts';

export interface Rows {
    /** Half rows: a match spans two of them. */
    readonly at: ReadonlyMap<Match, number>;
    readonly groups: number;
    readonly pitch: number;
    /** The half row after the last match on screen. */
    readonly last: number;
}

/** The next match on the same side of the bracket: the losers' final leads to the grand final without a line. */
const after = ({ next, round }: Match): Match | undefined => (next?.round.section === round.section ? next : undefined);

type Scene = Pick<Screen, 'matches' | 'first' | 'count'>;

/** Every group has the height of the tallest, the last one holding the matches for places that follow it. */
export function rows(scene: Scene, least = 2): Rows {
    const laid = arrange(scene, least);
    const over = laid.last - laid.groups * laid.pitch;
    return over > 0 ? rows(scene, laid.pitch + over) : laid; // taller groups may hold more trees each, and be fewer
}

function arrange({ matches, first, count }: Scene, least: number): Rows {
    const at = new Map<Match, number>();
    const row = (match: Match): number => at.get(match) ?? 0;
    const bottom: number[] = [];
    const fed = (match: Match): Match[] => match.feeders.filter((feeder) => after(feeder) === match && feeder.column >= first);
    const tree = (match: Match): Match[] => [...fed(match).flatMap(tree), match];
    const need = (match: Match): number => {
        const feeders = fed(match);
        return Math.max(2, feeders.length * Math.max(0, ...feeders.map(need)));
    };
    const put = (match: Match, top: number, span: number): void => {
        at.set(match, top + span / 2 - 1);
        fed(match).forEach((feeder, index, { length }) => {
            put(feeder, top + (index * span) / length, span / length);
        });
    };
    /** The column of a match, and those its line crosses. */
    const columns = (match: Match): number[] => Array.from({ length: (after(match)?.column ?? match.column + 1) - match.column }, (_, index) => match.column + index);
    const hold = (match: Match): void => {
        for (const column of columns(match)) bottom[column] = Math.max(bottom[column] ?? 0, row(match) + 2);
    };

    const { places = [], main = [] } = Object.groupBy(
        matches.filter((match) => match.column >= first && !after(match)),
        (match) => (forPlaces(match) ? 'places' : 'main'),
    );
    const shown = (match?: Match): boolean => match !== undefined && match.column < first + count;
    // One match at a time: those for places follow the others, each in a group of its own.
    const alone = count === 1;
    const tied = (alone ? [...main, ...places] : main).flatMap(tree);
    const titleOf = (match: Match): number => (match.round.title && forPlaces(match) ? 1 : 0); // half a row above
    const heads = tied.filter((match) => shown(match) && !shown(after(match)));
    const margin = alone ? Math.max(0, ...heads.map(titleOf)) : 0;
    const pitch = Math.max(least, ...heads.map((head) => need(head) + 2 * margin));
    // As many trees to a group as it holds: those of the losers' side are often half as tall.
    let top = 0;
    for (const head of heads) {
        const span = alone ? pitch : need(head);
        if ((top % pitch) + span > pitch) top = Math.ceil(top / pitch) * pitch;
        put(head, top + (alone ? pitch / 2 - 1 : 0), need(head));
        tree(head).forEach(hold);
        top += span;
    }
    const groups = Math.max(1, Math.ceil(top / pitch));
    const lastGroup = (groups - 1) * pitch;
    for (const match of tied.filter((other) => !at.has(other))) {
        const feeders = fed(match).map(row);
        const mean = feeders.length ? Math.floor(feeders.reduce((sum, top) => sum + top, 0) / feeders.length) : 0;
        at.set(match, Math.max((bottom[match.column] ?? 0) + titleOf(match), mean));
        hold(match);
    }
    for (const end of alone ? [] : places) {
        const all = tree(end);
        const titled = all.filter((match, index) => match.round.title && all.findIndex(({ round }) => round === match.round) === index);
        const span = need(end);
        put(end, 0, span);
        const titleIsCovered = titled.some((match) => all.some((other) => row(other) < row(match) && columns(other).includes(match.column)));
        if (titleIsCovered) put(end, 0, 2 * span);
        const room = (match: Match, column: number): number => (bottom[column] ?? 0) - row(match);
        const matchesNeed = all.flatMap((match) => columns(match).map((column) => room(match, column)));
        const titlesNeed = titled.map((match) => room(match, match.column) + 1); // a title takes one half row
        const down = Math.max(lastGroup, ...matchesNeed, ...titlesNeed);
        for (const match of all) at.set(match, row(match) + down);
        all.forEach(hold);
    }
    const last = Math.max(0, ...[...at.keys()].filter(shown).map(row)) + 2; // a round may have no match yet
    return { at, groups, pitch, last };
}

const arrow = '<svg viewBox="0 0 12 20"><path d="M11 1.5 1.5 10l9.5 8.5z" /></svg>';
/** Out of the bracket: a bar stands against it, for those who do not see its colour. */
const exit = '<svg viewBox="0 0 14 20"><path d="M0 0h2.5v20H0zM14 0v20L4 10z" /></svg>';

/** Small points that lead where a line or a group goes on, and the two buttons of the zoom. */
const classic: Look = {
    farPress: 'aim',
    above: `<div class="zoom" part="zoom"><button data-zoom="out" aria-label="Zoom out">−</button><button data-zoom="in" aria-label="Zoom in">+</button><button data-move="side"><span data-label="losers">Losers</span><span data-label="winners">Winners</span></button></div><button data-move="up" aria-label="Further up">${arrow}</button>`,
    below: `<button data-move="down" aria-label="Further down">${arrow}</button>`,
    arrows: {
        back: `<button aria-label="Previous match, player">${arrow}</button>`,
        forward: `<button aria-label="Next match">${arrow}</button>`,
        previous: exit,
        next: exit,
        reach: 10,
    },
    css: `
.zoom { display: grid; grid-template-columns: 1fr auto auto 1fr; gap: 8px }
.zoom > :first-child { grid-column: 2 }
.zoom [data-move=side] {
    grid-column: 4;
    justify-self: start;
    inline-size: auto;
    padding-inline: 14px;
    font-family: inherit;
    font-size: .9375rem;
    &[aria-disabled=true] { visibility: hidden }
}
.zoom [hidden] ~ [data-move=side] { grid-column: 1 / -1; justify-self: center }
[data-side=losers] [data-move=side] > :first-child, :not([data-side=losers]) > .zoom [data-move=side] > :last-child { display: none }
.zoom button {
    inline-size: 44px;
    block-size: 44px;
    border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
    border-radius: 8px;
    font: 600 1.25rem / 1 system-ui;
}
.zoom [aria-disabled=true] { opacity: .3 }
button svg { display: block; inline-size: 12px; block-size: 20px; margin: auto }
button { fill: color-mix(in srgb, currentColor 50%, Canvas) }
button:hover { fill: currentColor }
.zoom button:not([aria-disabled=true]):hover { background: color-mix(in srgb, currentColor 10%, transparent) }
.back, .forward { inline-size: 24px; block-size: 40px }
.back svg { transform: translateX(3px) }
.forward svg { transform: translateX(-3px) scaleX(-1) }
.previous, .next {
    block-size: 28px;
    color: light-dark(#0b4fd6, #8db4ff);
    font-size: .8125rem;
    font-weight: 600;
    line-height: 28px;
    text-decoration: none;
    svg { flex: none; inline-size: var(--_arrow); block-size: 20px; margin-block: 4px; fill: currentColor }
    &:hover { color: inherit }
    &:focus-visible { outline: none; svg { outline: auto } }
}
.next svg { transform: scaleX(-1) }
[data-move=up], [data-move=down] {
    flex: none;
    margin-inline: auto;
    inline-size: 56px;
    block-size: 24px;
    svg { inline-size: 14px; block-size: 24px; rotate: 90deg }
    /* The keyboard stays on it until it leaves by itself. */
    &[aria-disabled=true]:not(:focus-visible) { visibility: hidden }
}
[data-move=down] svg { rotate: -90deg }`,
};

/** Goes past the edge of the frame, which cuts it. */
const STUB = 9999;
function spot(sides: readonly Laid[], match: Match, pen: Pen): Point | undefined {
    const { column, element } = match;
    const next = after(match);
    const side = sides.findIndex(({ section }) => section === match.round.section);
    const laid = sides[side];
    if (!laid) return undefined;
    const row = laid.at.get(match);
    const x = column * (pen.width + pen.gap);
    if (row !== undefined) return { x, y: (pen.starts[side] ?? 0) + ((row + 1) * pen.pitch) / laid.pitch };
    const to = next && laid.at.has(next) && spot(sides, next, pen);
    const player = next?.sides.find(({ from }) => from === match)?.element;
    // A round already passed: out of sight, level with its player.
    return to && player && !element.contains(player) ? { x: x - pen.width - pen.gap, y: to.y + aside(player, next.element) } : undefined;
}

/** The rows of one side of the bracket, and where they begin in the view. */
interface Laid extends Rows {
    readonly section: string | undefined;
    readonly top: number;
    readonly height: number;
}

/** The rows of each side, once all their groups have the same height: matches for places may make those of one side grow. */
function level(scenes: readonly Scene[], least?: number): readonly Rows[] {
    const laid = scenes.map((scene) => rows(scene, least));
    const pitch = Math.max(...laid.map((own) => own.pitch));
    return laid.every((own) => own.pitch === pitch) ? laid : level(scenes, pitch);
}

/** The sides that have a round on screen, winners first. The last group of the one that needs less room ends with its last match. */
function stack(screen: Screen, sections: readonly (string | undefined)[]): readonly Laid[] {
    const { first, count } = screen;
    const scenes = sections
        .map((section) => ({ section, scene: { first, count, matches: screen.matches.filter(({ round }) => round.section === section) } }))
        .filter(({ section }) => screen.rounds.some((round) => round.section === section && round.column >= first && round.column < first + count));
    const laid = level(scenes.map(({ scene }) => scene));
    let top = 2;
    return laid.map((own, index) => {
        const { section, scene } = scenes[index] as (typeof scenes)[number];
        const isShorter = count > 1 && rows(scene).pitch < own.pitch;
        const height = isShorter ? own.last : own.groups * own.pitch;
        const side = { ...own, section, top, height };
        top += height + 1; // the titles of the side below take a row
        return side;
    });
}

export class KladosDoubleClassic extends KladosBracket {
    protected override readonly view = 'double-classic';
    protected override readonly look: Look = classic;
    protected override readonly sections: readonly string[] = ['losers'];

    /** `'side'`: to the other side of the bracket. */
    override move(way: Way | 'side'): void {
        super.move(way as Way);
    }

    protected override lead(way: Way | 'side'): (() => void) | undefined {
        return way === 'side' ? this.cross() : super.lead(way);
    }

    protected override layout(screen: Screen): Layout {
        const { first, count, columns, end } = screen;
        const onScreen = `${first + 1} / span ${count}`;
        const sides = stack(screen, [undefined, ...this.sections]);
        const places = new Map<HTMLElement, Place>();
        const groupOf = new Map<HTMLElement, readonly [number, number]>();
        const sectors = sides.map(({ section, at, top, height, pitch }, side): Sector => {
            for (const [{ element, column }, row] of at) {
                groupOf.set(element, [side, Math.floor(row / pitch)]);
                if (column < end && row + 2 <= height) places.set(element, { 'grid-area': `${row + top} / ${column + 1} / span 2` });
            }
            const band = side ? { 'z-index': '4' } : {}; // over the titles above it
            const headed = new Set<number>();
            for (const { title, column, matches, section: own } of screen.rounds) {
                if (!title || own !== section || column < first || column >= end) continue;
                const standsApart = matches.length > 0 && matches.every(forPlaces);
                if (standsApart) {
                    const row = Math.min(...matches.map((match) => at.get(match) ?? 0));
                    if (matches.some(({ element }) => places.has(element)))
                        places.set(title, { 'grid-area': `${row + top - 1} / ${column + 1}`, position: 'static', 'z-index': 'auto' });
                } else if (headed.has(column)) {
                    if (column < first + count) places.set(title, { 'grid-column': onScreen, position: 'static', 'z-index': 'auto' });
                } else {
                    places.set(title, { 'grid-area': `${top - 1} / ${column + 1}`, ...band });
                    headed.add(column);
                }
            }
            return {
                section,
                head: { 'grid-area': `${top - 1} / 1 / auto / -1` },
                groups: Array.from({ length: Math.ceil(height / pitch) }, (_, group) => ({
                    'grid-area': `${group * pitch + top} / 1 / span ${Math.min(pitch, height - group * pitch)}`,
                })),
            };
        });

        return {
            board: {
                display: 'grid',
                'grid-template': `${sides.map(({ height }) => `auto repeat(${height}, 1fr)`).join(' ')} / repeat(${columns}, var(--_width))`,
                'column-gap': 'var(--_gap)',
                '--_on-screen': onScreen,
            },
            body: { 'grid-area': '1 / 1 / -1 / -1' },
            places,
            sectors,
            groupOf: (element) => groupOf.get(element) ?? [0, 0],
            spot: (match, pen) => spot(sides, match, pen),
        };
    }

    /** Right angles, turning halfway between two columns. */
    protected override lines({ matches, first, count }: Screen, at: (match: Match) => Spot | undefined, { width, gap, reach, still }: Pen): readonly Line[] {
        const turned = new Set<Match>();
        return matches.flatMap((match): Line[] => {
            const { column } = match;
            const next = after(match);
            const from = at(match);
            if (!from || !next || (still && column >= first + count)) return [];
            if (still && column < first && next.column >= first + count) return []; // neither end is on screen
            const start = { x: from.x + width * from.scale, y: from.y };
            const to = at(next);
            if (!to || (still && next.column >= first + count))
                return [
                    [
                        { x: start.x + (column < first + count ? reach : 0), y: start.y },
                        { x: start.x + STUB, y: start.y },
                    ],
                ];
            const turn = to.x - (gap / 2) * to.scale;
            // Level with its player; past a round on screen, only the end of the line: the rest would go through its matches.
            if (still && column < first)
                return [
                    [
                        { x: next.column > first ? turn : start.x, y: from.y },
                        { x: to.x - reach, y: from.y },
                    ],
                ];
            // Another line already goes on from the turn, and a stretch drawn twice looks darker.
            const stops = column >= first && turned.has(next);
            turned.add(next);
            return [[start, { x: turn, y: from.y }, { x: turn, y: to.y }, ...(stops ? [] : [to])]];
        });
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'klados-double-classic': KladosDoubleClassic;
    }
}

define('klados-double-classic', KladosDoubleClassic);
