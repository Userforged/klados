import type { Reading } from '../reading/page.ts';

export interface Screen extends Reading {
    /** How many columns the scroll may reach: those of the side on screen. */
    readonly columns: number;
    /** The first column on screen. */
    readonly first: number;
    /** How many columns are on screen. */
    readonly count: number;
    /** One match at a time. */
    readonly alone: boolean;
    /** The column after the last one laid out: one more than the screen shows is ready for the next gesture. */
    readonly end: number;
}

/** The side and the group a match on screen stands in, from 0. */
export type GroupOf = (element: HTMLElement) => readonly [side: number, group: number];

/** On screen while there is nothing to draw. */
export const NOTHING: Screen = { matches: [], rounds: [], sides: new Map(), columns: 0, first: 0, count: 1, alone: true, end: 0 };

/** One step of the zoom. */
export interface Level {
    /** How many rounds show. */
    readonly count: number;
    /** One match of a round, instead of as many as the frame holds. */
    readonly alone: boolean;
    /** Everything that stands in these rounds at once, however small the matches: else, one group at least, of one side. */
    readonly far: boolean;
}

/** Short of the whole bracket, a side shows no more columns than its own. */
export function crop(reading: Reading, { count: most, alone, whole }: Level & { readonly whole?: boolean }, first: number, side: number = reading.columns): Screen {
    const count = whole ? most : Math.min(most, side);
    const columns = Math.max(side, count);
    const start = Math.max(0, Math.min(first, columns - count));
    return { ...reading, columns, first: start, count, alone, end: Math.min(columns, start + count + 1) };
}
