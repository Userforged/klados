import { KladosBracket } from '../bracket/element.ts';
import type { Layout, Pen } from '../bracket/layout.ts';
import type { Look } from '../bracket/look.ts';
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
}

type Scene = Pick<Screen, 'matches' | 'first' | 'count'>;

/** Every group has the height of the tallest, the last one holding the matches for places that follow it. */
export function rows(scene: Scene, least = 2): Rows {
    const { last, ...laid } = arrange(scene, least);
    const over = last - laid.groups * laid.pitch;
    return over > 0 ? rows(scene, laid.pitch + over) : laid; // taller groups may hold more trees each, and be fewer
}

function arrange({ matches, first, count }: Scene, least: number): Rows & { readonly last: number } {
    const at = new Map<Match, number>();
    const row = (match: Match): number => at.get(match) ?? 0;
    const bottom: number[] = [];
    const fed = (match: Match): Match[] => match.feeders.filter(({ column }) => column >= first);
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
    const columns = ({ column, next }: Match): number[] => Array.from({ length: (next?.column ?? column + 1) - column }, (_, index) => column + index);
    const hold = (match: Match): void => {
        for (const column of columns(match)) bottom[column] = Math.max(bottom[column] ?? 0, row(match) + 2);
    };

    const { places = [], main = [] } = Object.groupBy(
        matches.filter((match) => match.column >= first && !match.next),
        (match) => (forPlaces(match) ? 'places' : 'main'),
    );
    const shown = (match?: Match): boolean => match !== undefined && match.column < first + count;
    // One match at a time: those for places follow the others, each in a group of its own.
    const alone = count === 1;
    const tied = (alone ? [...main, ...places] : main).flatMap(tree);
    const titleOf = (match: Match): number => (match.round.title && forPlaces(match) ? 1 : 0); // half a row above
    const heads = tied.filter((match) => shown(match) && !shown(match.next));
    const margin = alone ? Math.max(0, ...heads.map(titleOf)) : 0;
    const pitch = Math.max(least, ...heads.map((head) => need(head) + 2 * margin));
    // As many trees to a group as it holds.
    let next = 0;
    for (const head of heads) {
        const span = need(head) + 2 * margin;
        if ((next % pitch) + span > pitch) next = Math.ceil(next / pitch) * pitch;
        put(head, next + margin, need(head));
        tree(head).forEach(hold);
        next += span;
    }
    const groups = Math.max(1, Math.ceil(next / pitch));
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
    const last = Math.max(...[...at.keys()].filter(shown).map(row)) + 2;
    return { at, groups, pitch, last };
}

const arrow = '<svg viewBox="0 0 12 20"><path d="M11 1.5 1.5 10l9.5 8.5z" /></svg>';
/** Out of the bracket: a bar stands against it, for those who do not see its colour. */
const exit = '<svg viewBox="0 0 14 20"><path d="M0 0h2.5v20H0zM14 0v20L4 10z" /></svg>';

/** Small points that lead where a line or a group goes on, and the two buttons of the zoom. */
const classic: Look = {
    farPress: 'aim',
    above: `<div class="zoom" part="zoom"><button data-zoom="out" aria-label="Zoom out">−</button><button data-zoom="in" aria-label="Zoom in">+</button></div><button data-move="up" aria-label="Further up">${arrow}</button>`,
    below: `<button data-move="down" aria-label="Further down">${arrow}</button>`,
    arrows: {
        back: `<button aria-label="Previous match, player">${arrow}</button>`,
        forward: `<button aria-label="Next match">${arrow}</button>`,
        previous: exit,
        next: exit,
        reach: 10,
    },
    css: `
.zoom { display: flex; justify-content: center; gap: 8px }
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
function spot(laid: Rows, match: Match, pen: Pen): Point | undefined {
    const { column, next, element } = match;
    const row = laid.at.get(match);
    const x = column * (pen.width + pen.gap);
    if (row !== undefined) return { x, y: (pen.starts[0] ?? 0) + ((row + 1) * pen.pitch) / laid.pitch };
    const to = next && laid.at.has(next) && spot(laid, next, pen);
    const side = next?.sides.find(({ from }) => from === match)?.element;
    // A round already passed: out of sight, level with its player.
    return to && side && !element.contains(side) ? { x: x - pen.width - pen.gap, y: to.y + aside(side, next.element) } : undefined;
}

export class KladosSingleClassic extends KladosBracket {
    protected override readonly view = 'single-classic';
    protected override readonly look: Look = classic;

    protected override layout(screen: Screen): Layout {
        const { first, count, columns, end } = screen;
        const onScreen = `${first + 1} / span ${count}`;
        const laid = rows(screen);
        const { at, groups, pitch } = laid;
        const height = groups * pitch;
        const places = new Map<HTMLElement, Place>();
        const rowOf = new Map<HTMLElement, number>();
        for (const [{ element, column }, row] of at) {
            rowOf.set(element, row);
            if (column < end && row + 2 <= height) places.set(element, { 'grid-area': `${row + 2} / ${column + 1} / span 2` });
        }

        const headed = new Set<number>();
        for (const { title, column, matches } of screen.rounds) {
            if (!title || column < first || column >= end) continue;
            const standsApart = matches.length > 0 && matches.every(forPlaces);
            if (standsApart) {
                const top = Math.min(...matches.map((match) => at.get(match) ?? 0));
                if (matches.some(({ element }) => places.has(element))) places.set(title, { 'grid-area': `${top + 1} / ${column + 1}`, position: 'static', 'z-index': 'auto' });
            } else if (headed.has(column)) {
                if (column < first + count) places.set(title, { 'grid-column': onScreen, position: 'static', 'z-index': 'auto' });
            } else {
                places.set(title, { 'grid-area': `1 / ${column + 1}` });
                headed.add(column);
            }
        }

        return {
            board: {
                display: 'grid',
                'grid-template': `auto repeat(${height}, 1fr) / repeat(${columns}, var(--_width))`,
                'column-gap': 'var(--_gap)',
                '--_on-screen': onScreen,
            },
            body: { 'grid-area': '1 / 1 / -1 / -1' },
            places,
            sectors: [
                {
                    section: undefined,
                    head: { 'grid-area': '1 / 1 / auto / -1' },
                    groups: Array.from({ length: groups }, (_, group) => ({ 'grid-area': `${group * pitch + 2} / 1 / span ${pitch}` })),
                },
            ],
            groupOf: (element) => [0, Math.floor((rowOf.get(element) ?? 0) / pitch)],
            spot: (match, pen) => spot(laid, match, pen),
        };
    }

    /** Right angles, turning halfway between two columns. */
    protected override lines({ matches, first, count }: Screen, at: (match: Match) => Spot | undefined, { width, gap, reach, still }: Pen): readonly Line[] {
        const turned = new Set<Match>();
        return matches.flatMap((match): Line[] => {
            const { column, next } = match;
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
        'klados-single-classic': KladosSingleClassic;
    }
}

define('klados-single-classic', KladosSingleClassic);
