import { calm } from '../accessibility/calm.ts';
import type { Parts } from '../components/frame.ts';
import { hide, OFF, reveal } from '../components/place.ts';
import type { Spot } from '../components/point.ts';
import type { Match, Reading } from '../reading/tree.ts';
import { type Kind, Motion, type Spots } from './motion.ts';

interface Stage {
    /** What is on screen: without a match, there is nothing to move. */
    readonly screen: () => Pick<Reading, 'matches' | 'rounds'>;
    /** The page's elements the view wrote on and does not hide. */
    readonly shown: () => ReadonlySet<HTMLElement>;
    /** Says where each match rests, from the corner of the frame: for one out of sight. */
    readonly rest: () => (match: Match) => Spot | undefined;
    readonly moves: () => void;
    /** The matches on their way out have just been written on: whoever watches the page must take that as our own. */
    readonly starts: () => void;
    readonly ends: () => void;
}

/** Moves from one screen to the next: what showed, what shows now, and the matches on their way out. */
export class Camera {
    readonly #parts: Parts;
    readonly #stage: Stage;
    readonly #motion: Motion;
    /** Matches on their way out, shown until the movement ends. */
    #leaving: HTMLElement[] = [];

    constructor(parts: Parts, stage: Stage) {
        this.#parts = parts;
        this.#stage = stage;
        this.#motion = new Motion({
            moves: stage.moves,
            ends: () => this.#land(),
        });
    }

    get running(): boolean {
        return this.#motion.running;
    }

    seek(progress: number): void {
        this.#motion.seek(progress);
    }

    stop(): void {
        this.#motion.stop();
    }

    /** Redraws, then leads what showed to what is now laid out, around the match that two fingers hold. Returns how much that one grows on the way. */
    move(kind: Kind, redraw: () => void, held?: HTMLElement): number {
        const [from, shown] = [this.#see(), this.#stage.shown()];
        redraw();
        const { matches } = this.#stage.screen();
        if (calm?.matches || !matches.length) return 1;
        const to = this.#see();
        for (const { element } of matches) {
            if (!element.hidden || !shown.has(element) || !to.has(element)) continue;
            reveal(element, OFF);
            this.#leaving.push(element);
        }
        const laid = new Map(to);
        for (const element of this.#leaving) laid.set(element, this.#parts.where(element));
        const visible = [...to].filter(([element]) => !element.hidden);
        const [a, b] = [held && from.get(held), held && to.get(held)];
        const by = a && b ? { x: a.x - b.x, y: a.y - b.y } : { x: 0, y: 0 };
        const spots = new Map(visible.map(([element, { x, y, scale }]) => [element, { x: x + by.x, y: element.dataset.match ? y + by.y : y, scale }]));
        this.#parts.frame.classList.add('moving');
        this.#motion.play(kind, from, spots, laid, this.#parts.way);
        this.#stage.starts();
        return a && b ? b.scale / a.scale : 1;
    }

    /** What shows now, and where a match out of sight would. */
    #see(): Spots {
        const { matches, rounds } = this.#stage.screen();
        const { corner } = this.#parts;
        const rest = this.#stage.rest();
        const spots = new Map<HTMLElement, Spot>();
        for (const { title } of rounds) if (title && title.style.display !== 'none') spots.set(title, this.#parts.where(title, corner));
        for (const match of matches) {
            const { element } = match;
            const tail = element.hidden && rest(match);
            if (tail) spots.set(element, tail);
            else if (!element.hidden) spots.set(element, this.#parts.where(element, corner));
        }
        return spots;
    }

    #land(): void {
        this.#parts.frame.classList.remove('moving');
        for (const element of this.#leaving) hide(element);
        this.#leaving = [];
        this.#stage.ends();
    }
}
