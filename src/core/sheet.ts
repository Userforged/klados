/** The space kept beside the drawing, in pixels, before it is scaled. */
export const EDGE = 24;

/**
 * What the last round leaves unscrolled, in pixels: a remaining fraction of a pixel would keep a gesture
 * from what stands around the drawing.
 */
export const SLACK = 2;

/** Left under the titles, in pixels: the band would cover the border of the first match. */
export const BAND = 2;

/*
 * .probe: its size says when a setting changes, and its style gives each one in pixels.
 * .board::after: what is left below the drawing; when it is taller than the frame, the scroll rests anywhere on it.
 */
export const css: string = `
:host {
    display: block;
    background: Canvas;
    font-family: var(--klados-font, ui-monospace, "SF Mono", Menlo, Consolas, "Roboto Mono", "DejaVu Sans Mono", monospace);
}
:host(:state(drawn)) { display: flex; flex-direction: column; contain: inline-size }
.all { /* fills the tag, which a site may have made a block */
    background: inherit;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-block-size: 0;
    block-size: 100%;
    max-block-size: inherit;
}
:host(:dir(rtl)) slot { direction: rtl }
.frame {
    position: relative;
    flex: 1 1 auto;
    min-block-size: 0;
    --_margin: calc(var(--_edge) - ${EDGE}px * var(--_scale) + 1px); /* the next round may begin right there: its border would show */
    direction: ltr;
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
    clip-path: inset(0 var(--_margin));
    transition: translate .22s, clip-path .34s;
    isolation: isolate;
}

.across.last > .down { padding-inline-end: calc(var(--_edge) - ${SLACK}px) }
.down {
    inline-size: max-content;
    padding-inline: var(--_edge);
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
    --_width: var(--klados-match-width, clamp(8rem, var(--_half), 11.25rem));
    --_match-gap: var(--klados-match-gap, .75rem);
    --_title-gap: var(--klados-title-gap, .5rem);
    --_least: var(--klados-column-gap, 1.5rem);
    --_spread: calc((var(--_room, 0px) - var(--_count, 1) * var(--_width)) / max(1, var(--_count, 1) - 1));
    --_gap: clamp(var(--_least), var(--_spread), 3 * var(--_least));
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
    margin: 0 -${EDGE}px ${BAND}px;
    background: inherit;
}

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
    inline-size: var(--klados-line-radius, 0px);
    block-size: calc(var(--_match-gap) + var(--_title-gap));
    padding-inline: var(--_width) var(--_gap);
    padding-block: var(--_title-gap) var(--_match-gap);
    margin-inline-end: var(--_least);
}

button {
    padding: 0;
    border: 0;
    font: inherit;
    color: inherit;
    background: none;
    cursor: pointer;
}
[aria-disabled=true] { cursor: default }
.back, .forward { position: relative; align-self: center }
.back { justify-self: start }
.forward { justify-self: end }
.moving :is(.across, .down) { scroll-snap-type: none !important }
.moving :is(.back, .forward) { opacity: 0; pointer-events: none }

.board > svg {
    position: absolute;
    inset: 0;
    inline-size: calc(1px / var(--_scale)); /* smaller than a pixel, browsers draw nothing of it */
    block-size: calc(1px / var(--_scale));
    overflow: visible;
    pointer-events: none;
}
.board > svg > path {
    fill: none;
    stroke: var(--klados-line-color, currentColor);
    --_line: var(--klados-line-width, 1px);
    stroke-width: max(var(--_line), min(99 * var(--_line), 1px / var(--_scale))); /* never thinner than a pixel on screen, as browsers do for borders; none stays none */
}

.light {
    --_limit: var(--klados-limit-color, #e5484d);
    position: absolute;
    inset: 0 auto 0 var(--_margin);
    inline-size: 3px;
    background: var(--_limit);
    opacity: 0;
    pointer-events: none;
    transition: opacity .15s;
}
.lit > .light { opacity: 1 }
[data-edge=right] > .light { inset: 0 var(--_margin) 0 auto }
[data-edge=up] > .light { inset: 0 var(--_margin) auto; inline-size: auto; block-size: 3px }
[data-edge=down] > .light { inset: auto var(--_margin) 0; inline-size: auto; block-size: 3px }

.wall > .light::after {
    --_halo: color-mix(in srgb, var(--_limit) 60%, transparent), transparent;
    content: "";
    position: absolute;
    inset: 0 auto 0 0;
    inline-size: 46px;
    background: radial-gradient(100% 50% at 0 50%, var(--_halo));
}
.wall[data-edge=right] > .light::after { inset: 0 0 0 auto; background: radial-gradient(100% 50% at 100% 50%, var(--_halo)) }
.wall:is([data-edge=up], [data-edge=down]) > .light::after { inset: 0 0 auto; inline-size: auto; block-size: 46px }
.wall[data-edge=up] > .light::after { background: radial-gradient(50% 100% at 50% 0, var(--_halo)) }
.wall[data-edge=down] > .light::after { inset: auto 0 0; background: radial-gradient(50% 100% at 50% 100%, var(--_halo)) }

@media (prefers-reduced-motion: no-preference) {
    .wall[data-edge=left] > .across { translate: 12px }
    .wall[data-edge=right] > .across { translate: -12px }
    .wall[data-edge=up] > .across { translate: 0 12px }
    .wall[data-edge=down] > .across { translate: 0 -12px }
}

@media (prefers-reduced-motion) {
    .frame, .across { transition: none !important }
}

:host(:not(:state(drawn))) :is(.all, .frame, .across, .down, .board) { all: unset; display: block }
:host(:not(:state(drawn))) :is(.all > :not(.frame), .board > button, .head, .body, .probe, .group, .stop, .light, svg) { display: none }
`;
