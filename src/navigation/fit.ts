import { EDGE, type Heights, type Parts, type Tier, tall } from '../components/frame.ts';
import type { Screen } from './screen.ts';

/** What the page's sizes allow for a screen. */
export interface Fit extends Heights {
    readonly scale: number;
    /** Whether these rounds show whole at this scale: else, the zoom does not offer them. */
    readonly holds: boolean;
    /** How many groups of one side the frame holds. */
    readonly shown: number;
    /** Everything is on screen at once: nothing to scroll. */
    readonly whole: boolean;
}

export interface Limits {
    /** Everything at once, when matches keep the smallest size there is. */
    readonly far: boolean;
    readonly most: number;
    readonly least: number;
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

/** The share of the window's height that the view may take, the buttons of its look included, and what the frame may always take, in pixels. */
const TALLEST = 0.85;
const ALWAYS = 300;
/** Below this scale names can no longer be read: from there, the zoom goes straight to its furthest level. */
export const READABLE = 0.5;
/** The scales a level may take, the roundest first: whole hundreds of 100 %, then multiples of 50, 25, 10, 5 and 2.5 %. */
const SHARES = [1, 2, 4, 10, 20, 40];
/** What a round scale may cost: a tenth of the size at most. */
const KEPT = 0.9;
/** Of a pixel, below the last match: less is not seen. */
const SLIVER = 0.1;

/** The height of the frame, and how a screen fits in it. */
export class Fitting {
    readonly #parts: Parts;
    readonly #lay: (screen: Screen) => unknown;
    /** The height the frame asks for, and the one it got. */
    #asked = ALWAYS;
    #height = ALWAYS;

    constructor(parts: Parts, lay: (screen: Screen) => unknown) {
        this.#parts = parts;
        this.#lay = lay;
    }

    get height(): number {
        return this.#height;
    }

    /** Gives the frame all it may take: what a view needs of it is found in there. */
    grow(): void {
        this.#ask(Math.max(ALWAYS, innerHeight * TALLEST - this.#parts.around));
    }

    /** After `grow`: the frame takes the height of the rounds of this fit, when it is less. */
    adopt({ scale, whole, ...fit }: Fit): void {
        const natural = Math.ceil((whole ? together(fit) : fit.head + Math.max(...fit.tiers.map(({ height }) => height))) * scale) + 1;
        this.#ask(natural < this.#height ? natural : this.#asked);
    }

    /**
     * Lays the screen out at the scale that makes it fit. The groups on screen share the whole height of the frame.
     * Both sides show together once the whole bracket holds; until then, each one fills the frame in turn.
     */
    show(screen: Screen, limits: Limits): Rest {
        const { frame, board, down, sides } = this.#parts;
        this.#lay(screen);
        const fit = this.fit(screen, limits);
        const { head, scale, whole } = fit;
        const apart = this.#spread(fit);
        const groups = this.#parts.heights; // after the last size written: it may round the rows otherwise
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

    /** Finds the scale of a screen just laid out. */
    fit({ count, alone, sides }: Screen, { far, most, least: smallest }: Limits): Fit {
        const { room, columns, heights: groups } = this.#parts;
        const { width, least } = columns;
        const height = this.#height;
        const one = ({ head, pitch }: Heights): number => head + pitch;
        const complete = groups.tiers.length === 1 || count === Math.max(...sides.values()); // short of the whole bracket, one side at a time
        const need = far && complete && height / together(groups) >= smallest ? together : one;
        const widest = room / (count * (width + least) - least + 2 * EDGE);
        let scale = Math.max(smallest, Math.min(most, round(Math.min(widest, height / need(groups)))));
        let scaled = this.#scale(scale);
        // Smaller, borders do not shrink along, and browsers round each row: on a hundred of them, a smaller step changes nothing.
        for (let tries = 0; tries < 6 && scale > smallest && need(scaled) * scale > height; tries++) {
            scale = Math.max(smallest, round((height / need(scaled)) * 0.995));
            scaled = this.#scale(scale);
        }
        const { head, pitch, tiers } = scaled;
        const held = Math.floor((height / scale - head) / pitch + 1e-6); // a group that just holds may come out as 0.999…
        const longest = Math.max(...tiers.map((tier) => Math.ceil(tier.height / pitch - 0.01)));
        const whole = complete && together(scaled) * scale <= height + SLIVER && (!alone || longest * tiers.length === 1);
        const shown = alone ? 1 : Math.max(1, Math.min(longest, held));
        return { scale, holds: scale <= widest && held > 0, shown, whole, ...scaled };
    }

    /** Gives the rows the height of the frame, and each side a frame of its own when they do not show together. Returns the space between them. */
    #spread({ scale, shown, whole, head, pitch, between, tiers }: Fit): number {
        const { body, heads } = this.#parts;
        const [, second] = heads;
        const bands = head * tiers.length;
        const gap = whole && second ? between : 0;
        const least = (share: number): number => (whole ? share / scale - gap : bands + (rows(tiers) * (share / scale - head)) / shown / pitch);
        let share = this.#height;
        let laid: Heights = { head, pitch, between, tiers };
        for (let tries = 0; tries < 7; tries++) {
            body.style.minBlockSize = `${least(share)}px`;
            laid = this.#parts.heights;
            const over = (whole ? together(laid) : laid.head + laid.pitch * shown) * scale - this.#height;
            if (over <= SLIVER) break;
            share -= over + 1;
        }
        // Browsers round each row: what the rows leave of the body would be scrolled past the last group.
        const held = Math.min(least(share), bands + rows(laid.tiers));
        body.style.minBlockSize = `${held}px`;
        if (!second) return 0;
        const { pitch: row, tiers: now } = this.#parts.heights;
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

    /** The frame gets this height, or another: a site that sets the height of the tag has the last word. The frame keeps asking, so that the tag changes size, and the view with it, once the site no longer does. */
    #ask(height: number): void {
        const { frame } = this.#parts;
        this.#asked = height;
        frame.style.blockSize = `${height}px`;
        this.#height = tall(frame);
    }

    #scale(scale: number): Heights {
        const { board, room } = this.#parts;
        board.style.setProperty('--_room', `${room / scale - 2 * EDGE}px`);
        board.style.zoom = `${scale}`;
        return this.#parts.heights;
    }
}

/** The roundest scale just below this one; this one, when each costs too much. */
const round = (scale: number): number => SHARES.map((share) => Math.floor(scale * share + 1e-6) / share).find((one) => one >= scale * KEPT) ?? scale;

const rows = (tiers: readonly Tier[]): number => tiers.reduce((total, { height }) => total + height, 0);

/** The height of the whole bracket. */
const together = ({ head, between, tiers }: Omit<Heights, 'pitch'>): number => (head + between) * tiers.length - between + rows(tiers);

/** The first group from which all that is left of a side holds in this room; the last one when not even it does. */
function lastOf({ height, tops }: Tier, room: number, pitch: number): number {
    const index = tops.findIndex((top) => height - top <= room + pitch / 50);
    return index < 0 ? tops.length - 1 : index;
}

/** What a side leaves empty below its last group. */
const below = (tier: Tier, room: number, pitch: number): number => Math.max(0, room - tier.height + (tier.tops[lastOf(tier, room, pitch)] ?? 0));

function restOn({ pitch, tiers }: Heights, { head, scale, whole, apart, room }: Pick<Fit, 'head' | 'scale' | 'whole'> & { apart: number; room: number }): Rest {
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
