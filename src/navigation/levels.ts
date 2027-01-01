import { type Parts, tall } from '../components/frame.ts';
import type { Place } from '../components/place.ts';
import type { Match, Reading } from '../reading/tree.ts';
import { type Fit, type Fitting, type Limits, READABLE } from './fit.ts';
import { crop, type GroupOf, type Level, type Screen } from './screen.ts';

/** A level the zoom may offer, and what it shows of each side before any scroll. */
export interface Step extends Level, Fit {
    readonly seen: ReadonlySet<Match>;
    /** The search that found it: the same one, when only the height of the matches changed since. */
    readonly search: number;
}

/** The smallest scale there is: below, the names and the lines of a match no longer have a pixel each. */
const LEAST = 0.1;
const NEAREST: Level = { count: 1, alone: true, far: false };
/** Closer than at the opening, matches never grow beyond this, or beyond less when the page says so. */
const LARGEST = 3;

interface Laid {
    readonly places: ReadonlyMap<HTMLElement, Place>;
    readonly groupOf: GroupOf;
}

/** The levels of the zoom: those on offer, the one it opens on, the one the visitor chose. */
export class Levels {
    /** The level the visitor asked for; none until they do. */
    #chosen: Step | undefined;
    /** What they had asked for before they took hold of the view. */
    #held: Step | undefined;
    /** The one the view opens on. */
    #opening!: Step;
    /** As many rounds as hold at the size the site gave its matches: the others are found from there. */
    #natural: Level = NEAREST;
    #start!: Step;
    readonly #parts: Parts;
    readonly #fitting: Fitting;
    readonly #lay: (screen: Screen) => Laid;
    /** From the closest to the furthest: one match, then more and more rounds, then the furthest level, when it shows more. */
    #levels: readonly Step[] = [];
    /** What the opening was found for: a result never changes it; another width, a setting, a late stylesheet, a late font or other rounds do. */
    #reason = '';
    #search = 0;
    /** The height and the place of every match and title, whatever the visitor sees. */
    #survey = '';
    /** What each level came to while they are found: some are asked for twice, and each one has the whole page laid out several times. */
    #tried = new Map<string, Step>();
    /** The height of the tag once the frame got its own. */
    #tag = 0;

    constructor(parts: Parts, fitting: Fitting, lay: (screen: Screen) => Laid) {
        this.#parts = parts;
        this.#fitting = fitting;
        this.#lay = lay;
    }

    /** The level on screen: the one asked for, or the one that shows the nearest number of matches when it is no longer offered; of rounds, when only the height of the matches changed. */
    get level(): Step {
        return this.#nearest(this.#chosen ?? this.#opening);
    }

    get limits(): Limits {
        const { far, scale } = this.level;
        return { far, most: scale, least: this.#least };
    }

    /** Asked for the opening, the view follows it when it changes. */
    choose(level: Step): void {
        this.#chosen = level === this.#nearest(this.#opening) ? undefined : level;
    }

    hold(): void {
        this.#held = this.#chosen;
    }

    restore(): void {
        this.#chosen = this.#held;
    }

    #nearest(asked: Step): Step {
        const weight = asked.search === this.#search ? 1000 : 0.01;
        const off = (step: Step): number => Math.abs(onScreen(step) - onScreen(asked)) + Math.abs(step.count - asked.count) * weight;
        return this.#levels.includes(asked) ? asked : (this.#levels.toSorted((a, b) => off(a) - off(b))[0] as Step);
    }

    /** The next redraw finds the opening again: a font that arrives changes heights alone, as a result does. */
    forget(): void {
        this.#reason = '';
    }

    /** Finds the levels again when the page changed. `stale`: a match may have another size than before, or has been replaced. */
    refresh(reading: Reading, stale: boolean): void {
        const { board, host, probe, room } = this.#parts;
        board.style.setProperty('--_inline', `${room}px`);
        const { width } = this.#parts.columns; // only now: the line above may change it
        const { paddingBlockStart, paddingBlockEnd, marginInlineEnd, marginBlockEnd } = getComputedStyle(probe);
        const settings = [paddingBlockStart, paddingBlockEnd, marginInlineEnd, marginBlockEnd].map((size) => Math.round(Number.parseFloat(size))); // Safari gives 31.99 for 32 once zoomed
        const links = reading.matches.map(({ column, sides }) => [column, ...sides.map(({ from, lost }) => from && `${lost} ${from.element.dataset.match}`)]); // a page may add them to matches already there
        const around = Math.round(this.#parts.around); // a late stylesheet may make the buttons taller
        const reason = [this.#least, this.#most, around, room, ...reading.sides, links, width, ...settings, isDressed(reading.matches[0])].join();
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
    beside(way: number, section: string | undefined, from: Step = this.level): Step | undefined {
        if (way > 0) return this.#levels.slice(this.#levels.indexOf(from)).find((step) => !covers(from, step, section));
        const largest = this.#largest(from, section);
        const closer = this.#largest(this.#levels[this.#levels.indexOf(largest) - 1] ?? largest, section);
        return closer === from ? undefined : closer;
    }

    /** Where repeated steps that way stop; none when there is not even one. */
    end(way: number, section: string | undefined): Step | undefined {
        let last: Step | undefined;
        for (let step = this.beside(way, section); step; step = this.beside(way, section, step)) last = step;
        return last;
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

    /** Finds the levels. The opening stays the same when only the height of the matches changed. */
    #open(reading: Reading, again: boolean): void {
        const { host } = this.#parts;
        if (!again && this.#chosen) this.#chosen = this.level; // chosen before the frame changed, it is judged by its rounds from now on
        this.#tried = new Map();
        this.#fitting.grow();
        if (again) {
            this.#natural = NEAREST;
            let count = 1;
            for (let fit: Fit; count < reading.columns; count++) {
                fit = this.#try(reading, rounds(count + 1));
                if (!fit.holds || fit.scale < 1) break;
            }
            if (count > 1 || this.#try(reading, rounds(1)).shown > 1) this.#natural = rounds(count);
        }
        this.#fitting.adopt(this.#try(reading, this.#natural));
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
        if (!natural.alone) {
            const nearest = this.#try(reading, NEAREST);
            // Under a lower `max-zoom`, a single match may be no larger than a few: it would only show less.
            if (this.#most === LARGEST || nearest.scale > steps[0].scale) steps.unshift(nearest);
        }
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

    get #most(): number {
        const asked = Number.parseFloat(this.#parts.host.getAttribute('max-zoom') ?? '');
        return Number.isNaN(asked) ? LARGEST : Math.min(LARGEST, Math.max(1, asked));
    }

    #try(reading: Reading, level: Level): Step {
        const key = [level.count, level.alone, level.far, this.#largestFor(level), this.#fitting.height].join();
        const known = this.#tried.get(key);
        if (known) return known;
        const screen = crop(reading, level, 0);
        const { places, groupOf } = this.#lay(screen);
        const fit = this.#fitting.fit(screen, { far: level.far, most: this.#largestFor(screen), least: this.#least });
        const seen = new Set(reading.matches.filter(({ column, element }) => column < level.count && places.has(element) && (fit.whole || groupOf(element)[1] < fit.shown)));
        const step = { ...level, ...fit, seen, search: this.#search };
        this.#tried.set(key, step);
        return step;
    }

    /** At its opening size and further back, a match keeps the size the site gave it at most; closer, it grows. */
    #largestFor({ count, alone }: Pick<Level, 'count' | 'alone'>): number {
        return count < this.#natural.count || (alone && !this.#natural.alone) ? this.#most : 1;
    }
}

/** Whether the view's own stylesheet has arrived: it gives a match its least width. */
export const isDressed = (match: Match | undefined): boolean => match !== undefined && Number.parseFloat(getComputedStyle(match.element).minInlineSize) > 0;

/** How many matches a level shows at once: those of one side, on average, until everything holds. */
const onScreen = ({ seen, whole, tiers }: Step): number => seen.size / (whole ? 1 : tiers.length);

/** So many rounds, as many matches as the frame holds. */
const rounds = (count: number, far = false): Level => ({ count, alone: false, far });

/** Whether a level shows all that another one shows of this side. */
const covers = (level: Step, other: Step, section: string | undefined): boolean =>
    (level.whole || !other.whole) && [...other.seen].every((match) => match.round.section !== section || level.seen.has(match));
