/** A scroll that has said nothing for this long is at rest, in milliseconds. */
const REST = 100;

const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

interface Answers {
    /** A finger or a wheel holds it: it answers once released. */
    readonly held: () => boolean;
    readonly moves: () => void;
    /** Told which way it was going: 1 to the right or down, -1 to the left or up. */
    readonly rests: (way: number) => void;
}

/** One direction of the scroll: where it is, and how to send it somewhere. */
export class Scroll {
    readonly #box: HTMLElement;
    readonly #side: 'left' | 'top';
    readonly #answers: Answers;
    #last = 0;
    #way = 0;
    #timer = 0;
    #resting = true;
    /** Since it last rested. Asked again after a glide that could move nothing, `rests` would ask for the same glide, endlessly. */
    #moved = false;

    constructor(box: HTMLElement, side: 'left' | 'top', answers: Answers) {
        this.#box = box;
        this.#side = side;
        this.#answers = answers;
        const listen = (): void => {
            this.#way = Math.sign(this.position - this.#last) || this.#way;
            this.#last = this.position;
            this.#moved = true;
            this.#stir();
            answers.moves();
        };
        box.addEventListener('scroll', listen, { passive: true });
        box.addEventListener('scrollend', () => this.#rest());
    }

    get resting(): boolean {
        return this.#resting;
    }

    get position(): number {
        return this.#side === 'left' ? this.#box.scrollLeft : this.#box.scrollTop;
    }

    /** Followed by a rest even when it is already there: a scroll may have stopped halfway while a closed panel hid it. */
    jump(position: number): void {
        this.#moved = true;
        this.#stir();
        this.#go(position, 'instant');
    }

    glide(position: number): void {
        this.#way = Math.sign(position - this.position) || this.#way;
        this.#go(position, calm?.matches ? 'instant' : 'smooth');
    }

    /** A scroll under way ignores the stops until it rests: when they change, browsers send it to the nearest one. */
    loosen(): void {
        if (!this.#resting || this.#answers.held()) this.#box.style.scrollSnapType = 'none';
    }

    tighten(): void {
        if (this.#resting && !this.#answers.held()) this.#box.style.scrollSnapType = '';
    }

    /** Already there, it asks for nothing: asking would stop a scroll under way. */
    #go(position: number, behavior: ScrollBehavior): void {
        if (Math.abs(position - this.position) < 1) return;
        this.#stir();
        this.#box.scrollTo({ [this.#side]: position, behavior });
        this.#last = this.position; // a jump is no direction
    }

    #stir(): void {
        this.#resting = false;
        clearTimeout(this.#timer);
        this.#timer = setTimeout(() => this.#rest(), REST);
    }

    #rest(): void {
        clearTimeout(this.#timer);
        if (this.#resting) return;
        this.#resting = true;
        const moved = this.#moved;
        this.#moved = false;
        if (moved && !this.#answers.held()) this.#answers.rests(this.#way);
        this.tighten();
    }
}
