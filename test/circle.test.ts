import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Match, Round, Side } from '../src/reading/page.ts';
import { type Arrangement, arrange, between, height, type Ink, line, type Piece, type Scene, slice, type Wheel, wheel } from '../src/single/circle/wheel.ts';
import { rounds } from './brackets.js';

const RADIAN = Math.PI / 180;
/** The height of the buttons above the circle. */
const BAR = 52;
const SIZES: readonly [width: number, size: number][] = [
    [300, 300],
    [390, 390],
    [1200, 700],
];
const NAMES: Ink = { width: 3, height: 1, image: false, won: false };
const FLAGS: Ink = { width: 60, height: 40, image: true, won: false };

const column = (index: number): Round => ({ rank: index + 1, section: undefined, title: undefined, matches: [], column: index });

/** A side is the match its player comes from, or else whether they are there as a loser. */
function match(page: Match[], index: number, entries: (Match | boolean)[], lost: Match[] = []): Match {
    const sides: Side[] = entries.map((entry, at) => {
        const element = {} as Element;
        if (typeof entry !== 'boolean') return { element, lost: false, from: entry };
        return lost[at] ? { element, lost: true, from: lost[at] } : { element, lost: entry };
    });
    const feeders = entries.filter((entry) => typeof entry !== 'boolean');
    const made: Match = { element: {} as HTMLElement, round: column(index), column: index, sides, feeders };
    page.push(made);
    for (const feeder of feeders) feeder.next = made;
    return made;
}

interface Written {
    rank: number;
    matches: { id: string; sides: { winnerOf?: string; loserOf?: string }[] }[];
}

function complete(players: number): Match[] {
    const page: Match[] = [];
    const byId = new Map<string, Match>();
    for (const { rank, matches } of rounds(players, { third: players > 3 }) as Written[]) {
        for (const { id, sides } of matches) {
            const entries = sides.map(({ winnerOf, loserOf }) => (winnerOf ? (byId.get(winnerOf) as Match) : loserOf !== undefined));
            const lost = sides.map(({ loserOf }) => byId.get(loserOf ?? '') as Match);
            byId.set(id, match(page, rank - 1, entries, lost));
        }
    }
    return page;
}

function seeded(): () => number {
    let seed = 7;
    return () => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648;
    };
}

/** Uneven trees, players who enter late, several last matches, matches for places in any number. */
function irregular(random: () => number): Match[] {
    const pick = (below: number): number => Math.floor(random() * below);
    const columns = 2 + pick(5);
    const page: Match[] = [];
    const tree = (index: number, chance: number, lost: boolean): Match => {
        const entries = [0, 1].map(() => (index > 0 && random() < chance ? tree(random() < 0.25 ? pick(index) : index - 1, chance * 0.95, lost) : lost));
        return match(page, index, entries);
    };
    for (let i = 0, trees = 1 + (random() < 0.3 ? pick(3) : 0); i < trees; i++) tree(i ? pick(columns) : columns - 1, 0.9, false);
    for (let i = 0, trees = random() < 0.4 ? pick(5) : 0; i < trees; i++) tree(pick(columns), 0.4, true);
    return page;
}

const irregulars = (count: number): Match[][] => {
    const random = seeded();
    return Array.from({ length: count }, () => irregular(random));
};

const sceneOf = (width: number, size: number, centre?: Match, shown = Infinity): Scene => ({ centre, rounds: shown, width, height: BAR + size, size, scores: Infinity });

/** Each match as centre, the whole circle included, with each number of rounds. */
function* scenes(matches: Match[], width: number, size: number, inkOf: (player: number) => Ink): Generator<{ scene: Scene; laid: Arrangement; around: Wheel; name: string }> {
    const around = wheel(matches);
    const players = new Map(matches.flatMap(({ sides }) => sides.map((side, player) => [side, player])));
    const ink = (side: Side): Ink => inkOf(players.get(side) as number);
    for (const centre of [undefined, ...around.seats.keys()]) {
        const { depth } = arrange(around, sceneOf(width, size, centre), ink);
        for (let shown = 1; shown <= depth; shown++) {
            const scene = sceneOf(width, size, centre, shown);
            const name = `${width}x${size}, centre ${centre ? matches.indexOf(centre) : 'none'}, ${shown} rounds`;
            yield { scene, laid: arrange(around, scene, ink), around, name };
        }
    }
}

const onRing = ({ line: drawn, span, outer }: Piece): boolean => drawn === 1 && span > 1e-6 && outer > 1e-6;

/** A point seen from the middle of a match's ring: its distance, and how many degrees it is beside this player's half. */
function polar(piece: Piece, player: number, x: number, y: number): { radius: number; beside: number } {
    const radius = Math.hypot(x - piece.x, y - piece.y);
    const quarter = piece.span / 4;
    const away = Math.atan2(x - piece.x, piece.y - y) / RADIAN - piece.from - quarter * (1 + 2 * player);
    return { radius, beside: Math.max(0, Math.abs(((((away + 180) % 360) + 360) % 360) - 180) - quarter) };
}

/** Whether a point is in this player's half of the match, within a pixel. */
function held(piece: Piece, player: number, x: number, y: number): boolean {
    const { radius, beside } = polar(piece, player, x, y);
    return radius >= piece.inner - 1 && radius <= piece.outer + 1 && (radius < 1 || beside * RADIAN * radius <= 1);
}

/** Where each command of a path ends, and the control points of its curves. */
const points = (path: string): [number, number][] =>
    [...path.matchAll(/([MLQA])([^MLQAZ]+)/g)].flatMap(([, command, rest]) => {
        const numbers = (rest as string).trim().split(/\s+/).map(Number);
        const kept = command === 'A' ? numbers.slice(-2) : numbers;
        return Array.from({ length: kept.length / 2 }, (_, i): [number, number] => [kept[2 * i] as number, kept[2 * i + 1] as number]);
    });

function geometry(matches: Match[], width: number, size: number): string[] {
    const found = new Map<string, string>();
    for (const { scene, laid, around, name } of scenes(matches, width, size, () => NAMES)) {
        const fault = (what: string): void => {
            if (!found.has(what)) found.set(what, `${what} (${name})`);
        };
        const ring = [...laid.pieces].filter(([one, piece]) => !around.apart.includes(one) && onRing(piece));
        const spans = ring.toSorted(([, a], [, b]) => a.inner - b.inner || a.from - b.from);
        for (const [index, [, a]] of spans.entries()) {
            for (const [, b] of spans.slice(index + 1)) {
                if (b.inner >= a.outer - 1e-6) break;
                if (a.from < b.from + b.span - 1e-6 && b.from < a.from + a.span - 1e-6) fault('two matches over each other on a ring');
            }
            if (a.x !== width / 2 || a.y !== BAR + size / 2 || a.outer > size / 2 + 1e-6) fault('a match leaves the circle');
            for (const player of [0, 1]) {
                if (!points(slice(a, player)).every(([x, y]) => held(a, player, x, y))) fault('a slice leaves its half of the match');
            }
        }
        if ([...laid.pieces.values()].some(({ span, line: drawn }) => span === 0 && drawn)) fault('a match folded up keeps its line');
        for (const [one, next] of laid.pieces) {
            const index = one.next?.sides.findIndex(({ from }) => from === one) ?? -1;
            const parent = one.next && laid.pieces.get(one.next);
            // The ancestors of the match in the middle are folded into it: they hold nothing.
            if (!parent || parent.outer <= 1e-6 || around.apart.includes(one) || next.span <= 1e-6) continue;
            const start = parent.from + (parent.span / 2) * index;
            if (next.from < start - 1e-6 || next.from + next.span > start + parent.span / 2 + 1e-6) fault("a feeder outside its player's half");
        }
        if (scene.centre === undefined && laid.shown === laid.depth) {
            const places = around.apart.map((one) => laid.pieces.get(one) as Piece);
            const low = BAR + height(size, width, places.length);
            for (const [index, { x, y, outer }] of places.entries()) {
                if (Math.hypot(x - width / 2, y - BAR - size / 2) < size / 2 - 1 + outer - 0.5) fault('a match for places touches the circle');
                if (places.slice(index + 1).some((other) => Math.hypot(x - other.x, y - other.y) < outer + other.outer - 0.5)) fault('two matches for places touch');
                if (x - outer < -0.5 || x + outer > width + 0.5 || y + outer > low + 0.5) fault('a match for places leaves the view');
            }
        }
    }
    return [...found.values()];
}

test('G1: complete brackets of 2 to 128 players, on every scene, have nothing over anything else', () => {
    const found: string[] = [];
    for (let players = 2; players <= 128; players++) {
        const [width, size] = SIZES[players % SIZES.length] as [number, number];
        found.push(...geometry(complete(players), width, size).map((fault) => `${players} players: ${fault}`));
    }

    assert.deepEqual(found.slice(0, 10), []);
});

test('G1: 300 irregular brackets, on every scene, have nothing over anything else', () => {
    const found = irregulars(300).flatMap((matches, turn) => {
        const [width, size] = SIZES[turn % SIZES.length] as [number, number];
        return geometry(matches, width, size).map((fault) => `bracket ${turn}: ${fault}`);
    });

    assert.deepEqual(found.slice(0, 10), []);
});

/** How far the box of a name or an image leaves its player's half, in pixels. */
function excess(piece: Piece, player: number, ink: Ink): number {
    const tag = piece.tags[player] as Piece['tags'][number];
    const wide = ink.image ? tag.size : tag.size * ink.width;
    const high = ink.image ? (tag.size * ink.height) / ink.width : tag.size;
    const cos = Math.cos(tag.turn * RADIAN);
    const sin = Math.sin(tag.turn * RADIAN);
    let worst = 0;
    for (const dx of [-wide / 2, 0, wide / 2]) {
        for (const dy of [-high / 2, 0, high / 2]) {
            const x = piece.x + tag.radius * Math.sin(tag.angle * RADIAN) + dx * cos - dy * sin;
            const y = piece.y - tag.radius * Math.cos(tag.angle * RADIAN) + dx * sin + dy * cos;
            const { radius, beside } = polar(piece, player, x, y);
            worst = Math.max(worst, radius - piece.outer, piece.inner - radius, radius * Math.sin(Math.min(90, beside) * RADIAN));
        }
    }
    return worst;
}

const INKS: Record<string, Ink | [Ink, Ink]> = {
    'a short name': { ...NAMES, width: 0.6 },
    'a name': NAMES,
    'a name of twelve letters': { ...NAMES, width: 7.2 },
    'a very long name': { ...NAMES, width: 40 },
    'a flag': FLAGS,
    'a tall image': { ...FLAGS, width: 20, height: 100 },
    'a wide image': { ...FLAGS, width: 400, height: 20 },
    'a flag against a name': [FLAGS, NAMES],
};

test('G2: no name nor image is larger than its slice, whatever its length', () => {
    const brackets = [...[2, 3, 5, 8, 16, 33, 128].map(complete), ...irregulars(25)];
    const found: string[] = [];
    for (const [kind, ink] of Object.entries(INKS)) {
        const inkOf = (player: number): Ink => (Array.isArray(ink) ? ink[player] : ink) as Ink;
        let worst = 0;
        let where = '';
        for (const [turn, matches] of brackets.entries()) {
            for (const [width, size] of SIZES) {
                for (const { laid, around, name } of scenes(matches, width, size, inkOf)) {
                    const whole = laid.pieces;
                    for (const [one, piece] of whole) {
                        if (piece.span <= 1e-6 || !(onRing(piece) || around.apart.includes(one))) continue;
                        for (const player of [0, 1]) {
                            const by = excess(piece, player, inkOf(player));
                            if (by > worst)
                                [worst, where] = [by, `bracket ${turn}, ${name}, ring ${piece.inner.toFixed(0)}-${piece.outer.toFixed(0)}, span ${piece.span.toFixed(1)}`];
                        }
                    }
                }
            }
        }
        if (worst > 1) found.push(`${kind}: ${worst.toFixed(1)} px out (${where})`);
    }

    assert.deepEqual(found, []);
});

const finite = (value: unknown): boolean => (typeof value === 'number' ? Number.isFinite(value) : Object.values(value as object).every(finite));

test("G3: halfway through a movement every number is finite, and a line ends on the next match's slice", () => {
    const found = new Set<string>();
    for (const [turn, matches] of [...[2, 5, 16, 33].map(complete), ...irregulars(60)].entries()) {
        const [width, size] = SIZES[turn % SIZES.length] as [number, number];
        const all = [...scenes(matches, width, size, () => FLAGS)];
        for (const [index, to] of all.entries()) {
            const from = all[(index * 7 + 3) % all.length] as (typeof all)[number];
            const now = new Map([...to.laid.pieces].map(([one, goal]) => [one, between(from.laid.pieces.get(one) as Piece, goal, 0.5)]));
            const where = `bracket ${turn}, from ${from.name} to ${to.name}`;
            for (const [one, piece] of now) {
                if (!finite(piece) || /NaN|Infinity/.test(`${slice(piece, 0)}${slice(piece, 1)}`)) found.add(`not finite: ${where}`);
                const next = one.next && now.get(one.next);
                if (!next || piece.inner - piece.reach <= 4) continue;
                const player = (one.next as Match).sides.findIndex(({ from: feeder }) => feeder === one);
                const path = line(piece, next.from + (next.span / 4) * (1 + 2 * player));
                if (/NaN|Infinity/.test(path)) found.add(`not finite: ${where}`);
                const [x, y] = points(path).at(-1) as [number, number];
                if (Math.abs(polar(next, player, x, y).radius - next.outer) > 1 || !held(next, player, x, y)) found.add(`a line beside its slice: ${where}`);
            }
        }
    }

    assert.deepEqual([...found].slice(0, 5), []);
});

test('G4: beside the match in the middle, a rounding leaves no slice', () => {
    const page: Match[] = [];
    const last = Array.from({ length: 7 }, () => match(page, 1, [match(page, 0, [false, false]), match(page, 0, [false, false])]));

    for (const centre of last) {
        const { pieces } = arrange(wheel(page), sceneOf(700, 700, centre), () => FLAGS);
        assert.equal([...pieces.values()].filter(({ span }) => span > 0).length, 3);
    }
});
