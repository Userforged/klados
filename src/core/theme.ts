import type { Point } from './motion.ts';

/** The points a line goes through. */
export type Line = readonly Point[];

// REFACTOR-WHEN: a second theme redraws the match box, the font or the lit edge.
// All three are settings of the contract, the same in every drawing: with a single theme, nothing tells what a theme would change there.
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
    /** What a press in the frame does in the furthest view: `aim` zooms back to 100 % on that spot. Nothing by default. */
    readonly farPress?: 'aim';
    /** The path of one line. */
    readonly stroke?: (line: Line, radius: number) => string;
}

/** Straight from point to point, corners rounded. */
export function stroke([start, ...points]: Line, radius: number): string {
    let last = start as Point;
    let path = `M${last.x} ${last.y}`;
    points.forEach((corner, index) => {
        const next = points[index + 1] ?? corner;
        const before = Math.hypot(corner.x - last.x, corner.y - last.y);
        const after = Math.hypot(next.x - corner.x, next.y - corner.y);
        const bend = Math.min(radius, before, after / 2);
        const at = (end: Point, length: number): string =>
            length ? `${corner.x + ((end.x - corner.x) * bend) / length} ${corner.y + ((end.y - corner.y) * bend) / length}` : `${corner.x} ${corner.y}`;
        path += `L${at(last, before)}Q${corner.x} ${corner.y} ${at(next, after)}`;
        last = corner;
    });
    return path;
}
