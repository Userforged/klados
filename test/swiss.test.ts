import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Player, SwissRound } from '../src/reading/ranking.ts';
import { cells } from '../src/swiss/standings.ts';

test('B1: each player has in each round their matches and theirs only, seen from their side', () => {
    const players = ['Goku', 'Batman', 'Pikachu', 'Frieren', 'Mario'].map((id) => ({ id }) as Player);
    const written = [
        ['Goku* Batman', 'Pikachu=Frieren', 'Mario* bye'],
        ['Goku* Pikachu', 'Frieren Mario'],
    ];
    const side = (name: string) => ({ player: name === 'bye' ? undefined : name.replace('*', ''), won: name.endsWith('*') });
    const rounds = written.map((round) => ({ matches: round.map((match) => ({ sides: match.split(/[ =]/).map(side), isDraw: match.includes('=') })) }) as unknown as SwissRound);

    const table = [...cells({ players, rounds })].map(([{ id }, own]) =>
        [id, ...own.map((round) => round.map(({ other, result }) => `${other.player ?? 'bye'} ${result ?? 'open'}`).join(' + '))].join(', '),
    );

    assert.equal(
        table.join('; '),
        'Goku, Batman won, Pikachu won; Batman, Goku lost, ; Pikachu, Frieren drawn, Goku lost; Frieren, Pikachu drawn, Mario open; Mario, bye won, Frieren open',
    );
});
