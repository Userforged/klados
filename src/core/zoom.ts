import { type Groups, type Parts, type Tier, tall } from './parts.ts';
import type { Match, Reading } from './read.ts';
import type { Layout } from './screen.ts';
import { EDGE } from './sheet.ts';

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

/** The sizes of a screen before it is scaled. */
interface Measures {
    readonly count: number;
    readonly alone: boolean;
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

/** A level the zoom may offer, and what it shows of each side before any scroll. */
interface Step extends Level, Fit {
    readonly seen: ReadonlySet<Match>;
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
const NEAREST: Level = { count: 1, alone: true, far: false };
/** From one level to the next, matches grow by this much at least: else, a press would move the drawing and change no size. */
const STEP = 1.1;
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
    /** As many rounds as hold at the size the site gave its matches: the others are found from there. */
    #natural: Level = NEAREST;
    readonly #parts: Parts;
    /** Lays a screen out at full size. */
    readonly #lay: (screen: Screen) => Pick<Layout, 'places' | 'groupOf'>;
    /** From the closest to the furthest: one match, then more and more rounds, then the furthest view, when it shows more. */
    #levels: readonly Step[] = [];
    #sides: Reading['sides'] = new Map();
    /** What the opening was found for: a result never changes it; another width, a setting, a late stylesheet or other rounds do. */
    #reason = '';
    /** Which match leads to which: a page may add these links to matches already there. */
    #links = '';
    #height = ALWAYS;
    /** The height the frame asks for, and that of the tag once it got its own. */
    #asked = 0;
    #tag = 0;

    constructor(parts: Parts, lay: (screen: Screen) => Pick<Layout, 'places' | 'groupOf'>) {
        this.#parts = parts;
        this.#lay = lay;
    }

    /** The level on screen: the one asked for, or the closest to it that the frame still allows. */
    get level(): Step {
        const { count, alone, far } = this.chosen ?? this.opening;
        const [nearest, next = nearest] = this.#levels as [Step, ...Step[]];
        return alone ? nearest : (this.#levels.findLast((level) => far || (!level.alone && !level.far && level.count <= count)) ?? next);
    }

    /** Finds the levels again when the page changed. `stale`: a match has another size than before. */
    refresh(reading: Reading, stale: boolean): void {
        const { board, columns, host, probe, room } = this.#parts;
        board.style.setProperty('--_inline', `${room}px`);
        const { paddingBlockStart, paddingBlockEnd, marginInlineEnd, marginBlockEnd } = getComputedStyle(probe);
        const settings = [paddingBlockStart, paddingBlockEnd, marginInlineEnd, marginBlockEnd].map((size) => Math.round(Number.parseFloat(size))); // Safari gives 31.99 for 32 once zoomed
        const dressed = Number.parseFloat(getComputedStyle((reading.matches[0] as Match).element).minInlineSize) > 0; // by the drawing's own stylesheet
        const reason = [this.#least, room, ...reading.sides.values(), reading.matches.length, columns.width, ...settings, dressed].join();
        const again = reason !== this.#reason || host.clientHeight !== this.#tag;
        const links = reading.matches.map(({ next }) => next?.element.dataset.match).join();
        if (again || stale || links !== this.#links) this.#open(reading, again);
        this.#reason = reason;
        this.#links = links;
    }

    /** The next level for whoever looks at this side: closer (-1) or further (1). One that shows no more of it than a closer one does is skipped. */
    beside(way: number, section: string | undefined): Level | undefined {
        const isOffered = (step: Step): boolean => this.#largest(step, section) === step;
        const index = this.#levels.indexOf(way < 0 ? this.#largest(this.level, section) : this.level);
        return way < 0 ? this.#levels.slice(0, index).findLast(isOffered) : this.#levels.slice(index + 1).find(isOffered);
    }

    /** The level that shows this side at its natural size, or the one that shows the same matches larger. */
    start(section: string | undefined): Level {
        return this.#largest(this.#levels.find((level) => isSame(level, this.#natural)) as Step, section);
    }

    /** The closest level that shows as much of this side. */
    #largest(step: Step, section: string | undefined): Step {
        const matches = [...step.seen].filter(({ round }) => round.section === section);
        const rounds = Math.min(step.count, this.#sides.get(section) ?? 0);
        return this.#levels.find(({ count, whole, seen }) => (whole || !step.whole) && count >= rounds && matches.every((match) => seen.has(match))) ?? step;
    }

    /** Whether nothing of this side is left to show further back, and a closer level is where it opens. */
    isFurthest(section: string | undefined): boolean {
        return !this.beside(1, section) && this.level !== this.start(section);
    }

    /**
     * Lays the screen out at the scale that makes it fit. The groups on screen share the whole height of the frame.
     * Both sides show together once the whole bracket holds; until then, each one fills the frame in turn.
     */
    show(screen: Screen): Rest {
        const { frame, board, down, sides } = this.#parts;
        this.#lay(screen);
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
        if (again) {
            this.#natural = NEAREST;
            let count = 1;
            for (let fit: Fit; count < reading.columns; count++) {
                fit = this.#try(reading, rounds(count + 1));
                if (!fit.holds || fit.scale < 1) break;
            }
            if (count > 1 || this.#try(reading, rounds(1)).shown > 1) this.#natural = rounds(count);
        }
        const { scale, whole, ...fit } = this.#try(reading, this.#natural);
        const natural = Math.ceil((whole ? together(fit) : fit.head + Math.max(...fit.tiers.map(({ height }) => height))) * scale) + 1;
        this.#asked = natural < allowed ? natural : tallest;
        this.#height = this.#stretch(this.#asked);
        this.#tag = host.clientHeight;
        this.#sides = reading.sides;
        const kept = again ? [] : [this.level, this.opening];
        this.#levels = this.#steps(reading, kept);
        const first = reading.matches.find(({ round }) => !round.section) ?? reading.matches[0];
        this.opening = (again ? undefined : this.#levels.find((level) => isSame(level, this.opening))) ?? this.start(first?.round.section);
    }

    /** From the natural level, a round less at a time down to one match; the other way, a round more while names can be read, then everything at once. `kept`: those the visitor would miss. */
    #steps(reading: Reading, kept: readonly Level[]): readonly Step[] {
        const isKept = (step: Step): boolean => kept.some((level) => isSame(level, step));
        const natural = this.#try(reading, this.#natural);
        const steps: [Step, ...Step[]] = [natural];
        for (let count = natural.count - 1; count > 1; count--) {
            const step = this.#try(reading, rounds(count));
            if (step.scale >= steps[0].scale * STEP || isKept(step)) steps.unshift(step);
        }
        if (!natural.alone) steps.unshift(this.#try(reading, NEAREST));

        // Past the last round of the first side, smaller matches would show nothing more of it.
        const main = reading.sides.get(undefined) ?? reading.columns;
        const further: Step[] = [];
        let furthest = natural.count;
        for (let count = furthest + 1; count <= reading.columns; count++) {
            const step = this.#try(reading, rounds(count));
            if (!step.holds || step.scale < this.#least) break;
            furthest = count;
            if (step.scale >= READABLE && count <= main) further.push(step);
        }
        const last = further.at(-1) ?? natural;
        if (!last.whole || furthest > last.count) {
            const all = this.#try(reading, rounds(furthest, true));
            if (furthest > last.count || all.whole) further.push(all);
        }
        const end = further.pop();
        if (!end) return steps;
        // The furthest one always stays, however little it shrinks: nothing else shows as much.
        for (const step of further) if (isKept(step) || (step.scale * STEP <= (steps.at(-1) as Step).scale && end.scale * STEP <= step.scale)) steps.push(step);
        return [...steps, end];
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

    #try(reading: Reading, level: Level): Step {
        const screen = crop(reading, level, 0);
        const { places, groupOf } = this.#lay(screen);
        const fit = this.#fit(this.#measure(screen), level.far);
        const seen = new Set(reading.matches.filter(({ column, element }) => column < level.count && places.has(element) && (fit.whole || groupOf(element)[1] < fit.shown)));
        return { ...level, ...fit, seen };
    }

    #measure(screen: Screen): Measures {
        const { room, columns, groups } = this.#parts;
        return { count: screen.count, alone: screen.alone, isAll: screen.count === Math.max(...screen.sides.values()), room, columns, groups };
    }

    /** `far`: everything at once, when matches keep the smallest size there is. */
    #fit({ count, alone, isAll, room, columns: { width, least }, groups }: Measures, far = false): Fit {
        const height = this.#height;
        const one = ({ head, pitch }: Groups): number => head + pitch;
        const complete = groups.tiers.length === 1 || isAll; // short of the whole bracket, one side at a time
        const need = far && complete && height / together(groups) >= this.#least ? together : one;
        // At its opening size and further back, a match keeps the size the site gave it at most; closer, it grows.
        const largest = count < this.#natural.count || (alone && !this.#natural.alone) ? LARGEST : 1;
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
        const whole = complete && together(scaled) * scale <= height + SLIVER && (!alone || longest * tiers.length === 1);
        const shown = alone ? 1 : Math.max(1, Math.min(longest, held));
        return { scale, holds: scale <= widest && held > 0, shown, whole, ...scaled };
    }

    #scale(scale: number): Groups {
        const { board, room } = this.#parts;
        board.style.setProperty('--_room', `${room / scale - 2 * EDGE}px`);
        board.style.zoom = `${scale}`;
        return this.#parts.groups;
    }
}

/** So many rounds, as many matches as the frame holds. */
const rounds = (count: number, far = false): Level => ({ count, alone: false, far });

const isSame = (one: Level, other: Level): boolean => one.count === other.count && one.alone === other.alone && one.far === other.far;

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

export function crop(reading: Reading, { count, alone }: Level, first: number, side: number = reading.columns): Screen {
    const columns = Math.max(side, count);
    const start = Math.max(0, Math.min(first, columns - count));
    return { ...reading, columns, first: start, count, alone, end: Math.min(columns, start + count + 1) };
}
