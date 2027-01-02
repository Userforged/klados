import type { Place } from '../components/place.ts';
import type { Point } from '../components/point.ts';
import type { GroupOf } from '../navigation/screen.ts';
import type { Match } from '../reading/tree.ts';

/**
 * Where everything goes. Two properties are there to be used: `--_width`, the width of a match,
 * and `--_gap`, the space between two rounds. A view with two sides sets a third one in its stylesheet:
 * `--_section-gap`, the space between them.
 */
export interface Layout {
    /** The box that holds the matches. */
    readonly board: Place;
    /** The sides of the bracket on screen, one below the other: a single one in most formats, two at most. */
    readonly sectors: readonly Sector[];
    /** All that the view occupies: whatever the page holds besides goes below. */
    readonly body: Place;
    /** The matches and the titles; the others are hidden. */
    readonly places: ReadonlyMap<HTMLElement, Place>;
    readonly groupOf: GroupOf;
    /** The end of a match towards the round before, halfway up; for a round already passed, the end of its line. Across, pixels count from the first round, whichever way the bracket goes. */
    readonly spot: (match: Match, pen: Pen) => Point | undefined;
}

/** One side of a bracket: the band behind its titles, which stays in sight, and its groups. */
export interface Sector {
    readonly section: string | undefined;
    readonly head: Place;
    readonly groups: readonly Place[];
}

/** Sizes in pixels, as the browser laid them out. */
export interface Pen {
    readonly width: number;
    readonly gap: number;
    /** Where the rows of each side begin. */
    readonly starts: readonly number[];
    /** The height of a group. */
    readonly pitch: number;
    /** What an arrow of the look takes between a box and its line. */
    readonly reach: number;
    /** Nothing moves: a line that leaves the screen stops at the edge of the frame. */
    readonly still: boolean;
}
