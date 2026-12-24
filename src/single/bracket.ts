import { define, KladosElement, type Layout, type Match, type Pen, type Place, type Screen } from '../core.ts';

export interface Rows {
    /** Half rows: a match spans two of them. */
    readonly at: ReadonlyMap<Match, number>;
    readonly groups: number;
    readonly pitch: number;
}

/** Third place, fifth place…: both sides lost, or come from such a match. */
export function forPlaces({ sides }: Match): boolean {
    return sides.length === 2 && sides.every(({ from, lost }) => lost || (from && forPlaces(from)));
}

type Scene = Pick<Screen, 'matches' | 'first' | 'count'>;

/** Every group has the height of the tallest, the last one holding the matches for places that follow it. */
export function rows(scene: Scene): Rows {
    const { last, ...tight } = arrange(scene);
    const over = last - tight.groups * tight.pitch;
    return over > 0 ? arrange(scene, tight.pitch + over) : tight;
}

function arrange({ matches, first, count }: Scene, least = 2): Rows & { readonly last: number } {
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
    const tied = main.flatMap(tree);
    const heads = tied.filter((match) => shown(match) && !shown(match.next));
    const pitch = Math.max(least, ...heads.map(need));
    const lastGroup = Math.max(0, heads.length - 1) * pitch;
    heads.forEach((head, index) => {
        put(head, index * pitch, need(head));
        tree(head).forEach(hold);
    });
    for (const match of tied.filter((other) => !at.has(other))) {
        const feeders = fed(match).map(row);
        const mean = feeders.length ? Math.floor(feeders.reduce((sum, top) => sum + top, 0) / feeders.length) : 0;
        at.set(match, Math.max(bottom[match.column] ?? 0, mean));
        hold(match);
    }
    for (const end of places) {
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
    return { at, groups: heads.length || 1, pitch, last };
}

/** From the middle of a match to the middle of the next, turning halfway between their columns. `joins`: another line already goes on from there, and a stretch drawn twice looks darker. */
function elbow(from: DOMRect, to: DOMRect, { gap, radius }: Pen, joins: boolean): string {
    const start = middle(from);
    const rise = middle(to) - start;
    const turn = to.left - gap / 2;
    const bend = Math.min(radius, gap / 2, Math.abs(rise) / 2);
    const y = Math.sign(rise) * bend;
    return `M${from.right} ${start}H${turn - bend}q${bend} 0 ${bend} ${y}V${start + rise - y}q0 ${y} ${bend} ${y}${joins ? '' : `H${to.left}`}`;
}

const middle = ({ top, bottom }: DOMRect): number => (top + bottom) / 2;

/** Goes past the edge of the frame, which cuts it. */
const STUB = 99;

export class KladosSingleBracket extends KladosElement {
    protected override layout(screen: Screen): Layout {
        const { first, count, columns, end } = screen;
        const onScreen = `${first + 1} / span ${count}`;
        const { at, groups, pitch } = rows(screen);
        const height = groups * pitch;
        const places = new Map<HTMLElement, Place>();
        for (const [{ element, column }, row] of at) {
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
            head: { 'grid-area': '1 / 1 / auto / -1' },
            body: { 'grid-area': '1 / 1 / -1 / -1' },
            places,
            rounds: Array.from({ length: columns }, (_, column) => ({ 'grid-area': `1 / ${column + 1}` })),
            groups: Array.from({ length: groups }, (_, group) => ({ 'grid-area': `${group * pitch + 2} / 1 / span ${pitch}` })),
        };
    }

    protected override lines({ matches, first, count }: Screen, pen: Pen): string {
        const paths: string[] = [];
        for (const { element, column, sides, feeders } of matches) {
            if (column < first) continue;
            const offScreen = element.hidden || (pen.still && column >= first + count);
            const leading = feeders.find((feeder) => feeder.column >= first);
            for (const { element: side, from, lost } of sides) {
                if (!from || lost) continue;
                const fromPassed = from.column < first;
                const fromScreen = !fromPassed && from.column < first + count;
                if (!offScreen) {
                    if (fromPassed) paths.push(`M${pen.box(element).left} ${middle(pen.box(side))}h${-STUB}`);
                    else paths.push(elbow(pen.box(from.element), pen.box(element), pen, from !== leading));
                } else if (fromScreen) paths.push(`M${pen.box(from.element).right} ${middle(pen.box(from.element))}h${STUB}`);
            }
        }
        return paths.join('');
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'klados-single-bracket': KladosSingleBracket;
    }
}

define('klados-single-bracket', KladosSingleBracket);
