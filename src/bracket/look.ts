import type { Drawn } from '../components/arrows.ts';
import type { Around } from '../components/buttons.ts';
import type { stroke } from '../components/lines.ts';

// REFACTOR-WHEN: a second look redraws the match box, the font or the lit edge.
// All three are settings of the contract, the same in both brackets: with a single look, nothing tells what a look would change there.
/** How a view looks, and what one can press in it: HTML, CSS and choices, never a script. `<button data-move="right" aria-label="Next round">` is enough, the engine does the rest. */
export interface Look extends Around {
    /** Added to the CSS of the shadow root. */
    readonly css?: string;
    /** Beside a match: towards the one a player comes from, and the one the winner plays next. Only when it is off screen. */
    readonly arrows?: Drawn & {
        /** How far from the box a line begins or ends, in pixels, to leave them room. */
        readonly reach: number;
    };
    /** What a press in the frame does in the furthest level: `aim` zooms back on that spot, to the level its side opens at. Nothing by default. */
    readonly farPress?: 'aim';
    /** The path of one line. */
    readonly stroke?: typeof stroke;
}
