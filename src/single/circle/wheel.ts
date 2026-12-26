import { forPlaces, type Match, type Side } from '../../reading/page.ts';

/** The height of the buttons and of the title above the circle, in pixels. */
export const BAR = 52;
/** The space between two rings when they fit together, in pixels. */
const JOINT = 3;
/** The line between two opponents, half of it, in pixels. */
const HAIR = 0.6;
/** A match for third place and beyond is a circle of its own, this much smaller than the view. */
const APART = 0.27;
/** The smallest size of a score, in pixels. */
const READABLE = 8.5;

/** Where a match stands on the wheel, whatever the scene shows of it. Angles are in degrees, clockwise from the left. */
interface Seat {
    /** How many rounds before the last one. */
    readonly level: number;
    readonly from: number;
    readonly span: number;
}

export interface Wheel {
    readonly seats: ReadonlyMap<Match, Seat>;
    /** The matches that lead to no other: the final, or several when the bracket stops before it. */
    readonly last: readonly Match[];
    /** Those for places: around the circle, not on it. */
    readonly apart: readonly Match[];
}

/** What a side shows, by the shape it has at any size: for a text, one line high. */
export interface Ink {
    readonly width: number;
    readonly height: number;
    readonly image: boolean;
    readonly won: boolean;
}

export interface Scene {
    /** The match in the middle; none for the whole circle. */
    readonly centre: Match | undefined;
    /** How many rounds show at most. */
    readonly rounds: number;
    readonly width: number;
    /** That of the whole frame, buttons included. */
    readonly height: number;
    /** The height of the circle, buttons and matches for places left out. */
    readonly size: number;
    /** How many rounds may show with their scores. */
    readonly scores: number;
}

/** A name or an image, and the score beside it. Angles are in degrees, clockwise from the top. */
export interface Tag {
    readonly angle: number;
    readonly radius: number;
    readonly turn: number;
    /** 1 when it would show upside down: the stylesheet then turns it back, or not. */
    readonly over: number;
    readonly size: number;
    readonly scoreAngle: number;
    readonly scoreRadius: number;
    readonly scoreTurn: number;
    readonly scoreSize: number;
}

/** A match, on its ring. Nothing but numbers: halfway between two of them is a moment of the movement. */
export interface Piece {
    readonly x: number;
    readonly y: number;
    readonly inner: number;
    readonly outer: number;
    /** Where its line ends: the outer edge of the next match. */
    readonly reach: number;
    readonly from: number;
    readonly span: number;
    readonly corner: number;
    /** Half of the space it leaves to the matches beside it. */
    readonly gap: number;
    /** Which player its line leaves from: 1 the first, -1 the second, 0 between the two. */
    readonly winner: number;
    /** 0 when its round is not in the scene. */
    readonly line: number;
    readonly tags: readonly Tag[];
}

export interface Arrangement {
    readonly pieces: ReadonlyMap<Match, Piece>;
    /** How many rounds show, and how many there are around this centre. */
    readonly shown: number;
    readonly depth: number;
    /** Every score of the scene can be read: they show all together or not at all. */
    readonly scores: boolean;
}

export const RADIAN: number = Math.PI / 180;
const mix = (from: number, to: number, progress: number): number => from + (to - from) * progress;
export const wrap = (angle: number): number => ((angle % 360) + 360) % 360;
const point = ({ x, y }: { readonly x: number; readonly y: number }, radius: number, angle: number): string =>
    `${(x + radius * Math.sin(angle * RADIAN)).toFixed(2)} ${(y - radius * Math.cos(angle * RADIAN)).toFixed(2)}`;

/** Each match gives half of its share to each of its players, hence to the match they come from. */
export function wheel(matches: readonly Match[]): Wheel {
    const apart = matches.filter(forPlaces);
    const last = matches.filter((match) => !match.next && !apart.includes(match));
    const top = Math.max(0, ...last.map(({ column }) => column));
    const seats = new Map<Match, Seat>();
    const place = (match: Match, from: number, span: number): void => {
        seats.set(match, { level: top - match.column, from, span });
        for (const [index, side] of match.sides.slice(0, 2).entries()) if (side.from?.next === match) place(side.from, from + (span / 2) * index, span / 2);
    };
    for (const [index, match] of last.entries()) place(match, (360 / last.length) * index, 360 / last.length);
    return { seats, last, apart };
}

/** The height of the view under its buttons: the first two matches for places stand in the lower corners, the others in rows below. */
export function height(size: number, width: number, apart: number): number {
    if (!apart) return size;
    const radius = size / 2 - 1;
    const small = radius * APART;
    const corners = Math.sqrt((radius + small + 6) ** 2 - (radius - small) ** 2) + small - radius;
    return size + corners + Math.ceil(Math.max(0, apart - 2) / perRow(small, width)) * (2 * small + 6);
}

const perRow = (small: number, width: number): number => Math.max(1, Math.floor(width / (2 * small + 6)));

/** Where everything goes in this scene, what it leaves out included: a movement may lead there, or come from there. */
export function arrange({ seats, last, apart }: Wheel, scene: Scene, ink: (side: Side) => Ink): Arrangement {
    const { centre, width, size } = scene;
    const seat = centre && seats.get(centre);
    const hollow = !seat && last.length > 1 ? 1 : 0;
    const zoom = seat ? 360 / seat.span : 1;
    const turned = (angle: number): number => -90 + Math.min(360, Math.max(0, (angle - (seat?.from ?? 0)) * zoom));
    const spots = new Map(
        [...seats].map(([match, { level, from, span }]) => {
            const start = turned(from);
            const wide = turned(from + span) - start;
            return [match, { ring: level - (seat?.level ?? 0) + hollow, from: start, span: wide > 1e-6 ? wide : 0 }]; // what is left of a rounding is no slice
        }),
    );
    const around = [...spots.values()].filter(({ ring, span }) => ring >= 0 && span > 0);
    const depth = Math.max(0, ...around.map(({ ring }) => ring)) + 1 - hollow;
    const shown = Math.max(1, Math.min(scene.rounds, depth));
    const count = shown + hollow;
    const whole = !seat && shown === depth;

    const drawn = new Map([...seats.keys(), ...apart].flatMap(({ sides }) => sides.map((side) => [side, ink(side)])));
    const images = [...drawn.values()].some(({ image }) => image);
    const x = width / 2;
    const y = BAR + size / 2;
    const radius = size / 2 - 1;
    const { edge, space } = rings(radius, count, hollow, images, Math.hypot(x, Math.max(y, scene.height - y)) + 2);

    const inScene = ({ ring, span }: { readonly ring: number; readonly span: number }): boolean => ring >= 0 && ring < count && span > 0;
    const small = radius * APART;
    const places = new Map<Match, Place>(
        [...spots].map(([match, { ring, from, span }]) => {
            const [inner, outer] = edge(ring);
            const next = match.next && spots.get(match.next);
            return [match, { x, y, inner, outer, reach: next ? edge(next.ring)[1] : inner, from, span, line: ring < count && span > 0 ? 1 : 0 }];
        }),
    );
    for (const [index, match] of apart.entries()) {
        const { x: across, y: down } = corner(index, apart.length, radius, size, width, whole ? 0 : scene.height);
        places.set(match, { x: across, y: BAR + down, inner: 0, outer: small, reach: 0, from: -90, span: 360, line: 0 });
    }

    const inks = (match: Match): Ink[] => match.sides.slice(0, 2).map((side) => drawn.get(side) as Ink);
    const scores =
        shown <= scene.scores &&
        [...spots].every(([match, spot]) => {
            const { inner, outer } = places.get(match) as Place;
            return !inScene(spot) || fits(shape(inner, outer, spot.span, images), images);
        });
    const pieces = new Map(
        [...places].map(([match, place]): [Match, Piece] => {
            const own = inks(match);
            const winner = [1, -1][own.findIndex(({ won }) => won)] ?? 0;
            return [match, { ...place, winner, ...dress(place, own, images, { loose: space > JOINT, scores }) }];
        }),
    );
    return { pieces, shown, depth, scores };
}

type Place = Omit<Piece, 'corner' | 'gap' | 'winner' | 'tags'>;

/** Where a match for places stands, from the top of the circle; out of the whole scene, `away` below or beside the frame. */
function corner(index: number, count: number, radius: number, size: number, width: number, away: number): { readonly x: number; readonly y: number } {
    const small = radius * APART;
    const pair = height(size, width, Math.min(2, count));
    if (index < 2) return { x: width / 2 + (index ? -1 : 1) * (away ? width / 2 + 2 * small : radius - small), y: pair - small - 1 };
    const row = perRow(small, width);
    const line = Math.floor((index - 2) / row);
    const inRow = Math.min(row, count - 2 - line * row);
    const step = 2 * small + 6;
    return { x: width / 2 + (((index - 2) % row) - (inRow - 1) / 2) * step, y: pair + (line + 0.5) * step + away };
}

interface Rings {
    /** The two edges of a ring: at 0 once passed, beyond the corners of the frame when it is not in the scene. */
    readonly edge: (ring: number) => readonly [inner: number, outer: number];
    readonly space: number;
}

/** Rings no thicker than they need leave room between them: the pieces come apart, and their lines show. */
function rings(radius: number, count: number, hollow: number, images: boolean, beyond: number): Rings {
    const weight = (ring: number): number => {
        if (ring === 0) return hollow ? 0.5 : 1.35;
        return ring === count - 1 && !images && count > 4 ? 1.7 : 1; // names are longer than they are high
    };
    const total = Array.from({ length: count }, (_, ring) => weight(ring)).reduce((sum, one) => sum + one, 0);
    const joints = Math.max(1, count - 1);
    const share = Math.min(0.7, Math.max(0, (radius / Math.max(46, radius * 0.2) - total) / joints));
    const loose = (share * radius) / (total + joints * share);
    const space = count > 1 && loose >= 12 ? loose : JOINT;
    const thick = (radius - space * (count - 1)) / total;
    const edges: (readonly [number, number])[] = [];
    let inner = 0;
    for (let ring = 0; ring < count; ring++) {
        edges.push([inner, inner + weight(ring) * thick]);
        inner += weight(ring) * thick + space;
    }
    const edge: Rings['edge'] = (ring) => {
        if (ring < 0) return [0, 0];
        const start = beyond + (ring - count) * (thick + space);
        return edges[ring] ?? [start, start + thick];
    };
    return { edge, space };
}

/** The room a slice offers. */
interface Shape {
    /** The match in the middle has no hole: its slices are halves of a disc. */
    readonly middle: boolean;
    readonly depth: number;
    readonly radius: number;
    readonly arc: number;
    /** Higher than it is wide: the score stands at its foot. */
    readonly narrow: boolean;
    /** There, an image moves outwards and leaves that foot free. */
    readonly stacked: boolean;
    /** The largest score it holds. */
    readonly score: number;
}

function shape(inner: number, outer: number, span: number, images: boolean): Shape {
    const middle = inner === 0;
    const half = span / 4;
    const depth = outer - inner;
    const centre = (inner + outer) / 2;
    const chord = 2 * Math.sin(Math.min(90, half) * RADIAN);
    const stacked = !middle && images && centre * chord < depth * 1.4 && depth * 0.24 >= READABLE;
    const radius = middle ? outer * 0.54 : centre + (stacked ? depth * 0.12 : 0);
    const arc = half >= 89.9 ? outer * 1.5 : radius * chord;
    const narrow = !middle && (stacked || arc < depth * 1.4);
    const free = narrow ? Math.min(14, depth * 0.24) : Math.min(18, depth * 0.25);
    const score = middle ? Math.min(20, Math.max(9, outer * 0.18)) : images ? free : Math.min(free, fontOf(middle, depth, arc) * 1.1);
    return { middle, depth, radius, arc, narrow, stacked, score };
}

/** A name follows the ring when it is wide enough, and points to the centre otherwise. */
const isAlong = (depth: number, arc: number): boolean => arc >= depth;

function fontOf(middle: boolean, depth: number, arc: number): number {
    const along = isAlong(depth, arc);
    return Math.min(Math.min(depth, arc) * (middle ? 0.3 : 0.62), Math.max(depth, arc) / (along ? 9 : 5.2), 22);
}

const fits = ({ score, narrow, arc }: Shape, images: boolean): boolean => score >= READABLE && !(narrow && (!images || arc < score * 1.9));

/** What a match shows of its players: as large as their slices let them be. */
function dress(
    { inner, outer, from, span }: Place,
    inks: readonly Ink[],
    images: boolean,
    { loose, scores }: { readonly loose: boolean; readonly scores: boolean },
): Pick<Piece, 'corner' | 'gap' | 'tags'> {
    const { middle, depth, radius, arc, narrow, stacked, score } = shape(inner, outer, span, images);
    const half = span / 4;
    const along = isAlong(depth, arc);
    const font = fontOf(middle, depth, arc);
    const beside = scores && !middle ? score * 3 : 0;
    const wide = middle ? outer * 0.72 : Math.min(arc * 0.74, depth * 1.05, 130, narrow ? Infinity : arc - score * 3);
    const tall = middle ? wide * 0.8 : depth * (stacked ? 0.52 : 0.7);
    const level = along || images;
    const long = Math.max(0, (level ? arc : depth) * 0.94 - (narrow ? 0 : beside));

    /** The largest that stays inside the circle: a straight name leaves a round slice by its corners. */
    const within = (w: number, h: number): number => {
        const [a, b, c] = [(w ** 2 + h ** 2) / 4, radius * h, radius ** 2 - outer ** 2];
        return (Math.sqrt(b ** 2 - 4 * a * c) - b) / (2 * a);
    };
    const isOver = (angle: number): boolean => Math.cos(angle * RADIAN) < -0.001;
    const scoreRadius = middle ? score * 0.75 : narrow ? inner + score * 0.75 : radius;
    const lean = middle || narrow ? 0 : half - (score * 0.8) / scoreRadius / RADIAN;
    const tags = inks.map((ink, index): Tag => {
        const angle = from + half * (1 + 2 * index);
        const scoreAngle = angle + (index ? -lean : lean);
        const size = ink.image
            ? Math.min(wide, (tall * ink.width) / ink.height, within(1, ink.height / ink.width))
            : Math.min(font, long / ink.width, level ? within(ink.width, 1) : Infinity);
        const over = level ? isOver(angle) : wrap(angle) >= 180;
        return {
            angle,
            radius,
            // In the middle, both players stand straight whatever the setting.
            turn: angle + (level ? 0 : -90) + (middle && over ? 180 : 0),
            over: over && !middle ? 1 : 0,
            size: span > 0 ? Math.max(0, size) : 0, // folded up at the edge of the scene, it is gone
            scoreAngle,
            scoreRadius,
            scoreTurn: scoreAngle + (isOver(scoreAngle) ? 180 : 0),
            scoreSize: span > 0 ? Math.max(0, score) : 0,
        };
    });
    return {
        corner: middle ? 0 : Math.min(9, depth * 0.16, arc * 0.2),
        gap: middle ? HAIR : Math.min(loose ? 16 : 9, Math.max(3, arc * (loose ? 0.12 : 0.11))) / 2,
        tags,
    };
}

/** The piece a movement starts from, its angles counted so that each one turns the shorter way to its goal. */
export function unwind(piece: Piece, goals: Piece): Piece {
    const shorter = (way: number): number => wrap(way + 180) - 180;
    const tags = piece.tags.map((tag, index) => {
        const goal = goals.tags[index] ?? tag;
        // Turning back is half a turn: both together go the shorter way.
        const turn = goal.turn + shorter(tag.turn - goal.turn);
        const over = goal.over + shorter(turn - goal.turn + 180 * (tag.over - goal.over)) / 180 - (turn - goal.turn) / 180;
        return { ...tag, turn, over, scoreTurn: goal.scoreTurn + shorter(tag.scoreTurn - goal.scoreTurn) };
    });
    return { ...piece, tags };
}

/** One moment of the way from a piece to another. */
export function between<T>(from: T, to: T, progress: number): T {
    if (typeof to === 'number') return mix(from as number, to, progress) as T;
    if (Array.isArray(to)) return to.map((one, index) => between((from as unknown[])[index] ?? one, one, progress)) as T;
    return Object.fromEntries(Object.entries(to as object).map(([key, value]) => [key, between((from as Record<string, unknown>)[key], value, progress)])) as T;
}

/** The middle of a player's slice. */
export const middleOf = ({ from, span }: Piece, index: number): number => from + (span / 4) * (1 + 2 * index);

/** One player's slice. Two opponents touch, a hair between them; the corners they do not share are round. */
export function slice(piece: Piece, index: number): string {
    const { inner, outer, span, corner, gap } = piece;
    const half = span / 4;
    const centre = middleOf(piece, index);
    const edge = (radius: number, space: number): number => (radius > space ? half - Math.asin(space / radius) / RADIAN : 0);
    const base = Math.max(inner, HAIR / Math.max(0.01, Math.sin(Math.min(90, half) * RADIAN)));
    const thin = Math.min(1, ((outer + inner) * half * RADIAN) / (gap + HAIR + 2));
    const [left, right] = index ? [HAIR * thin, gap * thin] : [gap * thin, HAIR * thin];
    if (edge(outer, left) <= 0 || edge(outer, right) <= 0) return '';
    const round = Math.max(0, Math.min(corner, (outer - base) / 2, outer * half * RADIAN) * thin);
    const [roundLeft, roundRight] = index ? [0, round] : [round, 0];
    const at = (radius: number, angle: number): string => point(piece, radius, centre + angle);
    const arc = (radius: number, large: number, sweep: number): string => `A${radius.toFixed(2)} ${radius.toFixed(2)} 0 ${large} ${sweep} `;
    return [
        `M${at(base + roundLeft, -edge(base + roundLeft, left))}`,
        `L${at(outer - roundLeft, -edge(outer - roundLeft, left))}`,
        `Q${at(outer, -edge(outer, left))} ${at(outer, -edge(outer, left + roundLeft))}`,
        `${arc(outer, half > 90 ? 1 : 0, 1)}${at(outer, edge(outer, right + roundRight))}`,
        `Q${at(outer, edge(outer, right))} ${at(outer - roundRight, edge(outer - roundRight, right))}`,
        `L${at(base + roundRight, edge(base + roundRight, right))}`,
        `Q${at(base, edge(base, right))} ${at(base, edge(base, right + roundRight))}`,
        `${arc(base, 0, 0)}${at(base, -edge(base, left + roundLeft))}`,
        `Q${at(base, -edge(base, left))} ${at(base + roundLeft, -edge(base + roundLeft, left))}Z`,
    ].join('');
}

/** From the winner's slice to the middle of its slice in the next match, square to both. Before a result, from between the two players. */
export function line(piece: Piece, end: number): string {
    const start = piece.from + (piece.span / 4) * (2 - piece.winner);
    const steps = Array.from({ length: 17 }, (_, index) => {
        const way = index / 16;
        const down = 0.3 * way + 0.7 * (4 * (way - 0.5) ** 3 + 0.5);
        return point(piece, mix(piece.inner, piece.reach, down), mix(start, end, way * way * (3 - 2 * way)));
    });
    return `M${steps.join('L')}`;
}
