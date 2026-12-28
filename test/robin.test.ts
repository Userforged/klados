import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WrittenMatch } from '../src/reading/competition.ts';
import { type Meeting, type Player, type Pool, rank } from '../src/reading/ranking.ts';
import { cells } from '../src/robin/crosstable.ts';

const NAMES = ['Goku', 'Batman', 'Pikachu', 'Frieren', 'Mario', 'Link', 'Samus', 'Kirby'];

/** The same pools at each run. */
function random(seed: number): (below: number) => number {
    let state = seed;
    return (below) => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return Math.floor((state / 2 ** 32) * below);
    };
}

/** Each pair meets from no time to two times more than said, at either home, in any order of the page. */
function pool(next: (below: number) => number, times: number): Pick<Pool, 'players' | 'meetings'> {
    const players = NAMES.slice(0, 2 + next(NAMES.length - 1)).map((id) => ({ id }) as Player);
    const meetings: Meeting[] = [];
    for (const [index, one] of players.entries()) {
        for (const other of players.slice(index + 1)) {
            for (let count = next(times + 3); count > 0; count--) {
                const match = { players: next(2) ? [one, other] : [other, one] } as unknown as Meeting;
                meetings.splice(next(meetings.length + 1), 0, match);
            }
        }
    }
    return { players, meetings };
}

test('B1: each match stands in the cells the contract says, beside the places still to play', () => {
    const next = random(3);
    for (let run = 0; run < 2000; run++) {
        const times = 1 + next(4);
        const isHome = next(2) === 1;
        const drawn = pool(next, times);

        const table = cells(drawn, times, isHome);

        for (const row of drawn.players) {
            const columns = drawn.players.filter((player) => player !== row);
            assert.deepEqual([...(table.get(row)?.keys() ?? [])], columns);
            for (const column of columns) {
                const where = `run ${run}, ${row.id} against ${column.id}, meetings=${times}${isHome ? ', home-away' : ''}`;
                const written = drawn.meetings.filter(({ players }) => players.includes(row) && players.includes(column));
                const here = written.filter(({ players }) => !isHome || players[0] === row);
                // Half of the meetings, rounded up, is all a row hosts.
                const most = isHome ? (times + (times % 2)) / 2 : times;
                let open = 0;
                while (written.length + open < times && here.length + open < most) open++;

                const cell = table.get(row)?.get(column);

                assert.deepEqual(cell?.meetings, here, where);
                assert.equal(cell?.open, open, where);

                const there = written.length - here.length;
                const back = table.get(column)?.get(row)?.open ?? 0;
                if (!isHome) assert.equal(here.length + open, Math.max(times, written.length), where);
                // With an odd number, the two rows may still each host the last one: see CONTRACT.md § 9.
                else if (here.length <= most && there <= most && (times % 2 === 0 || Math.max(here.length, there) === most))
                    assert.equal(written.length + open + back, Math.max(times, written.length), where);
            }
        }
    }
});

/** A match as read: home and away, a bye (a side that names nobody), a draw, or no result yet. */
function match(next: (below: number) => number, players: readonly Player[]): WrittenMatch {
    const home = next(players.length);
    const away = (home + 1 + next(players.length - 1)) % players.length;
    const isBye = next(8) === 0;
    const result = next(4); // home, away, draw, still to play
    const sides = [players[home]?.id, isBye ? undefined : players[away]?.id].map((player, side) => ({ player, won: result === side }));
    return { sides, isDraw: result === 2 } as unknown as WrittenMatch;
}

/** In tenths, so that the plain count adds whole numbers. */
const WORTH = [undefined, [30, 10, 0], [20, 10, 0], [3, 1, 0], [10, 5, -10], [10, 1, 0]] as const;

test('B2: the ranking drawn from the results is that of a plain count, equal players 1, 1, 3', () => {
    const next = random(30);
    for (let run = 0; run < 3000; run++) {
        const players = NAMES.slice(0, 2 + next(NAMES.length - 1)).map((id) => ({ id }) as Player);
        const matches = Array.from({ length: next(20) }, () => match(next, players));
        const worth = WORTH[next(WORTH.length)];
        const counted = players.map(({ id }) => {
            const own = matches.filter(({ sides, isDraw }) => (isDraw || sides.some(({ won }) => won)) && sides.some(({ player }) => player === id));
            const won = own.filter(({ sides }) => sides.some((side) => side.won && side.player === id)).length;
            const drawn = own.filter(({ isDraw }) => isDraw).length;
            const lost = own.length - won - drawn;
            const points = worth ? won * worth[0] + drawn * worth[1] + lost * worth[2] : 0;
            return { id, won, lost, points, figures: [own.length, won, drawn, lost, ...(worth ? [points / 10] : [])].map(String) };
        });
        const above = (one: (typeof counted)[number], other: (typeof counted)[number]): boolean =>
            worth ? one.points > other.points : one.won > other.won || (one.won === other.won && one.lost < other.lost);
        const expected = counted
            .map((own) => ({ id: own.id, rank: 1 + counted.filter((other) => above(other, own)).length, figures: own.figures }))
            .sort((a, b) => a.rank - b.rank);

        const { columns, standings } = rank(players, matches, worth?.map((tenths) => tenths / 10) as [number, number, number] | undefined);

        const where = `run ${run}, points ${worth ?? 'none'}`;
        assert.deepEqual(
            columns.map(({ figure }) => figure),
            ['played', 'won', 'drawn', 'lost', ...(worth ? ['points'] : [])],
            where,
        );
        assert.deepEqual(
            standings.map(({ player, rank: place, figures }) => ({ id: player.id, rank: place, figures })),
            expected,
            where,
        );
    }
});
