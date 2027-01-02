import { calm } from '../accessibility/calm.ts';

interface Answers {
    /** A finger or a wheel holds it: it answers once released. */
    readonly held: () => boolean;
    readonly moves: () => void;
    /** Told which way it was going: 1 towards the next round or down, -1 towards the one before or up. */
    readonly rests: (way: number) => void;
}

/** How far from its round or its group a scroll may rest, in pixels: browsers round. */
export const CLOSE = 2;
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
    /** Sent to `#aim`, and nobody took it over: whatever the browser does meanwhile, it rests there. */
    #sent = false;
    /** Led back once where it was sent, and beside it again: the next time, at once. */
    #corrected = false;
    #resting = true;
    /** Since it last rested. Asked again after a glide that could move nothing, `rests` would ask for the same glide, endlessly. */
    #moved = false;
    #stuck: ReturnType<typeof setTimeout> | undefined;

    constructor(box: HTMLElement, side: 'left' | 'top', answers: Answers) {
        this.#box = box;
        this.#side = side;
        this.#answers = answers;
        box.addEventListener('scroll', () => {
            if (answers.held()) this.#sent = false;
            if (!this.#sent) this.#way = Math.sign(this.position - this.#last) || this.#way;
            this.#last = this.position;
            this.#moved = true;
            this.#resting = false;
            if (this.#stuck) this.#wait();
            answers.moves();
        });
        box.addEventListener('scrollend', () => this.#rest());
        box.addEventListener('keydown', () => {
            this.#sent = false;
        });
    }

    get resting(): boolean {
        return this.#resting;
    }

    /** Where it is, or where it is going. */
    get goal(): number {
        return this.#sent ? this.#aim : this.position;
    }

    get aim(): number {
        return this.#aim;
    }

    get position(): number {
        return this.#sign * (this.#side === 'left' ? this.#box.scrollLeft : this.#box.scrollTop);
    }

    /** From right to left, browsers count down from 0. */
    get #sign(): number {
        return this.#side === 'left' && this.#box.matches(':dir(rtl)') ? -1 : 1;
    }

    /** Followed by a rest even when it is already there. A scroll still under way ends first: a second one beside it would stop both. */
    jump(position: number): void {
        const rested = this.#resting;
        this.#moved = true;
        this.#resting = false;
        const went = this.#go(position);
        this.#sent ||= went; // already there, a scroll of the visitor's stays theirs
        if (went) return;
        if (rested) queueMicrotask(() => this.#rest());
        else this.#wait();
    }

    glide(position: number): void {
        this.#way = Math.sign(position - this.position) || this.#way;
        const went = this.#go(position, true);
        if (this.#sent && !went) this.#box.scrollTo({ [this.#side]: this.#sign * position, behavior: 'instant' }); // called back before it left
        this.#sent ||= went;
        this.#answers.moves(); // where it goes has changed: the page may be replaced before the first pixel
    }

    /** A scroll under way ignores the stops until it rests: when they change, browsers send it to the nearest one. */
    loosen(): void {
        if (!this.#resting || this.#answers.held()) this.#box.style.scrollSnapType = 'none';
    }

    tighten(): void {
        if (this.#resting && !this.#answers.held()) this.#box.style.scrollSnapType = '';
    }

    /** Already there, it asks for nothing: asking would stop a scroll under way. */
    #go(wanted: number, smooth = false): boolean {
        const behavior = smooth && !calm?.matches ? 'smooth' : 'instant';
        const { scrollWidth, clientWidth, scrollHeight, clientHeight } = this.#box;
        const position = Math.min(wanted, this.#side === 'left' ? scrollWidth - clientWidth : scrollHeight - clientHeight); // further, it would never arrive
        this.#aim = position;
        if (Math.abs(position - this.position) <= ROUNDED) return false;
        this.#resting = false;
        this.#box.scrollTo({ [this.#side]: this.#sign * position, behavior });
        this.#last = this.position; // a jump is no direction
        if (behavior === 'instant') this.#aim = this.#last; // a stop may hold it beside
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
        const lost = this.#sent && !this.#answers.held() && Math.abs(this.#aim - this.position) > ROUNDED;
        this.#moved = this.#sent = lost && this.#go(this.#aim, !this.#corrected); // browsers may tell of a jump only after its end
        this.#corrected = lost;
        if (moved && !this.#sent && !this.#answers.held()) this.#answers.rests(this.#way);
        if (this.#resting) this.#aim = this.position;
        this.tighten();
    }
}
