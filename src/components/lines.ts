import type { Point } from './point.ts';

export const css: string = `
.board > svg {
    position: absolute;
    inset: 0;
    inline-size: calc(1px / var(--_scale)); /* smaller than a pixel, browsers draw nothing of it */
    block-size: calc(1px / var(--_scale));
    overflow: visible;
    pointer-events: none;
}
.board:dir(rtl) > svg { scale: -1 1 }
.board > svg > path {
    fill: none;
    stroke: var(--_site-line-color, currentColor);
    --_line: var(--_site-line-width, 1px);
    stroke-width: max(var(--_line), min(99 * var(--_line), 1px / var(--_scale))); /* never thinner than a pixel on screen, as browsers do for borders; none stays none */
}
`;

/** The points a line goes through. */
export type Line = readonly Point[];

/** Straight from point to point, corners rounded. */
export function stroke(line: Line, radius: number): string {
    const steps = line.map((corner, index) => {
        const last = line[index - 1];
        if (!last) return `M${corner.x} ${corner.y}`;
        const next = line[index + 1] ?? corner;
        const before = Math.hypot(corner.x - last.x, corner.y - last.y);
        const after = Math.hypot(next.x - corner.x, next.y - corner.y);
        const bend = Math.min(radius, before, after / 2);
        const towards = (end: Point, length: number): string => {
            const share = length && bend / length;
            return `${corner.x + (end.x - corner.x) * share} ${corner.y + (end.y - corner.y) * share}`;
        };
        return `L${towards(last, before)}Q${corner.x} ${corner.y} ${towards(next, after)}`;
    });
    return steps.join('');
}

export function trace(path: SVGPathElement, lines: readonly Line[], radius: number, one: typeof stroke = stroke): void {
    path.setAttribute('d', lines.map((line) => one(line, radius)).join(''));
}

/** How far the middle of a side is from the middle of its match, whatever scales the page. */
export function aside(side: Element, match: HTMLElement): number {
    const { offsetTop, offsetHeight, offsetParent } = side as HTMLElement;
    let top = offsetTop;
    for (let box = offsetParent as HTMLElement | null; box && box !== match; box = box.offsetParent as HTMLElement | null) top += box.offsetTop + box.clientTop;
    return top + (offsetHeight - match.clientHeight) / 2;
}
