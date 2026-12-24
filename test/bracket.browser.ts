import { expect, type Page, test } from '@playwright/test';
import { list, rounds, write } from '../demo/brackets.js';

const TAG = 'klados-single-bracket';
const MODULE = '/dist/single/bracket.js';

interface Box {
    left: number;
    right: number;
    top: number;
    bottom: number;
}
interface Drawn extends Box {
    id: string;
    round: number;
    hidden: boolean;
    feeders: string[];
}
interface View {
    frame: Box;
    sight: Box;
    down: Box;
    matches: Drawn[];
    lines: Box[];
}

async function serve(page: Page, body: string): Promise<void> {
    const head = '<!DOCTYPE html><html lang="en"><meta charset="utf-8"><link rel="stylesheet" href="/dist/single/bracket.css">';
    await page.route('**/case.html', (route) => route.fulfill({ contentType: 'text/html', body: `${head}${body}` }));
    await page.goto('/case.html');
}

async function draw(page: Page): Promise<void> {
    await page.addScriptTag({ url: MODULE, type: 'module' });
    await rest(page);
}

async function open(page: Page, body: string): Promise<void> {
    await serve(page, body);
    await draw(page);
}

// Longer than the 120 ms a turning wheel holds a redraw back.
function rest(page: Page): Promise<void> {
    return page.evaluate(
        (tag) =>
            new Promise<void>((done) => {
                const host = document.querySelector(tag);
                const look = (): string =>
                    JSON.stringify([
                        host?.shadowRoot?.querySelector('.across')?.scrollLeft,
                        host?.shadowRoot?.querySelector('.down')?.scrollTop,
                        host?.shadowRoot?.querySelector('path')?.getAttribute('d'),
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
        TAG,
    );
}

// One strong turn of the wheel: it must still move by one round only.
async function further(page: Page): Promise<void> {
    await page.locator(`${TAG} .across`).hover();
    await page.mouse.wheel(2000, 0);
    await rest(page);
}

function measure(page: Page): Promise<View> {
    return page.evaluate((tag) => {
        const host = document.querySelector(tag) as Element;
        const root = host.shadowRoot as ShadowRoot;
        const box = (element: Element): Box => element.getBoundingClientRect().toJSON();
        const path = root.querySelector('path') as SVGPathElement;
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
    }, TAG);
}

const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1;
const middle = ({ top, bottom }: Box): number => (top + bottom) / 2;
const inside = (box: Box, frame: Box): boolean => box.left >= frame.left - 1 && box.right <= frame.right + 1;
const cut = (box: Box, frame: Box): boolean => !inside(box, frame) && box.left < frame.right - 1 && box.right > frame.left + 1;

const overlaps = (matches: (Box & { id: string })[]): string[] =>
    matches.flatMap((a, index) =>
        matches
            .slice(index + 1)
            .filter((b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)
            .map((b) => `${a.id} over ${b.id}`),
    );

/** Of the lines that lead to one match, the first goes all the way, the others stop where they meet it. */
const joins = (lines: Box[], line: Box, from: Box, to: Box): boolean => {
    const starts = near(line.left, from.right);
    const end = near(line.top, middle(from)) ? line.bottom : line.top;
    const bends = near(line.top, middle(from)) || near(line.bottom, middle(from));
    const arrives = (other: Box): boolean => near(other.right, to.left) && other.left < line.right && (near(other.top, end) || near(other.bottom, end));
    return starts && bends && end >= to.top && end <= to.bottom && (near(line.right, to.left) || lines.some(arrives));
};

test.describe('B2: the boxes really drawn', () => {
    test.use({ viewport: { width: 500, height: 700 } });

    for (const players of [2, 3, 5, 128]) {
        test(`B2: ${players} players, round by round`, async ({ page }) => {
            const third = players > 3;
            const columns = Math.ceil(Math.log2(players));
            const seen = new Set<string>();
            const seenRounds = new Set<number>();
            const links = new Set<string>();
            await open(page, write(rounds(players, { third })));

            for (let passed = 0; ; passed++) {
                const { sight, matches, lines } = await measure(page);
                const left = matches.filter((match) => !match.hidden);
                const shown = left.filter((match) => inside(match, sight));
                expect(Math.min(...left.map((match) => match.round)), 'one round per gesture').toBe(passed + 1);
                expect(left.filter((match) => cut(match, sight)).map((match) => match.id)).toEqual([]);
                expect(overlaps(left)).toEqual([]);

                expect(matches.filter((match) => match.hidden && shown.some((other) => other.round === match.round))).toEqual([]);

                const stops = new Set(shown.map((match) => `${match.round} at ${Math.round(match.left)}`));
                expect(stops.size).toBe(new Set(shown.map((match) => match.round)).size);
                expect(stops.size).toBe(new Set(shown.map((match) => Math.round(match.left))).size);

                const pairs = shown.flatMap((to) => shown.filter((from) => to.feeders.includes(from.id)).map((from) => ({ from, to })));
                expect(lines.filter((line) => inside(line, sight))).toHaveLength(pairs.length);
                for (const { from, to } of pairs) {
                    expect(
                        lines.filter((line) => joins(lines, line, from, to)),
                        `line from ${from.id} to ${to.id}`,
                    ).toHaveLength(1);
                    links.add(`${from.id} to ${to.id}`);
                }

                for (const match of shown) {
                    seen.add(match.id);
                    seenRounds.add(match.round);
                    const feeders = left.filter((from) => match.feeders.includes(from.id));
                    const mean = feeders.reduce((sum, from) => sum + middle(from), 0) / feeders.length;
                    if (feeders.length) expect(Math.abs(middle(match) - mean), `match ${match.id} at the mean of its feeders`).toBeLessThanOrEqual(1);
                }

                if (matches.filter((match) => match.round === columns).every((match) => !match.hidden && inside(match, sight))) break;
                await further(page);
            }
            const before = (await measure(page)).matches.map((match) => match.hidden);
            await further(page);

            expect((await measure(page)).matches.map((match) => match.hidden)).toEqual(before);
            expect(seen.size).toBe(players - 1 + Number(third));
            expect(seenRounds.size).toBe(columns);
            expect(links.size).toBe(players - 2);
        });
    }
});

test.describe('B2: the arithmetic of the contract', () => {
    test.use({ viewport: { width: 1800, height: 8000 } });

    test('B2: every size from 128 down to 2 players', async ({ page }) => {
        test.slow(); // 127 drawings on a very tall screen
        await open(page, write(rounds(128))); // the first drawing decides how many rounds are on screen: the widest goes first

        for (let players = 128; players >= 2; players--) {
            const drawn = await page.locator(TAG).evaluate(
                (host, html) => {
                    host.innerHTML = html;
                    return new Promise<Record<string, number>>((done) => {
                        requestAnimationFrame(() => {
                            const matches = [...host.querySelectorAll<HTMLElement>('[data-match]:not([hidden])')].map((match) => match.getBoundingClientRect());
                            done({
                                matches: matches.length,
                                columns: new Set(matches.map(({ left }) => Math.round(left))).size,
                                lines: host.shadowRoot?.querySelector('path')?.getAttribute('d')?.match(/M/g)?.length ?? 0,
                            });
                        });
                    });
                },
                list(rounds(players)),
            );

            expect(drawn, `${players} players`).toEqual({ matches: players - 1, columns: Math.ceil(Math.log2(players)), lines: players - 2 });
        }
    });
});

test.describe('B2: only the matches the page holds', () => {
    const cases = [
        { name: 'a round of 16, then four quarter-finals and nothing more', data: rounds(16).slice(0, 2), matches: 12, lines: 8 },
        { name: 'a top 8 whose players come from matches the page does not hold', data: rounds(32).slice(2), matches: 7, lines: 6 },
    ];

    for (const { name, data, matches, lines } of cases) {
        test(`B2: ${name}`, async ({ page }) => {
            const heard = listen(page);
            await open(page, write(data));
            await further(page);
            const view = await measure(page);

            expect(view.matches.filter((match) => !match.hidden && inside(match, view.sight))).toHaveLength(matches);
            expect(view.lines).toHaveLength(lines);
            expect(heard).toEqual({ warnings: [], errors: [] });
        });
    }
});

test.describe('B2: how many rounds are on screen', () => {
    const onScreen = async (page: Page): Promise<number> => {
        const { matches, sight } = await measure(page);
        return new Set(matches.filter((match) => !match.hidden && inside(match, sight)).map(({ round }) => round)).size;
    };

    test('B2: rounds written later, then a narrower window', async ({ page }) => {
        await page.setViewportSize({ width: 1000, height: 900 });
        await open(page, write(rounds(8).slice(0, 1)));
        expect(await onScreen(page)).toBe(1);

        await page.locator(TAG).evaluate(
            (host, html) => {
                host.innerHTML = html;
            },
            list(rounds(8)),
        );
        await rest(page);
        expect(await onScreen(page)).toBe(3);

        await page.setViewportSize({ width: 500, height: 900 });
        await rest(page);
        expect(await onScreen(page)).toBe(2);
    });
});

test.describe('B2: the look', () => {
    test.use({ viewport: { width: 800, height: 700 } });

    test('B2: 8 players with third place and places filled', async ({ page, browserName }) => {
        test.skip(browserName !== 'chromium', 'one screenshot, in one browser');
        const bracket = rounds(8, { third: true });
        for (const [index, round] of bracket.entries()) {
            for (const match of round.matches) {
                const [first, second] = match.sides;
                if (index) Object.assign(match, { right: 'TV' });
                else {
                    Object.assign(first, { left: 'JP', above: 'Kame House', right: '2', winner: true });
                    Object.assign(second, { left: 'US', above: 'Gotham', right: '1' });
                }
            }
        }

        await open(page, write(bracket));

        await expect(page.locator(TAG)).toHaveScreenshot('single-bracket.png');
    });
});

test.describe('B2: a scroll ends on a whole group', () => {
    test.use({ viewport: { width: 1000, height: 700 } });

    const group = (page: Page): Promise<number> =>
        page.locator(`${TAG} .down`).evaluate((down) => down.scrollTop / (down.querySelector('.group') as Element).getBoundingClientRect().height);
    const first = (page: Page): Promise<number> =>
        page.locator('[data-round]:has([data-match]:not([hidden]))').evaluateAll((all) => Math.min(...all.map((round) => Number((round as HTMLElement).dataset.round))));

    test.beforeEach(async ({ page }) => {
        await open(page, write(rounds(64)));
    });

    test('B2: one notch of a mouse wheel', async ({ page }) => {
        await page.locator(`${TAG} .across`).hover();

        await page.mouse.wheel(0, 100);
        await rest(page);
        expect(await group(page)).toBeCloseTo(1, 1);

        await page.mouse.wheel(0, -100);
        await rest(page);
        expect(await group(page)).toBeCloseTo(0, 1);

        await page.mouse.wheel(100, 0);
        await rest(page);
        expect(await first(page)).toBe(2);
    });

    test('B2: a name that changes during a scroll', async ({ page }) => {
        const change = (): Promise<void> =>
            page
                .locator('[data-match="1"] p')
                .first()
                .evaluate((name) => name.append('!'));

        // Halfway, a browser that aims at the nearest group again would go one too far.
        await page.locator(`${TAG} .down`).focus();
        await rest(page);
        await page.keyboard.press('ArrowDown');
        await expect.poll(() => group(page), { intervals: [10] }).toBeGreaterThan(0.1);
        await change();
        await rest(page);
        expect(await group(page)).toBeCloseTo(1, 1);

        await page.locator(`${TAG} .across`).hover();
        await page.mouse.wheel(0, 100);
        await expect.poll(() => group(page), { intervals: [10] }).toBeGreaterThan(1.1);
        await change();
        await rest(page);
        expect(await group(page)).toBeCloseTo(2, 1);
    });
});

test.describe('B2: gestures and keys', () => {
    test.use({ viewport: { width: 460, height: 500 } });

    const first = (page: Page): Promise<string | null> => page.locator(`${TAG} [data-round]:has([data-match]:not([hidden]))`).first().getAttribute('data-round');

    test('B2: a turn sideways that ends a little askew', async ({ page }) => {
        await open(page, write(rounds(32)));
        await page.locator(`${TAG} .across`).hover();

        for (const [x, y] of [
            [60, 0],
            [60, 2],
            [20, 0],
            [0, 1],
        ] as const)
            await page.mouse.wheel(x, y);
        await rest(page);

        expect(await first(page)).toBe('2');
        expect(await page.locator(`${TAG} .down`).evaluate((down) => down.scrollTop)).toBe(0);
    });

    test('B2: the arrow keys back and forth', async ({ page }) => {
        await open(page, write(rounds(32)));
        await page.locator(`${TAG} .down`).focus();

        for (const [key, round] of [
            ['Right', '2'],
            ['Left', '1'],
            ['Right', '2'],
            ['Right', '3'],
            ['Left', '2'],
            ['Left', '1'],
        ] as const) {
            await page.keyboard.press(`Arrow${key}`);
            await rest(page);
            expect(await first(page)).toBe(round);
        }
    });

    test.describe('on a phone', () => {
        test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium lets a test move a finger');
        test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true });

        /** A finger that slides from one point to another, in even steps. */
        const slide = async (page: Page, [x, y]: readonly [number, number], [toX, toY]: readonly [number, number], steps: number): Promise<void> => {
            const session = await page.context().newCDPSession(page);
            const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number }[]) =>
                session.send('Input.dispatchTouchEvent', { type, touchPoints });
            await send('touchStart', [{ x, y }]);
            for (let step = 1; step <= steps; step++) {
                await page.waitForTimeout(16);
                await send('touchMove', [{ x: x + ((toX - x) * step) / steps, y: y + ((toY - y) * step) / steps }]);
            }
            await send('touchEnd', []);
        };

        test('B2: a gentle slide up or down stops on the next group, however far down', async ({ page }) => {
            await open(page, write(rounds(128)));
            const down = page.locator(`${TAG} .down`);
            const group = () => down.evaluate((box) => box.scrollTop / (box.querySelector('.group') as Element).getBoundingClientRect().height);

            for (let times = 1; times <= 5; times++) {
                await slide(page, [190, 400], [190, 300], 20);
                await rest(page);
                expect(Math.round(await group())).toBe(times);
            }
        });

        test('B2: a swipe never passes two rounds', async ({ page }) => {
            await open(page, write(rounds(128)));

            for (const [way, expected] of [
                [-1, ['2', '3', '4', '5']],
                [1, ['4', '3', '2', '1']],
            ] as const)
                for (const round of expected) {
                    await slide(page, [200 - 75 * way, 150], [200 + 75 * way, 150], 10);
                    await rest(page);
                    expect(await first(page)).toBe(round);
                }
        });

        test('B2: the red edge leaves with the finger', async ({ page }) => {
            await open(page, write(rounds(16)));

            await slide(page, [100, 150], [300, 150], 10);

            await expect(page.locator(`${TAG} .frame`)).not.toHaveClass(/lit/, { timeout: 100 });
        });
    });

    test('B2: a turn down while the drawing still slides sideways', async ({ page }) => {
        await open(page, write(rounds(64)));
        await page.locator(`${TAG} .across`).hover();

        await page.mouse.wheel(100, 0);
        await page.waitForTimeout(280);
        await page.mouse.wheel(0, 100);
        await rest(page);

        expect(await first(page)).toBe('2');
        expect(await page.locator(`${TAG} .down`).evaluate((down) => down.scrollTop)).toBeGreaterThan(0);
    });

    test('B2: a turn down from far below, begun while the drawing slides to the next round', async ({ page }) => {
        await open(page, write(rounds(64)));
        const down = page.locator(`${TAG} .down`);
        const group = () => down.evaluate((box) => box.scrollTop / (box.querySelector('.group') as Element).getBoundingClientRect().height);
        await down.evaluate((box) => box.scrollTo({ top: 6 * (box.querySelector('.group') as Element).getBoundingClientRect().height, behavior: 'instant' }));
        await rest(page);
        await page.locator(`${TAG} .across`).hover();

        await page.mouse.wheel(100, 0);
        await page.waitForTimeout(130);
        await page.mouse.wheel(0, 100);
        await rest(page);

        expect(await first(page)).toBe('2');
        // The seventh group of the first round is the fourth of the second: counted from there, the turn may or may not add one.
        expect([3, 4]).toContain(Math.round(await group()));
    });

    test('B2: the focus that comes back with the window moves nothing', async ({ page }) => {
        await open(page, `${write(rounds(32)).replace('data-match="1"', 'data-match="1" tabindex="0"')}<div style="height: 3000px"></div>`);
        await page.evaluate(() => scrollTo(0, 1500));

        await page.locator('[data-match="1"]').evaluate((match) => (match as HTMLElement).focus({ preventScroll: true }));
        await rest(page);

        expect(await page.evaluate(() => scrollY)).toBe(1500);
    });

    test('B2: the shortcuts of the browser are left alone', async ({ page }) => {
        await open(page, write(rounds(8)));

        const taken = await page
            .locator(`${TAG} .down`)
            .evaluate((down) =>
                [{}, { altKey: true }, { metaKey: true }, { ctrlKey: true }, { shiftKey: true }].map(
                    (held) => !down.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, composed: true, cancelable: true, ...held })),
                ),
            );

        expect(taken).toEqual([true, false, false, false, false]);
    });

    test('B2: arrow keys go on when the match that had the focus leaves the screen', async ({ page }) => {
        await open(page, write(rounds(32)).replace('data-match="1"', 'data-match="1" tabindex="0"'));
        await page.locator('[data-match="1"]').focus();

        for (const round of ['2', '3']) {
            await page.keyboard.press('ArrowRight');
            await rest(page);
            expect(await first(page)).toBe(round);
        }
    });
});

test.describe('B2: the places around a name', () => {
    /** What is really seen of each left and right place, cut at the edges of its box. */
    const seen = (page: Page): Promise<string[]> =>
        page.locator('[data-place]').evaluateAll((all) =>
            all.map((place) => {
                const box = place.getBoundingClientRect();
                const text = place.firstChild as Text;
                return [...new Intl.Segmenter().segment(text.data)]
                    .filter(({ index, segment }) => {
                        const range = document.createRange();
                        range.setStart(text, index);
                        range.setEnd(text, index + segment.length);
                        const { left, right, top, bottom } = range.getBoundingClientRect();
                        return left >= box.left - 0.5 && right <= box.right + 0.5 && (top + bottom) / 2 < box.bottom;
                    })
                    .map(({ segment }) => segment)
                    .join('');
            }),
        );
    const withPlaces = (places: string[]): string =>
        write([{ rank: 1, matches: places.map((left, id) => ({ id: `${id}`, sides: [{ name: 'Goku', left }, { name: 'Batman' }] })) }] as Parameters<typeof write>[0]);

    test('B2: two characters or a flag show whole, whatever the font', async ({ page }) => {
        const places = ['JP', 'DQ', 'MW', '10', '🇯🇵'];
        await open(page, withPlaces(places));
        expect(await seen(page)).toEqual(places);

        for (const font of ['Arial, sans-serif', 'Times New Roman, serif']) {
            await page.locator(TAG).evaluate((host, font) => host.style.setProperty('--klados-font', font), font);
            expect(await seen(page)).toEqual(places);
        }
    });

    test('B2: a third character never shows', async ({ page }) => {
        await open(page, withPlaces(['USA', 'III', '2-1', 'Kazakhstan']));
        expect(await seen(page)).toEqual(['US', 'II', '2-', 'Ka']);
    });

    test('B2: two characters show whole in Japanese', async ({ page }) => {
        await open(page, withPlaces(['日本', '日本人']).replace(`<${TAG}`, `<${TAG} lang="ja"`));
        expect(await seen(page)).toEqual(['日本', '日本']);
    });
});

test.describe('B3: without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('B3: every match reads as a list', async ({ page }) => {
        await serve(page, `${write(rounds(13, { third: true }))}<script type="module" src="${MODULE}"></script>`);
        const boxes = await page.locator('[data-match]').evaluateAll((matches) =>
            matches.map((match) => {
                const { left, right, top, bottom } = match.getBoundingClientRect();
                return { id: match.getAttribute('data-match') ?? '', left, right, top, bottom };
            }),
        );

        await expect(page.locator('[data-match]:visible')).toHaveCount(13);
        expect(overlaps(boxes)).toEqual([]);
    });
});

test.describe('B3: with JavaScript', () => {
    test.use({ viewport: { width: 500, height: 700 } });

    test('B3: only style and hidden are written on the elements of the page', async ({ page }) => {
        const source = (): Promise<string> =>
            page.evaluate(() => {
                const copy = document.createElement('template');
                copy.innerHTML = document.body.innerHTML;
                for (const match of copy.content.querySelectorAll('[data-match]')) {
                    match.removeAttribute('style');
                    match.removeAttribute('hidden');
                }
                for (const title of copy.content.querySelectorAll('h1, h2, h3, h4, h5, h6')) title.removeAttribute('style');
                return copy.innerHTML;
            });
        await serve(page, write(rounds(13, { third: true })));
        const before = await source();

        await draw(page);
        expect(await source()).toBe(before);
        await further(page);

        expect(await page.locator('[data-round="1"] [data-match][hidden]').count()).toBeGreaterThan(0);
        expect(await source()).toBe(before);
    });
});

const side = (name: string, winnerOf?: string) => (winnerOf ? { name, winnerOf } : { name });
const game = (id: string, one: ReturnType<typeof side>, two: ReturnType<typeof side>) => ({ id, sides: [one, two] });
const semi1 = game('1', side('Goku'), side('Batman'));
const semi2 = game('2', side('Pikachu'), side('Frieren'));
const final = game('3', side('Goku', '1'), side('to come', '2'));
const semis = (...matches: object[]) => ({ rank: 1, title: 'Semi-finals', matches });
const finals = (...matches: object[]) => ({ rank: 2, title: 'Final', matches });
const bracket = (...all: object[]): string => write(all as Parameters<typeof write>[0]);
const linked: [string, string][] = [
    ['1', '3'],
    ['2', '3'],
];

const wrong: { name: string; body: string; warnings: number; lines: [string, string][]; below?: string[] }[] = [
    {
        name: 'an origin that is not in the tag',
        body: bracket(semis(semi1, semi2), finals(game('3', side('Goku', '1'), side('to come', '99')))),
        warnings: 0,
        lines: [['1', '3']],
    },
    {
        name: 'an origin in the same round, and one in a later round',
        body: bracket(semis(game('1', side('Goku', '3'), side('Batman')), game('2', side('Pikachu', '1'), side('Frieren'))), finals(final)),
        warnings: 2,
        lines: linked,
    },
    {
        name: 'the same result named twice',
        body: bracket(semis(semi1, semi2), finals(game('3', side('Goku', '1'), side('to come', '1')))),
        warnings: 1,
        lines: [['1', '3']],
    },
    {
        name: 'the same identifier twice',
        body: bracket(semis(semi1, semi2, game('2', side('Zelda'), side('Ripley'))), finals(final)),
        warnings: 1,
        lines: linked,
    },
    {
        name: 'a section a single elimination does not know',
        body: bracket(semis(semi1, semi2), { ...finals(final), section: 'losers' }),
        warnings: 1,
        lines: linked,
    },
    {
        name: 'a match outside a round',
        body: bracket(semis(semi1, semi2), finals(final)).replace(`</${TAG}>`, `<div data-match="9"><p>Zelda</p><p>Ripley</p></div></${TAG}>`),
        warnings: 1,
        lines: linked,
        below: ['9'],
    },
    {
        name: 'a round without a valid rank',
        body: bracket(semis(semi1, semi2), finals(final), { rank: 'x', matches: [game('8', side('Zelda'), side('Ripley')), game('9', side('Totoro'), side('Naruto'))] }),
        warnings: 1,
        lines: linked,
        below: ['8', '9'],
    },
];

function listen(page: Page): { warnings: string[]; errors: string[] } {
    const heard = { warnings: [] as string[], errors: [] as string[] };
    page.on('pageerror', (error) => heard.errors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'warning') heard.warnings.push(message.text());
        if (message.type() === 'error') heard.errors.push(message.text());
    });
    return heard;
}

async function expectAllShown(page: Page, lines: [string, string][], below: string[] = []): Promise<void> {
    const view = await measure(page);
    const first = (id: string): Drawn => view.matches.find((match) => match.id === id) as Drawn;
    const placed = view.matches.filter((match) => !below.includes(match.id));
    await expect(page.locator('[data-match]:visible')).toHaveCount(view.matches.length);
    expect(view.matches.filter((match) => match.hidden || !inside(match, view.frame)).map((match) => match.id)).toEqual([]);
    expect(overlaps(view.matches)).toEqual([]);
    for (const id of below) expect(first(id).top).toBeGreaterThanOrEqual(Math.max(...placed.map((match) => match.bottom)) - 1);
    expect(view.lines).toHaveLength(lines.length);
    for (const [from, to] of lines)
        expect(
            view.lines.filter((line) => joins(view.lines, line, first(from), first(to))),
            `line from ${from} to ${to}`,
        ).toHaveLength(1);
}

test.describe('B4: wrong HTML', () => {
    for (const { name, body, warnings, lines, below } of wrong) {
        test(`B4: ${name}`, async ({ page }) => {
            const heard = listen(page);
            await open(page, body);
            await expectAllShown(page, lines, below);
            expect(heard.warnings).toHaveLength(warnings);

            await page
                .locator('[data-match] p')
                .first()
                .evaluate((name) => name.append('!'));
            await rest(page);

            expect(heard.warnings).toHaveLength(warnings);
            expect(heard.errors).toEqual([]);
        });
    }

    test('B4: a link brings a match of a later round on screen, and one of a passed round back', async ({ page }) => {
        await page.setViewportSize({ width: 500, height: 700 });
        const bracket = write(rounds(32)).replace('data-match="1"', 'id="early" data-match="1"').replace('data-match="31"', 'id="late" data-match="31"');
        await open(page, `<a href="#late">Final</a> <a href="#early">Opening</a>${bracket}`);

        for (const [link, id] of [
            ['Final', '31'],
            ['Opening', '1'],
        ] as const) {
            await page.getByRole('link', { name: link }).click();
            await rest(page);
            const { sight, matches } = await measure(page);
            expect(matches.filter((match) => !match.hidden && inside(match, sight)).map((match) => match.id)).toContain(id);
        }
    });

    test('B4: a link, then the keyboard, bring a match of a round already on screen in sight', async ({ page }) => {
        await page.setViewportSize({ width: 500, height: 700 });
        const linked = ['4', '14', '27', '40'];
        const anchors = linked.map((id) => `<a href="#m${id}">${id}</a> `).join('');
        await open(page, anchors + write(rounds(64)).replace(/data-match="(\d+)"/g, 'id="m$1" tabindex="0" data-match="$1"'));
        const inSight = async (): Promise<string[]> => {
            const { frame, matches } = await measure(page);
            const titles = await page.locator(`${TAG} .head`).evaluate((head) => head.getBoundingClientRect().bottom);
            return matches.filter((match) => !match.hidden && inside(match, frame) && match.top >= titles - 1 && match.bottom <= frame.bottom + 1).map(({ id }) => id);
        };

        for (const id of linked) {
            await page.getByRole('link', { name: id, exact: true }).click();
            await rest(page);
            expect(await inSight()).toContain(id);
        }

        // The same link again, once the visitor has gone elsewhere.
        await page.locator(`${TAG} .down`).evaluate((down) => down.scrollTo({ top: 0, behavior: 'instant' }));
        await rest(page);
        expect(await inSight()).not.toContain('40');
        await page.getByRole('link', { name: '40', exact: true }).click();
        await rest(page);
        expect(await inSight()).toContain('40');

        await page.locator('[data-match="1"]').focus();
        for (let id = 2; id < 10; id++) {
            await page.keyboard.press('Tab');
            await rest(page);
            expect(await inSight()).toContain(`${id}`);
        }
    });

    test('B4: the Back button puts the page back where it was', async ({ page, browserName }) => {
        test.skip(browserName === 'chromium', 'goes back to the match, with or without a drawing');
        await open(
            page,
            `<a href="#m1">one</a> <a href="#m2">two</a>${write(rounds(8)).replace(/data-match="(\d+)"/g, 'id="m$1" data-match="$1"')}<div style="height: 3000px"></div>`.replace(
                '<klados',
                '<div style="height: 2000px"></div><klados',
            ),
        );
        await page.getByRole('link', { name: 'one' }).click();
        await rest(page);
        await page.evaluate(() => scrollTo(0, 0));
        await rest(page);
        await page.getByRole('link', { name: 'two' }).click();
        await rest(page);

        await page.goBack();
        await rest(page);

        expect(await page.evaluate(() => scrollY)).toBe(0);
    });

    test('B4: no match at all draws nothing and says nothing', async ({ page }) => {
        const heard = listen(page);

        await open(page, bracket({ rank: 1, title: 'Soon', matches: [] }));

        await page.locator(TAG).hover();
        await page.mouse.wheel(0, 100);
        await rest(page);

        await expect(page.getByRole('heading', { name: 'Soon' })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Soon' })).not.toHaveAttribute('style');
        expect((await measure(page)).lines).toEqual([]);
        expect(heard).toEqual({ warnings: [], errors: [] });
    });

    test('B4: an identifier holding markup and quotes draws like any other', async ({ page }) => {
        const id = '3"<i>&x';
        const heard = listen(page);
        await serve(page, bracket(semis(semi1, semi2), finals(final)));
        await page.evaluate((id) => {
            document.querySelector('[data-match="1"]')?.setAttribute('data-match', id);
            document.querySelector('[data-winner-of="1"]')?.setAttribute('data-winner-of', id);
        }, id);

        await draw(page);

        await expectAllShown(page, [
            [id, '3'],
            ['2', '3'],
        ]);
        expect(heard).toEqual({ warnings: [], errors: [] });
    });
});

test.describe('B5: the page changes', () => {
    test.use({ viewport: { width: 500, height: 400 } });

    async function onScreen(page: Page): Promise<string[]> {
        const { frame, down, matches } = await measure(page);
        return matches
            .filter((match) => !match.hidden && inside(match, frame) && match.top >= down.top - 1 && match.bottom <= down.bottom + 1)
            .map((match) => match.id)
            .sort();
    }

    const boxes = async (page: Page): Promise<string[]> =>
        (await measure(page)).matches.map(({ id, left, right, top, bottom }) => `${id}: ${[left, right, top, bottom].map((edge) => edge.toFixed(1)).join(' ')}`);

    let before: string[];

    test.beforeEach(async ({ page }) => {
        await open(page, write(rounds(32, { third: true })));
        await further(page);
        await page.locator(`${TAG} .down`).evaluate((down) => down.scrollBy({ top: down.clientHeight, behavior: 'instant' }));
        await rest(page);
        expect(await page.locator(`${TAG} .down`).evaluate((down) => down.scrollTop)).toBeGreaterThan(0);
        before = await onScreen(page);
        expect(before).not.toEqual([]);
    });

    test('B5: a result moves nothing', async ({ page }) => {
        const still = await boxes(page);

        await page.evaluate(() => {
            for (const match of document.querySelectorAll('[data-match]')) {
                for (const [index, side] of [...match.querySelectorAll(':scope > :not([data-place])')].entries()) {
                    const score = document.createElement('span');
                    score.dataset.place = 'right';
                    score.textContent = `${2 - index}`;
                    side.textContent = 'Frieren';
                    side.append(score);
                    side.toggleAttribute('data-winner', index === 0);
                }
            }
        });
        await rest(page);

        expect(await boxes(page)).toEqual(still);
    });

    test('B5: every element replaced at once', async ({ page }) => {
        const still = await boxes(page);

        await page.locator(TAG).evaluate((host) => {
            host.innerHTML = host.innerHTML.replaceAll(/ (style|hidden)="[^"]*"/g, '');
        });
        await rest(page);

        expect(await onScreen(page)).toEqual(before);
        expect(await boxes(page)).toEqual(still);
    });

    test('B5: style erased', async ({ page }) => {
        const still = await boxes(page);

        await page.locator(TAG).evaluate((host) => {
            for (const element of host.querySelectorAll('[style]')) element.removeAttribute('style');
        });
        await rest(page);

        expect(await onScreen(page)).toEqual(before);
        expect(await boxes(page)).toEqual(still);
    });

    test('B5: a match added above the visitor', async ({ page }) => {
        await page.evaluate(() => {
            const next = document.querySelector('[data-round="2"] [data-match]') as Element;
            const added = next.cloneNode(true) as Element;
            added.setAttribute('data-match', 'added');
            added.removeAttribute('style');
            added.removeAttribute('hidden');
            for (const side of added.querySelectorAll('[data-winner-of]')) side.removeAttribute('data-winner-of');
            next.before(added);
        });
        await rest(page);

        expect(await onScreen(page)).toEqual(before);
        const { matches } = await measure(page);
        expect(matches.find((match) => match.id === 'added')?.hidden).toBe(false);
        expect(overlaps(matches.filter((match) => !match.hidden))).toEqual([]);
    });

    test('B5: a match removed above the visitor', async ({ page }) => {
        const [highest] = (await measure(page)).matches.filter((match) => match.round === 2).sort((a, b) => a.top - b.top);
        const id = highest?.id ?? '';
        expect(before).not.toContain(id);

        await page.locator(`[data-match="${id}"]`).evaluate((match) => match.remove());
        await rest(page);

        expect(await onScreen(page)).toEqual(before);
        expect(overlaps((await measure(page)).matches.filter((match) => !match.hidden))).toEqual([]);
    });

    test('B5: nothing is written at rest', async ({ page }) => {
        const writes = await page.locator(TAG).evaluate(
            (host) =>
                new Promise<number>((done) => {
                    let count = 0;
                    const observer = new MutationObserver((records) => {
                        count += records.length;
                    });
                    for (const target of [host, host.shadowRoot as ShadowRoot]) observer.observe(target, { subtree: true, childList: true, attributes: true });
                    setTimeout(() => done(count), 500);
                }),
        );

        expect(writes).toBe(0);
    });
});

test.describe('B7: the page around the drawing', () => {
    test.use({ viewport: { width: 460, height: 500 } });

    const names = (page: Page): Promise<string[]> =>
        measure(page).then(({ sight, matches }) => matches.filter((match) => !match.hidden && inside(match, sight)).map(({ id }) => id));

    test('B7: a closed panel, opened right after the bracket enters it', async ({ page }) => {
        await open(page, '<div id="panel" hidden></div>');

        await page.locator('#panel').evaluate(
            (panel, html) => {
                panel.innerHTML = html;
                (panel as HTMLElement).hidden = false;
            },
            write(rounds(4)),
        );
        await rest(page);

        expect(await names(page)).toEqual(['1', '2', '3']);
    });

    for (const start of ['scale(0)', 'scale(0.5)', 'scaleY(0)', 'scaleY(0.8)'])
        test(`B7: a panel that opens from ${start}`, async ({ page }) => {
            await open(page, `<div id="dialog" style="transform: ${start}"></div>`);
            await page.locator('#dialog').evaluate(
                (dialog, html) => {
                    dialog.innerHTML = html;
                },
                write(rounds(4)),
            );
            await rest(page);

            await page.locator('#dialog').evaluate((dialog) => dialog.removeAttribute('style'));
            await rest(page);

            const { frame, lines, matches } = await measure(page);
            expect(matches.filter((match) => cut(match, frame) || match.bottom > frame.bottom)).toEqual([]);
            expect(lines).toHaveLength(2);
            for (const [from, to] of linked)
                expect(lines.some((line) => joins(lines, line, matches.find(({ id }) => id === from) as Box, matches.find(({ id }) => id === to) as Box))).toBe(true);
        });

    test('B7: a setting that changes after a scroll keeps the visitor on the same matches', async ({ page }) => {
        await open(page, write(rounds(64)));
        await further(page);
        for (let turn = 0; turn < 4; turn++) {
            await page.mouse.wheel(0, 60);
            await rest(page);
        }
        const inSight = async (): Promise<string[]> => {
            const { frame, matches } = await measure(page);
            return matches.filter((match) => !match.hidden && match.top >= frame.top && match.bottom <= frame.bottom + 1 && inside(match, frame)).map(({ id }) => id);
        };
        const [top] = await inSight();

        for (const gap of ['1.5rem', '3rem', '0.25rem']) {
            await page.locator(TAG).evaluate((host, gap) => (host as HTMLElement).style.setProperty('--klados-match-gap', gap), gap);
            await rest(page);
            expect(await inSight()).toContain(top);
        }
    });

    test('B7: the tag moved in its page keeps the round on screen, whatever match the address names', async ({ page }) => {
        await serve(page, `${write(rounds(16)).replace('data-match="1"', 'data-match="1" id="m1"')}<div id="other"></div>`);
        await page.evaluate(() => {
            location.hash = 'm1';
        });
        await draw(page);
        await further(page);
        const before = await names(page);

        await page.locator(TAG).evaluate((host) => document.querySelector('#other')?.append(host));
        await rest(page);

        expect(before).not.toContain('1');
        expect(await names(page)).toEqual(before);
    });

    test('B7: a title of the next round that grows takes the lines along', async ({ page }) => {
        await open(page, write(rounds(8)));

        await page
            .locator('h3')
            .last()
            .evaluate((title) => {
                (title.firstChild as Text).data = 'A final with a name long enough to need several lines';
            });
        await rest(page);

        const { lines, matches } = await measure(page);
        const [from, to] = ['1', '5'].map((name) => matches.find(({ id }) => id === name) as Box) as [Box, Box];
        expect(lines.some((line) => joins(lines, line, from, to))).toBe(true);
    });

    test('B7: what the page writes in the style of a match stays', async ({ page }) => {
        await open(page, write(rounds(16)).replace('data-match="1"', 'data-match="1" style="display: flex; z-index: 3"'));
        const match = page.locator('[data-match="1"]');
        const written = () => match.evaluate(({ style }) => [style.display, style.zIndex]);
        expect(await written()).toEqual(['flex', '3']);

        await further(page);
        await page.locator(TAG).evaluate((host) => host.replaceWith(...host.childNodes));

        expect(await written()).toEqual(['flex', '3']);
    });

    test('B7: what is left below the drawing stays readable on every round', async ({ page }) => {
        const extra = '<p id="note">A note about this bracket, long enough to need several lines on a screen as narrow as a phone.</p>';
        await open(page, write(rounds(16)).replace(`</${TAG}>`, `${extra}<div data-match="out"><p>Kiki</p><p>Link</p></div></${TAG}>`));

        await further(page);

        const { frame, matches } = await measure(page);
        const note = await page.locator('#note').evaluate((element): Box => element.getBoundingClientRect().toJSON());
        expect(inside(note, frame)).toBe(true);
        expect(inside(matches.find(({ id }) => id === 'out') as Box, frame)).toBe(true);
    });

    test('B7: every match removed, the rest of the page shows as it is', async ({ page }) => {
        await open(page, write(rounds(16)));
        await further(page);

        await page.locator(TAG).evaluate((host) => {
            for (const match of host.querySelectorAll('[data-match]')) match.remove();
        });
        await rest(page);

        await expect(page.locator('h3:visible')).toHaveCount(4);
        expect(await page.locator('h3').evaluateAll((titles) => titles.map((title) => title.getAttribute('style') ?? '').join(''))).toBe('');
    });

    test('B7: the matches taken out of the tag read as a list again', async ({ page }) => {
        await open(page, write(rounds(16)));
        await further(page);

        await page.locator(TAG).evaluate((host) => host.replaceWith(...host.childNodes));

        await expect(page.locator('[data-match]:visible')).toHaveCount(15);
        expect(await page.locator('[data-match]').evaluateAll((all) => all.map((match) => match.getAttribute('style') ?? '').join(''))).toBe('');
    });

    test('B7: a round added before the one on screen, then the tag emptied and filled again', async ({ page }) => {
        const all = rounds(32);
        const fill = async (html: string): Promise<void> => {
            await page.locator(TAG).evaluate((host, html) => {
                host.innerHTML = html;
            }, html);
            await rest(page);
        };
        await open(page, write(all.slice(1)));
        const before = await names(page);

        await fill(list(all));
        expect(await names(page)).toEqual(before);

        await fill('');
        await fill(list(all));
        expect(await names(page)).toEqual(before);
    });

    test('B7: a style the page animates inside a match redraws nothing', async ({ page }) => {
        await open(page, write(rounds(8)).replace('Goku', 'Goku<i id="bar"></i>'));

        const writes = await page.locator(TAG).evaluate(
            (host) =>
                new Promise<number>((done) => {
                    let count = 0;
                    new MutationObserver((records) => {
                        count += records.length;
                    }).observe(host.shadowRoot as ShadowRoot, { subtree: true, childList: true, attributes: true });
                    (host.querySelector('#bar') as HTMLElement).style.setProperty('width', '3px');
                    setTimeout(() => done(count), 300);
                }),
        );

        expect(writes).toBe(0);
    });

    for (const pause of [0, 300])
        test(`B7: a refresh under a finger still for ${pause} ms does not lose the round being reached`, async ({ page, browserName }) => {
            test.skip(browserName !== 'chromium', 'only Chromium lets a test move a finger');
            await open(page, write(rounds(32)));
            const session = await page.context().newCDPSession(page);
            const finger = (type: 'touchStart' | 'touchMove', x: number) => session.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x, y: 100 }] });
            const sideways = (): Promise<number> => page.locator(`${TAG} .across`).evaluate((across) => across.scrollLeft);

            await finger('touchStart', 400);
            for (let x = 380; x >= 240; x -= 20) await finger('touchMove', x);
            await page.waitForTimeout(pause);
            const reached = await sideways();
            await page.locator(TAG).evaluate(
                (host, html) => {
                    host.innerHTML = html;
                },
                list(rounds(32)),
            );

            expect(reached).toBeGreaterThan(50);
            expect(await sideways()).toBeGreaterThanOrEqual(reached);
            await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await rest(page);
            expect(await page.locator('[data-round="1"] [data-match]:not([hidden])').count()).toBe(0);
        });
});
