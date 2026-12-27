import { expect, type Page } from '@playwright/test';

export const SINGLE = 'klados-single-classic';
export const DOUBLE = 'klados-double-classic';

export const dist = (tag: string, extension: 'css' | 'js'): string => `/dist/${tag.split('-').slice(1).join('/')}.${extension}`;

export interface Box {
    left: number;
    right: number;
    top: number;
    bottom: number;
}
export interface Drawn extends Box {
    id: string;
    round: number;
    hidden: boolean;
    feeders: string[];
}
export interface Scene {
    frame: Box;
    sight: Box;
    down: Box;
    matches: Drawn[];
    lines: Box[];
}

export async function serve(page: Page, body: string, tag = SINGLE): Promise<void> {
    const head = `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><link rel="stylesheet" href="${dist(tag, 'css')}">`;
    await page.route('**/case.html', (route) => route.fulfill({ contentType: 'text/html', body: `${head}${body}` }));
    await page.goto('/case.html');
}

export async function draw(page: Page, tag = SINGLE): Promise<void> {
    await page.addScriptTag({ url: dist(tag, 'js'), type: 'module' });
    await rest(page, tag);
}

export async function open(page: Page, body: string, tag = SINGLE): Promise<void> {
    await serve(page, body, tag);
    await draw(page, tag);
}

// Longer than the 120 ms a turning wheel holds a redraw back.
export function rest(page: Page, tag = SINGLE): Promise<void> {
    return page.evaluate(
        (tag) =>
            new Promise<void>((done) => {
                const host = document.querySelector(tag);
                const look = (): string =>
                    JSON.stringify([
                        host?.shadowRoot?.querySelector('.across')?.scrollLeft,
                        host?.shadowRoot?.querySelector('.down')?.scrollTop,
                        host?.shadowRoot?.querySelector('.board > svg > path')?.getAttribute('d'),
                        [...(host?.querySelectorAll('[data-match]') ?? [])].map((match) => match.getBoundingClientRect()),
                    ]);
                let seen = look();
                let since = performance.now();
                const tick = (): void => {
                    const now = look();
                    if (now !== seen) {
                        seen = now;
                        since = performance.now();
                    }
                    if (performance.now() - since > 400) done();
                    else requestAnimationFrame(tick);
                };
                requestAnimationFrame(tick);
            }),
        tag,
    );
}

export function measure(page: Page, tag = SINGLE): Promise<Scene> {
    return page.evaluate((tag) => {
        const host = document.querySelector(tag) as Element;
        const root = host.shadowRoot as ShadowRoot;
        const box = (element: Element): Box => element.getBoundingClientRect().toJSON();
        const path = root.querySelector('.board > svg > path') as SVGPathElement;
        const pieces = (path.getAttribute('d') ?? '').split(/(?=M)/).filter(Boolean);
        const frame = box(root.querySelector('.frame') as Element);
        const down = box(root.querySelector('.down') as Element);
        return {
            frame,
            down,
            // Both boxes clip sideways: a match is whole only inside both.
            sight: { ...frame, left: Math.max(frame.left, down.left), right: Math.min(frame.right, down.right) },
            matches: [...host.querySelectorAll<HTMLElement>('[data-match]')].map((match) => ({
                id: match.dataset.match ?? '',
                round: Number(match.closest<HTMLElement>('[data-round]')?.dataset.round),
                hidden: match.hasAttribute('hidden'),
                feeders: [...match.querySelectorAll<HTMLElement>('[data-winner-of]')].map((side) => side.dataset.winnerOf ?? ''),
                ...box(match),
            })),
            // Each subpath is measured alone, so the browser applies the zoom for us.
            lines: pieces.map((piece) => {
                const alone = path.cloneNode() as SVGPathElement;
                alone.setAttribute('d', piece);
                // Firefox counts the stroke in the box, and finds no box for a straight line without one.
                alone.style.strokeWidth = '0.01px';
                path.after(alone);
                const measured = box(alone);
                alone.remove();
                return measured;
            }),
        };
    }, tag);
}

export const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1;
export const middle = ({ top, bottom }: Box): number => (top + bottom) / 2;
export const inside = (box: Box, frame: Box): boolean => box.left >= frame.left - 1 && box.right <= frame.right + 1;
export const cut = (box: Box, frame: Box): boolean => !inside(box, frame) && box.left < frame.right - 1 && box.right > frame.left + 1;

export const overlaps = (matches: (Box & { id: string })[]): string[] =>
    matches.flatMap((a, index) =>
        matches
            .slice(index + 1)
            .filter((b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)
            .map((b) => `${a.id} over ${b.id}`),
    );

/** Of the lines that lead to one match, the first goes all the way, the others stop where they meet it. */
export const joins = (lines: Box[], line: Box, from: Box, to: Box): boolean => {
    const starts = near(line.left, from.right);
    const end = near(line.top, middle(from)) ? line.bottom : line.top;
    const bends = near(line.top, middle(from)) || near(line.bottom, middle(from));
    const arrives = (other: Box): boolean => near(other.right, to.left) && other.left < line.right && (near(other.top, end) || near(other.bottom, end));
    return starts && bends && end >= to.top && end <= to.bottom && (near(line.right, to.left) || lines.some(arrives));
};

export function listen(page: Page): { warnings: string[]; errors: string[] } {
    const heard = { warnings: [] as string[], errors: [] as string[] };
    page.on('pageerror', (error) => heard.errors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'warning') heard.warnings.push(message.text());
        if (message.type() === 'error') heard.errors.push(message.text());
    });
    return heard;
}

export interface Level {
    rounds: number;
    lowest: number;
    width: number;
    on: string[];
    cut: string[];
    over: string[];
    orphans: string[];
}

/** What shows whole below the titles, and what shows only in part. */
export async function look(page: Page, tag = SINGLE): Promise<Level> {
    const scene = await measure(page, tag);
    const titles = await page
        .locator(`${tag} h3`)
        .evaluateAll((all) => all.map((title) => title.getBoundingClientRect()).map(({ top, bottom, height }) => ({ top, bottom, height })));
    const top = Math.max(scene.down.top, ...titles.filter((title) => title.height && title.top <= scene.down.top + 5).map((title) => title.bottom));
    const window = { left: scene.sight.left, right: scene.sight.right, top, bottom: Math.min(scene.down.bottom, scene.frame.bottom) };
    const shown = scene.matches.filter((match) => !match.hidden);
    const whole = (box: Box): boolean => inside(box, window) && box.top >= window.top - 1 && box.bottom <= window.bottom + 1;
    // Browsers round each row: at a tenth of its size, the next group may show a pixel of its border.
    const partly = (box: Box): boolean => box.left < window.right - 1 && box.right > window.left + 1 && box.top < window.bottom - 1.5 && box.bottom > window.top + 1.5;
    const on = shown.filter(whole);
    // The frame covers the round that stands beside the screen: only what the pointer finds there is seen.
    const peeking = await page.evaluate(
        (points) => points.filter(({ id, x, y }) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-match]')?.dataset.match === id).map(({ id }) => id),
        shown
            .filter((match) => partly(match) && !whole(match))
            .flatMap((match) => {
                const [left, right] = [Math.max(match.left, window.left), Math.min(match.right, window.right)];
                const [above, below] = [Math.max(match.top, window.top), Math.min(match.bottom, window.bottom)];
                return [0.05, 0.5, 0.95].flatMap((h) => [0.1, 0.5, 0.9].map((v) => ({ id: match.id, x: left + (right - left) * h, y: above + (below - above) * v })));
            }),
    );
    const ids = new Set(on.map(({ id }) => id));
    const lowest = Math.min(...on.map(({ round }) => round));
    const early = new Set(shown.filter(({ round }) => round >= lowest).map(({ id }) => id));
    return {
        rounds: new Set(on.map(({ round }) => round)).size,
        lowest,
        width: on[0] ? on[0].right - on[0].left : 0,
        on: [...ids],
        cut: [...new Set(peeking)],
        over: overlaps(shown),
        orphans: on.flatMap((match) => match.feeders.filter((feeder) => early.has(feeder) && !ids.has(feeder))),
    };
}

/** The method a way belongs to. */
export const kind = (way: string): 'zoom' | 'move' => (['in', 'out', 'min', 'max'].includes(way) ? 'zoom' : 'move');

export const control = (way: string): string => `[data-${kind(way)}="${way}"]`;

export const off = async (page: Page, way: string, tag = SINGLE): Promise<boolean> => (await page.locator(`${tag} ${control(way)}`).getAttribute('aria-disabled')) === 'true';

/** Asks the view itself, as a page would. */
export async function ask(page: Page, way: string, tag = SINGLE): Promise<void> {
    await page.locator(tag).evaluate((host, [method, way]) => (host as unknown as Record<string, (way: string) => void>)[method]?.(way), [kind(way), way] as const);
    await rest(page, tag);
}

export async function press(page: Page, way: string, tag = SINGLE): Promise<void> {
    await page.locator(`${tag} ${control(way)}`).click();
    await rest(page, tag);
}

/** Clicks the arrow that stands against this element, on this side of it. */
export async function arrow(page: Page, way: 'back' | 'forward', against: string, tag = SINGLE): Promise<void> {
    const beside = await page.locator(against).evaluate((element): Box => element.getBoundingClientRect().toJSON());
    const all = await page.locator(`${tag} .${way}`).evaluateAll((arrows) =>
        arrows.map((arrow) => {
            const { left, right, top, bottom } = arrow.getBoundingClientRect();
            return { left, right, top, bottom, seen: arrow.checkVisibility({ visibilityProperty: true }) };
        }),
    );
    const level = all
        .map((box, index) => ({ ...box, index, away: way === 'back' ? beside.left - box.right : box.left - beside.right }))
        .filter((box) => box.seen && box.away >= -1 && box.away < 40 && Math.abs(middle(box) - middle(beside)) <= 4);
    expect(level, `one arrow ${way} of ${against}`).toHaveLength(1);
    await page
        .locator(`${tag} .${way}`)
        .nth((level[0] as { index: number }).index)
        .click();
    await rest(page, tag);
}

export const seat = (id: string, player: number): string => `[data-match="${id}"] > :not([data-place]):nth-child(${player})`;
