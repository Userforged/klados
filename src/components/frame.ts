import { type Place, write } from './place.ts';
import type { Point, Spot } from './point.ts';

/** The space kept beside the view, in pixels, before it is scaled. */
export const EDGE = 24;

/**
 * What the last round leaves unscrolled, in pixels: a remaining fraction of a pixel would keep a gesture
 * from what stands around the view.
 */
export const SLACK = 2;

/** Left under the titles, in pixels: the band would cover the border of the first match. */
const BAND = 2;

/*
 * .probe: its size says when a setting changes, and its style gives each one in pixels.
 * .board::after: what is left below the view; when it is taller than the frame, the scroll rests anywhere on it.
 */
export const css: string = `
:host {
    display: block;
    background: Canvas;
    font-family: var(--_site-font-family, ui-monospace, "SF Mono", Menlo, Consolas, "Roboto Mono", "DejaVu Sans Mono", monospace);
}
:host(:state(drawn)) { display: flex; flex-direction: column; contain: inline-size }
:host([hidden]:not([hidden="until-found" i])) { display: none }
.title { display: block; order: -9 } /* above a button that the site sends up */
.whole, .all { /* fills the tag, which a site may have made a block */
    background: inherit;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
    block-size: 100%;
}
.whole { max-block-size: inherit }
.under { overflow: auto } /* in a tag of fixed height, it leaves room to the frame */
.frame slot { direction: ltr }
:host(:dir(rtl)) slot { direction: rtl } /* names read as the page does, whatever the direction of the bracket */
.frame {
    position: relative;
    flex: 1 1 auto;
    min-block-size: 0;
    --_margin: calc(var(--_edge) - ${EDGE}px * var(--_scale) + 1px); /* the next round may begin right there: its border would show */
    background: inherit;
    touch-action: pan-x pan-y;
}
.across {
    position: relative;
    box-sizing: border-box;
    block-size: 100%;
    background: inherit;
    overflow: auto hidden;
    overscroll-behavior-x: none;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
    clip-path: inset(0 var(--_end, var(--_margin)) 0 var(--_start, var(--_margin)));
}
.frame:dir(rtl) > .across { clip-path: inset(0 var(--_start, var(--_margin)) 0 var(--_end, var(--_margin))) } /* it knows left and right only */

.down {
    inline-size: max-content;
    padding-inline: var(--_edge) calc(var(--_edge) - ${SLACK}px);
    block-size: calc(100% + 1px); /* its end comes before the last group rests: a fraction of a pixel left would keep the wheel from the page */
    background: inherit;
    overflow: hidden auto;
    scroll-snap-type: y mandatory;
    scrollbar-width: none;
    outline: none;
}
.frame:has(> .across > .down:focus-visible) { outline: auto }
.board {
    --_half: calc((var(--_inline, 100vw) - 2 * ${EDGE}px - var(--_least)) / 2); /* two rounds side by side, on a phone */
    --_width: var(--_site-match-width, clamp(8rem, var(--_half), 11.25rem));
    --_match-gap: var(--_site-match-gap, .75rem);
    --_title-gap: var(--_site-title-gap, .5rem);
    --_least: var(--_site-round-gap, 1.5rem);
    --_spread: calc((var(--_room, 0px) - var(--_count, 1) * var(--_width)) / max(1, var(--_count, 1) - 1));
    --_gap: var(--_site-round-gap, clamp(var(--_least), var(--_spread), 3 * var(--_least)));
    position: relative;
    inline-size: max-content;
    background: inherit;
}
.board::after {
    content: "";
    position: absolute;
    inset-block: var(--_bottom) 0;
    min-block-size: 1px;
    scroll-snap-align: end;
}
.head {
    position: sticky;
    inset-block-start: 0;
    z-index: 1;
    margin: 0 0 ${BAND}px;
    margin-inline: calc(-1 * var(--_edge) / var(--_scale)); /* as far as the name of a link to another phase */
    background: inherit;
}
.head ~ .head { z-index: 3 } /* over the titles above it */
.group, .stop { pointer-events: none }
.group { scroll-snap-align: start }
.stop {
    position: absolute;
    inset-block-start: 0;
    inline-size: 1px;
    block-size: 1px;
    scroll-snap-align: start;
    scroll-snap-stop: always;
}
.probe {
    position: absolute;
    visibility: hidden;
    inline-size: var(--_site-line-radius, 0px);
    block-size: calc(var(--_match-gap) + var(--_title-gap) + var(--_section-gap, 0px));
    padding-inline: var(--_width) var(--_gap);
    padding-block: var(--_title-gap) var(--_match-gap);
    margin-inline-end: var(--_least);
    margin-block-end: var(--_section-gap, 0px);
}

.moving :is(.across, .down) { scroll-snap-type: none !important }

[data-edge=left] { --_at: left; --_push: 12px }
[data-edge=right] { --_at: right; --_push: -12px }
[data-edge=up] { --_at: top; --_push: 0 12px }
[data-edge=down] { --_at: bottom; --_push: 0 -12px }
.light { /* a halo over a thin bar, both against the edge */
    --_limit: var(--_site-edge-color, #e5484d);
    --_halo: none;
    position: absolute;
    inset: 0 var(--_margin);
    background: var(--_at) no-repeat;
    background-image: var(--_halo), linear-gradient(var(--_limit), var(--_limit));
    background-size: 46px 100%, 3px 100%;
    opacity: 0;
    pointer-events: none;
    transition: opacity .15s;
}
:is([data-edge=up], [data-edge=down]) > .light { background-size: 100% 46px, 100% 3px }
.lit > .light { opacity: 1 }
.wall > .light { --_halo: radial-gradient(farthest-side at var(--_at), color-mix(in srgb, var(--_limit) 60%, transparent), transparent) }

@media (prefers-reduced-motion: no-preference) {
    .across { transition: translate .22s, clip-path .34s }
    .wall > .across { translate: var(--_push) }
}

:host(:not(:state(drawn))) :has(slot) { all: unset; display: block }
:host(:not(:state(drawn))) :not(:has(slot), slot) { display: none !important }
`;

const shadow = `
<div class="whole">
    <div class="all">
        <slot class="title"></slot>
        <div class="frame">
            <div class="across" tabindex="-1">
                <div class="down" tabindex="0">
                    <div class="board">
                        <div class="body"></div>
                        <div class="probe"></div>
                        <svg aria-hidden="true"><path /></svg>
                        <slot></slot>
                    </div>
                </div>
            </div>
            <div class="light"></div>
        </div>
    </div>
    <div class="under"><slot></slot></div>
</div>`;

/** One side of the bracket on screen, as the browser laid it out. */
export interface Tier {
    readonly height: number;
    /** Of each group, from the top of its side: browsers round each row, and hundreds of them add up to a wrong group. */
    readonly tops: readonly number[];
}

/** The height of the titles, that of a whole group, the space between two sides that show together, and each side. */
export interface Heights {
    readonly head: number;
    readonly pitch: number;
    readonly between: number;
    readonly tiers: readonly Tier[];
}

/** What the shadow root is made of, and what the browser made of its sizes. */
export class Parts {
    readonly host: HTMLElement;
    readonly frame: HTMLElement;
    readonly across: HTMLElement;
    readonly down: HTMLElement;
    readonly board: HTMLElement;
    readonly body: HTMLElement;
    readonly probe: HTMLElement;
    readonly path: SVGPathElement;
    /** The bands behind the titles, and the marks where groups stand: one of each per side of the bracket on screen. */
    heads: readonly HTMLElement[] = [];
    sides: readonly (readonly HTMLElement[])[] = [];

    constructor(host: HTMLElement, root: ShadowRoot) {
        root.innerHTML = shadow;
        const find = <T extends Element>(selector: string): T => root.querySelector<T>(selector) as T;
        this.host = host;
        this.frame = find('.frame');
        this.across = find('.across');
        this.down = find('.down');
        this.board = find('.board');
        this.body = find('.body');
        this.probe = find('.probe');
        this.path = find('path');
    }

    /** 1 when the next round stands to the right, -1 when it stands to the left. */
    get way(): number {
        return this.frame.dir === 'rtl' ? -1 : 1;
    }

    /** The width of the tag, its padding left out. */
    get room(): number {
        const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(this.host);
        return this.host.clientWidth - Number.parseFloat(paddingInlineStart) - Number.parseFloat(paddingInlineEnd);
    }

    /** The height that the look takes above and below the frame. */
    get around(): number {
        return tall(this.frame.parentNode as Element) - tall(this.frame);
    }

    get head(): HTMLElement {
        return this.heads[0] as HTMLElement;
    }

    /** The height of a whole group: only the last one of a side may be shorter. */
    get pitch(): number {
        return Math.max(...this.sides.map(([first]) => (first ? tall(first) : 0)));
    }

    /** The height of the titles, and what is left under them. */
    get band(): number {
        return tall(this.head) + BAND;
    }

    get heights(): Heights {
        const tiers = this.sides.map((marks): Tier => {
            let height = 0;
            const tops = marks.map((mark) => {
                const top = height;
                height += tall(mark);
                return top;
            });
            return { height, tops };
        });
        return { head: this.band, pitch: this.pitch, between: Number.parseFloat(getComputedStyle(this.probe).marginBlockEnd), tiers };
    }

    get columns(): { readonly width: number; readonly gap: number; readonly least: number } {
        const { paddingInlineStart, paddingInlineEnd, marginInlineEnd } = getComputedStyle(this.probe);
        return { width: Number.parseFloat(paddingInlineStart), gap: Number.parseFloat(paddingInlineEnd), least: Number.parseFloat(marginInlineEnd) };
    }

    get radius(): number {
        return Number.parseFloat(getComputedStyle(this.probe).width);
    }

    /** The top corner of the board, on the side of the first round: whatever is across counts from that side. */
    get origin(): Spot {
        const { x, y, scale } = this.where(this.board);
        return { x, y: y - this.board.getBoundingClientRect().height / 2, scale };
    }

    /** Where the frame begins, on the screen. */
    get corner(): Point {
        return { x: this.#start(this.host.getBoundingClientRect()), y: this.frame.getBoundingClientRect().y };
    }

    #start({ left, right }: DOMRect): number {
        return this.way > 0 ? left : -right;
    }

    /** The end of something towards the first round, halfway up, from that corner. */
    where(element: HTMLElement, corner: Point = this.corner): Spot {
        const box = element.getBoundingClientRect();
        return {
            x: this.#start(box) - corner.x,
            y: box.y + box.height / 2 - corner.y,
            scale: box.width / Number.parseFloat(getComputedStyle(element).width),
        };
    }

    shows(element: HTMLElement): boolean {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        const frame = this.frame.getBoundingClientRect();
        const titles = this.head.getBoundingClientRect().bottom;
        return !element.hidden && left >= frame.left && right <= frame.right && top >= titles && bottom <= frame.bottom;
    }
}

/** How far a spot of the screen is from a match. */
export function away(element: HTMLElement, { x, y }: Point): number {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
}

/** As the browser laid it out, whatever scales the view or the page around it. */
export const tall = (element: Element): number => Number.parseFloat(getComputedStyle(element).height);

/** Puts marks where the scroll may rest, or behind the titles, in place of the old ones. */
export function marks(parent: HTMLElement, name: string, places: readonly Place[]): readonly HTMLElement[] {
    for (const old of parent.querySelectorAll(`.${name}`)) old.remove();
    return places.map((place) => {
        const mark = document.createElement('div');
        mark.className = name;
        write(mark, place);
        parent.append(mark);
        return mark;
    });
}
