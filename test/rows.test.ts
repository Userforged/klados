import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Match, Round, Side } from '../src/core.ts';
import { forPlaces, rows } from '../src/single/bracket.ts';

const column = (index: number, title = false): Round => ({ rank: index + 1, title: title ? ({} as HTMLElement) : undefined, matches: [], column: index });

function match(page: Match[], round: Round, feeders: Match[] = [], lost = false): Match {
    const sides = [0, 1].map((index) => {
        const from = feeders[index];
        return from ? { element: {} as Element, lost: false, from } : { element: {} as Element, lost };
    });
    const made: Match = { element: {} as HTMLElement, round, column: round.column, sides, feeders };
    round.matches.push(made);
    page.push(made);
    for (const feeder of feeders) feeder.next = made;
    return made;
}

function faults(matches: Match[], first: number, count: number): string[] {
    const { at, groups, pitch } = rows({ matches, first, count });
    const top = (of: Match): number => at.get(of) ?? Number.NaN;
    const onScreen = (of: number): boolean => of < first + count;
    const found: string[] = [];
    const spans: [number, number, string][][] = [];
    const hold = (index: number, from: number, to: number, kind: string): void => {
        spans[index] ??= [];
        spans[index].push([from, to, kind]);
    };
    const held = new Set<number>();
    const remaining = matches.filter((other) => other.column >= first);
    for (const one of remaining) {
        const row = top(one);
        if (!Number.isInteger(row) || row < 0) found.push('no position');
        hold(one.column, row, row + 2, 'match');
        if (one.round.title && row === Math.min(...one.round.matches.map(top))) hold(one.column, row - 1, row, 'title');
        for (let index = one.column + 1; index < (one.next?.column ?? 0); index++) hold(index, row + 0.9, row + 1.1, 'line');
        if (!onScreen(one.column)) continue;
        if (row + 2 > groups * pitch) found.push('match outside the drawing');
        if (Math.floor(row / pitch) !== Math.floor((row + 1) / pitch)) found.push('match cut by the next group');
        held.add(Math.floor(row / pitch));
        const fed = one.feeders.filter((feeder) => feeder.column >= first);
        if (fed.length && Math.abs(fed.reduce((sum, feeder) => sum + top(feeder), 0) / fed.length - row) > 1e-9) found.push('match off the mean of its feeders');
        const [upper, lower] = fed;
        if (upper && lower && top(upper) >= top(lower)) found.push('first side not fed from above');
        if (forPlaces(one) && remaining.some((other) => !forPlaces(other) && other.column === one.column && top(other) + 2 > row))
            found.push('match for places not under the bracket');
    }
    if (count === 1) {
        const column = remaining.filter((one) => one.column === first);
        const group = (one: Match): number => Math.floor(top(one) / pitch);
        if (new Set(column.map(group)).size !== column.length) found.push('match alone on screen shares its group');
        if (column.some((one) => forPlaces(one) && column.some((other) => !forPlaces(other) && group(other) >= group(one)))) found.push('match for places not after the others');
        if (column.some((one) => Math.abs(top(one) + 1 - (group(one) + 0.5) * pitch) > 1e-9)) found.push('match alone on screen off the middle of its group');
    }
    // A round without any match may be alone on screen.
    if (held.size) for (let group = 0; group < groups; group++) if (!held.has(group)) found.push('group without a match');
    // A line may cross a match of a column not yet on screen, but no two matches may ever overlap.
    spans.forEach((all, index) => {
        const spanned = onScreen(index) ? all : all.filter(([, , kind]) => kind === 'match');
        spanned.sort(([a], [b]) => a - b);
        for (const [position, [from, , kind]] of spanned.entries()) {
            for (const [, to, other] of spanned.slice(0, position)) if (from < to - 1e-9) found.push(`${kind} over ${other}`);
        }
    });
    return found;
}

function everyView(matches: Match[]): Record<string, string> {
    const columns = Math.max(...matches.map((one) => one.column)) + 1;
    const bad: Record<string, string> = {};
    for (let count = 1; count <= columns; count++) {
        for (let first = 0; first <= columns - count; first++) {
            for (const fault of faults(matches, first, count)) bad[fault] ??= `first ${first}, count ${count}`;
        }
    }
    return bad;
}

function randomBracket(random: () => number): Match[] {
    const pick = (below: number): number => Math.floor(random() * below);
    const columns = 2 + pick(5);
    const page: Match[] = [];
    const tree = (index: number, chance: number, lost: boolean): Match => {
        const feeders: Match[] = [];
        if (index > 0) {
            for (let side = 0; side < 2; side++) {
                if (random() < chance) feeders.push(tree(random() < 0.25 ? pick(index) : index - 1, chance * 0.95, lost));
            }
        }
        return match(page, column(index, lost && random() < 0.6), feeders, lost);
    };
    for (let i = 0, trees = 1 + (random() < 0.3 ? pick(3) : 0); i < trees; i++) tree(i ? pick(columns) : columns - 1, 0.9, false);
    for (let i = 0, trees = pick(4); i < trees; i++) tree(1 + pick(columns - 1), 0.5, true);
    return page;
}

test('B1: 1,500 random brackets have no fault on screen, on every view', () => {
    let seed = 7;
    const random = (): number => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648;
    };
    const bad: Record<string, string> = {};
    for (let bracket = 0; bracket < 1500; bracket++) {
        for (const [fault, view] of Object.entries(everyView(randomBracket(random)))) bad[fault] ??= `bracket ${bracket}, ${view}`;
    }

    assert.deepEqual(bad, {});
});

test('B1: fifth and seventh places stand under the bracket', () => {
    const page: Match[] = [];
    const [quarters, semis, finals] = [column(0), column(1), column(2)];
    const [low, fifths, sevenths] = [column(1, true), column(2, true), column(2, true)];
    const enter = (): Match => match(page, quarters);
    const final = match(page, finals, [match(page, semis, [enter(), enter()]), match(page, semis, [enter(), enter()])]);
    const third = match(page, column(2, true), [], true);
    const [a, b] = [match(page, low, [], true), match(page, low, [], true)];
    const fifth = match(page, fifths, [a, b]);
    const seventh = match(page, sevenths, [], true);

    assert.deepEqual(everyView(page), {});
    assert.deepEqual([final, third, a, b, fifth, seventh].map(forPlaces), [false, true, true, true, true, true]);
});

test('B1: a match with a single loser stays in the bracket', () => {
    const page: Match[] = [];
    const beaten = match(page, column(1), [], true);
    const [one] = beaten.sides;

    assert.equal(forPlaces({ ...beaten, sides: [one as Side, { element: {} as Element, lost: false }] }), false);
});

test('B1: several last matches are one group each, in the order of the page', () => {
    const page: Match[] = [];
    const [first, second] = [column(0), column(1)];
    const upper = match(page, second, [match(page, first), match(page, first)]);
    const lower = match(page, second, [match(page, first), match(page, first)]);

    const { at, groups } = rows({ matches: page, first: 0, count: 2 });

    assert.deepEqual(everyView(page), {});
    assert.equal(groups, 2);
    assert.ok(Number(at.get(upper)) < Number(at.get(lower)));
});
