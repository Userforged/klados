import { calm } from '../accessibility/calm.ts';
import { reach } from '../accessibility/reach.ts';
import type { Zoom } from '../components/buttons.ts';
import { entitle } from '../components/title.ts';
import { Base, define } from '../element.ts';
import { READ } from '../reading/competition.ts';
import { type Match, type Round, read } from '../reading/tree.ts';
import { Watch } from '../reading/watch.ts';
import { Drawing, WRITTEN } from './circle/drawing.ts';
import { type Arrangement, arrange, between, type Piece, type Scene, unwind, type Wheel, wheel } from './circle/wheel.ts';

/** How long a movement takes, in milliseconds. */
const TIME = 600;

const SETTINGS = ['aria-label', 'score-rounds', 'hide-zoom-buttons', 'hide-controls', 'label-in', 'label-out'];

const NOTHING: Arrangement = { pieces: new Map(), shown: 0, depth: 0, scores: false };

/** Even, but for a soft start and a soft end. */
const pace = (time: number): number => {
    const soft = 0.18;
    const slope = 2 * soft * (1 - soft);
    if (time < soft) return time ** 2 / slope;
    return time > 1 - soft ? 1 - (1 - time) ** 2 / slope : (time - soft / 2) / (1 - soft);
};

/** A circle whose unit is the player: two neighbours on a ring are a match, and the winner moves inwards. */
export class KladosSingleCircle extends Base {
    readonly #internals = this.attachInternals();
    readonly #watch = new Watch(this, () => this.#draw(), { written: WRITTEN, texts: true });
    readonly #warned = new Set<string>();
    #drawing!: Drawing;
    #wheel: Wheel = { seats: new Map(), last: [], apart: [] };
    #laid: Arrangement = NOTHING;
    /** The match in the centre, by its identifier: a page may replace every element at once. */
    #centre: string | undefined;
    #rounds = Infinity;
    #frame = 0;
    #loads = 0;
    #moving = false;

    connectedCallback(): void {
        if (!this.shadowRoot) this.#build();
        this.#draw(false);
    }

    disconnectedCallback(): void {
        cancelAnimationFrame(this.#frame);
        this.#watch.stop();
        this.#drawing.empty();
        this.#laid = NOTHING;
    }

    /**
     * One round less, or one more; with none left around this centre, the next match takes its place.
     * `max` leaves one round, `min` shows the whole bracket.
     */
    zoom(way: Zoom): void {
        const { shown, depth } = this.#laid;
        const can = this.#can;
        const centre = this.#named(this.#centre);
        if (can.in && way === 'in') this.#rounds = shown - 1;
        else if (can.in && way === 'max') this.#rounds = 1;
        else if (can.out && way === 'out' && shown < depth) this.#rounds = shown + 1;
        else if (can.out && (way === 'out' || way === 'min')) {
            this.#centre = way === 'out' && centre ? this.#after(centre) : undefined;
            this.#rounds = Infinity;
        } else return;
        this.#draw();
    }

    back(match: string, player = 1): void {
        this.#visit(this.#named(match)?.sides[player - 1]?.from);
    }

    forward(match: string, place = 1): void {
        const from = this.#named(match);
        if (from) this.#visit(place === 1 ? from.next : this.#matches.find(({ sides }) => sides.some((side) => side.lost && side.from === from)));
    }

    /** Whether the zoom leads somewhere, each way. */
    get #can(): Readonly<Record<'in' | 'out', boolean>> {
        const { shown, depth } = this.#laid;
        return { in: shown > 1, out: shown < depth || this.#named(this.#centre) !== undefined };
    }

    get #matches(): Match[] {
        return [...this.#laid.pieces.keys()];
    }

    #named(id: string | undefined): Match | undefined {
        return this.#matches.find(({ element }) => element.dataset.match === id);
    }

    #visit(match: Match | undefined): void {
        if (!match) return;
        this.#centre = this.#wheel.apart.includes(match) ? undefined : this.#asCentre(match);
        if (this.#wheel.apart.includes(match)) this.#rounds = Infinity;
        this.#draw();
    }

    /** The only last match is the centre of the whole circle already. */
    #asCentre(match: Match | undefined): string | undefined {
        const { last } = this.#wheel;
        return last.length === 1 && match === last[0] ? undefined : match?.element.dataset.match;
    }

    #after(match: Match): string | undefined {
        return this.#asCentre(match.next);
    }

    #build(): void {
        const drawing = new Drawing(this);
        this.#drawing = drawing;
        this.#internals.role = 'region';
        for (const button of drawing.buttons) button.addEventListener('click', () => this.zoom(button.dataset.zoom as Zoom));
        const steer = (event: KeyboardEvent): void => {
            if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return; // the browser's own shortcuts, such as the page before
            const to = this.#toward(event.key);
            if (!to) return;
            event.preventDefault();
            this.#visit(to);
        };
        drawing.bar.addEventListener('keydown', steer);
        drawing.room.addEventListener('keydown', steer);
        // No size tells that the site moved the bar to the other end.
        new IntersectionObserver(() => drawing.align(), { root: drawing.bar.parentElement, rootMargin: '0px 0px -50%' }).observe(drawing.bar);

        const over = (event: PointerEvent): void => {
            const match = drawing.at(event);
            drawing.over(match && this.#leads(match) ? match : undefined);
        };
        drawing.svg.addEventListener('pointermove', over);
        drawing.svg.addEventListener('pointerleave', () => drawing.over(undefined));
        drawing.svg.addEventListener('click', (event) => this.#press(drawing.at(event)));

        const focus = ({ target, type }: Event): void =>
            drawing.focus(type === 'focusin' && (target as Element).matches('[data-match]:focus-visible') ? (target as Element) : undefined);
        this.addEventListener('focusin', focus);
        this.addEventListener('focusout', focus);
        reach(this, (target) => {
            if ((target as Element).matches('[data-match][hidden]')) this.#visit(this.#matches.find(({ element }) => element === target));
        });
        const loaded = (): void => {
            cancelAnimationFrame(this.#loads);
            this.#loads = requestAnimationFrame(() => this.#draw(this.#moving));
        };
        this.addEventListener('load', loaded, true); // an image has its shape once it is there
    }

    /** Where an arrow key leads from the match in the middle. Without a final, right goes round the last matches. */
    #toward(key: string): Match | undefined {
        const { last } = this.#wheel;
        const own = this.#named(this.#centre) ?? last[0];
        if (!own) return undefined;
        if (key === 'ArrowRight') return own.next ?? (last.length > 1 ? last[(last.indexOf(own) + 1) % last.length] : undefined);
        return own.sides[['ArrowUp', 'ArrowDown'].indexOf(key)]?.from;
    }

    /** Whether a press on this match does something. */
    #leads(match: Match): boolean {
        return this.#isLink(match) || !(this.#wheel.apart.includes(match) || (this.#centre === undefined && this.#asCentre(match) === undefined));
    }

    #isLink({ element }: Match): boolean {
        return element.matches('a[href]');
    }

    /** A match goes to the centre; pressed there, it opens its page, or else gives way to the next one. */
    #press(match: Match | undefined): void {
        if (!match || !this.#leads(match)) return;
        const isApart = this.#wheel.apart.includes(match);
        const isCentre = this.#asCentre(match) === this.#centre;
        if ((isApart || isCentre) && this.#isLink(match)) match.element.click();
        else {
            this.#centre = isCentre ? this.#after(match) : this.#asCentre(match);
            this.#draw();
        }
    }

    /** Reads the page, finds where everything goes, then leads it there. */
    #draw(moves = true): void {
        entitle(this, this.#internals);
        if (!this.isConnected) return;
        const { matches, rounds: written } = read(this, [], this.#warned);
        const rounds = written.filter((round) => round.matches.length); // an empty one stays below, with what it says
        cancelAnimationFrame(this.#frame);
        const wasMoving = this.#moving;
        this.#moving = false;
        if (!matches.length) {
            this.#internals.states.clear();
            this.#drawing.leave();
        } else if (this.clientWidth) {
            for (const state of ['drawn', 'single-circle']) this.#internals.states.add(state);
            const before = new Map([...this.#drawing.now].map(([{ element }, piece]) => [element.dataset.match, piece]));
            this.#drawing.offer();
            this.#wheel = wheel(matches);
            const centre = matches.find(({ element }) => element.dataset.match === this.#centre);
            if (!centre || !this.#wheel.seats.has(centre)) this.#centre = undefined;
            this.#drawing.place(matches, new Set(rounds.flatMap(({ title }) => title ?? [])));
            const { width, height } = this.#drawing.size;
            const scene = this.#scene();
            const goals = JSON.stringify([...this.#laid.pieces.values()]);
            this.#laid = arrange(this.#wheel, scene, (side) => this.#drawing.ink(side));
            this.#dress(rounds);

            const same = before.size === matches.length && matches.every(({ element }) => before.has(element.dataset.match));
            const still =
                !moves || !same || scene.width !== width || scene.height !== height || (!wasMoving && goals === JSON.stringify([...this.#laid.pieces.values()])) || calm?.matches;
            if (still) this.#drawing.show(this.#laid.pieces, this.#laid.pieces, this.#laid.pieces);
            else this.#move(new Map(matches.map((match) => [match, before.get(match.element.dataset.match) as Piece])));
        }
        this.#watch.follow(new Set([this, this.#drawing.room]), [...READ, ...SETTINGS]);
    }

    #scene(): Scene {
        const room = this.#drawing.fit(this.#wheel.apart.length);
        return {
            ...room,
            centre: this.#wheel.seats.keys().find(({ element }) => element.dataset.match === this.#centre),
            rounds: this.#rounds,
            scores: this.hasAttribute('score-rounds') ? Number(this.getAttribute('score-rounds')) : Infinity,
        };
    }

    #dress(rounds: readonly Round[]): void {
        const { scores } = this.#laid;
        const { last } = this.#wheel;
        const centre = this.#named(this.#centre) ?? (last.length === 1 ? last[0] : undefined);
        this.#internals.states[scores ? 'delete' : 'add']('far');
        this.#drawing.dress(rounds, centre, this.#can);
    }

    #move(from: ReadonlyMap<Match, Piece>): void {
        const to = this.#laid.pieces;
        const start = performance.now();
        this.#moving = true;
        const starts = new Map([...from].map(([match, piece]) => [match, unwind(piece, to.get(match) ?? piece)]));
        const step = (): void => {
            const time = Math.min(1, (performance.now() - start) / TIME);
            this.#drawing.show(new Map([...to].map(([match, goal]) => [match, between(starts.get(match) ?? goal, goal, pace(time))])), starts, to);
            this.#watch.forget();
            if (time < 1) this.#frame = requestAnimationFrame(step);
            else this.#moving = false;
        };
        step();
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'klados-single-circle': KladosSingleCircle;
    }
}

define('klados-single-circle', KladosSingleCircle);
