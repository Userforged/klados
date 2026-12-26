import { type Groups, type Parts, type Tier, tall } from './parts.ts';
import type { Match, Reading } from './read.ts';
import { EDGE } from './sheet.ts';

export interface Screen extends Reading {
    /** How many columns the scroll may reach: those of the side on screen. */
    readonly columns: number;
    /** The first column on screen. */
    readonly first: number;
    /** How many columns are on screen. */
    readonly count: number;
    /** The column after the last one laid out: one more than the screen shows is ready for the next gesture. */
    readonly end: number;
}

/** On screen while there is nothing to draw. */
export const NOTHING: Screen = { matches: [], rounds: [], sides: new Map(), columns: 0, first: 0, count: 1, end: 0 };

/** One step of the zoom. */
export interface Level {
    /** How many rounds show. */
    readonly count: number;
    /** Everything that stands in these rounds at once, however small the matches: else, one group at least, of one side. */
    readonly far: boolean;
}

/** The sizes of a screen before it is scaled. */
interface Measures {
    readonly count: number;
    /** Every round of the bracket. */
    readonly isAll: boolean;
    readonly room: number;
    readonly columns: Parts['columns'];
    readonly groups: Groups;
}

/** What the page's sizes allow for a screen. */
interface Fit extends Groups {
    readonly scale: number;
    /** Whether these rounds show whole at this scale: else, the zoom does not offer them. */
    readonly holds: boolean;
    /** How many groups of one side the frame holds. */
    readonly shown: number;
    /** Everything is on screen at once: nothing to scroll. */
    readonly whole: boolean;
}

/** Where the scroll may rest, and where the rows begin. */
export interface Rest {
    readonly head: number;
    readonly pitch: number;
    readonly scale: number;
    /** On screen pixels, from top to bottom. */
    readonly stops: readonly number[];
    /** Two sides of the bracket show together. */
    readonly together: boolean;
    /** For each side, where its rows begin, its first stop and its last one. */
    readonly sides: readonly { readonly start: number; readonly first: number; readonly last: number }[];
}

/** The share of the window's height that the drawing may take, the buttons of its theme included, and what the frame may always take, in pixels. */
const TALLEST = 0.85;
const ALWAYS = 300;
/** Below this scale names can no longer be read: from there, the zoom goes straight to its furthest level. */
export const READABLE = 0.5;
/** The smallest scale there is: below, the names and the lines of a match no longer have a pixel each. */
const LEAST = 0.1;
const NEAREST: Level = { count: 1, far: false };
/** Closer than at the opening, matches never grow beyond this. */
const LARGEST = 3;
/** Of a pixel, below the last match: less is not seen. */
const SLIVER = 0.1;

/** How many rounds the frame holds, and how large the matches show then. */
export class Zoom {
    /** The level the visitor asked for; none until they do. */
    chosen: Level | undefined;
    /** The one the drawing opens on. */
    opening: Level = NEAREST;
    readonly #parts: Parts;
    /** Lays a screen out at full size. */
    readonly #lay: (screen: Screen) => void;
    /** From the closest to the furthest: every number of rounds up to `#readable`, then the furthest view, when it shows more. */
    #levels: readonly Level[] = [NEAREST];
    #readable = 1;
    /** What the opening was found for: a result never changes it; another width, a setting, a late stylesheet or other rounds do. */
    #reason = '';
    #height = ALWAYS;
    /** The height the frame asks for, and that of the tag once it got its own. */
    #asked = 0;
    #tag = 0;

    constructor(parts: Parts, lay: (screen: Screen) => void) {
        this.#parts = parts;
        this.#lay = lay;
    }

    /** The level on screen: the one asked for, or the closest to it that the frame still allows. */
    get level(): Level {
        const { count, far } = this.chosen ?? this.opening;
        return this.#levels[far ? this.#levels.length - 1 : Math.min(count, this.#readable) - 1] as Level;
    }

    /** Finds the levels again when the page changed. `stale`: a match has another size than before. */
    refresh(reading: Reading, stale: boolean): void {
        const { board, columns, host, probe, room } = this.#parts;
        board.style.setProperty('--_inline', `${room}px`);
        const { paddingBlock, marginInlineEnd, marginBlockEnd } = getComputedStyle(probe); // unlike its size, never rounded by the zoom
        const dressed = Number.parseFloat(getComputedStyle((reading.matches[0] as Match).element).minInlineSize) > 0; // by the drawing's own stylesheet
        const reason = [this.#least, room, ...reading.sides.values(), reading.matches.length, columns.width, paddingBlock, marginInlineEnd, marginBlockEnd, dressed].join();
        const again = reason !== this.#reason || host.clientHeight !== this.#tag;
        if (again || stale) this.#open(reading, again);
        this.#reason = reason;
    }

    /** The level next to the one on screen: closer (-1) or further (1). */
    beside(way: number): Level | undefined {
        return this.#levels[this.#levels.indexOf(this.level) + way];
    }

    /** Too far for the names to be read. */
    get isFurthest(): boolean {
        const { count, far } = this.opening;
        return !this.beside(1) && (this.level.count !== count || this.level.far !== far);
    }

    /**
     * Lays the screen out at the scale that makes it fit. The groups on screen share the whole height of the frame.
     * Both sides show together once the whole bracket holds; until then, each one fills the frame in turn.
     */
    show(screen: Screen): Rest {
        const { frame, board, down, sides } = this.#parts;
        const fit = this.#fit(this.#measure(screen), this.level.far);
        const { head, scale, whole } = fit;
        const apart = this.#spread(fit);
        const groups = this.#parts.groups; // after the last size written: it may round the rows otherwise
        const room = this.#height / scale - head;
        const rest = restOn(groups, { head, scale, whole, apart, room });
        this.#frame(screen.count, scale);
        const [end, tier] = [rest.sides.at(-1), groups.tiers.at(-1)] as [Rest['sides'][number], Tier];
        const left = whole ? tall(frame) / scale - end.start - tier.height : below(tier, room, groups.pitch);
        board.style.paddingBlockEnd = `${Math.max(0, left)}px`;
        down.style.scrollPaddingBlockStart = `${head * scale}px`;
        // Where one side ends, the other fills the frame at once.
        for (const [index, { first, last }] of rest.sides.slice(0, -1).entries())
            for (const mark of sides[index]?.slice(last - first + 1) ?? []) mark.style.scrollSnapAlign = 'none';
        return rest;
    }

    /** Gives the rows the height of the frame, and each side a frame of its own when they do not show together. Returns the space between them. */
    #spread({ scale, shown, whole, head, pitch, between, tiers }: Fit): number {
        const { body, heads } = this.#parts;
        const [, second] = heads;
        const bands = head * tiers.length;
        const gap = whole && second ? between : 0;
        const least = (share: number): number => (whole ? share / scale - gap : bands + (rows(tiers) * (share / scale - head)) / shown / pitch);
        let share = this.#height;
        let laid: Groups = { head, pitch, between, tiers };
        for (let tries = 0; tries < 7; tries++) {
            body.style.minBlockSize = `${least(share)}px`;
            laid = this.#parts.groups;
            const over = (whole ? together(laid) : laid.head + laid.pitch * shown) * scale - this.#height;
            if (over <= SLIVER) break;
            share -= over + 1;
        }
        // Browsers round each row: what the rows leave of the body would be scrolled past the last group.
        const held = Math.min(least(share), bands + rows(laid.tiers));
        body.style.minBlockSize = `${held}px`;
        if (!second) return 0;
        const { pitch: row, tiers: now } = this.#parts.groups;
        const apart = whole ? gap : below(now[0] as Tier, this.#height / scale - head, row);
        second.style.marginBlockStart = `${apart}px`;
        body.style.minBlockSize = `${held + apart}px`;
        return apart;
    }

    #frame(count: number, scale: number): void {
        const { frame, board, body, columns, room } = this.#parts;
        const width = count * (columns.width + columns.gap) - columns.gap;
        board.style.setProperty('--_bottom', `${tall(body)}px`);
        frame.style.cssText = `block-size: ${this.#asked}px; --_scale: ${scale}; --_edge: ${Math.max(EDGE * scale, (room - width * scale) / 2)}px`;
    }

    /** Finds the levels. The opening stays the same when only the height of the matches changed. */
    #open(reading: Reading, again: boolean): void {
        const { around, host } = this.#parts;
        const tallest = Math.max(ALWAYS, innerHeight * TALLEST - around);
        const allowed = this.#stretch(tallest);
        this.#height = allowed;
        // Past the last round of the first side, a round more would change nothing on it.
        const main = reading.sides.get(undefined) ?? reading.columns;
        if (again) {
            this.opening = NEAREST;
            const { scale, whole, holds } = this.#try(reading, reading.columns, true);
            const isLonger = reading.columns > main; // the other side goes further: at full size, only the furthest view shows it whole
            this.opening = isLonger && whole && holds && scale >= 1 ? { count: reading.columns, far: true } : { count: this.#most(reading, 1, 1, main), far: false };
        }
        const { count, far } = this.opening;
        const { scale, whole, ...fit } = this.#try(reading, count, far);
        const natural = Math.ceil((whole ? together(fit) : fit.head + Math.max(...fit.tiers.map(({ height }) => height))) * scale) + 1;
        this.#asked = natural < allowed ? natural : tallest;
        this.#height = this.#stretch(this.#asked);
        this.#tag = host.clientHeight;
        this.#readable = this.#most(reading, Math.max(READABLE, this.#least), far ? 1 : count, main);
        const furthest = this.#most(reading, this.#least, this.#readable);
        const isFurther = furthest > this.#readable || (!this.#try(reading, furthest).whole && this.#try(reading, furthest, true).whole);
        const near = Array.from({ length: this.#readable }, (_, index) => ({ count: index + 1, far: false }));
        this.#levels = isFurther ? [...near, { count: furthest, far: true }] : near;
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
    #most(reading: Reading, least: number, count = 1, limit = reading.columns): number {
        for (; count < limit; count++) {
            const { holds, scale } = this.#try(reading, count + 1);
            if (!holds || scale < least) break;
        }
        return count;
    }

    #try(reading: Reading, count: number, far = false): Fit {
        return this.#fit(this.#measure(crop(reading, 0, count)), far);
    }

    #measure(screen: Screen): Measures {
        this.#lay(screen);
        const { room, columns, groups } = this.#parts;
        return { count: screen.count, isAll: screen.count === Math.max(...screen.sides.values()), room, columns, groups };
    }

    /** `far`: everything at once, when matches keep the smallest size there is. */
    #fit({ count, isAll, room, columns: { width, least }, groups }: Measures, far = false): Fit {
        const height = this.#height;
        const one = ({ head, pitch }: Groups): number => head + pitch;
        const complete = groups.tiers.length === 1 || isAll; // short of the whole bracket, one side at a time
        const need = far && complete && height / together(groups) >= this.#least ? together : one;
        // At its opening size and further back, a match keeps the size the site gave it at most; closer, it grows.
        const largest = count < this.opening.count ? LARGEST : 1;
        const widest = room / (count * (width + least) - least + 2 * EDGE);
        let scale = Math.max(this.#least, Math.min(largest, widest, height / need(groups)));
        let scaled = this.#scale(scale);
        // Smaller, borders do not shrink along, and browsers round each row: on a hundred of them, a smaller step changes nothing.
        for (let tries = 0; tries < 6 && scale > this.#least && need(scaled) * scale > height; tries++) {
            scale = Math.max(this.#least, (height / need(scaled)) * 0.995);
            scaled = this.#scale(scale);
        }
        const { head, pitch, tiers } = scaled;
        const held = Math.floor((height / scale - head) / pitch + 1e-6); // a group that just holds may come out as 0.999…
        const longest = Math.max(...tiers.map((tier) => Math.ceil(tier.height / pitch - 0.01)));
        const whole = complete && together(scaled) * scale <= height + SLIVER && (count > 1 || longest * tiers.length === 1);
        const shown = count === 1 ? 1 : Math.max(1, Math.min(longest, held));
        return { scale, holds: scale <= widest && held > 0, shown, whole, ...scaled };
    }

    #scale(scale: number): Groups {
        const { board, room } = this.#parts;
        board.style.setProperty('--_room', `${room / scale - 2 * EDGE}px`);
        board.style.zoom = `${scale}`;
        return this.#parts.groups;
    }
}

const rows = (tiers: readonly Tier[]): number => tiers.reduce((total, { height }) => total + height, 0);

/** The height of the whole bracket. */
const together = ({ head, between, tiers }: Omit<Groups, 'pitch'>): number => (head + between) * tiers.length - between + rows(tiers);

/** The first group from which all that is left of a side holds in this room; the last one when not even it does. */
function lastOf({ height, tops }: Tier, room: number, pitch: number): number {
    const index = tops.findIndex((top) => height - top <= room + pitch / 50);
    return index < 0 ? tops.length - 1 : index;
}

/** What a side leaves empty below its last group. */
const below = (tier: Tier, room: number, pitch: number): number => Math.max(0, room - tier.height + (tier.tops[lastOf(tier, room, pitch)] ?? 0));

function restOn({ pitch, tiers }: Groups, { head, scale, whole, apart, room }: Pick<Fit, 'head' | 'scale' | 'whole'> & { apart: number; room: number }): Rest {
    const stops: number[] = whole ? [0] : [];
    let top = 0;
    const sides = tiers.map((tier) => {
        const start = top + head;
        const first = whole ? 0 : stops.length;
        const last = whole ? 0 : first + lastOf(tier, room, pitch);
        if (!whole) stops.push(...tier.tops.slice(0, last - first + 1).map((own) => (top + own) * scale));
        top = start + tier.height + apart;
        return { start, first, last };
    });
    return { head, pitch, scale, stops, together: whole && tiers.length > 1, sides };
}

export function crop(reading: Reading, first: number, count: number, side: number = reading.columns): Screen {
    const columns = Math.max(side, count);
    const start = Math.max(0, Math.min(first, columns - count));
    return { ...reading, columns, first: start, count, end: Math.min(columns, start + count + 1) };
}
