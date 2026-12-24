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
function rest(page: Page, tag = TAG): Promise<void> {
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

// One strong turn of the wheel: it must still move by one round only.
async function further(page: Page): Promise<void> {
    await page.locator(`${TAG} .across`).hover();
    await page.mouse.wheel(2000, 0);
    await rest(page);
}

function measure(page: Page, tag = TAG): Promise<View> {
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
                                lines: host.shadowRoot?.querySelector('.board > svg > path')?.getAttribute('d')?.match(/M/g)?.length ?? 0,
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

    test('B2: a turn down while the drawing still slides sideways', async ({ page, browserName }) => {
        test.skip(browserName === 'chromium', 'now and then Chromium loses the turn: a known limit, accepted by the Product Owner');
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
        write([
            { rank: 1, matches: places.map((left, id) => ({ id: `${id}`, sides: [{ name: 'Goku', left }, { name: 'Batman' }] })) },
            {
                rank: 2,
                matches: [
                    {
                        id: 'final',
                        sides: [
                            { name: 'Goku', winnerOf: '0' },
                            { name: 'Goku', winnerOf: '1' },
                        ],
                    },
                ],
            },
        ] as Parameters<typeof write>[0]);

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

interface Level {
    rounds: number;
    lowest: number;
    width: number;
    on: string[];
    cut: string[];
    over: string[];
    orphans: string[];
}

/** What shows whole below the titles, and what shows only in part. */
async function look(page: Page, tag = TAG): Promise<Level> {
    const view = await measure(page, tag);
    const titles = await page
        .locator(`${tag} h3`)
        .evaluateAll((all) => all.map((title) => title.getBoundingClientRect()).map(({ top, bottom, height }) => ({ top, bottom, height })));
    const top = Math.max(view.down.top, ...titles.filter((title) => title.height && title.top <= view.down.top + 5).map((title) => title.bottom));
    const window = { left: view.sight.left, right: view.sight.right, top, bottom: Math.min(view.down.bottom, view.frame.bottom) };
    const shown = view.matches.filter((match) => !match.hidden);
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

/** Whole groups on screen, nothing cut, nothing on top of anything. */
async function whole(page: Page, tag = TAG): Promise<Level> {
    const level = await look(page, tag);
    expect({ cut: level.cut, over: level.over, orphans: level.orphans }).toEqual({ cut: [], over: [], orphans: [] });
    expect(level.on).not.toEqual([]);
    return level;
}

const off = async (page: Page, way: string, tag = TAG): Promise<boolean> => (await page.locator(`${tag} [data-go="${way}"]`).getAttribute('aria-disabled')) === 'true';

async function press(page: Page, way: string, tag = TAG): Promise<void> {
    await page.locator(`${tag} [data-go="${way}"]`).click();
    await rest(page, tag);
}

/** Presses a button until it says there is nothing further. */
async function through<T>(page: Page, way: string, seen: () => Promise<T>, tag = TAG): Promise<T[]> {
    const all: T[] = [];
    while (!(await off(page, way, tag))) {
        expect(all.length, `« ${way} » comes to an end`).toBeLessThan(20);
        await press(page, way, tag);
        all.push(await seen());
    }
    return all;
}

const call = (page: Page, method: 'go' | 'back' | 'forward', ...args: (string | number)[]): Promise<void> =>
    page.locator(TAG).evaluate((host, [method, args]) => (host as unknown as Record<string, (...all: (string | number)[]) => void>)[method]?.(...args), [method, args] as const);

async function move(page: Page, method: 'go' | 'back' | 'forward', ...args: (string | number)[]): Promise<void> {
    await call(page, method, ...args);
    await rest(page);
}

const groupsDown = (page: Page): Promise<number> =>
    page.locator(`${TAG} .down`).evaluate((down) => down.scrollTop / (down.querySelector('.group') as Element).getBoundingClientRect().height);

const end = (page: Page): Promise<number> => page.locator(`${TAG} .down`).evaluate((down) => down.scrollHeight - down.clientHeight - down.scrollTop);

test.describe('B8: the zoom', () => {
    for (const viewport of [
        { width: 1280, height: 800 },
        { width: 390, height: 844 },
    ]) {
        test(`B8: 128 players in a window ${viewport.width} wide, level by level`, async ({ page }) => {
            test.slow();
            await page.setViewportSize(viewport);
            await open(page, write(rounds(128)));
            // Also after a scroll: a level that rounds badly cuts further down, not at the top.
            const level = async (): Promise<Level> => {
                const seen = await whole(page);
                if (!(await off(page, 'down'))) {
                    await press(page, 'down');
                    await whole(page);
                    await press(page, 'up');
                }
                return seen;
            };
            const opening = await level();
            expect(opening.width).toBeGreaterThanOrEqual(127);
            expect(opening.width).toBeLessThanOrEqual(181);
            if (viewport.width === 390) expect(opening.rounds).toBe(2);

            const further = [opening, ...(await through(page, 'out', level))];
            const furthest = further.at(-1) as Level;
            for (const [index, { rounds, width }] of further.entries()) {
                if (!index) continue;
                const before = further[index - 1] as Level;
                expect(width, `level ${index} out is smaller`).toBeLessThan(before.width);
                if (index === further.length - 1) continue;
                expect(rounds, `level ${index} out holds one round more`).toBe(before.rounds + 1);
                expect(width / opening.width).toBeGreaterThanOrEqual(0.49);
            }
            expect(furthest.rounds).toBe(7);
            expect(furthest.on).toHaveLength(127);
            expect(furthest.width / opening.width).toBeGreaterThanOrEqual(0.1);

            const closer = await through(page, 'in', level);
            const back = closer.slice(0, further.length - 1);
            expect(back.map(({ rounds }) => rounds)).toEqual(
                further
                    .map(({ rounds }) => rounds)
                    .reverse()
                    .slice(1),
            );
            expect(back.at(-1)?.width).toBeCloseTo(opening.width, 0);
            let rounds7 = opening.rounds;
            for (const { rounds } of closer.slice(further.length - 1)) {
                expect(rounds, 'closer, rounds leave one by one').toBe(Math.max(1, rounds7 - 1));
                rounds7 = rounds;
            }
            expect(closer.at(-1)?.on).toHaveLength(1);
            expect((closer.at(-1) as Level).width / opening.width).toBeLessThanOrEqual(3.01);
        });
    }

    test('B8: 1,024 players, the furthest level is never under 10 %, nothing cut down to the end', async ({ page }) => {
        test.slow();
        await page.setViewportSize({ width: 1440, height: 900 });
        await open(page, write(rounds(1024)));
        const opening = await whole(page);

        await through(page, 'out', () => Promise.resolve());
        const furthest = await whole(page);
        await page.locator(`${TAG} .down`).focus();
        await page.keyboard.press('End');
        await rest(page);
        const last = await whole(page);

        expect(furthest.rounds).toBeGreaterThan(opening.rounds);
        expect(furthest.width / opening.width).toBeGreaterThanOrEqual(0.099);
        expect(last.on).not.toEqual(furthest.on);
    });

    test('B8: min-zoom="0.5" stops the zoom at half size', async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await open(page, write(rounds(128), 'min-zoom="0.5"'));
        const opening = await whole(page);

        const further = await through(page, 'out', () => whole(page));

        expect(further.length).toBeGreaterThan(0);
        for (const { width } of further) expect(width / opening.width).toBeGreaterThanOrEqual(0.49);
        expect(further.at(-1)?.rounds).toBeLessThan(7);
    });
});

test.describe('B9: the frame', () => {
    test.use({ viewport: { width: 1000, height: 700 } });

    const heights = (page: Page, tag = TAG): Promise<{ tag: number; frame: number }> =>
        page.locator(tag).evaluate((host) => ({
            tag: Math.round(host.getBoundingClientRect().height),
            frame: Math.round(host.shadowRoot?.querySelector('.frame')?.getBoundingClientRect().height ?? 0),
        }));

    /** The heights at every level of the zoom, then in every round at the level of the opening. */
    async function everywhere(page: Page, tag = TAG): Promise<{ tag: number; frame: number }[]> {
        const seen = async (): Promise<{ tag: number; frame: number }> => {
            await whole(page, tag);
            return heights(page, tag);
        };
        const opening = await look(page, tag);
        const all = [await seen(), ...(await through(page, 'out', seen, tag)), ...(await through(page, 'in', seen, tag))];
        while ((await look(page, tag)).rounds < opening.rounds) {
            await press(page, 'out', tag);
            all.push(await seen());
        }
        for (let round = 0; round < 5; round++) {
            await page.locator(tag).evaluate((host) => (host as unknown as { go(way: string): void }).go('right'));
            await rest(page, tag);
            all.push(await seen());
        }
        return all;
    }

    const once = <T>(all: T[]): string[] => [...new Set(all.map((one) => JSON.stringify(one)))];

    test('B9: the same height everywhere, the one the site gives the tag, then its own again', async ({ page }) => {
        test.slow();
        await open(page, write(rounds(32, { third: true })));
        const own = await heights(page);
        expect(once(await everywhere(page))).toEqual(once([own]));

        const style = await page.addStyleTag({ content: `${TAG} { height: 400px }` });
        await rest(page);
        const given = await heights(page);
        expect(given.tag).toBe(400);
        expect(given.frame, 'the buttons take their share').toBeLessThan(400);
        expect(once(await everywhere(page))).toEqual(once([given]));

        await style.evaluate((element) => (element as Element).remove());
        await rest(page);
        expect((await heights(page)).tag).toBe(own.tag);
    });
});

/** Clicks the arrow that stands against this element, on this side of it. */
async function arrow(page: Page, way: 'back' | 'forward', against: string): Promise<void> {
    const beside = await page.locator(against).evaluate((element): Box => element.getBoundingClientRect().toJSON());
    const all = await page.locator(`${TAG} .${way}`).evaluateAll((arrows) =>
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
        .locator(`${TAG} .${way}`)
        .nth((level[0] as { index: number }).index)
        .click();
    await rest(page);
}

const seat = (id: string, player: number): string => `[data-match="${id}"] > :not([data-place]):nth-child(${player})`;

/** 16 players where the winner of match 1 plays nothing before the final, match 15. */
function skipping(): string {
    const data = rounds(16);
    const [side] = data[1]?.matches[0]?.sides ?? [];
    if (side) delete side.winnerOf;
    Object.assign(data[3]?.matches[0]?.sides[1] as object, { winnerOf: '1' });
    return write(data);
}

test.describe('B10: the moves', () => {
    test.use({ viewport: { width: 500, height: 700 } });

    const on = async (page: Page): Promise<string[]> => (await look(page)).on;
    const first = async (page: Page): Promise<number> => (await look(page)).lowest;

    test('B10: two moves in a row count for two', async ({ page }) => {
        await open(page, write(rounds(64)));
        const opening = await whole(page);
        const twice = async (way: string): Promise<void> => {
            await call(page, 'go', way);
            await move(page, 'go', way);
        };

        await twice('right');
        expect(await first(page), 'two to the right from the first round').toBe(3);
        await twice('left');
        expect(await first(page), 'two back').toBe(1);
        await twice('down');
        expect(await groupsDown(page)).toBeCloseTo(2, 1);
        await twice('out');
        expect((await whole(page)).rounds).toBe(opening.rounds + 2);

        await open(page, write(rounds(64)));
        await move(page, 'go', 'right');
        await twice('right');
        expect(await first(page), 'two to the right from the second round').toBe(4);
    });

    test('B10: back and forward, several rounds away, and to third place', async ({ page }) => {
        await open(page, write(rounds(32)));
        for (const [method, match, rank, reached] of [
            ['back', '31', 1, '29'],
            ['back', '31', 2, '30'],
            ['forward', '1', 1, '17'],
            ['back', '29', 2, '26'],
        ] as const) {
            await move(page, method, match, rank);
            expect(await on(page), `${method}('${match}', ${rank})`).toContain(reached);
            await whole(page);
        }

        await open(page, write(rounds(8, { third: true })));
        await move(page, 'forward', '1', 1);
        expect(await on(page)).toContain('5');
        await move(page, 'forward', '5', 2);
        expect(await on(page)).toContain('8');
        await move(page, 'forward', '5');
        expect(await on(page)).toContain('7');
    });

    test('B10: a round skipped, by the methods and by the arrows', async ({ page }) => {
        await open(page, skipping());
        expect(await on(page)).not.toContain('15');
        await move(page, 'forward', '1');
        expect(await on(page)).toContain('15');
        await move(page, 'back', '15', 2);
        expect(await on(page)).toContain('1');

        await arrow(page, 'forward', '[data-match="1"]');
        expect(await on(page)).toContain('15');
        await arrow(page, 'back', seat('15', 2));
        expect(await on(page)).toContain('1');
    });

    test('B10: the keyboard stays on the arrows', async ({ page }) => {
        await open(page, write(rounds(32)));
        const held = (): Promise<string> =>
            page.locator(TAG).evaluate((host) => {
                const arrow = host.shadowRoot?.activeElement;
                return arrow?.checkVisibility({ visibilityProperty: true }) ? arrow.className : `${arrow?.tagName} ${arrow?.className}`;
            });
        await page.locator(`${TAG} .forward`).first().focus();

        for (const round of [2, 3]) {
            await page.keyboard.press('Enter');
            await rest(page);
            expect(await first(page)).toBe(round);
            expect(await held()).toBe('forward');
        }
    });

    test('B10: a move that leads nowhere does nothing, and its button says so', async ({ page }) => {
        await open(page, write(rounds(32)));
        const state = async (): Promise<unknown> => [(await measure(page)).matches, await groupsDown(page)];
        const still = await state();

        for (const [method, ...args] of [
            ['go', 'left'],
            ['go', 'up'],
            ['back', '1', 1],
            ['back', '31', 3],
            ['back', 'nowhere'],
            ['forward', '31'],
            ['forward', '1', 2],
            ['forward', 'nowhere'],
        ] as const) {
            await move(page, method, ...args);
            expect(await state(), `${method}(${args})`).toEqual(still);
        }
        expect(await off(page, 'up')).toBe(true);
        expect(await off(page, 'down')).toBe(false);

        await page.locator(`${TAG} .down`).focus();
        await page.keyboard.press('End');
        await rest(page);
        expect(await off(page, 'down')).toBe(true);
        expect(await off(page, 'up')).toBe(false);

        for (const way of ['in', 'out']) {
            await through(page, way, () => Promise.resolve());
            const furthest = await state();
            await move(page, 'go', way);
            expect(await state(), `go('${way}') at the end`).toEqual(furthest);
        }
    });
});

/** Everything a movement could leave behind it. */
const traces = (page: Page): Promise<unknown> =>
    page.locator(TAG).evaluate((host) => {
        const root = host.shadowRoot as ShadowRoot;
        const written = (element: Element) => [
            element.getAttribute('class'),
            element
                .getAttribute('style')
                ?.split('; ')
                .map((rule) => rule.replace(/;$/, ''))
                .sort(),
        ];
        const at = (element: Element) =>
            Object.values(element.getBoundingClientRect().toJSON() as Record<string, number>)
                .map((edge) => Math.round(edge))
                .join(' ');
        return {
            tag: [...written(host), at(host)],
            page: [...host.querySelectorAll('*')].map((element) => [
                ...written(element),
                element.getAttribute('hidden'),
                element.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
                at(element),
            ]),
            shadow: [...root.querySelectorAll('.frame, .across, .down, .group, .board > svg > path, [data-go], .back, .forward')].map((element) => [
                ...written(element),
                element.getAttribute('d'),
                element.getAttribute('aria-disabled'),
                element.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
                at(element),
            ]),
            scrolls: ['.across', '.down'].map((name) => Math.round((root.querySelector(name) as Element).scrollLeft + (root.querySelector(name) as Element).scrollTop)),
            running: document.getAnimations().length + root.getAnimations().length + host.getAnimations({ subtree: true }).length,
        };
    });

type Pause = () => Promise<unknown>;

const interrupted: { name: string; moves: (page: Page, pause: Pause) => Promise<void> }[] = [
    {
        name: 'zooms that follow each other',
        moves: async (page, pause) => {
            for (const way of ['out', 'out', 'in']) {
                await call(page, 'go', way);
                await pause();
            }
        },
    },
    {
        name: 'rounds, a group and a zoom that follow each other',
        moves: async (page, pause) => {
            for (const way of ['right', 'right', 'left', 'down', 'out']) {
                await call(page, 'go', way);
                await pause();
            }
        },
    },
];

test.describe('B11: the movements', () => {
    test.use({ viewport: { width: 500, height: 700 } });

    for (const { name, moves } of interrupted) {
        test(`B11: ${name}, end where a drawing made at once stands`, async ({ page }) => {
            const heard = listen(page);
            const run = async (reducedMotion: 'reduce' | 'no-preference', pause: Pause): Promise<unknown> => {
                await page.emulateMedia({ reducedMotion });
                await open(page, write(rounds(32, { third: true })));
                await moves(page, pause);
                await rest(page);
                return traces(page);
            };
            const atOnce = await run('reduce', () => rest(page));

            expect(await run('no-preference', () => page.waitForTimeout(60))).toEqual(atOnce);
            expect(heard.errors).toEqual([]);
        });
    }

    test('B11: whoever asks for less motion sees each change at once', async ({ page }) => {
        /** Where the matches on screen stand just after a move, and once all is over. */
        const after = async (way: string): Promise<[string[], string[]]> => {
            const early = await page.locator(TAG).evaluate(
                (host, way) =>
                    new Promise<string[]>((done) => {
                        (host as unknown as { go(way: string): void }).go(way);
                        setTimeout(
                            () =>
                                done(
                                    [...host.querySelectorAll('[data-match]')].map((match) =>
                                        JSON.stringify(match.getBoundingClientRect().toJSON(), (_, edge) => (typeof edge === 'number' ? Math.round(edge) : edge)),
                                    ),
                                ),
                            60,
                        );
                    }),
                way,
            );
            await rest(page);
            const seen = (await look(page)).on;
            const late = await page
                .locator(TAG)
                .evaluate((host) =>
                    [...host.querySelectorAll('[data-match]')].map((match) =>
                        JSON.stringify(match.getBoundingClientRect().toJSON(), (_, edge) => (typeof edge === 'number' ? Math.round(edge) : edge)),
                    ),
                );
            const ids = await page.locator('[data-match]').evaluateAll((all) => all.map((match) => (match as HTMLElement).dataset.match ?? ''));
            const onScreen = (all: string[]): string[] => all.filter((_, index) => seen.includes(ids[index] as string));
            return [onScreen(early), onScreen(late)];
        };
        await open(page, write(rounds(32)));

        for (const way of ['out', 'in', 'right']) {
            const [early, late] = await after(way);
            expect(early, `${way}, with movements: still on the way`).not.toEqual(late);
        }

        await page.emulateMedia({ reducedMotion: 'reduce' });
        await rest(page); // Safari tells the page at a later frame
        for (const way of ['out', 'in', 'left']) {
            const [early, late] = await after(way);
            expect(early, `${way}, with less motion: there already`).toEqual(late);
        }
    });
});

/** A name of 40 characters in the first match. */
function longName(): string {
    const data = rounds(8);
    Object.assign(data[0]?.matches[0]?.sides[0] as object, { name: 'Harry Potter and the Order of the Phenix' });
    return write(data);
}

test.describe('B12: faults that must not come back', () => {
    test('B12a: a notch of the wheel moves by one group', async ({ page }) => {
        await page.setViewportSize({ width: 500, height: 700 });
        await open(page, write(rounds(64)));
        await page.locator(`${TAG} .across`).hover();
        /** The furthest the drawing goes while it moves, in groups. */
        const notch = async (by: number): Promise<number[]> => {
            const seen = page.locator(`${TAG} .down`).evaluate(
                (down) =>
                    new Promise<number[]>((done) => {
                        const all: number[] = [];
                        const since = performance.now();
                        const tick = (): void => {
                            all.push(down.scrollTop / (down.querySelector('.group') as Element).getBoundingClientRect().height);
                            if (performance.now() - since < 500) requestAnimationFrame(tick);
                            else done(all);
                        };
                        tick();
                    }),
            );
            await page.mouse.wheel(0, by);
            const all = await seen;
            await rest(page);
            return all;
        };

        let group = 0;
        for (const by of [100, 53, 120, -53, -100]) {
            group += Math.sign(by);
            const way = await notch(by);
            expect(await groupsDown(page), `after a notch of ${by}`).toBeCloseTo(group, 1);
            expect(Math.max(...way), `never two, notch of ${by}`).toBeLessThanOrEqual(Math.max(group, group - Math.sign(by)) + 0.05);
            expect(Math.min(...way), `never two, notch of ${by}`).toBeGreaterThanOrEqual(Math.min(group, group - Math.sign(by)) - 0.05);
        }
    });

    test.describe('B12c', () => {
        test.use({ viewport: { width: 1000, height: 700 } });

        const drawn = async (page: Page): Promise<string[]> =>
            (await measure(page)).matches
                .filter((match) => !match.hidden)
                .map(({ id, left, right, top, bottom }) => `${id}: ${[left, right, top, bottom].map((edge) => edge.toFixed(0)).join(' ')}`);

        test('B12c: the stylesheet of the drawing arrives after the script', async ({ page }) => {
            const link = '<link rel="stylesheet" href="/dist/single/bracket.css">';
            await page.route('**/bare.html*', (route) =>
                route.fulfill({
                    contentType: 'text/html',
                    body: `<!DOCTYPE html><html lang="en"><meta charset="utf-8">${route.request().url().endsWith('?css') ? link : ''}${write(rounds(32))}`,
                }),
            );
            await page.goto('/bare.html?css');
            await draw(page);
            const expected = await drawn(page);
            await page.goto('/bare.html');
            await draw(page);

            await page.addStyleTag({ url: '/dist/single/bracket.css' });
            await rest(page);

            expect(await drawn(page)).toEqual(expected);
        });

        test('B12c: a rule of the site arrives after the script', async ({ page }) => {
            const rule = `${TAG} { --klados-match-gap: 4rem }`;
            await open(page, `<style>${rule}</style>${write(rounds(32))}`);
            const expected = await drawn(page);
            await open(page, write(rounds(32)));

            await page.addStyleTag({ content: rule });
            await rest(page);

            expect(await drawn(page)).toEqual(expected);
        });
    });

    test("B12d: a site's text-wrap neither wraps nor cuts a name", async ({ page }) => {
        await page.setViewportSize({ width: 500, height: 700 });
        await open(page, longName());
        const names = (): Promise<string[]> =>
            page.locator('[data-match="1"] p').evaluateAll((all) =>
                all.map((side) => {
                    const range = document.createRange();
                    range.selectNodeContents(side);
                    const lines = [...range.getClientRects()].map((line) => Math.round(line.top - side.getBoundingClientRect().top));
                    return `${side.getBoundingClientRect().height} high, lines at ${[...new Set(lines)].join(' and ')}`;
                }),
            );
        const expected = await names();

        await page.addStyleTag({ content: 'p { text-wrap: balance }' });
        await rest(page);
        expect(await names()).toEqual(expected);
    });

    test.describe('B12e', () => {
        test.use({ viewport: { width: 1000, height: 700 } });

        const room = '<div style="height: 1500px"></div>';
        const scrolled = (page: Page): Promise<number> => page.evaluate(() => scrollY);
        const ready = async (page: Page, players: number): Promise<void> => {
            await open(page, `${room}${write(rounds(players))}${room}`);
            await page.evaluate(() => scrollTo(0, 1450));
            await rest(page);
            await page.mouse.move(100, 300);
        };
        const notch = async (page: Page, by: number): Promise<void> => {
            await page.mouse.wheel(0, by);
            await page.waitForTimeout(200);
            await rest(page);
        };

        test('B12e: the wheel turned down the drawing leaves the page still until its end', async ({ page }) => {
            await page.setViewportSize({ width: 1800, height: 900 });
            await ready(page, 32);
            await page.mouse.move(900, 300);

            for (let notches = 1; (await end(page)) > 1; notches++) {
                expect(notches, 'the end is reached').toBeLessThan(12);
                await notch(page, 100);
                expect(await scrolled(page), `page after ${notches} notches`).toBe(1450);
            }
            await page.waitForTimeout(1600); // Firefox keeps the wheel on the same scroll for 1.5 s
            await notch(page, 100);
            expect(await scrolled(page)).toBeGreaterThan(1450);

            await page.mouse.move(100, 300);
            await notch(page, -100);
            expect(await scrolled(page), 'beside the drawing, the page moves').toBe(1450);
            expect(await end(page), 'and the drawing does not').toBeLessThanOrEqual(1);
        });
    });

    test('B12f: 1,024 players, the last groups rest in place', async ({ page, browserName }) => {
        test.skip(browserName !== 'firefox', 'Firefox rounds rows its own way');
        test.slow();
        await page.setViewportSize({ width: 500, height: 700 });
        const last = async (label: string): Promise<void> => {
            await page.locator(`${TAG} .down`).focus();
            for (const key of ['End', 'ArrowUp']) {
                await page.keyboard.press(key);
                await rest(page);
                const group = await groupsDown(page);
                expect(Math.abs(group - Math.round(group)), `${label}, ${key}: ${group.toFixed(3)} groups`).toBeLessThan(0.05);
                await whole(page);
            }
        };

        for (const gap of ['0.41rem', '13.37px', '0.75rem']) {
            await open(page, write(rounds(1024), `style="--klados-match-gap: ${gap}"`));
            await last(`gap ${gap}`);
        }
        await through(page, 'out', () => Promise.resolve());
        await last('furthest');
        await press(page, 'in');
        await last('one level closer');
    });
});

test.describe('B13: the names of the buttons', () => {
    test.use({ viewport: { width: 500, height: 700 } });

    const keys = ['in', 'out', 'up', 'down', 'left', 'right', 'back', 'forward'];
    const escaped = (text: string): string => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

    test('B13: a label holding markup is read as text, and its button follows a change', async ({ page }) => {
        const label = (key: string, turn: string): string => `${turn} <img src=x onerror="window.ran=1"><b>${key}</b> &amp;`;
        await open(page, write(rounds(32), keys.map((key) => `label-${key}="${escaped(label(key, 'first'))}"`).join(' ')));
        await move(page, 'go', 'right');
        const named = async (turn: string): Promise<void> => {
            for (const way of ['in', 'out', 'up', 'down']) await expect(page.locator(`${TAG} [data-go="${way}"]`)).toHaveAttribute('aria-label', label(way, turn));
            await expect(page.locator(`${TAG} .forward`).first()).toHaveAttribute('aria-label', label('forward', turn));
            for (const player of [1, 2]) await expect(page.locator(`${TAG} .back`).nth(player - 1)).toHaveAttribute('aria-label', `${label('back', turn)} ${player}`);
            await expect(page.locator(`${TAG} img, ${TAG} b`)).toHaveCount(0);
        };
        await named('first');

        await page.locator(TAG).evaluate(
            (host, labels) => {
                for (const [name, value] of labels) host.setAttribute(name as string, value as string);
            },
            keys.map((key) => [`label-${key}`, label(key, 'then')]),
        );
        await rest(page);

        await named('then');
        expect(await page.evaluate(() => 'ran' in window)).toBe(false);
    });
});

test.describe('B14: two fingers', () => {
    test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium lets a test move a finger');
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('B14: the match under them stays there, and the drawing settles on whole groups', async ({ page }) => {
        await open(page, write(rounds(32)));
        const session = await page.context().newCDPSession(page);
        const box = (id: string): Promise<Box> => page.locator(`[data-match="${id}"]`).evaluate((match): Box => match.getBoundingClientRect().toJSON());
        const holds = ({ left, right, top, bottom }: Box, x: number, y: number): boolean => left <= x && x <= right && top <= y && y <= bottom;
        /** Two fingers either side of a point, their gap going from one width to another; what is asked before they lift. */
        const pinch = async <T>(x: number, y: number, from: number, to: number, held: () => Promise<T>): Promise<T> => {
            const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', gap?: number) =>
                session.send('Input.dispatchTouchEvent', {
                    type,
                    touchPoints:
                        gap === undefined
                            ? []
                            : [
                                  { id: 1, x: x - gap / 2, y },
                                  { id: 2, x: x + gap / 2, y },
                              ],
                });
            await send('touchStart', from);
            for (let step = 1; step <= 10; step++) {
                await page.waitForTimeout(16);
                await send('touchMove', from + ((to - from) * step) / 10);
            }
            await page.waitForTimeout(200);
            const seen = await held();
            await send('touchEnd');
            await rest(page);
            return seen;
        };
        const opening = await whole(page);
        const held = await box('3');
        const x = (held.left + held.right) / 2;
        const y = middle(held);

        const under = await pinch(x, y, 60, 84, () => box('3'));
        await whole(page);
        expect(holds(under, x, y), 'under the fingers').toBe(true);
        expect(under.right - under.left, 'grows with their gap').toBeGreaterThan((held.right - held.left) * 1.15);

        await open(page, write(rounds(32)));
        const spread = await pinch(x, y, 50, 200, () => box('3'));
        const closer = await whole(page);
        expect(holds(spread, x, y), 'under the fingers, spread wide').toBe(true);
        expect(closer.rounds).toBeLessThan(opening.rounds);
        expect(closer.on).toContain('3');

        await pinch(x, y, 240, 60, async () => {});
        const further = await whole(page);
        expect(further.rounds).toBeGreaterThan(closer.rounds);
        expect(further.on).toContain('3');
        expect(await page.evaluate(() => visualViewport?.scale)).toBe(1);
    });
});

test.describe('B15: corrections of the review', () => {
    test.use({ viewport: { width: 500, height: 700 } });

    test('B15: one match on screen: third place one step below the final, a long name in full', async ({ page }) => {
        const name = 'Harry Potter and the Order of the Phoenix Two';
        const data = rounds(8, { third: true });
        Object.assign(data[0]?.matches[0]?.sides[0] as object, { name });
        await open(page, write(data));
        const overflows = (): Promise<boolean> =>
            page
                .locator('[data-match="1"] p')
                .first()
                .evaluate((side) => {
                    const box = side.getBoundingClientRect();
                    const range = document.createRange();
                    range.selectNodeContents(side);
                    // The middle of each line: at three times its size, the glyphs reach a pixel or two past their line.
                    return [...range.getClientRects()].some(
                        ({ left, right, top, bottom }) => left < box.left - 1 || right > box.right + 1 || (top + bottom) / 2 < box.top || (top + bottom) / 2 > box.bottom,
                    );
                });
        expect((await whole(page)).rounds).toBe(2);
        expect(await overflows(), 'cut with two rounds on screen').toBe(true);

        await move(page, 'go', 'in');
        expect((await whole(page)).rounds).toBe(1);
        expect(await overflows(), 'in full with one').toBe(false);

        await move(page, 'go', 'right');
        await move(page, 'go', 'right');
        expect((await whole(page)).on).toEqual(['7']);
        await move(page, 'go', 'down');
        expect((await whole(page)).on).toEqual(['8']);
    });

    for (const aims of [true, false]) {
        test(`B15: in the furthest view, a click on a link ${aims ? 'zooms back in on it' : 'follows it, when the theme asks for nothing else'}`, async ({ page }) => {
            await serve(page, write(rounds(32)));
            await page.locator('[data-match="12"]').evaluate((match) => {
                const link = document.createElement('a');
                link.dataset.match = '12';
                link.href = '#twelfth';
                link.append(...match.childNodes);
                match.removeAttribute('data-match');
                match.append(link);
            });
            if (!aims) {
                await page.evaluate(async (url) => {
                    const { KladosSingleBracket } = await import(url);
                    delete new KladosSingleBracket().theme.farPress; // one object, shared by every drawing of the page
                }, MODULE);
            }
            await draw(page);
            const click = async (): Promise<void> => {
                const box = await page.locator('[data-match="12"]').boundingBox();
                await page.mouse.click((box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2);
                await rest(page);
            };
            const opening = await whole(page);
            expect(opening.on).not.toContain('12');
            await through(page, 'out', () => Promise.resolve());
            const far = await whole(page);
            expect(far.width).toBeLessThan(opening.width / 2);

            await click();
            expect(new URL(page.url()).hash).toBe(aims ? '' : '#twelfth');
            const { on, width } = await whole(page);
            expect(width).toBeCloseTo(aims ? opening.width : far.width, 0);
            expect(on).toContain('12');
            if (!aims) return;

            await click();
            expect(new URL(page.url()).hash).toBe('#twelfth');
        });
    }

    test('B15: moves in a row, before the first one is over', async ({ page }) => {
        await open(page, write(rounds(64)));
        const opening = await whole(page);
        const both = (one: string, other: string): Promise<void> =>
            page.locator(TAG).evaluate(
                (host, ways) => {
                    for (const way of ways) (host as unknown as { go(way: string): void }).go(way);
                },
                [one, other],
            );

        await both('right', 'left');
        await rest(page);
        expect((await whole(page)).on).toEqual(opening.on);
        await both('down', 'up');
        await rest(page);
        expect(await groupsDown(page)).toBeCloseTo(0, 1);

        await call(page, 'go', 'right');
        await page.waitForTimeout(60);
        await move(page, 'go', 'out');
        const after = await whole(page);
        expect(after.lowest).toBe(2);
        expect(after.rounds).toBe(opening.rounds + 1);
    });

    test('B15: the keyboard stays in the drawing down to the last group', async ({ page }) => {
        await open(page, write(rounds(32)));
        await page.locator(`${TAG} [data-go="down"]`).focus();

        for (let times = 0; !(await off(page, 'down')); times++) {
            expect(times, 'comes to an end').toBeLessThan(20);
            await page.keyboard.press('Enter');
            await rest(page);
        }

        expect(await page.locator(TAG).evaluate((host) => document.activeElement === host && host.shadowRoot?.activeElement?.checkVisibility({ visibilityProperty: true }))).toBe(
            true,
        );
    });
});
