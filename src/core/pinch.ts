interface Answers {
    /** Two fingers on a spot ask for one round less (-1) or more (1): says how much the match under them grows on the way, or nothing when there is no such level. */
    readonly take: (way: number, x: number, y: number) => number | undefined;
    /** From 0, the level they left, to 1, the one they ask for. */
    readonly seek: (progress: number) => void;
    readonly settle: (progress: number) => void;
}

/** Less is a trembling hand. */
const STARTS = 0.03;
/** Two levels may show a match at almost the same size: the fingers still need a way to go. */
const LEAST = 1.25;

/** Two fingers on the view, whose gap is the zoom. */
export class Pinch {
    readonly #answers: Answers;
    #gap = 0;
    #way = 0;
    #ratio = 1;
    #progress = 0;

    constructor(box: HTMLElement, answers: Answers) {
        this.#answers = answers;
        box.addEventListener('touchstart', ({ touches, target }) => {
            if (touches.length !== 2) return;
            this.#gap = gap(touches);
            for (const end of ['touchend', 'touchcancel'] as const) (target as HTMLElement).addEventListener(end, this.#end);
        });
        box.addEventListener('touchmove', (event) => this.#move(event), { passive: false });
    }

    #move(event: TouchEvent): void {
        const { touches } = event;
        const [one, two] = touches;
        if (!this.#gap || touches.length !== 2 || !one || !two) return;
        if (event.cancelable) event.preventDefault();
        const grown = gap(touches) / this.#gap;
        const take = (way: number): boolean => {
            const ratio = this.#answers.take(way, (one.clientX + two.clientX) / 2, (one.clientY + two.clientY) / 2);
            if (!ratio) return false;
            this.#way = way;
            this.#ratio = way < 0 ? Math.max(LEAST, ratio) : Math.min(1 / LEAST, ratio);
            return true;
        };
        if (!this.#way && (Math.abs(grown - 1) < STARTS || !take(grown > 1 ? -1 : 1))) return;
        const progress = (grown - 1) / (this.#ratio - 1);
        this.#progress = Math.max(0, Math.min(1, progress));
        this.#answers.seek(this.#progress);
        if (progress >= 1 && take(this.#way)) {
            this.#gap = gap(touches);
            this.#progress = 0;
        } else if (progress < -STARTS) {
            this.#answers.settle(0);
            this.#way = 0;
        }
    }

    readonly #end = ({ touches }: TouchEvent): void => {
        if (touches.length > 1) return;
        if (this.#way) this.#answers.settle(this.#progress);
        this.#gap = this.#way = 0;
    };
}

function gap([one, two]: TouchList): number {
    return one && two ? Math.hypot(one.clientX - two.clientX, one.clientY - two.clientY) : 0;
}
