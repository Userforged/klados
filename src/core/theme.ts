import type { Point } from './motion.ts';

/** The points a line goes through. */
export type Line = readonly Point[];

// REFACTOR-WHEN: a second theme redraws the match box, the font or the lit edge.
// All three are settings of the contract, the same in both brackets: with a single theme, nothing tells what a theme would change there.
/** How a drawing looks, and what one can press in it: HTML, CSS and choices, never a script. `<button data-go="right" aria-label="Next round">` is enough, the engine does the rest. */
export interface Theme {
    /** Added to the CSS of the shadow root. */
    readonly css?: string;
    /** Before the frame, and after it. */
    readonly above?: string;
    readonly below?: string;
    /** Beside a match: towards the one a player comes from, and the one the winner plays next. Only when it is off screen. */
    readonly arrows?: {
        readonly back: string;
        readonly forward: string;
        /** How far from the box a line begins or ends, in pixels, to leave them room. */
        readonly reach: number;
    };
    /** What a press in the frame does in the furthest view: `aim` zooms back on that spot, to the level its side opens at. Nothing by default. */
    readonly farPress?: 'aim';
    /** The path of one line. */
    readonly stroke?: (line: Line, radius: number) => string;
}

/** Straight from point to point, corners rounded. */
export function stroke(line: Line, radius: number): string {
    const steps = line.map((corner, index) => {
        const last = line[index - 1];
        if (!last) return `M${corner.x} ${corner.y}`;
        const next = line[index + 1] ?? corner;
        const before = Math.hypot(corner.x - last.x, corner.y - last.y);
        const after = Math.hypot(next.x - corner.x, next.y - corner.y);
        const bend = Math.min(radius, before, after / 2);
        const towards = (end: Point, length: number): string => {
            const share = length && bend / length;
            return `${corner.x + (end.x - corner.x) * share} ${corner.y + (end.y - corner.y) * share}`;
        };
        return `L${towards(last, before)}Q${corner.x} ${corner.y} ${towards(next, after)}`;
    });
    return steps.join('');
}
