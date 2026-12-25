export interface Point {
    readonly x: number;
    readonly y: number;
}

/** A point, and the size of what shows there. */
export interface Spot extends Point {
    readonly scale: number;
}

/** What shows at one moment, in pixels of the screen, from the corner of the frame. */
export type Spots = ReadonlyMap<HTMLElement, Spot>;

interface Phase {
    readonly duration: number;
    readonly easing: string;
}
export type Kind = 'camera' | 'round' | 'held';
const PHASES: Readonly<Record<Kind, Phase>> = {
    /** The visitor steps back or closer, like a camera. */
    camera: { duration: 340, easing: 'cubic-bezier(.4, 0, .2, 1)' },
    round: { duration: 260, easing: 'ease-in-out' },
    held: { duration: 1000, easing: 'linear' },
};
const ENTER = 'cubic-bezier(.2, .7, .3, 1)';

interface Stage {
    /** Asked at each step: the lines follow the matches. */
    readonly moves: () => void;
    readonly ends: () => void;
}

/** Leads each thing from where it was to where it is: the page is already laid out, only what shows is late. */
export class Motion {
    readonly #stage: Stage;
    #moves: Animation[] = [];

    constructor(stage: Stage) {
        this.#stage = stage;
    }

    get running(): boolean {
        return this.#moves.length > 0;
    }

    /** `laid` is what the page holds once laid out, `to` where the movement leads: elsewhere only for what leaves, or under two fingers. */
    play(kind: Kind, from: Spots, to: Spots, laid: Spots): void {
        this.stop();
        for (const [element, end] of to) {
            const start = from.get(element);
            const { x, y, scale } = laid.get(element) ?? end;
            const at = (spot: Point, size: number): Keyframe => ({
                translate: `${(spot.x - x) / scale}px ${(spot.y - y) / scale}px`,
                scale: size / scale,
                transformOrigin: '0 50%',
            });
            if (!start) this.#play(element, [{ opacity: 0 }, { opacity: 1 }], PHASES.camera);
            else if (kind === 'round' && start.x !== end.x) {
                // Back, lines spread and make room, then the matches of the round before come in along them; onwards, that round leaves before the others close up.
                const turn = start.x < end.x ? at({ x: start.x, y: end.y }, end.scale) : at({ x: end.x, y: start.y }, start.scale);
                const spread = { ...at(start, start.scale), easing: PHASES.round.easing };
                const enter = { ...turn, easing: ENTER };
                this.#play(element, [spread, enter, at(end, end.scale)], { duration: 2 * PHASES.round.duration, easing: 'linear' });
            } else this.#play(element, [at(start, start.scale), at(end, end.scale)], PHASES[kind]);
        }
        const moves = this.#moves;
        const step = (): void => {
            if (moves !== this.#moves) return;
            this.#stage.moves();
            requestAnimationFrame(step);
        };
        step();
        Promise.all(moves.map(({ finished }) => finished)).then(this.stop, () => {});
    }

    /** From here on the caller is the clock: 0 at the start, 1 at the end. */
    seek(progress: number): void {
        for (const move of this.#moves) {
            move.pause();
            move.currentTime = progress * PHASES.held.duration;
        }
    }

    readonly stop = (): void => {
        if (!this.running) return;
        for (const move of this.#moves) move.cancel();
        this.#moves = [];
        this.#stage.ends();
    };

    #play(element: HTMLElement, frames: Keyframe[], how: Phase): void {
        this.#moves.push(element.animate(frames, { fill: 'both', ...how }));
    }
}
