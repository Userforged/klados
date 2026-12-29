import type { Figure } from '../reading/ranking.ts';

/** What a table says by itself: its headings, and a match to play. */
export type Word = Figure | 'rank' | 'player' | 'open';

/** As it shows, and in full for screen readers. */
export type Form = 'short' | 'label';

export const WORDS: Readonly<Record<Word, Readonly<Record<Form, string>>>> = {
    rank: { short: '#', label: 'Rank' },
    player: { short: '', label: 'Player' },
    played: { short: 'P', label: 'Played' },
    won: { short: 'W', label: 'Won' },
    drawn: { short: 'D', label: 'Drawn' },
    lost: { short: 'L', label: 'Lost' },
    points: { short: 'Pts', label: 'Points' },
    open: { short: '', label: 'To play' },
};
