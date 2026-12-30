import type { Figure } from '../reading/ranking.ts';

/** What a table says by itself. */
export type Word = Figure | 'rank' | 'player' | 'open' | 'record' | 'round' | 'qualified' | 'eliminated' | 'pages' | 'size' | 'up' | 'down';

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
    record: { short: 'Record', label: 'Record' },
    round: { short: 'R', label: 'Round' },
    qualified: { short: '', label: 'Qualified' },
    eliminated: { short: '', label: 'Eliminated' },
    pages: { short: 'of', label: 'Pagination' },
    size: { short: 'Show', label: 'Matches per page' },
    up: { short: 'Previous', label: 'Previous page' },
    down: { short: 'Next', label: 'Next page' },
};
