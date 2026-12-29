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

test('B2: the ranking counts what is over, draws and byes included, and equal players share a rank: 1, 2, 3, 3, 5', () => {
    const players = ['Goku', 'Batman', 'Pikachu', 'Frieren', 'Zelda'].map((id) => ({ id }) as Player);
    const matches = ['Goku* Batman', 'Goku* bye', 'Batman* Pikachu', 'Pikachu* Frieren', 'Goku=Frieren', 'Batman Frieren', 'Zelda* Frieren'].map((written) => {
        const sides = written.split(/[ =]/).map((side) => ({ player: side === 'bye' ? undefined : side.replace('*', ''), won: side.endsWith('*') }));
        return { sides, isDraw: written.includes('=') } as unknown as WrittenMatch;
    });
    const table = (worth?: [number, number, number]): string[] =>
        rank(players, matches, worth).standings.map(({ player, rank: place, figures }) => [place, player.id, ...figures].join(' '));

    assert.deepEqual(table(), ['1 Goku 3 2 1 0', '2 Zelda 1 1 0 0', '3 Batman 2 1 0 1', '3 Pikachu 2 1 0 1', '5 Frieren 3 0 1 2']);
    assert.deepEqual(table([1, 0.5, 0.5]), ['1 Goku 3 2 1 0 2.5', '2 Batman 2 1 0 1 1.5', '2 Pikachu 2 1 0 1 1.5', '2 Frieren 3 0 1 2 1.5', '5 Zelda 1 1 0 0 1']);
});
