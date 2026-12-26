export const calm: MediaQueryList | undefined = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

interface Answers {
    /** A finger or a wheel holds it: it answers once released. */
    readonly held: () => boolean;
    readonly moves: () => void;
    /** Told which way it was going: 1 to the right or down, -1 to the left or up. */
    readonly rests: (way: number) => void;
}

/** Without a movement for this long, in milliseconds, a scroll is over: hidden halfway, or stopped by another, it never says so. */
const STUCK = 150;
/** In pixels. Browsers round the sizes that say how far a scroll goes: it may never reach the last one. */
const ROUNDED = 1;

/** One direction of the scroll: where it is, and how to send it somewhere. */
export class Scroll {
    readonly #box: HTMLElement;
    readonly #side: 'left' | 'top';
    readonly #answers: Answers;
    /** Where it last rested, or was last sent. A browser scrolls before it tells of the wheel: the position of that moment is no starting point. */
    #aim = 0;
    #last = 0;
    #way = 0;
    /** On its way to `#aim`, and nobody took it over: a browser that goes back to the nearest stop at the same time may win. */
    #sent = false;
    /** Stopped halfway, then sent elsewhere: Chromium adds what the glide still covered meanwhile, which is no gesture. */
    #stopped = false;
    #resting = true;
    /** Since it last rested. Asked again after a glide that could move nothing, `rests` would ask for the same glide, endlessly. */
    #moved = false;
    #stuck: ReturnType<typeof setTimeout> | undefined;

    constructor(box: HTMLElement, side: 'left' | 'top', answers: Answers) {
        this.#box = box;
        this.#side = side;
        this.#answers = answers;
        box.addEventListener('scroll', () => {
            if (answers.held()) this.#sent = this.#stopped = false;
            if (!this.#sent) this.#way = Math.sign(this.position - this.#last) || this.#way;
            this.#last = this.position;
            this.#moved = true;
            this.#resting = false;
            if (this.#stuck) this.#wait();
            answers.moves();
        });
        box.addEventListener('scrollend', () => this.#rest());
        box.addEventListener('keydown', () => {
            this.#sent = this.#stopped = false;
        });
    }

    get resting(): boolean {
        return this.#resting;
    }

    get sent(): boolean {
        return this.#sent;
    }

    get aim(): number {
        return this.#aim;
    }

    get position(): number {
        return this.#side === 'left' ? this.#box.scrollLeft : this.#box.scrollTop;
    }

    /** Followed by a rest even when it is already there. A scroll still under way ends first: a second one beside it would stop both. */
    jump(position: number): void {
        const rested = this.#resting;
        this.#moved = true;
        this.#resting = false;
        if (this.#go(position, 'instant')) return;
        if (rested) queueMicrotask(() => this.#rest());
        else this.#wait();
    }

    /** Where it is, for good: a jump to that very place would let a glide go on. */
    stop(): void {
        this.#sent = false;
        this.#stopped = true;
        this.#box.scrollTo({ [this.#side]: this.position, behavior: 'instant' });
    }

    glide(position: number): void {
        this.#way = Math.sign(position - this.position) || this.#way;
        const wasSent = this.#sent;
        this.#stopped = false;
        this.#sent = this.#go(position, calm?.matches ? 'instant' : 'smooth');
        if (wasSent && !this.#sent) this.stop(); // called back before it left
    }

    /** A scroll under way ignores the stops until it rests: when they change, browsers send it to the nearest one. */
    loosen(): void {
        if (!this.#resting || this.#answers.held()) this.#box.style.scrollSnapType = 'none';
    }

    tighten(): void {
        if (this.#resting && !this.#answers.held()) this.#box.style.scrollSnapType = '';
    }

    /** Already there, it asks for nothing: asking would stop a scroll under way. */
    #go(wanted: number, behavior: ScrollBehavior): boolean {
        const { scrollWidth, clientWidth, scrollHeight, clientHeight } = this.#box;
        const position = Math.min(wanted, this.#side === 'left' ? scrollWidth - clientWidth : scrollHeight - clientHeight); // further, it would never arrive
        this.#aim = position;
        if (Math.abs(position - this.position) <= ROUNDED) return false;
        this.#resting = false;
        this.#box.scrollTo({ [this.#side]: position, behavior });
        this.#last = this.position; // a jump is no direction
        this.#wait();
        return true;
    }

    #wait(): void {
        clearTimeout(this.#stuck);
        this.#stuck = setTimeout(() => this.#rest(), STUCK);
    }

    #rest(): void {
        clearTimeout(this.#stuck);
        this.#stuck = undefined;
        if (this.#resting) return;
        this.#resting = true;
        const moved = this.#moved;
        this.#moved = false;
        const short = this.#sent && (this.#aim - this.position) * this.#way > ROUNDED;
        const drifted = this.#stopped && Math.abs(this.#aim - this.position) > ROUNDED;
        this.#sent = false;
        this.#stopped = false;
        if (moved && !this.#answers.held()) {
            if (drifted) this.#go(this.#aim, 'instant');
            else if (short)
                this.#go(this.#aim, 'smooth'); // once: it is no longer « sent »
            else this.#answers.rests(this.#way);
        }
        if (this.#resting) this.#aim = this.position;
        this.tighten();
    }
}
