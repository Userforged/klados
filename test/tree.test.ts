import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WrittenMatch, WrittenRound } from '../src/reading/competition.ts';
import { tree } from '../src/reading/tree.ts';

/**
 * Lines found, against « 5 L2 pikachu* l4 = l3 - »: match 5, second round of the losers' side, won by Pikachu,
 * the other side written as the loser of match 4; then what each side comes from.
 */
function check(page: string): void {
    const rounds = new Map<string, WrittenRound>();
    const expected: string[] = [];
    const matches = page
        .trim()
        .split('\n')
        .map((line): WrittenMatch => {
            const [written = '', from] = line.trim().split(' = ');
            const [id = '', place = '', ...sides] = written.split(' ');
            expected.push(`${id} = ${from}`);
            const round = rounds.get(place) ?? { rank: place.slice(1), section: place.startsWith('L') ? 'losers' : undefined, title: undefined };
            rounds.set(place, round);
            return { element: { dataset: { match: id } } as unknown as HTMLElement, id, round, sides: sides.map(side), isDraw: false };
        });
    const drawn = tree({ rounds: [...rounds.values()], matches }, ['losers'], new Set()).matches.map(
        ({ element, sides }) => `${element.dataset.match} = ${sides.map(({ from, lost }) => (from ? `${lost ? 'l' : 'w'}${from.element.dataset.match}` : '-')).join(' ')}`,
    );
    assert.deepEqual(drawn, expected);
}

function side(written: string): WrittenMatch['sides'][number] {
    const [, way, match] = /^([wl])(\d)$/.exec(written) ?? [];
    const origin = match === undefined ? undefined : { match, lost: way === 'l' };
    return { element: {} as HTMLElement, player: origin ? undefined : written.replace('*', ''), origin, score: '', won: written.endsWith('*') };
}

test('B1: a player comes from their match before, on the first day by the origin written', () => {
    check(`1 W1 goku* batman = - -
           2 W1 pikachu* frieren = - -
           3 W2 goku pikachu = w1 w2
           4 W2 batman frieren = l1 l2`);
    check(`1 W1 goku* batman = - -
           2 W1 pikachu frieren = - -
           3 W2 goku w2 = w1 w2
           4 W2 batman l2 = l1 l2`);
});

test("B1: a double elimination goes down, along the losers' side, and back up for one or two grand finals", () => {
    check(`1 W1 goku* batman = - -
           2 W1 pikachu* frieren = - -
           3 W2 goku* pikachu = w1 w2
           4 L1 batman* frieren = l1 l2
           5 L2 pikachu* batman = l3 w4
           6 W3 goku pikachu* = w3 w5
           7 W4 pikachu goku = w6 l6`);
    check(`1 W1 goku* batman = - -
           2 L1 batman pikachu = l1 l3
           3 W2 goku* pikachu = w1 -`);
    // Frieren enters by the losers' side.
    check(`1 W1 goku* batman = - -
           2 L1 frieren* batman = - l1
           3 W2 goku frieren = w1 w2`);
    // Pikachu won the last match of the losers' side, and goes back to the final from there only.
    check(`1 W1 goku* batman = - -
           2 W3 pikachu goku* = - w1
           3 L1 pikachu* batman = l2 l1
           4 W4 goku pikachu = w2 w3`);
});

test('B1: an origin written takes its result, whoever else claims it', () => {
    check(`1 W1 goku* batman = - -
           2 W2 w1 goku = w1 -`);
});

test('B1: a result missing gives no line, never a wrong one', () => {
    check(`1 W1 goku batman = - -
           2 W1 pikachu* frieren = - -
           3 W2 goku pikachu = - w2
           4 W2 batman frieren = - l2`);
    check(`1 W1 goku* batman = - -
           2 W1 pikachu* frieren = - -
           3 W2 goku pikachu = w1 w2
           4 L1 batman* frieren = l1 l2
           5 L2 pikachu* batman = - w4
           6 W3 goku pikachu = - -`);
    check(`1 W1 goku batman = - -
           2 L1 batman* pikachu = - -
           3 W2 goku* batman = - -`);
});
