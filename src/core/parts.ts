import type { Point, Spot } from './motion.ts';
import { type Place, write } from './place.ts';
import { BAND } from './sheet.ts';

const shadow = `
<div class="all">
    <div class="frame">
        <div class="across" tabindex="-1">
            <div class="down" tabindex="0">
                <div class="board">
                    <div class="body"></div>
                    <div class="head"></div>
                    <div class="probe"></div>
                    <svg><path /></svg>
                    <slot></slot>
                </div>
            </div>
        </div>
        <div class="light"></div>
    </div>
</div>`;

/** Where the groups start, below the titles, and how far each is from the next. */
export interface Groups {
    readonly head: number;
    readonly pitch: number;
}

/** What the shadow root is made of, and what the browser made of its sizes. */
export class Parts {
    readonly host: HTMLElement;
    readonly frame: HTMLElement;
    readonly across: HTMLElement;
    readonly down: HTMLElement;
    readonly board: HTMLElement;
    readonly body: HTMLElement;
    readonly head: HTMLElement;
    readonly probe: HTMLElement;
    readonly path: SVGPathElement;

    constructor(host: HTMLElement, root: ShadowRoot) {
        root.innerHTML = shadow;
        const find = <T extends Element>(selector: string): T => root.querySelector<T>(selector) as T;
        this.host = host;
        this.frame = find('.frame');
        this.across = find('.across');
        this.down = find('.down');
        this.board = find('.board');
        this.body = find('.body');
        this.head = find('.head');
        this.probe = find('.probe');
        this.path = find('path');
    }

    /** The width of the tag, its padding left out. */
    get room(): number {
        const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(this.host);
        return this.host.clientWidth - Number.parseFloat(paddingInlineStart) - Number.parseFloat(paddingInlineEnd);
    }

    /** The height that the theme takes above and below the frame. */
    get around(): number {
        return [...(this.frame.parentNode?.children ?? [])].reduce((sum, own) => (own === this.frame ? sum : sum + (tall(own) || 0)), 0);
    }

    get groups(): Groups {
        // Not a share of the body: browsers round each row, and hundreds of them add up to a wrong group.
        return { head: tall(this.head) + BAND, pitch: tall(this.board.querySelector('.group') as Element) };
    }

    get columns(): { readonly width: number; readonly gap: number; readonly least: number } {
        const { paddingInlineStart, paddingInlineEnd, marginInlineEnd } = getComputedStyle(this.probe);
        return { width: Number.parseFloat(paddingInlineStart), gap: Number.parseFloat(paddingInlineEnd), least: Number.parseFloat(marginInlineEnd) };
    }

    get radius(): number {
        return Number.parseFloat(getComputedStyle(this.probe).width);
    }

    /** The top left corner of the board. */
    get origin(): Spot {
        const { x, y, scale } = this.where(this.board);
        return { x, y: y - this.board.getBoundingClientRect().height / 2, scale };
    }

    /** Where the frame begins, on the screen. */
    get corner(): Point {
        return { x: this.host.getBoundingClientRect().x, y: this.frame.getBoundingClientRect().y };
    }

    /** The left end of something, halfway up, from that corner. */
    where(element: HTMLElement, corner: Point = this.corner): Spot {
        const { x, y, width, height } = element.getBoundingClientRect();
        return {
            x: x - corner.x,
            y: y + height / 2 - corner.y,
            scale: width / Number.parseFloat(getComputedStyle(element).width),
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

/** As the browser laid it out, whatever scales the drawing or the page around it. */
export const tall = (element: Element): number => Number.parseFloat(getComputedStyle(element).height);

/** Puts marks where the scroll may rest, in place of the old ones. */
export function marks(parent: HTMLElement, name: string, places: readonly Place[]): void {
    for (const old of parent.querySelectorAll(`.${name}`)) old.remove();
    for (const place of places) {
        const mark = document.createElement('div');
        mark.className = name;
        write(mark, place);
        parent.append(mark);
    }
}
