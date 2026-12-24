import { type Groups, type Parts, tall } from './parts.ts';
import type { Match, Reading } from './read.ts';
import { EDGE } from './sheet.ts';

export interface Screen extends Reading {
    /** The first column on screen. */
    readonly first: number;
    /** How many columns are on screen. */
    readonly count: number;
    /** The column after the last one laid out: one more than the screen shows is ready for the next gesture. */
    readonly end: number;
}

/** On screen while there is nothing to draw. */
export const NOTHING: Screen = { matches: [], rounds: [], columns: 0, first: 0, count: 1, end: 0 };

/** What the page's sizes allow for a screen. */
export interface Fit extends Groups {
    readonly scale: number;
    /** Whether these rounds show whole at this scale: else, the zoom does not offer them. */
    readonly holds: boolean;
    /** How many groups the frame holds. */
    readonly groups: number;
    /** The last group the frame can start on. */
    readonly last: number;
    readonly all: number;
}

/** The share of the window's height that the drawing may take, the buttons of its theme included, and what the frame may always take, in pixels. */
const TALLEST = 0.85;
const ALWAYS = 300;
/** Below this scale names can no longer be read: from there, the zoom goes straight to its furthest level. */
export const READABLE = 0.5;
/** The smallest scale there is: below, the names and the lines of a match no longer have a pixel each. */
const LEAST = 0.1;
/** Closer than at the opening, matches never grow beyond this. */
const LARGEST = 3;
/** Of a pixel, below the last match: less is not seen. */
const SLIVER = 0.1;
/** The furthest level, however many rounds it shows. */
const ALL = Number.POSITIVE_INFINITY;

/** How many rounds the frame holds, and how large the matches show then. */
export class Zoom {
    /** How many rounds the visitor asked for, or the furthest level; none until they do. */
    chosen = 0;
    /** How many rounds the drawing opens on. */
    opening = 0;
    readonly #parts: Parts;
    /** Lays a screen out at full size, and says how many groups it has. */
    readonly #lay: (screen: Screen) => number;
    /** The zoom offers every number of rounds up to `#readable`, then `#furthest` at once. */
    #readable = 0;
    #furthest = 0;
    /** What the opening was found for: a result never changes it; another width, a setting, a late stylesheet or other rounds do. */
    #reason = '';
    #height = ALWAYS;
    /** The height the frame asks for, and that of the tag once it got its own. */
    #asked = 0;
    #tag = 0;

    constructor(parts: Parts, lay: (screen: Screen) => number) {
        this.#parts = parts;
        this.#lay = lay;
    }

    /** The number of rounds to show. `stale`: a match has another size than before. */
    count(reading: Reading, stale: boolean): number {
        const { board, columns, host, probe, room } = this.#parts;
        board.style.setProperty('--_inline', `${room}px`);
        const { paddingBlock, marginInlineEnd } = getComputedStyle(probe); // unlike its size, never rounded by the zoom
        const dressed = Number.parseFloat(getComputedStyle((reading.matches[0] as Match).element).minInlineSize) > 0; // by the drawing's own stylesheet
        const reason = [this.#least, room, reading.columns, reading.matches.length, columns.width, paddingBlock, marginInlineEnd, dressed].join();
        const again = reason !== this.#reason || host.clientHeight !== this.#tag;
        if (again || stale) this.#open(reading, again);
        this.#reason = reason;
        const chosen = this.chosen || this.opening;
        return chosen < this.#furthest ? Math.min(chosen, this.#readable) : this.#furthest;
    }

    /** The level next to this one, with fewer rounds (-1) or more (1). */
    beside(way: number, count: number): number | undefined {
        if (way < 0) return Math.min(count - 1, this.#readable) || undefined;
        if (count >= this.#furthest) return undefined;
        return count < this.#readable && count + 1 < this.#furthest ? count + 1 : ALL;
    }

    /** Too far for the names to be read. */
    isFurthest(count: number): boolean {
        return count > this.opening && count === this.#furthest;
    }

    /** Lays the screen out at the scale that makes it fit; the groups on screen share the whole height of the frame. */
    show(screen: Screen): Fit {
        const { body } = this.#parts;
        const fit = this.#fit(screen);
        const { scale, groups, all } = fit;
        for (let tries = 0, share = this.#height; tries < 7; tries++) {
            body.style.minBlockSize = `${fit.head + ((share / scale - fit.head) / groups) * all}px`;
            const { head, pitch } = this.#parts.groups;
            const over = (head + pitch * groups) * scale - this.#height;
            if (over <= SLIVER) break;
            share -= over + 1;
        }
        const { head, pitch } = this.#parts.groups;
        this.#frame(screen.count, scale, head, head + pitch * groups);
        return { ...fit, head, pitch };
    }

    /** `whole`: the height of the groups the frame holds, the titles included. */
    #frame(count: number, scale: number, head: number, whole: number): void {
        const { frame, down, board, body, columns, room } = this.#parts;
        const width = count * (columns.width + columns.gap) - columns.gap;
        board.style.setProperty('--_bottom', `${tall(body)}px`);
        frame.style.cssText = `block-size: ${this.#asked}px; --_scale: ${scale}; --_edge: ${Math.max(EDGE * scale, (room - width * scale) / 2)}px`;
        // What the groups leave of the frame goes below the last one, or the scroll would end before it reaches the titles.
        board.style.paddingBlockEnd = `${Math.max(0, tall(frame) / scale - whole)}px`;
        down.style.scrollPaddingBlockStart = `${head * scale}px`;
    }

    /** Finds the levels. The opening stays the same when only the height of the matches changed. */
    #open(reading: Reading, again: boolean): void {
        const { around, host } = this.#parts;
        const tallest = Math.max(ALWAYS, innerHeight * TALLEST - around);
        const allowed = this.#stretch(tallest);
        this.#height = allowed;
        if (again) {
            this.opening = 0;
            this.opening = this.#most(reading, 1);
        }
        const { scale, all } = this.#fit(crop(reading, 0, this.opening));
        const { head, pitch } = this.#scale(scale);
        const natural = Math.ceil((head + all * pitch) * scale) + 1;
        this.#asked = natural < allowed ? natural : tallest;
        this.#height = this.#stretch(this.#asked);
        this.#tag = host.clientHeight;
        this.#readable = this.#most(reading, Math.max(READABLE, this.#least), this.opening);
        this.#furthest = this.#most(reading, this.#least, this.#readable);
    }

    /** The smallest scale, which the page may raise. */
    get #least(): number {
        const asked = Number(this.#parts.host.getAttribute('min-zoom')) || 0;
        return Math.min(1, Math.max(LEAST, asked));
    }

    /** The height the frame gets when it asks for this one: a site that sets the height of the tag has the last word. The frame keeps asking, so that the tag changes size, and the drawing with it, once the site no longer does. */
    #stretch(height: number): number {
        const { frame } = this.#parts;
        frame.style.blockSize = `${height}px`;
        return tall(frame);
    }

    /** As many rounds as the frame holds with matches at this scale at least: at 1, they have the size the site gave them. */
    #most(reading: Reading, least: number, count = 1): number {
        for (; count < reading.columns; count++) {
            const { holds, scale } = this.#fit(crop(reading, 0, count + 1));
            if (!holds || scale < least) break;
        }
        return count;
    }

    #fit(screen: Screen): Fit {
        const { count } = screen;
        const all = this.#lay(screen);
        const { room, columns, groups } = this.#parts;
        const { width, least } = columns;
        const { head, pitch } = groups;
        const height = this.#height;
        // At its opening size and further back, a match keeps the size the site gave it at most; closer, it grows.
        const largest = count < this.opening ? LARGEST : 1;
        const widest = room / (count * (width + least) - least + 2 * EDGE);
        let scale = Math.max(this.#least, Math.min(largest, widest, height / (head + pitch)));
        let scaled = this.#scale(scale);
        // Smaller, borders do not shrink along, and browsers round each row: on a hundred of them, a smaller step changes nothing.
        for (let tries = 0; tries < 6 && scale > this.#least && (scaled.head + scaled.pitch) * scale > height; tries++) {
            scale = Math.max(this.#least, (height / (scaled.head + scaled.pitch)) * 0.995);
            scaled = this.#scale(scale);
        }
        const held = Math.floor((height / scale - scaled.head) / scaled.pitch + 1e-6); // a group that just holds may come out as 0.999…
        const shown = count === 1 ? 1 : Math.max(1, Math.min(all, held));
        return { scale, holds: scale <= widest && held > 0, groups: shown, last: all - shown, all, head, pitch };
    }

    #scale(scale: number): Groups {
        const { board, room } = this.#parts;
        board.style.setProperty('--_room', `${room / scale - 2 * EDGE}px`);
        board.style.zoom = `${scale}`;
        return this.#parts.groups;
    }
}

export function crop(reading: Reading, first: number, count: number): Screen {
    const start = Math.max(0, Math.min(first, reading.columns - count));
    return { ...reading, first: start, count, end: Math.min(reading.columns, start + count + 1) };
}
