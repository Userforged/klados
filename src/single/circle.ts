import { hide, release } from '../components/place.ts';
import { Base, define } from '../element.ts';
import { forPlaces, type Match, type Round, read, type Side } from '../reading/page.ts';
import { Watch } from '../reading/watch.ts';

/** The height of the buttons and of the title above the circle, in pixels. */
const BAR = 52;
/** How long a movement takes, in milliseconds. */
const TIME = 600;
/** The space between two rings when they fit together, in pixels. */
const JOINT = 3;
/** The line between two opponents, half of it, in pixels. */
const HAIR = 0.6;
/** A match for third place and beyond is a circle of its own, this much smaller than the view. */
const APART = 0.27;
/** The smallest size of a score, in pixels. */
const READABLE = 8.5;

/** Where a match stands on the wheel, whatever the scene shows of it. Angles are in degrees, clockwise from the left. */
export interface Seat {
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

const RADIAN = Math.PI / 180;
const mix = (from: number, to: number, progress: number): number => from + (to - from) * progress;
const wrap = (angle: number): number => ((angle % 360) + 360) % 360;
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

/** One moment of the way from a piece to another. */
export function between<T>(from: T, to: T, progress: number): T {
    if (typeof to === 'number') return mix(from as number, to, progress) as T;
    if (Array.isArray(to)) return to.map((one, index) => between((from as unknown[])[index] ?? one, one, progress)) as T;
    return Object.fromEntries(Object.entries(to as object).map(([key, value]) => [key, between((from as Record<string, unknown>)[key], value, progress)])) as T;
}

/** The middle of a player's slice. */
const middleOf = ({ from, span }: Piece, index: number): number => from + (span / 4) * (1 + 2 * index);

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

const css = `
:host { display: block; background: Canvas; font-family: var(--klados-font, inherit) }
:host(:state(drawn)) { display: flex; flex-direction: column; contain: inline-size }
:host([hidden]:not([hidden="until-found" i])) { display: none }
.all {
    background: inherit;
    position: relative;
    isolation: isolate;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
    block-size: 100%;
    max-block-size: inherit;
    overflow: clip;
}
.room { flex: 1 1 auto; min-block-size: 0 }
.bar {
    position: absolute;
    inset: 0 0 auto;
    z-index: 1;
    display: flex;
    direction: ltr;
    justify-content: center;
    gap: min(12.5rem, 100% - 6.5rem);
    block-size: ${BAR}px;
    background: inherit;
}
button {
    inline-size: 44px;
    block-size: 44px;
    padding: 0;
    border: 1px solid light-dark(#c4cad1, #4b535c);
    border-radius: 10px;
    font: inherit;
    font-weight: 700;
    color: inherit;
    background: none;
    cursor: pointer;
}
[aria-disabled=true] { opacity: .3; cursor: default }
svg { position: absolute; inset: 0 0 auto; inline-size: 100% }
.lost { fill: var(--klados-box-fill, light-dark(#eef0f2, #2a2f36)) }
.won { fill: var(--klados-slice-winner, light-dark(#c9dffc, #1f3f66)) }
.over { fill: light-dark(#0000000d, #ffffff1a) }
.focus { fill: none; stroke: currentColor; stroke-width: 2px }
.lines { fill: none; stroke: var(--klados-line-color, light-dark(#7d8790, #8b949e)) }
.lines > path { stroke-width: calc(var(--_share) * var(--klados-line-width, 2px)) }
:host(:not(:state(drawn))) .all { all: unset; display: block }
:host(:not(:state(drawn))) .all > :not(slot) { display: none }
`;

const html = `
<div class="all">
    <div class="room"></div>
    <svg aria-hidden="true"><g class="lines"></g><path class="lost"/><path class="won"/><path class="over"/><path class="focus"/></svg>
    <slot></slot>
    <div class="bar"><button data-go="out" aria-label="More rounds">−</button><button data-go="in" aria-label="Fewer rounds">+</button></div>
</div>
`;

const SETTINGS = ['data-winner', 'score-rounds', 'label-in', 'label-out'];
/** What the view writes on. */
const WRITTEN = '[data-match], [data-match] *, h1, h2, h3, h4, h5, h6';
type Way = 'in' | 'out';

const NOTHING: Arrangement = { pieces: new Map(), shown: 0, depth: 0, scores: false };

/** Even, but for a soft start and a soft end. */
const pace = (time: number): number => {
    const soft = 0.18;
    const slope = 2 * soft * (1 - soft);
    if (time < soft) return time ** 2 / slope;
    return time > 1 - soft ? 1 - (1 - time) ** 2 / slope : (time - soft / 2) / (1 - soft);
};

/** A circle whose unit is the player: two neighbours on a ring are a match, and the winner moves inwards. */
export class KladosSingleCircle extends Base {
    readonly #internals = this.attachInternals();
    readonly #watch = new Watch(this, () => this.#draw(), { written: WRITTEN, texts: true });
    readonly #warned = new Set<string>();
    readonly #pen = document.createElement('canvas').getContext('2d');
    #find!: <T extends Element>(selector: string) => T;
    #wheel: Wheel = { seats: new Map(), last: [], apart: [] };
    #laid: Arrangement = NOTHING;
    /** What shows at this moment. */
    #now: ReadonlyMap<Match, Piece> = new Map();
    /** The match in the centre, by its identifier: a page may replace every element at once. */
    #centre: string | undefined;
    #rounds = Infinity;
    #placed = new Set<HTMLElement>();
    #frame = 0;
    #loads = 0;
    #size: { readonly width: number; readonly height: number } = { width: 0, height: 0 };
    /** By their elements: each reading makes its own matches. */
    #hover: Element | undefined;
    #focus: Element | undefined;
    #moving = false;

    connectedCallback(): void {
        if (!this.shadowRoot) this.#build();
        this.#draw(false);
    }

    disconnectedCallback(): void {
        cancelAnimationFrame(this.#frame);
        this.#watch.stop();
        this.#leave(new Set());
        this.#laid = NOTHING;
        this.#now = new Map();
    }

    /** One round less, or one more; with none left around this centre, the next match takes its place. */
    go(way: Way): void {
        const { shown, depth } = this.#laid;
        const centre = this.#named(this.#centre);
        if (way === 'in' && shown > 1) this.#rounds = shown - 1;
        else if (way === 'out' && shown < depth) this.#rounds = shown + 1;
        else if (way === 'out' && centre) {
            this.#centre = this.#after(centre);
            this.#rounds = Infinity;
        } else return;
        this.#draw();
    }

    back(match: string, player = 1): void {
        this.#visit(this.#named(match)?.sides[player - 1]?.from);
    }

    forward(match: string, place = 1): void {
        const from = this.#named(match);
        if (from) this.#visit(place === 1 ? from.next : this.#matches.find(({ sides }) => sides.some((side) => side.lost && side.from === from)));
    }

    get #matches(): Match[] {
        return [...this.#laid.pieces.keys()];
    }

    #named(id: string | undefined): Match | undefined {
        return this.#matches.find(({ element }) => element.dataset.match === id);
    }

    #visit(match: Match | undefined): void {
        if (!match) return;
        this.#centre = this.#wheel.apart.includes(match) ? undefined : this.#asCentre(match);
        if (this.#wheel.apart.includes(match)) this.#rounds = Infinity;
        this.#draw();
    }

    /** The only last match is the centre of the whole circle already. */
    #asCentre(match: Match | undefined): string | undefined {
        const { last } = this.#wheel;
        return last.length === 1 && match === last[0] ? undefined : match?.element.dataset.match;
    }

    #after(match: Match): string | undefined {
        return this.#asCentre(match.next);
    }

    #build(): void {
        const root = this.attachShadow({ mode: 'open' });
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(css);
        root.adoptedStyleSheets = [sheet];
        root.innerHTML = html;
        this.#find = <T extends Element>(selector: string) => root.querySelector(selector) as T;
        this.#internals.role = 'region';
        for (const button of root.querySelectorAll<HTMLElement>('[data-go]')) button.addEventListener('click', () => this.go(button.dataset.go as Way));
        this.#find<HTMLElement>('.bar').addEventListener('keydown', (event) => {
            if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return; // the browser's own shortcuts, such as the page before
            const to = this.#toward(event.key);
            if (!to) return;
            event.preventDefault();
            this.#visit(to);
        });

        const svg = this.#find<SVGSVGElement>('svg');
        const over = (match: Match | undefined): void => {
            if (match?.element === this.#hover) return;
            this.#hover = match?.element;
            svg.style.cursor = match ? 'pointer' : '';
            this.#mark();
        };
        svg.addEventListener('pointermove', (event) => {
            const match = this.#at(event);
            over(match && this.#leads(match) ? match : undefined);
        });
        svg.addEventListener('pointerleave', () => over(undefined));
        svg.addEventListener('click', (event) => this.#press(this.#at(event)));

        const focus = ({ target, type }: Event): void => {
            this.#focus = type === 'focusin' && (target as Element).matches('[data-match]:focus-visible') ? (target as Element) : undefined;
            this.#mark();
        };
        this.addEventListener('focusin', focus);
        this.addEventListener('focusout', focus);
        const call = (target: EventTarget | null): void => this.#visit(this.#matches.find(({ element }) => element === target));
        this.addEventListener('beforematch', ({ target }) => call(target));
        // Not on focus: it also comes back with the window, and the view would move under the reader.
        this.addEventListener('keyup', ({ key, ctrlKey, metaKey, target }) => {
            if (key === 'Tab' && !ctrlKey && !metaKey && (target as Element).matches('[data-match][hidden]')) call(target);
        });
        const loaded = (): void => {
            cancelAnimationFrame(this.#loads);
            this.#loads = requestAnimationFrame(() => this.#draw(this.#moving));
        };
        this.addEventListener('load', loaded, true); // an image has its shape once it is there
    }

    /** Where an arrow key leads from the match in the middle. Without a final, right goes round the last matches. */
    #toward(key: string): Match | undefined {
        const { last } = this.#wheel;
        const own = this.#named(this.#centre) ?? last[0];
        if (!own) return undefined;
        if (key === 'ArrowRight') return own.next ?? (last.length > 1 ? last[(last.indexOf(own) + 1) % last.length] : undefined);
        return own.sides[['ArrowUp', 'ArrowDown'].indexOf(key)]?.from;
    }

    /** Whether a press on this match does something. */
    #leads(match: Match): boolean {
        return this.#isLink(match) || !(this.#wheel.apart.includes(match) || (this.#centre === undefined && this.#asCentre(match) === undefined));
    }

    #isLink({ element }: Match): boolean {
        return element.matches('a[href]');
    }

    /** A match goes to the centre; pressed there, it opens its page, or else gives way to the next one. */
    #press(match: Match | undefined): void {
        if (!match || !this.#leads(match)) return;
        const isApart = this.#wheel.apart.includes(match);
        const isCentre = this.#asCentre(match) === this.#centre;
        if ((isApart || isCentre) && this.#isLink(match)) match.element.click();
        else {
            this.#centre = isCentre ? this.#after(match) : this.#asCentre(match);
            this.#draw();
        }
    }

    #at({ clientX, clientY }: MouseEvent): Match | undefined {
        const { left, top, width } = this.#find('svg').getBoundingClientRect();
        const scale = width / this.#size.width; // the page may scale the view
        const [atX, atY] = [(clientX - left) / scale, (clientY - top) / scale];
        for (const [match, { x, y, inner, outer, from, span }] of this.#now) {
            const radius = Math.hypot(atX - x, atY - y);
            const angle = wrap(Math.atan2(atX - x, y - atY) / RADIAN - from);
            if (outer > 1 && radius >= inner && radius <= outer && angle <= span) return match;
        }
        return undefined;
    }

    /** Reads the page, finds where everything goes, then leads it there. */
    #draw(moves = true): void {
        if (!this.isConnected) return;
        const { matches, rounds } = read(this, [], this.#warned);
        cancelAnimationFrame(this.#frame);
        const wasMoving = this.#moving;
        this.#moving = false;
        if (!matches.length) {
            this.#internals.states.clear();
            this.#leave(new Set());
        } else if (this.clientWidth) {
            for (const state of ['drawn', 'single-circle']) this.#internals.states.add(state);
            const before = new Map([...this.#now].map(([{ element }, piece]) => [element.dataset.match, piece]));
            this.#wheel = wheel(matches);
            const centre = matches.find(({ element }) => element.dataset.match === this.#centre);
            if (!centre || !this.#wheel.seats.has(centre)) this.#centre = undefined;
            this.#place(matches, new Set(rounds.flatMap(({ title }) => title ?? [])));
            const { width, height } = this.#size;
            const scene = this.#scene();
            const goals = JSON.stringify([...this.#laid.pieces.values()]);
            this.#laid = arrange(this.#wheel, scene, (side) => this.#ink(side));
            this.#dress(rounds);

            const same = before.size === matches.length && matches.every(({ element }) => before.has(element.dataset.match));
            const still =
                !moves ||
                !same ||
                scene.width !== width ||
                scene.height !== height ||
                (!wasMoving && goals === JSON.stringify([...this.#laid.pieces.values()])) ||
                matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (still) this.#show(this.#laid.pieces, this.#laid.pieces);
            else this.#move(new Map(matches.map((match) => [match, before.get(match.element.dataset.match) as Piece])));
        }
        this.#watch.follow(new Set([this]), SETTINGS);
    }

    /** As wide as the tag, never taller than 85 % of the window, unless the page sets a height. */
    #scene(again = true): Scene {
        const apart = this.#wheel.apart.length;
        const room = this.#find<HTMLElement>('.room');
        const width = room.clientWidth;
        const natural = Math.min(width, Math.max(300, innerHeight * 0.85));
        const asked = Math.ceil(BAR + height(natural, width, apart));
        room.style.flexBasis = `${asked}px`;
        if (again && room.clientWidth !== width) return this.#scene(false); // the page has won or lost its scrollbar
        const given = room.clientHeight;
        let size = given === asked ? natural : width;
        while (size > 2 && Math.ceil(BAR + height(size, width, apart)) > given) size--;
        this.#size = { width, height: given };
        this.#find<SVGSVGElement>('svg').style.blockSize = `${given}px`;
        return {
            centre: this.#wheel.seats.keys().find(({ element }) => element.dataset.match === this.#centre),
            rounds: this.#rounds,
            width,
            height: given,
            size,
            scores: this.hasAttribute('score-rounds') ? Number(this.getAttribute('score-rounds')) : Infinity,
        };
    }

    #ink(side: Side): Ink {
        const [element, image] = partsOf(side);
        const won = element.hasAttribute('data-winner');
        if (image) return { width: image.naturalWidth || 60, height: image.naturalHeight || 40, image: true, won };
        const pen = this.#pen;
        const { fontFamily, fontWeight, fontStyle, fontSize, letterSpacing, textTransform } = getComputedStyle(element);
        const text = [...element.childNodes]
            .filter((node) => (node instanceof Element ? !node.matches('[data-place]') : node instanceof Text))
            .map(({ textContent }) => textContent);
        const words = text.join('').replace(/\s+/g, ' ').trim();
        const shown = textTransform === 'uppercase' ? words.toUpperCase() : words;
        if (pen) pen.font = `${fontStyle} ${fontWeight} 100px ${fontFamily}`;
        const spaced = ((Number.parseFloat(letterSpacing) || 0) / Number.parseFloat(fontSize)) * shown.length || 0;
        return { width: Math.max(1, (pen?.measureText(shown).width ?? 0) / 100 + spaced), height: 1, image: false, won };
    }

    /** Takes them out of the flow: before the frame is measured, or the list would take its room. */
    #place(matches: readonly Match[], titles: ReadonlySet<HTMLElement>): void {
        this.#leave(new Set([...matches.flatMap(({ element, sides }) => [element, ...sides.flatMap((side) => partsOf(side).filter((part) => part !== null))]), ...titles]));
        for (const title of titles) title.style.setProperty('--_as', 'absolute');
        for (const { element } of matches) {
            element.style.setProperty('--_as', 'absolute');
            element.style.setProperty('--_none', '0px');
        }
    }

    /** The title, the buttons, the scores: what does not move. */
    #dress(rounds: readonly Round[]): void {
        const { shown, depth, scores } = this.#laid;
        const { last } = this.#wheel;
        const centre = this.#named(this.#centre) ?? (last.length === 1 ? last[0] : undefined);
        for (const { title } of rounds) title?.style.setProperty('--_shown', title === centre?.round.title ? 'none' : 'inset(50%)');
        this.#internals.states[scores ? 'delete' : 'add']('far');
        const can: Record<Way, boolean> = { in: shown > 1, out: shown < depth || this.#centre !== undefined };
        for (const button of this.shadowRoot?.querySelectorAll<HTMLElement>('[data-go]') ?? []) {
            const way = button.dataset.go as Way;
            button.ariaDisabled = `${!can[way]}`;
            button.dataset.name ??= button.ariaLabel ?? '';
            button.ariaLabel = this.getAttribute(`label-${way}`) ?? button.dataset.name;
        }
    }

    /** An element that leaves the view gets back what the page wrote. */
    #leave(placed: Set<HTMLElement>): void {
        for (const element of this.#placed.difference(placed)) {
            release(element);
            for (const name of ['transform', '--_size', '--_shown', '--_as', '--_none']) element.style.removeProperty(name);
        }
        this.#placed = placed;
    }

    #move(from: ReadonlyMap<Match, Piece>): void {
        const to = this.#laid.pieces;
        const start = performance.now();
        this.#moving = true;
        const shorter = (way: number): number => wrap(way + 180) - 180;
        const starts = new Map(
            [...from].map(([match, piece]) => {
                const goals = to.get(match)?.tags ?? [];
                const tags = piece.tags.map((tag, index) => {
                    const goal = goals[index] ?? tag;
                    // Turning back is half a turn: both together go the shorter way.
                    const turn = goal.turn + shorter(tag.turn - goal.turn);
                    const over = goal.over + shorter(turn - goal.turn + 180 * (tag.over - goal.over)) / 180 - (turn - goal.turn) / 180;
                    return { ...tag, turn, over, scoreTurn: goal.scoreTurn + shorter(tag.scoreTurn - goal.scoreTurn) };
                });
                return [match, { ...piece, tags }];
            }),
        );
        const step = (): void => {
            const time = Math.min(1, (performance.now() - start) / TIME);
            this.#show(new Map([...to].map(([match, goal]) => [match, between(starts.get(match) ?? goal, goal, pace(time))])), starts);
            this.#watch.forget();
            if (time < 1) this.#frame = requestAnimationFrame(step);
            else this.#moving = false;
        };
        step();
    }

    /** `from` is where the movement began: what grows or shrinks is laid out once, at its largest. */
    #show(now: ReadonlyMap<Match, Piece>, from: ReadonlyMap<Match, Piece>): void {
        this.#now = now;
        for (const [match, piece] of now) {
            const { element, sides } = match;
            const seen = this.#isSeen(piece);
            if (!seen) {
                if (element.getAttribute('hidden') !== 'until-found') hide(element);
                continue;
            }
            if (element.hasAttribute('hidden')) {
                element.hidden = false; // the page's own, too
                release(element);
            }
            for (const [index, tag] of piece.tags.entries()) {
                const ends = [from.get(match)?.tags[index] ?? tag, this.#laid.pieces.get(match)?.tags[index] ?? tag];
                this.#put(partsOf(sides[index] as Side), piece, tag, Math.max(...ends.map(({ size }) => size)), Math.max(...ends.map(({ scoreSize }) => scoreSize)));
            }
        }
        this.#paint();
    }

    #isSeen({ x, y, inner, outer, span }: Piece): boolean {
        const { width, height } = this.#size;
        const corner = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
        return outer > 1 && span > 0.05 && inner < corner && x - outer < width && x + outer > 0 && y - outer < height;
    }

    #put([side, image, score]: Parts, { x, y }: Piece, tag: Tag, largest: number, largestScore: number): void {
        const dx = tag.radius * Math.sin(tag.angle * RADIAN);
        const dy = -tag.radius * Math.cos(tag.angle * RADIAN);
        const reach = Math.max(80, tag.size * 4);
        const { width, height } = this.#size;
        const seen = tag.size > 0.5 && x + dx > -reach && x + dx < width + reach && y + dy > -reach && y + dy < height + reach;
        if (!seen) {
            side.style.transform = 'scale(0)';
            return;
        }
        const scale = tag.size / largest;
        resize(image ?? side, largest);
        const flip = `${tag.over.toFixed(3)} * var(--klados-flip, 180deg)`;
        side.style.transform = `translate(${(x + dx).toFixed(2)}px,${(y + dy).toFixed(2)}px) rotate(calc(${tag.turn.toFixed(2)}deg + ${flip})) scale(${scale.toFixed(4)})`;
        if (!score || !largestScore) return;
        // The score belongs to its player's element: it is turned back first, then placed from there.
        const sx = tag.scoreRadius * Math.sin(tag.scoreAngle * RADIAN) - dx;
        const sy = -tag.scoreRadius * Math.cos(tag.scoreAngle * RADIAN) - dy;
        resize(score, largestScore);
        score.style.transform = `rotate(calc(${(-tag.turn).toFixed(2)}deg - ${flip})) translate(${(sx / scale).toFixed(2)}px,${(sy / scale).toFixed(2)}px) rotate(${tag.scoreTurn.toFixed(2)}deg) scale(${(tag.scoreSize / largestScore / scale).toFixed(4)})`;
    }

    /** The match under the pointer, and the one that has the keyboard's focus. */
    #mark(): void {
        const shape = (marked: Element | undefined): string => {
            const [, piece] = [...this.#now].find(([{ element }]) => element === marked) ?? [];
            return piece && this.#isSeen(piece) ? slice(piece, 0) + slice(piece, 1) : '';
        };
        this.#find('.over').setAttribute('d', shape(this.#hover));
        this.#find('.focus').setAttribute('d', shape(this.#focus));
    }

    #paint(): void {
        const slices = { lost: '', won: '' };
        const lines = new Map<string, string>();
        for (const [match, piece] of this.#now) {
            if (!this.#isSeen(piece)) continue;
            const winner = this.#laid.pieces.get(match)?.winner;
            for (const index of [0, 1]) slices[winner === 1 - 2 * index ? 'won' : 'lost'] += slice(piece, index);
            const next = match.next && this.#now.get(match.next);
            const gap = piece.inner - piece.reach;
            if (!match.next || !next || gap <= 4 || !this.#isSeen(next)) continue;
            const share = (Math.min(1, (gap - 4) / 8) * Math.min(1, piece.line * 3)).toFixed(2); // a line grows from nothing
            const end = middleOf(
                next,
                match.next.sides.findIndex(({ from }) => from === match),
            );
            lines.set(share, `${lines.get(share) ?? ''}${line(piece, end)}`);
        }
        for (const [name, shapes] of Object.entries(slices)) this.#find(`.${name}`).setAttribute('d', shapes);
        this.#mark();
        const group = this.#find('.lines');
        while (group.childElementCount < lines.size) group.append(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
        const drawn = [...lines];
        for (const [index, path] of [...group.children].entries()) {
            const [share, shape] = drawn[index] ?? ['0', ''];
            path.setAttribute('d', shape);
            (path as SVGPathElement).style.setProperty('--_share', share);
        }
    }
}

type Parts = readonly [side: HTMLElement, image: HTMLImageElement | null, score: HTMLElement | null];

/** An origin may stand deeper than the side it belongs to. */
function partsOf({ element }: Side): Parts {
    const side = element.closest('[data-match] > *') as HTMLElement;
    return [side, side.querySelector<HTMLImageElement>(':scope > img:not([data-place])'), side.querySelector<HTMLElement>(':scope > [data-place="right"]')];
}

function resize({ style }: HTMLElement, size: number): void {
    const own = `${size.toFixed(2)}px`;
    if (style.getPropertyValue('--_size') !== own) style.setProperty('--_size', own);
}

declare global {
    interface HTMLElementTagNameMap {
        'klados-single-circle': KladosSingleCircle;
    }
}

define('klados-single-circle', KladosSingleCircle);
