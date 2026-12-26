import { type Groups, type Parts, type Tier, tall } from '../components/parts.ts';
import type { Place } from '../components/place.ts';
import { EDGE } from '../components/sheet.ts';
import type { Match, Reading } from '../reading/page.ts';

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
export interface Step extends Level, Fit {
    readonly seen: ReadonlySet<Match>;
    /** The search that found it: the same one, when only the height of the matches changed since. */
    readonly search: number;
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
/** The smallest scale there is: below, the names and the lines of a match no longer have a pixel each. */
const LEAST = 0.1;
const NEAREST: Level = { count: 1, alone: true, far: false };
/** The scales a level may take, the roundest first: whole hundreds of 100 %, then multiples of 50, 25, 10, 5 and 2.5 %. */
const SHARES = [1, 2, 4, 10, 20, 40];
/** What a round scale may cost: a tenth of the size at most. */
const KEPT = 0.9;
/** Closer than at the opening, matches never grow beyond this. */
const LARGEST = 3;
/** Of a pixel, below the last match: less is not seen. */
const SLIVER = 0.1;

interface Laid {
    readonly places: ReadonlyMap<HTMLElement, Place>;
    readonly groupOf: (element: HTMLElement) => readonly [side: number, group: number];
}

/** How many rounds the frame holds, and how large the matches show then. */
export class Zoom {
    /** The level the visitor asked for; none until they do. */
    chosen: Step | undefined;
    /** The one the view opens on. */
    #opening!: Step;
    /** As many rounds as hold at the size the site gave its matches: the others are found from there. */
    #natural: Level = NEAREST;
    #start!: Step;
    readonly #parts: Parts;
    /** Lays a screen out at full size. */
    readonly #lay: (screen: Screen) => Laid;
    /** From the closest to the furthest: one match, then more and more rounds, then the furthest level, when it shows more. */
    #levels: readonly Step[] = [];
    /** What the opening was found for: a result never changes it; another width, a setting, a late stylesheet or other rounds do. */
    #reason = '';
    #search = 0;
    /** The height and the place of every match and title, whatever the visitor sees. */
    #survey = '';
    /** What each level came to while they are found: some are asked for twice, and each one has the whole page laid out several times. */
    #tried = new Map<string, Step>();
    #height = ALWAYS;
    /** The height the frame asks for, and that of the tag once it got its own. */
    #asked = 0;
    #tag = 0;

    constructor(parts: Parts, lay: (screen: Screen) => Laid) {
        this.#parts = parts;
        this.#lay = lay;
    }

    /** The level on screen: the one asked for, or the one that shows the nearest number of matches when it is no longer offered; of rounds, when only the height of the matches changed. */
    get level(): Step {
        return this.#nearest(this.chosen ?? this.#opening);
    }

    /** Asked for the opening, the view follows it when it changes. */
    choose(level: Step): void {
        this.chosen = level === this.#nearest(this.#opening) ? undefined : level;
    }

    #nearest(asked: Step): Step {
        const weight = asked.search === this.#search ? 1000 : 0.01;
        const off = (step: Step): number => Math.abs(onScreen(step) - onScreen(asked)) + Math.abs(step.count - asked.count) * weight;
        return this.#levels.includes(asked) ? asked : (this.#levels.toSorted((a, b) => off(a) - off(b))[0] as Step);
    }

    /** Finds the levels again when the page changed. `stale`: a match may have another size than before, or has been replaced. */
    refresh(reading: Reading, stale: boolean): void {
        const { board, host, probe, room } = this.#parts;
        board.style.setProperty('--_inline', `${room}px`);
        const { width } = this.#parts.columns; // only now: the line above may change it
        const { paddingBlockStart, paddingBlockEnd, marginInlineEnd, marginBlockEnd } = getComputedStyle(probe);
        const settings = [paddingBlockStart, paddingBlockEnd, marginInlineEnd, marginBlockEnd].map((size) => Math.round(Number.parseFloat(size))); // Safari gives 31.99 for 32 once zoomed
        const dressed = Number.parseFloat(getComputedStyle((reading.matches[0] as Match).element).minInlineSize) > 0; // by the view's own stylesheet
        const links = reading.matches.map(({ column, sides }) => [column, ...sides.map(({ from, lost }) => from && `${lost} ${from.element.dataset.match}`)]); // a page may add them to matches already there
        const reason = [this.#least, room, ...reading.sides, links, width, ...settings, dressed].join();
        const again = reason !== this.#reason || host.clientHeight !== this.#tag;
        if (!again && !stale) return;
        const { places } = this.#lay(crop(reading, { ...NEAREST, count: reading.columns }, 0)); // all rounds, names in full
        const survey = JSON.stringify([...places].map(([element, place]) => [tall(element), place]));
        this.#reason = reason;
        if (again) this.#search++;
        if (again || survey !== this.#survey) this.#open(reading, again);
        this.#survey = survey;
    }

    /** The next level for whoever looks at this side: closer (-1) or further (1). One that shows nothing more of it than a closer one does is skipped. */
    beside(way: number, section: string | undefined): Step | undefined {
        const { level } = this;
        if (way > 0) return this.#levels.slice(this.#levels.indexOf(level)).find((step) => !covers(level, step, section));
        const largest = this.#largest(level, section);
        const closer = this.#largest(this.#levels[this.#levels.indexOf(largest) - 1] ?? largest, section);
        return closer === level ? undefined : closer;
    }

    /** The level that shows this side at its natural size, or the one that shows the same matches larger. */
    start(section: string | undefined): Step {
        return this.#largest(this.#start, section);
    }

    /** The closest level that shows as much of this side. */
    #largest(step: Step, section: string | undefined): Step {
        return this.#levels.find((level) => covers(level, step, section)) as Step;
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
        const { far, scale: most } = this.level;
        const fit = this.#fit(screen, far, most);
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
        if (!again && this.chosen) this.chosen = this.level; // chosen before the frame changed, it is judged by its rounds from now on
        this.#tried = new Map();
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
        this.#levels = this.#steps(reading);
        const first = reading.matches.find(({ round }) => !round.section) ?? reading.matches[0];
        if (again) this.#opening = this.start(first?.round.section);
    }

    /** From the natural level, a round less at a time down to one match; the other way, a round more while names can be read, then everything at once. */
    #steps(reading: Reading): readonly Step[] {
        const natural = this.#try(reading, this.#natural);
        const steps: [Step, ...Step[]] = [natural];
        for (let count = natural.count - 1; count > 1; count--) {
            const step = this.#try(reading, rounds(count));
            if (step.scale > steps[0].scale) steps.unshift(step);
        }
        if (!natural.alone) steps.unshift(this.#try(reading, NEAREST));
        this.#start = natural;

        // Past the last round of the first side, smaller matches would show nothing more of it.
        const main = reading.sides.get(undefined) ?? reading.columns;
        const further: Step[] = [];
        let most = reading.columns;
        for (let count = natural.count + 1; count <= main; count++) {
            const step = this.#try(reading, rounds(count));
            if (!step.holds) most = count - 1;
            if (count > most || step.scale < READABLE) break;
            further.push(step);
        }
        const end = this.#furthest(reading, further.at(-1) ?? natural, most) ?? further.pop();
        if (!end) return steps;
        // Further back, one sees more: smaller matches, and never fewer of them. The furthest one always stays.
        for (const [index, step] of further.entries()) if (step.scale > (further[index + 1] ?? end).scale && step.seen.size >= (steps.at(-1) as Step).seen.size) steps.push(step);
        return [...steps, end];
    }

    /** Everything at once, or as many rounds as hold, when that shows more than this step. All of them most often do: they are tried first, then half of what is left. */
    #furthest(reading: Reading, step: Step, limit: number): Step | undefined {
        let found: Step | undefined;
        let [least, most] = [step.count, limit];
        for (let count = most; count > least; count = Math.ceil((least + most) / 2)) {
            const wider = this.#try(reading, rounds(count, true));
            if (wider.holds) [found, least] = [wider, count];
            else most = count - 1;
        }
        if (found || step.whole) return found;
        const all = this.#try(reading, rounds(step.count, true));
        return all.whole ? all : undefined;
    }

    /** The smallest scale, which the page may raise. */
    get #least(): number {
        const asked = Number(this.#parts.host.getAttribute('min-zoom')) || 0;
        return Math.min(1, Math.max(LEAST, asked));
    }

    /** The height the frame gets when it asks for this one: a site that sets the height of the tag has the last word. The frame keeps asking, so that the tag changes size, and the view with it, once the site no longer does. */
    #stretch(height: number): number {
        const { frame } = this.#parts;
        frame.style.blockSize = `${height}px`;
        return tall(frame);
    }

    #try(reading: Reading, level: Level): Step {
        const key = [level.count, level.alone, level.far, this.#largestFor(level), this.#height].join();
        const known = this.#tried.get(key);
        if (known) return known;
        const screen = crop(reading, level, 0);
        const { places, groupOf } = this.#lay(screen);
        const fit = this.#fit(screen, level.far);
        const seen = new Set(reading.matches.filter(({ column, element }) => column < level.count && places.has(element) && (fit.whole || groupOf(element)[1] < fit.shown)));
        const step = { ...level, ...fit, seen, search: this.#search };
        this.#tried.set(key, step);
        return step;
    }

    /** At its opening size and further back, a match keeps the size the site gave it at most; closer, it grows. */
    #largestFor({ count, alone }: Pick<Level, 'count' | 'alone'>): number {
        return count < this.#natural.count || (alone && !this.#natural.alone) ? LARGEST : 1;
    }

    /** Finds the scale of a screen just laid out. `far`: everything at once, when matches keep the smallest size there is. */
    #fit({ count, alone, sides }: Screen, far: boolean, most = this.#largestFor({ count, alone })): Fit {
        const { room, columns, groups } = this.#parts;
        const { width, least } = columns;
        const height = this.#height;
        const one = ({ head, pitch }: Groups): number => head + pitch;
        const complete = groups.tiers.length === 1 || count === Math.max(...sides.values()); // short of the whole bracket, one side at a time
        const need = far && complete && height / together(groups) >= this.#least ? together : one;
        const widest = room / (count * (width + least) - least + 2 * EDGE);
        let scale = Math.max(this.#least, Math.min(most, round(Math.min(widest, height / need(groups)))));
        let scaled = this.#scale(scale);
        // Smaller, borders do not shrink along, and browsers round each row: on a hundred of them, a smaller step changes nothing.
        for (let tries = 0; tries < 6 && scale > this.#least && need(scaled) * scale > height; tries++) {
            scale = Math.max(this.#least, round((height / need(scaled)) * 0.995));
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

/** How many matches a level shows at once: those of one side, on average, until everything holds. */
const onScreen = ({ seen, whole, tiers }: Step): number => seen.size / (whole ? 1 : tiers.length);

/** So many rounds, as many matches as the frame holds. */
const rounds = (count: number, far = false): Level => ({ count, alone: false, far });

/** The roundest scale just below this one; this one, when each costs too much. */
const round = (scale: number): number => SHARES.map((share) => Math.floor(scale * share + 1e-6) / share).find((one) => one >= scale * KEPT) ?? scale;

/** Whether a level shows all that another one shows of this side. */
const covers = (level: Step, other: Step, section: string | undefined): boolean =>
    (level.whole || !other.whole) && [...other.seen].every((match) => match.round.section !== section || level.seen.has(match));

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

/** Short of the whole bracket, a side shows no more columns than its own. */
export function crop(reading: Reading, { count: most, alone, whole }: Level & { readonly whole?: boolean }, first: number, side: number = reading.columns): Screen {
    const count = whole ? most : Math.min(most, side);
    const columns = Math.max(side, count);
    const start = Math.max(0, Math.min(first, columns - count));
    return { ...reading, columns, first: start, count, alone, end: Math.min(columns, start + count + 1) };
}
