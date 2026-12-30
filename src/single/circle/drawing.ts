import { named } from '../../accessibility/names.ts';
import { isHidden } from '../../components/buttons.ts';
import { hide, release } from '../../components/place.ts';
import { TITLES } from '../../reading/competition.ts';
import type { Match, Round, Side } from '../../reading/tree.ts';
import { height, type Ink, line, middleOf, type Piece, RADIAN, type Scene, slice, type Tag, wrap } from './wheel.ts';

const css = `
:host { display: block; background: Canvas; font-family: var(--single-circle-font-family, inherit) }
:host(:state(drawn)) { display: flex; flex-direction: column; contain: inline-size }
:host([hidden]:not([hidden="until-found" i])) { display: none }
.title { display: block; order: -9 } /* above the bar, which the stylesheet sends up */
.all {
    background: inherit;
    position: relative;
    isolation: isolate;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
    block-size: 100%;
    max-block-size: inherit;
    overflow: clip;
}
.box {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
}
.box:has(> .room:focus-visible) { outline: auto; outline-offset: -2px }
.room { flex: 1 1 auto; min-block-size: 0; outline: none }
.bar {
    z-index: 1;
    display: flex;
    flex: none;
    order: -1;
    direction: ltr;
    justify-content: center;
    gap: min(12.5rem, 100% - 6.5rem);
    align-items: start;
    padding-block-end: 8px;
    background: inherit;
}
[hidden] { display: none !important }
button {
    inline-size: 44px;
    block-size: 44px;
    padding: 0;
    border: 1px solid light-dark(#c4cad1, #4b535c);
    border-radius: 10px;
    font: inherit;
    font-weight: 700;
    color: inherit;
    background: none;
    cursor: pointer;
}
[aria-disabled=true] { opacity: .3; cursor: default }
svg { position: absolute; inset: 0 0 auto; inline-size: 100% }
.lost { fill: var(--single-circle-slice-background, light-dark(#eef0f2, #2a2f36)) }
.won { fill: var(--single-circle-winner-slice-background, light-dark(#c9dffc, #1f3f66)) }
.over { fill: light-dark(#0000000d, #ffffff1a) }
.focus { fill: none; stroke: currentColor; stroke-width: 2px }
.lines { fill: none; stroke: var(--single-circle-line-color, light-dark(#7d8790, #8b949e)) }
.lines > path { stroke-width: calc(var(--_share) * var(--single-circle-line-width, 2px)) }
:host(:not(:state(drawn))) :has(slot) { all: unset; display: block }
:host(:not(:state(drawn))) :not(:has(slot), slot) { display: none !important }
`;

const html = `
<div class="all">
    <slot class="title"></slot>
    <div class="box">
        <div class="room"></div>
        <svg aria-hidden="true"><g class="lines"></g><path class="lost"/><path class="won"/><path class="over"/><path class="focus"/></svg>
        <slot></slot>
    </div>
    <div class="bar" part="zoom"><button data-zoom="out" part="button out" aria-label="More rounds">−</button><button data-zoom="in" part="button in" aria-label="Fewer rounds">+</button></div>
</div>
`;

/** What the view writes on. */
export const WRITTEN: string = `[data-match], [data-match] *, ${TITLES}`;

/** The shadow root of the circle, and all that is drawn there or written on the page's elements. */
export class Drawing {
    readonly #host: HTMLElement;
    readonly #root: ShadowRoot;
    readonly #pen = document.createElement('canvas').getContext('2d');
    readonly svg: SVGSVGElement;
    readonly bar: HTMLElement;
    readonly room: HTMLElement;
    readonly #box: HTMLElement;
    /** What shows at this moment. */
    #now: ReadonlyMap<Match, Piece> = new Map();
    #size: { readonly width: number; readonly height: number } = { width: 0, height: 0 };
    #placed = new Set<HTMLElement>();
    /** By their elements: each reading makes its own matches. */
    #hover: Element | undefined;
    #focus: Element | undefined;

    constructor(host: HTMLElement) {
        this.#host = host;
        const root = host.attachShadow({ mode: 'open', slotAssignment: 'manual' });
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(css);
        root.adoptedStyleSheets = [sheet];
        root.innerHTML = html;
        this.#root = root;
        this.svg = this.#find<SVGSVGElement>('svg');
        this.bar = this.#find<HTMLElement>('.bar');
        this.room = this.#find<HTMLElement>('.room');
        this.#box = this.#find<HTMLElement>('.box');
    }

    get now(): ReadonlyMap<Match, Piece> {
        return this.#now;
    }

    get size(): { readonly width: number; readonly height: number } {
        return this.#size;
    }

    get buttons(): NodeListOf<HTMLElement> {
        return this.#root.querySelectorAll<HTMLElement>('[data-zoom]');
    }

    /** As wide as the tag, never taller than 85 % of the window, unless the page sets a height. */
    fit(apart: number): Pick<Scene, 'width' | 'height' | 'size'> {
        return this.#fit(apart, true);
    }

    #fit(apart: number, again: boolean): Pick<Scene, 'width' | 'height' | 'size'> {
        const { room } = this;
        const width = room.clientWidth;
        const natural = Math.min(width, Math.max(300, innerHeight * 0.85));
        const asked = Math.ceil(height(natural, width, apart));
        room.style.flexBasis = `${asked}px`;
        if (again && room.clientWidth !== width) return this.#fit(apart, false); // the page has won or lost its scrollbar
        const given = room.clientHeight;
        let size = given === asked ? natural : width;
        while (size > 2 && Math.ceil(height(size, width, apart)) > given) size--;
        this.#size = { width, height: given };
        this.svg.style.blockSize = `${given}px`;
        return { width, height: given, size };
    }

    /** Hides the buttons when the page asks to, their row with them: the circle itself then takes the keys. */
    offer(): void {
        const hidden = isHidden(this.#host, 'hide-zoom-buttons');
        const { bar, room } = this;
        if (bar.hidden === hidden) return;
        const { activeElement } = this.#root;
        if (hidden) {
            room.tabIndex = 0;
            if (bar.contains(activeElement)) room.focus({ preventScroll: true });
            bar.hidden = true;
        } else {
            bar.hidden = false;
            if (activeElement === room) (this.buttons[0] as HTMLElement).focus({ preventScroll: true });
            room.removeAttribute('tabindex');
        }
    }

    ink(side: Side): Ink {
        const [element, image] = partsOf(side);
        const won = element.hasAttribute('data-winner');
        if (image) return { width: image.naturalWidth || 60, height: image.naturalHeight || 40, image: true, won };
        const pen = this.#pen;
        const { fontFamily, fontWeight, fontStyle, fontSize, letterSpacing, textTransform } = getComputedStyle(element);
        const text = [...element.childNodes]
            .filter((node) => (node instanceof Element ? !node.matches('[data-place], [data-score]') : node instanceof Text))
            .map(({ textContent }) => textContent);
        const words = text.join('').replace(/\s+/g, ' ').trim();
        const shown = textTransform === 'uppercase' ? words.toUpperCase() : words;
        if (pen) pen.font = `${fontStyle} ${fontWeight} 100px ${fontFamily}`;
        const spaced = ((Number.parseFloat(letterSpacing) || 0) / Number.parseFloat(fontSize)) * shown.length || 0;
        return { width: Math.max(1, (pen?.measureText(shown).width ?? 0) / 100 + spaced), height: 1, image: false, won };
    }

    /** Takes them out of the flow: before the frame is measured, or the list would take its room. */
    place(matches: readonly Match[], titles: ReadonlySet<HTMLElement>): void {
        this.#keep(new Set([...matches.flatMap(({ element, sides }) => [element, ...sides.flatMap((side) => partsOf(side).filter((part) => part !== null))]), ...titles]));
        for (const title of titles) title.style.setProperty('--_as', 'absolute');
        for (const { element } of matches) {
            element.style.setProperty('--_as', 'absolute');
            element.style.setProperty('--_none', '0px');
        }
    }

    /** Lets go of the page's elements. */
    leave(): void {
        this.#keep(new Set());
    }

    /** An element that leaves the view gets back what the page wrote. */
    #keep(placed: Set<HTMLElement>): void {
        for (const element of this.#placed.difference(placed)) {
            release(element);
            for (const name of ['transform', '--_size', '--_shown', '--_as', '--_none']) element.style.removeProperty(name);
        }
        this.#placed = placed;
    }

    /** The view has left the page: nothing shows, and nothing will move from there. */
    empty(): void {
        this.leave();
        this.#now = new Map();
    }

    /** Puts the title level with the buttons, wherever the site has them. */
    align(): void {
        const { offsetTop, offsetHeight } = this.buttons[0] as HTMLElement;
        this.#box.style.setProperty('--_middle', `${offsetTop + offsetHeight / 2 - this.#box.offsetTop}px`);
    }

    /** The title and the buttons: what does not move. */
    dress(rounds: readonly Round[], centre: Match | undefined, can: Readonly<Record<'in' | 'out', boolean>>): void {
        this.align();
        for (const { title } of rounds) {
            title?.style.setProperty('--_shown', title === centre?.round.title && !this.bar.hidden ? 'none' : 'inset(50%)');
        }
        for (const button of this.buttons) {
            const way = button.dataset.zoom as 'in' | 'out';
            button.ariaDisabled = `${!can[way]}`;
            button.part.toggle('disabled', !can[way]);
            button.dataset.name ??= button.ariaLabel ?? '';
            button.ariaLabel = named(this.#host, way, button.dataset.name);
        }
    }

    /** `from` is where the movement began: what grows or shrinks is laid out once, at its largest. */
    show(now: ReadonlyMap<Match, Piece>, from: ReadonlyMap<Match, Piece>, goals: ReadonlyMap<Match, Piece>): void {
        this.#now = now;
        for (const [match, piece] of now) {
            const { element, sides } = match;
            const seen = this.#isSeen(piece);
            if (!seen) {
                if (element.getAttribute('hidden') !== 'until-found') hide(element);
                continue;
            }
            if (element.hasAttribute('hidden')) {
                element.hidden = false; // the page's own, too
                release(element);
            }
            for (const [index, tag] of piece.tags.entries()) {
                const ends = [from.get(match)?.tags[index] ?? tag, goals.get(match)?.tags[index] ?? tag];
                this.#put(partsOf(sides[index] as Side), piece, tag, Math.max(...ends.map(({ size }) => size)), Math.max(...ends.map(({ scoreSize }) => scoreSize)));
            }
        }
        this.#paint(goals);
    }

    /** The match under the pointer, if a press on it does something. */
    over(match: Match | undefined): void {
        if (match?.element === this.#hover) return;
        this.#hover = match?.element;
        this.svg.style.cursor = match ? 'pointer' : '';
        this.#mark();
    }

    /** The match that has the keyboard's focus. */
    focus(element: Element | undefined): void {
        this.#focus = element;
        this.#mark();
    }

    at({ clientX, clientY }: MouseEvent): Match | undefined {
        const { left, top, width } = this.svg.getBoundingClientRect();
        const scale = width / this.#size.width; // the page may scale the view
        const [atX, atY] = [(clientX - left) / scale, (clientY - top) / scale];
        for (const [match, { x, y, inner, outer, from, span }] of this.#now) {
            const radius = Math.hypot(atX - x, atY - y);
            const angle = wrap(Math.atan2(atX - x, y - atY) / RADIAN - from);
            if (outer > 1 && radius >= inner && radius <= outer && angle <= span) return match;
        }
        return undefined;
    }

    #find<T extends Element>(selector: string): T {
        return this.#root.querySelector(selector) as T;
    }

    #isSeen({ x, y, inner, outer, span }: Piece): boolean {
        const { width, height } = this.#size;
        const corner = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
        return outer > 1 && span > 0.05 && inner < corner && x - outer < width && x + outer > 0 && y - outer < height;
    }

    #put([side, image, score]: Parts, { x, y }: Piece, tag: Tag, largest: number, largestScore: number): void {
        const dx = tag.radius * Math.sin(tag.angle * RADIAN);
        const dy = -tag.radius * Math.cos(tag.angle * RADIAN);
        const reach = Math.max(80, tag.size * 4);
        const { width, height } = this.#size;
        const seen = tag.size > 0.5 && x + dx > -reach && x + dx < width + reach && y + dy > -reach && y + dy < height + reach;
        if (!seen) {
            side.style.transform = 'scale(0)';
            return;
        }
        const scale = tag.size / largest;
        resize(image ?? side, largest);
        const flip = `${tag.over.toFixed(3)} * var(--single-circle-upside-down-rotate, 180deg)`;
        side.style.transform = `translate(${(x + dx).toFixed(2)}px,${(y + dy).toFixed(2)}px) rotate(calc(${tag.turn.toFixed(2)}deg + ${flip})) scale(${scale.toFixed(4)})`;
        if (!score || !largestScore) return;
        // The score belongs to its player's element: it is turned back first, then placed from there.
        const sx = tag.scoreRadius * Math.sin(tag.scoreAngle * RADIAN) - dx;
        const sy = -tag.scoreRadius * Math.cos(tag.scoreAngle * RADIAN) - dy;
        resize(score, largestScore);
        score.style.transform = `rotate(calc(${(-tag.turn).toFixed(2)}deg - ${flip})) translate(${(sx / scale).toFixed(2)}px,${(sy / scale).toFixed(2)}px) rotate(${tag.scoreTurn.toFixed(2)}deg) scale(${(tag.scoreSize / largestScore / scale).toFixed(4)})`;
    }

    #mark(): void {
        const shape = (marked: Element | undefined): string => {
            const [, piece] = [...this.#now].find(([{ element }]) => element === marked) ?? [];
            return piece && this.#isSeen(piece) ? slice(piece, 0) + slice(piece, 1) : '';
        };
        this.#find('.over').setAttribute('d', shape(this.#hover));
        this.#find('.focus').setAttribute('d', shape(this.#focus));
    }

    #paint(goals: ReadonlyMap<Match, Piece>): void {
        const slices = { lost: '', won: '' };
        const lines = new Map<string, string>();
        for (const [match, piece] of this.#now) {
            if (!this.#isSeen(piece)) continue;
            const winner = goals.get(match)?.winner;
            for (const index of [0, 1]) slices[winner === 1 - 2 * index ? 'won' : 'lost'] += slice(piece, index);
            const next = match.next && this.#now.get(match.next);
            const gap = piece.inner - piece.reach;
            if (!match.next || !next || gap <= 4 || !this.#isSeen(next)) continue;
            const share = (Math.min(1, (gap - 4) / 8) * Math.min(1, piece.line * 3)).toFixed(2); // a line grows from nothing
            const end = middleOf(
                next,
                match.next.sides.findIndex(({ from }) => from === match),
            );
            lines.set(share, `${lines.get(share) ?? ''}${line(piece, end)}`);
        }
        for (const [name, shapes] of Object.entries(slices)) this.#find(`.${name}`).setAttribute('d', shapes);
        this.#mark();
        const group = this.#find('.lines');
        while (group.childElementCount < lines.size) group.append(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
        const drawn = [...lines];
        for (const [index, path] of [...group.children].entries()) {
            const [share, shape] = drawn[index] ?? ['0', ''];
            path.setAttribute('d', shape);
            (path as SVGPathElement).style.setProperty('--_share', share);
        }
    }
}

type Parts = readonly [side: HTMLElement, image: HTMLImageElement | null, score: HTMLElement | null];

function partsOf({ element }: Side): Parts {
    return [element, element.querySelector<HTMLImageElement>(':scope > img:not([data-place])'), element.querySelector<HTMLElement>(':scope > [data-score]')];
}

function resize({ style }: HTMLElement, size: number): void {
    const own = `${size.toFixed(2)}px`;
    if (style.getPropertyValue('--_size') !== own) style.setProperty('--_size', own);
}
