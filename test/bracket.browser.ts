import { expect, type Page, test } from '@playwright/test';
import { double, list, play, rounds, write } from './brackets.js';
import {
    arrow,
    ask,
    type Box,
    control,
    cut,
    DOUBLE,
    type Drawn,
    dist,
    draw,
    inside,
    joins,
    kind,
    type Level,
    listen,
    look,
    measure,
    middle,
    off,
    open,
    overlaps,
    press,
    rest,
    SINGLE,
    seat,
    serve,
} from './page.ts';

const TAG = SINGLE;
const MODULE = dist(TAG, 'js');

// One strong turn of the wheel: it must still move by one round only.
async function further(page: Page): Promise<void> {
    await page.locator(`${TAG} .across`).hover();
    await page.mouse.wheel(2000, 0);
    await rest(page);
}

test.describe('B2: the boxes really drawn', () => {
    test.use({ viewport: { width: 500, height: 700 } });

    for (const players of [5, 128]) {
        test(`B2: ${players} players, round by round`, async ({ page }) => {
            const columns = Math.ceil(Math.log2(players));
            const seen = new Set<string>();
            const seenRounds = new Set<number>();
            const links = new Set<string>();
            await open(page, write(rounds(players, { third: true })));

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
            expect(seen.size).toBe(players);
            expect(seenRounds.size).toBe(columns);
            expect(links.size).toBe(players - 2);
        });
    }
});

test.describe('B2: the arithmetic of the contract', () => {
    test.use({ viewport: { width: 1800, height: 8000 } });

    test('B2: every size from 128 down to 2 players', async ({ page }) => {
        test.slow(); // 127 views on a very tall screen
        await open(page, write(rounds(128))); // the first view decides how many rounds are on screen: the widest goes first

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
    test('B2: a top 8 whose players come from matches the page does not hold', async ({ page }) => {
        const heard = listen(page);
        await open(page, write(rounds(32).slice(2)));
        await further(page);
        const scene = await measure(page);

        expect(scene.matches.filter((match) => !match.hidden && inside(match, scene.sight))).toHaveLength(7);
        expect(scene.lines).toHaveLength(6);
        expect(heard).toEqual({ warnings: [], errors: [] });
    });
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
                    Object.assign(first, { left: 'JP', above: 'Kame House', score: '2', winner: true });
                    Object.assign(second, { left: 'US', above: 'Gotham', score: '1' });
                }
            }
        }

        await open(page, write(bracket));

        await expect(page.locator(TAG)).toHaveScreenshot('single-classic.png');
    });
});

test.describe('B2: a scroll ends on a whole group', () => {
    test.use({ viewport: { width: 1000, height: 700 } });

    const group = (page: Page): Promise<number> =>
        page.locator(`${TAG} .down`).evaluate((down) => down.scrollTop / (down.querySelector('.group') as Element).getBoundingClientRect().height);

    test.beforeEach(async ({ page }) => {
        await open(page, write(rounds(64)));
    });

    test('B2: a name that changes during a scroll', async ({ page }) => {
        const change = (): Promise<void> =>
            page
                .locator('[data-match="1"] li')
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

    test('B2: a turn sideways that ends a little askew', async ({ page, browserName }) => {
        test.skip(browserName === 'webkit', 'now and then Safari goes down a group: a known limit, written in AGENTS.md');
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
        ] as const) {
            await page.keyboard.press(`Arrow${key}`);
            await rest(page);
            expect(await first(page)).toBe(round);
        }
    });

    test('B2: past the first group, an arrow key scrolls the page', async ({ page }) => {
        const room = '<div style="height: 1500px"></div>';
        await open(page, `${room}${write(rounds(32))}${room}`);
        await page.evaluate(() => scrollTo(0, 1450));
        await page.locator(`${TAG} .down`).evaluate((down) => (down as HTMLElement).focus({ preventScroll: true }));

        await page.keyboard.press('ArrowUp');

        await expect.poll(() => page.evaluate(() => scrollY)).toBe(1410);
    });

    test.describe('on a phone', () => {
        test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium lets a test move a finger');
        test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true });

        /** A finger that slides from one point to another, in even steps. `held`: before it leaves. */
        const slide = async (page: Page, [x, y]: readonly [number, number], [toX, toY]: readonly [number, number], steps: number, held?: () => Promise<void>): Promise<void> => {
            const session = await page.context().newCDPSession(page);
            const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number }[]) =>
                session.send('Input.dispatchTouchEvent', { type, touchPoints });
            await send('touchStart', [{ x, y }]);
            for (let step = 1; step <= steps; step++) {
                await page.waitForTimeout(16);
                await send('touchMove', [{ x: x + ((toX - x) * step) / steps, y: y + ((toY - y) * step) / steps }]);
            }
            await held?.();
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
                [-1, ['2', '3']],
                [1, ['2', '1']],
            ] as const)
                for (const round of expected) {
                    await slide(page, [200 - 75 * way, 150], [200 + 75 * way, 150], 10);
                    await rest(page);
                    expect(await first(page)).toBe(round);
                }
        });

        test('B2: the red edge comes and leaves with the finger', async ({ page }) => {
            await open(page, write(rounds(16)));
            const frame = page.locator(`${TAG} .frame`);

            await slide(page, [100, 150], [300, 150], 10, () => expect(frame).toHaveClass(/lit/));

            await expect(frame).not.toHaveClass(/lit/, { timeout: 100 });
        });
    });

    test('B2: a round that the scroll brings never steps back on its way', async ({ page }) => {
        await open(page, write(rounds(64)));
        await ask(page, 'right');
        await ask(page, 'right'); // from the third round on, the scroll no longer begins with the board
        await page.locator(`${TAG} .down`).focus();
        const path = page
            .locator('[data-round="4"] [data-match]')
            .first()
            .evaluate(
                (match: HTMLElement) =>
                    new Promise<number[]>((done) => {
                        const lefts: number[] = [];
                        const since = performance.now();
                        const tick = (): void => {
                            if (!match.hidden) lefts.push(match.getBoundingClientRect().left);
                            if (performance.now() - since < 1200) requestAnimationFrame(tick);
                            else done(lefts);
                        };
                        tick();
                    }),
            );
        await page.keyboard.press('ArrowRight');

        const lefts = await path;
        expect(await first(page)).toBe('4');
        expect(lefts.filter((left, step) => left > (lefts[step - 1] ?? left) + 1)).toEqual([]);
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
            await page.locator(TAG).evaluate((host, font) => host.style.setProperty('--single-classic-font-family', font), font);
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
                for (const title of copy.content.querySelectorAll('legend, h1, h2, h3, h4, h5, h6')) title.removeAttribute('style');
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
        body: bracket(semis(semi1, semi2), finals(final)).replace(
            `</${TAG}>`,
            `<div data-match="9"><ul><li data-player="Zelda">Zelda</li><li data-player="Ripley">Ripley</li></ul></div></${TAG}>`,
        ),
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

async function expectAllShown(page: Page, lines: [string, string][], below: string[] = []): Promise<void> {
    const scene = await measure(page);
    const first = (id: string): Drawn => scene.matches.find((match) => match.id === id) as Drawn;
    const placed = scene.matches.filter((match) => !below.includes(match.id));
    await expect(page.locator('[data-match]:visible')).toHaveCount(scene.matches.length);
    expect(scene.matches.filter((match) => match.hidden || !inside(match, scene.frame)).map((match) => match.id)).toEqual([]);
    expect(overlaps(scene.matches)).toEqual([]);
    for (const id of below) expect(first(id).top).toBeGreaterThanOrEqual(Math.max(...placed.map((match) => match.bottom)) - 1);
    expect(scene.lines).toHaveLength(lines.length);
    for (const [from, to] of lines)
        expect(
            scene.lines.filter((line) => joins(scene.lines, line, first(from), first(to))),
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
            expect(heard.errors).toEqual([]);
        });
    }

    test('B4: a fault is told once, not at each redraw', async ({ page }) => {
        const heard = listen(page);
        await open(page, (wrong.find(({ warnings }) => warnings === 1) as (typeof wrong)[number]).body);

        await page
            .locator('[data-match] li')
            .first()
            .evaluate((name) => name.append('!'));
        await rest(page);

        expect(heard.warnings).toHaveLength(1);
    });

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

    test('B4: open-at opens on the round of that match, in sight, then the visitor stays there', async ({ page }) => {
        await page.setViewportSize({ width: 500, height: 700 });
        await open(page, write(rounds(64), 'open-at="48"'));
        const opening = await look(page);
        expect(opening.lowest).toBe(2);
        expect(opening.on).toContain('48'); // the last match of its round, below the frame;

        await page.locator(TAG).evaluate((host) => {
            host.setAttribute('open-at', '1');
            host.querySelector('[data-match="48"] li')?.append('!');
        });
        await rest(page);

        expect((await look(page)).on).toEqual(opening.on);
    });

    test('B4: a link brings a match of a round already on screen in sight', async ({ page }) => {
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
    });

    test('B4: the Back button puts the page back where it was', async ({ page, browserName }) => {
        test.skip(browserName === 'chromium', 'goes back to the match, with or without a view');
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
        await expect(page.locator('legend')).not.toHaveAttribute('style');
        expect((await measure(page)).lines).toEqual([]);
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
                for (const [index, side] of [...match.querySelectorAll('li')].entries()) {
                    const score = document.createElement('span');
                    score.dataset.score = '';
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
});

test.describe('B7: the page around the view', () => {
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

    test('B7: a closed panel, opened later, and a tag whose size the site fixed', async ({ page }) => {
        await open(page, `<div id="panel" hidden>${write(rounds(4), 'style="width: 400px; height: 500px"')}</div>`);

        await page.locator('#panel').evaluate((panel: HTMLElement) => {
            panel.hidden = false;
        });
        await rest(page);

        const { lines } = await measure(page);
        expect(lines).toHaveLength(2);
    });

    for (const start of ['scale(0)', 'scaleY(0.8)'])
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
            await page.locator(TAG).evaluate((host, gap) => (host as HTMLElement).style.setProperty('--single-classic-match-gap', gap), gap);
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

    test('B7: the titles hide the matches that scroll behind them', async ({ page }) => {
        await open(page, write(rounds(16)));

        const background = await page.locator(TAG).evaluate((tag: HTMLElement) => {
            tag.style.background = 'rgb(1, 2, 3)';
            return getComputedStyle(tag.shadowRoot?.querySelector('.head') as Element).backgroundColor;
        });

        expect(background).toBe('rgb(1, 2, 3)');
    });

    test('B7: what is left below the view stays readable on every round', async ({ page }) => {
        const extra = '<p id="note">A note about this bracket, long enough to need several lines on a screen as narrow as a phone.</p>';
        await open(
            page,
            write(rounds(16)).replace(`</${TAG}>`, `${extra}<div data-match="out"><ul><li data-player="Kiki">Kiki</li><li data-player="Link">Link</li></ul></div></${TAG}>`),
        );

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
        expect(await page.locator('legend').evaluateAll((titles) => titles.map((title) => title.getAttribute('style') ?? '').join(''))).toBe('');
    });

    test('B7: hidden on the tag hides the view', async ({ page }) => {
        await open(page, write(rounds(8)));

        await page.locator(TAG).evaluate((host: HTMLElement) => {
            host.hidden = true;
        });

        await expect(page.locator(TAG)).toBeHidden();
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
        await open(page, write(rounds(8)).replace('>Goku<', '>Goku<i id="bar"></i><'));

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

    test('B7: a refresh under a finger held still does not lose the round being reached', async ({ page, browserName }) => {
        test.skip(browserName !== 'chromium', 'only Chromium lets a test move a finger');
        await open(page, write(rounds(32)));
        const session = await page.context().newCDPSession(page);
        const finger = (type: 'touchStart' | 'touchMove', x: number) => session.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x, y: 100 }] });
        const sideways = (): Promise<number> => page.locator(`${TAG} .across`).evaluate((across) => across.scrollLeft);

        await finger('touchStart', 400);
        for (let x = 380; x >= 240; x -= 20) await finger('touchMove', x);
        await page.waitForTimeout(300); // longer than a scroll takes to count as over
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

test.describe('B7: the sizes a site sets', () => {
    test.use({ viewport: { width: 1600, height: 900 } });

    const set = async (page: Page, property: string, value: string): Promise<void> => {
        await page.locator(TAG).evaluate((host: HTMLElement, [property, value]) => host.style.setProperty(property, value), [property, value] as const);
        await rest(page);
    };

    test('B7: the space between two rounds is the one the site sets', async ({ page }) => {
        const space = async (): Promise<number> => {
            const { matches } = await measure(page);
            const [first, final] = ['1', '3'].map((name) => matches.find(({ id }) => id === name) as Box) as [Box, Box];
            return final.left - first.right;
        };
        await open(page, write(rounds(4)));
        expect(await space()).toBeGreaterThan(24);

        await set(page, '--single-classic-round-gap', '2rem');

        expect(await space()).toBeCloseTo(32, 0);
    });

    test('B7: each side has the height the site sets, with or without a line above', async ({ page }) => {
        const sides = (): Promise<number[]> => page.locator('[data-match] li').evaluateAll((all) => [...new Set(all.map((side) => side.getBoundingClientRect().height))]);
        await open(page, write(rounds(4)));

        await set(page, '--single-classic-match-player-height', '3.5rem');

        expect(await sides()).toEqual([56]);

        await page.locator('[data-match="1"] li:first-child').evaluate((side) => side.insertAdjacentHTML('afterbegin', '<span data-place="above">Kame House</span>'));
        await rest(page);

        expect(await sides()).toEqual([56]);
    });
});

/** Whole groups on screen, nothing cut, nothing on top of anything. */
async function whole(page: Page, tag = TAG): Promise<Level> {
    const level = await look(page, tag);
    expect({ cut: level.cut, over: level.over, orphans: level.orphans }).toEqual({ cut: [], over: [], orphans: [] });
    expect(level.on).not.toEqual([]);
    return level;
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

const call = (page: Page, method: 'zoom' | 'move' | 'back' | 'forward', ...args: (string | number)[]): Promise<void> =>
    page.locator(TAG).evaluate((host, [method, args]) => (host as unknown as Record<string, (...all: (string | number)[]) => void>)[method]?.(...args), [method, args] as const);

async function move(page: Page, method: 'zoom' | 'move' | 'back' | 'forward', ...args: (string | number)[]): Promise<void> {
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

test.describe('B8: the steps of the zoom', () => {
    test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

    const SHARES = [1, 2, 4, 10, 20, 40];
    const isOn = (scale: number, share: number): boolean => Math.abs(scale * share - Math.round(scale * share)) < 0.02;

    for (const [players, width, height] of [
        [64, 1000, 800],
        [8, 390, 844],
    ] as const) {
        test(`B8: ${players} players at ${width} x ${height}, every step is a round size that costs a tenth at most`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page, write(rounds(players), 'style="--single-classic-match-width: 200px"'));
            const see = async () => {
                const { on, rounds: count, width: shown } = await whole(page);
                const scale = shown / 200;
                const sizes = await page.locator(TAG).evaluate((host, id) => {
                    const frame = ((host.shadowRoot as ShadowRoot).querySelector('.frame') as Element).getBoundingClientRect();
                    const tall = (selector: string): number => (host.querySelector(selector) as Element).getBoundingClientRect().height;
                    return { wide: frame.width, high: frame.height, match: tall(`[data-match="${id}"]`), title: tall('h3:not([hidden])') };
                }, on[0] as string);
                // What a complete bracket needs at full size: its rounds side by side, and the matches that feed one match of the last one.
                const across = count * 224 - 24 + 2 * 24; // a column and its gap each, and the 24 pixels left at both ends
                const down = sizes.title / scale + 2 + 2 ** (count - 1) * (sizes.match / scale + 12);
                return { scale, allowed: Math.min(sizes.wide / across, sizes.high / down) };
            };
            const opening = await see();
            await through(page, 'in', () => Promise.resolve());
            const steps = [await see(), ...(await through(page, 'out', see))];

            const faults = steps.flatMap(({ scale, allowed }) => {
                const most = Math.min(scale > opening.scale + 0.001 ? 3 : 1, allowed);
                const family = SHARES.findIndex((share) => isOn(scale, share));
                const rounder = SHARES.slice(0, family < 0 ? SHARES.length : family)
                    .map((share) => Math.floor(most * 0.98 * share) / share)
                    .filter((other) => other >= most * 0.91 && Math.abs(other - scale) > 0.001);
                const sound = (family >= 0 || scale < 0.25) && scale >= most * 0.88 && scale <= most * 1.01 && !rounder.length;
                return sound ? [] : [`${scale} where the frame allows ${most}, rounder: ${rounder}`];
            });
            expect(faults).toEqual([]);
        });
    }

    test('B8: a phone turned keeps the number of matches, then gives the step back', async ({ page }) => {
        const upright = { width: 390, height: 844 };
        const turned = { width: 844, height: 390 };
        const count = async (): Promise<number> => (await whole(page)).on.length;
        const every = async (): Promise<number[]> => {
            await through(page, 'in', () => Promise.resolve());
            return [await count(), ...(await through(page, 'out', count))];
        };
        await page.setViewportSize(turned);
        await open(page, write(rounds(32)));
        const offered = await every();
        await page.setViewportSize(upright);
        await open(page, write(rounds(32)));
        await press(page, 'out');
        const chosen = await whole(page);

        await page.setViewportSize(turned);
        await rest(page);
        const after = await count();
        await page.setViewportSize(upright);
        await rest(page);

        const off = (matches: number): number => Math.abs(matches - chosen.on.length);
        expect(off(after), `${after} of ${offered}, after ${chosen.on.length}`).toBe(Math.min(...offered.map(off)));
        expect((await whole(page)).on).toEqual(chosen.on);
    });

    test('B8: a result on 16 players keeps the rounds of the opening, and gives the level back', async ({ page }) => {
        await page.setViewportSize({ width: 800, height: 800 });
        await open(page, write(rounds(16)));
        const before = await whole(page);
        const side = page.locator('[data-match="1"] li:first-child');

        await side.evaluate((element) => element.insertAdjacentHTML('beforeend', '<span data-place="above">Tatooine</span>'));
        await rest(page);
        const taller = await whole(page);
        await side.locator('[data-place]').evaluate((element) => element.remove());
        await rest(page);
        const after = await whole(page);

        expect(taller.rounds).toBe(before.rounds);
        expect({ on: after.on, width: after.width }).toEqual({ on: before.on, width: before.width });
    });

    test('B8: one round of several matches, in brings a single one closer', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await open(page, write(rounds(8).slice(0, 1)));
        const before = await whole(page);
        expect(before.on).toHaveLength(4);

        await through(page, 'in', () => Promise.resolve());
        const after = await whole(page);

        expect(after.on).toHaveLength(1);
        expect(after.width).toBeGreaterThan(before.width);
    });

    test('B8: a step chosen, the phone turned, then a result: the view stays within a round of it', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await open(page, write(rounds(64)));
        await press(page, 'out');
        await page.setViewportSize({ width: 844, height: 390 });
        await rest(page);
        const before = (await look(page)).rounds;

        await page.locator('[data-match="1"] li:first-child').evaluate((side) => side.insertAdjacentHTML('beforeend', '<span data-place="above">Tatooine</span>'));
        await rest(page);

        expect(Math.abs((await look(page)).rounds - before)).toBeLessThanOrEqual(1);
    });

    test('B8: on the last rounds, a wider window keeps the final', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await open(page, write(rounds(16)));
        while (!(await look(page)).on.includes('15')) await move(page, 'move', 'right');

        for (const width of [500, 844]) {
            await page.setViewportSize({ width, height: 844 });
            await rest(page);
            expect((await look(page)).on, `${width} wide`).toContain('15');
        }
    });

    test('B8: 8 players replaced by 2, the frame of a new view of 2', async ({ page }) => {
        const height = (): Promise<number> =>
            page.locator(TAG).evaluate((host) => ((host.shadowRoot as ShadowRoot).querySelector('.frame') as Element).getBoundingClientRect().height);
        await page.setViewportSize({ width: 1000, height: 800 });
        await open(page, write(rounds(2)));
        const fresh = await height();
        await open(page, write(rounds(8)));
        expect(await height()).toBeGreaterThan(fresh);

        await page.locator(TAG).evaluate(
            (host, html) => {
                host.innerHTML = html;
            },
            list(rounds(2)),
        );
        await rest(page);

        expect(await height()).toBeCloseTo(fresh, 0);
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
            await ask(page, 'right', tag);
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
            await call(page, kind(way), way);
            await move(page, kind(way), way);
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
        await move(page, 'move', 'right');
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
            ['move', 'left'],
            ['move', 'up'],
            ['move', 'side'],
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
            await move(page, kind(way), way);
            expect(await state(), `${kind(way)}('${way}') at the end`).toEqual(furthest);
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
            shadow: [...root.querySelectorAll('.frame, .across, .down, .group, .board > svg > path, [data-zoom], [data-move], .back, .forward')].map((element) => [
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
                await call(page, kind(way), way);
                await pause();
            }
        },
    },
    {
        name: 'rounds, a group and a zoom that follow each other',
        moves: async (page, pause) => {
            for (const way of ['right', 'right', 'left', 'down', 'out']) {
                await call(page, kind(way), way);
                await pause();
            }
        },
    },
];

test.describe('B11: the movements', () => {
    test.use({ viewport: { width: 500, height: 700 } });

    for (const { name, moves } of interrupted) {
        test(`B11: ${name}, end where a view made at once stands`, async ({ page }) => {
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
                (host, [method, way]) =>
                    new Promise<string[]>((done) => {
                        (host as unknown as Record<string, (way: string) => void>)[method as string]?.(way as string);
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
                [kind(way), way] as const,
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
        /** The furthest the view goes while it moves, in groups. */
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

        test('B12c: the stylesheet of the view arrives after the script', async ({ page }) => {
            const link = '<link rel="stylesheet" href="/dist/single/classic.css">';
            await page.route('**/bare.html*', (route) =>
                route.fulfill({
                    contentType: 'text/html',
                    body: `<!DOCTYPE html><html lang="en"><meta charset="utf-8">${route.request().url().endsWith('?css') ? link : ''}${write(rounds(32), 'open-at="30"')}`,
                }),
            );
            await page.goto('/bare.html?css');
            await draw(page);
            const expected = await drawn(page);
            await page.goto('/bare.html');
            await draw(page);

            await page.addStyleTag({ url: '/dist/single/classic.css' });
            await rest(page);

            expect(await drawn(page)).toEqual(expected);
        });

        test('B12c: a rule of the site arrives after the script', async ({ page }) => {
            const rule = `${TAG} { --single-classic-match-gap: 4rem }`;
            await open(page, `<style>${rule}</style>${write(rounds(32))}`);
            const expected = await drawn(page);
            await open(page, write(rounds(32)));

            await page.addStyleTag({ content: rule });
            await rest(page);

            expect(await drawn(page)).toEqual(expected);
        });

        test('B12c: a font of the site arrives after the script', async ({ page }) => {
            const font = Promise.withResolvers<void>();
            const style = '@font-face { font-family: Late; src: url(/late.ttf); size-adjust: 10% } legend { font: 100px Late }';
            await page.route('**/late.ttf', async (route) => {
                await font.promise;
                await route.fulfill({ path: '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf' });
            });
            await serve(page, write(rounds(16)));
            await page.addStyleTag({ content: style });
            await draw(page);
            const before = await drawn(page);

            font.resolve();
            await page.evaluate(() => document.fonts.ready);
            await rest(page);
            const after = await drawn(page);

            await serve(page, write(rounds(16)));
            await page.addStyleTag({ content: style });
            await page.evaluate(() => document.fonts.load('100px Late'));
            await draw(page);
            expect(after).toEqual(await drawn(page));
            expect(after).not.toEqual(before);
        });
    });

    test("B12d: a site's text-wrap neither wraps nor cuts a name", async ({ page }) => {
        await page.setViewportSize({ width: 500, height: 700 });
        await open(page, longName());
        const names = (): Promise<string[]> =>
            page.locator('[data-match="1"] li').evaluateAll((all) =>
                all.map((side) => {
                    const range = document.createRange();
                    range.selectNodeContents(side);
                    const lines = [...range.getClientRects()].map((line) => Math.round(line.top - side.getBoundingClientRect().top));
                    return `${side.getBoundingClientRect().height} high, lines at ${[...new Set(lines)].join(' and ')}`;
                }),
            );
        const expected = await names();

        await page.addStyleTag({ content: 'li { text-wrap: balance }' });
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

        test('B12e: the wheel turned down the view leaves the page still until its end', async ({ page }) => {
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
            expect(await scrolled(page), 'beside the view, the page moves').toBe(1450);
            expect(await end(page), 'and the view does not').toBeLessThanOrEqual(1);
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
            await open(page, write(rounds(1024), `style="--single-classic-match-gap: ${gap}"`));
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
        await move(page, 'move', 'right');
        const named = async (turn: string): Promise<void> => {
            for (const way of ['in', 'out', 'up', 'down']) await expect(page.locator(`${TAG} ${control(way)}`)).toHaveAttribute('aria-label', label(way, turn));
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

    test('B14: the match under them stays there, and the view settles on whole groups', async ({ page }) => {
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
                .locator('[data-match="1"] li')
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

        await move(page, 'zoom', 'in');
        expect((await whole(page)).rounds).toBe(1);
        expect(await overflows(), 'in full with one').toBe(false);

        await move(page, 'move', 'right');
        await move(page, 'move', 'right');
        expect((await whole(page)).on).toEqual(['7']);
        await move(page, 'move', 'down');
        expect((await whole(page)).on).toEqual(['8']);
    });

    for (const aims of [true, false]) {
        test(`B15: in the furthest level, a click on a link ${aims ? 'zooms back in on it' : 'follows it, when the look asks for nothing else'}`, async ({ page }) => {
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
                    const { KladosSingleClassic } = await import(url);
                    delete new KladosSingleClassic().look.farPress; // one object, shared by every view of the page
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
                    for (const way of ways) (host as unknown as { move(way: string): void }).move(way);
                },
                [one, other],
            );

        await both('right', 'left');
        await rest(page);
        expect((await whole(page)).on).toEqual(opening.on);
        await both('down', 'up');
        await rest(page);
        expect(await groupsDown(page)).toBeCloseTo(0, 1);

        await call(page, 'move', 'right');
        await page.waitForTimeout(60);
        await move(page, 'zoom', 'out');
        const after = await whole(page);
        expect(after.lowest).toBe(2);
        expect(after.rounds).toBe(opening.rounds + 1);
    });

    test('B15: the keyboard stays in the view down to the last group', async ({ page }) => {
        await open(page, write(rounds(32)));
        await page.locator(`${TAG} [data-move="down"]`).focus();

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

test.describe('#32: what a site chooses', () => {
    test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

    test("B1: zoom('min') and zoom('max') end where repeated presses on « − » and « + » end, on each side", async ({ page }) => {
        test.slow();
        const cases = [
            { name: '4 players', tag: SINGLE, data: rounds(4) },
            { name: '16 players', tag: SINGLE, data: rounds(16) },
            { name: '128 players', tag: SINGLE, data: rounds(128) },
            { name: "16 players, winners' side", tag: DOUBLE, data: double(16) },
            { name: "16 players, losers' side", tag: DOUBLE, data: double(16), side: true },
        ];
        for (const { name, tag, data, side } of cases) {
            for (const [way, word] of [
                ['out', 'min'],
                ['in', 'max'],
            ] as const) {
                const start = async (): Promise<void> => {
                    await open(page, write(data, '', tag), tag);
                    if (side) await press(page, 'side', tag);
                };
                const state = async (): Promise<object> => {
                    const { on, width } = await look(page, tag);
                    return { on: on.sort(), width: Math.round(width), furthest: await off(page, way, tag) };
                };

                await start();
                await through(page, way, () => Promise.resolve(), tag);
                const pressed = await state();
                await start();
                await ask(page, word, tag);

                expect(await state(), `zoom('${word}'), ${name}`).toEqual(pressed);
            }
        }
    });

    test('B2: max-zoom caps the size of a match at every level, and the closest level may then hold several', async ({ page }) => {
        const GIVEN = 160;
        for (const max of [undefined, 1, 1.5]) {
            const attribute = max === undefined ? '' : `max-zoom="${max}"`;
            await open(page, `${write(rounds(16), attribute)}<style>${TAG} { --single-classic-match-width: ${GIVEN}px }</style>`);
            const seen = async (): Promise<{ on: number; share: number }> => {
                const { on, width } = await look(page);
                return { on: on.length, share: width / GIVEN };
            };

            const all = [await seen(), ...(await through(page, 'out', seen)), ...(await through(page, 'in', seen))];
            const closest = all.at(-1) as { on: number; share: number };

            if (max === undefined) {
                expect(closest.on, 'without it, one match').toBe(1);
                expect(closest.share).toBeGreaterThan(1.5);
            } else {
                for (const { share } of all) expect(share, `max-zoom="${max}"`).toBeLessThanOrEqual(max + 0.01);
                if (max === 1) expect(closest.on, 'at 1, several matches stay').toBeGreaterThan(1);
                else expect(closest.share, 'matches still grow up to it').toBeGreaterThan(1.01);
            }
        }
    });

    test("B3: a block that is off stays hidden whatever the page's ::part() rules say", async ({ page }) => {
        const rules = `<style>${TAG}::part(button), ${TAG}::part(arrow), ${TAG}::part(zoom) { display: flex }</style>`;
        await open(page, `${write(rounds(16), 'hide-controls')}${rules}`);
        await ask(page, 'right');
        const shown = (selector: string): Promise<number> => page.locator(selector).filter({ visible: true }).count();
        const buttons = `${TAG} [data-zoom], ${TAG} [data-move]`;
        const arrows = `${TAG} .back, ${TAG} .forward`;

        expect([await shown(buttons), await shown(arrows)]).toEqual([0, 0]);

        await page.locator(TAG).evaluate((host) => host.removeAttribute('hide-controls'));
        await rest(page);
        expect(await shown(buttons), 'they were there to hide').toBeGreaterThan(0);
        expect(await shown(arrows), 'and so were arrows').toBeGreaterThan(0);
    });

    test('B4: in a tag of fixed height, buttons made taller by a late stylesheet resize the frame, once', async ({ page }) => {
        await open(page, `${write(rounds(16))}<style>${TAG} { height: 600px }</style>`);
        await through(page, 'out', () => Promise.resolve());
        const frame = (): Promise<number> => page.locator(`${TAG} .frame`).evaluate((frame) => frame.getBoundingClientRect().height);
        const before = await frame();
        expect((await whole(page)).on).toHaveLength(15);
        // A redraw replaces the marks where the groups stand.
        await page.locator(TAG).evaluate((host) => {
            const counted = window as unknown as { redraws: number };
            counted.redraws = 0;
            new MutationObserver(() => counted.redraws++).observe(host.shadowRoot as ShadowRoot, { subtree: true, childList: true });
        });
        const redraws = (): Promise<number> => page.evaluate(() => (window as unknown as { redraws: number }).redraws);

        await page.addStyleTag({ content: `${TAG}::part(button) { padding-block: 25px }` });
        await rest(page);

        expect(await frame()).toBeLessThan(before - 50);
        await whole(page);
        const drawn = await redraws();
        expect(drawn, 'the view drew again').toBeGreaterThan(0);
        await page.waitForTimeout(600);
        expect(await redraws(), 'and then left itself alone').toBe(drawn);
    });
});

/** Draws a bracket where both players of each of these matches have a link that way. */
async function openLinked(page: Page, body: string, places: readonly (readonly ['previous' | 'next', string, string])[], tag = TAG): Promise<void> {
    await serve(page, body, tag);
    for (const [way, match, name] of places)
        await page.locator(`[data-match="${match}"] li`).evaluateAll(
            (sides, [way, name]) => {
                for (const side of sides) side.insertAdjacentHTML('beforeend', `<a data-place="${way}" href="/${name}">${name} <b>&amp;</b></a>`);
            },
            [way, name],
        );
    await draw(page, tag);
}

test.describe('#57: links to another phase', () => {
    test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

    /** Each link as it shows: its name when the pointer finds both ends of it, and whether it stands beside its player, over no match nor link. */
    const seen = (page: Page, tag = TAG): Promise<string[]> =>
        page.locator(tag).evaluate((host) => {
            const root = host.shadowRoot as ShadowRoot;
            const boxes = [...host.querySelectorAll('[data-match]:not([hidden])')].map((match) => match.getBoundingClientRect());
            const others = [...root.querySelectorAll<HTMLAnchorElement>('.previous, .next')];
            return others.map((link) => {
                const beside = link.ariaLabelledByElements?.[1]?.getBoundingClientRect() as DOMRect;
                const { left, right, top, bottom } = link.getBoundingClientRect();
                const label = link.querySelector('[part=label]')?.getBoundingClientRect() as DOMRect;
                const ends = [label.left + 1, label.right - 1].filter((x) => root.elementFromPoint(x, (label.top + label.bottom) / 2)?.closest('a') === link);
                const name = ['alone', 'cut', link.textContent][ends.length];
                const apart = link.matches('.previous') ? beside.left - right : left - beside.right;
                const isLevel = Math.abs(top + bottom - beside.top - beside.bottom) < 4 && Math.abs(apart) < 4;
                const isOver = [...boxes, ...others.filter((other) => other !== link).map((other) => other.getBoundingClientRect())].some(
                    (box) => left < box.right - 2 && right > box.left + 2 && top < box.bottom - 2 && bottom > box.top + 2,
                );
                return [link.getAttribute('href'), name, ...(isLevel ? [] : ['not level']), ...(isOver ? ['over another'] : [])].join(' ');
            });
        });
    const four = (): ReturnType<typeof rounds> => {
        const data = rounds(4);
        for (const id of ['1', '2', '3']) play(data, id);
        return data;
    };

    test('#57: each one stands beside its player, its name only where nothing else may stand', async ({ page }) => {
        const previous = [1, 2].map((match) => ['previous', `${match}`, 'Pool'] as const);
        const twice = <T>(...all: T[]): T[] => all.flatMap((one) => [one, one]);
        await page.setViewportSize({ width: 900, height: 700 });
        await openLinked(page, write(four()), [...previous, ['next', '3', 'Main stage, top 8 of Europe']]);
        expect(await seen(page)).toEqual(twice('/Pool Pool &', '/Pool Pool &', '/Main stage, top 8 of Europe Main stage, top 8 of Europe &'));
        expect(await page.locator('li a').filter({ visible: true }).count(), "the site's own links").toBe(0);

        await page.setViewportSize({ width: 500, height: 700 });
        await rest(page);
        expect(await seen(page), 'no room beside two rounds').toEqual(twice('/Pool alone', '/Pool alone', '/Main stage, top 8 of Europe alone'));

        await page.setViewportSize({ width: 420, height: 700 });
        await openLinked(page, write(rounds(6)), [
            ['next', '1', 'Losers'],
            ['previous', '3', 'Pool'],
        ]);
        expect(await seen(page), 'two links in a gap of 24 pixels').toEqual(twice('/Losers alone', '/Pool alone'));

        await page.setViewportSize({ width: 1400, height: 1300 });
        await openLinked(
            page,
            write(double(16), '', DOUBLE),
            [
                ['previous', '9', 'Bye'],
                ['next', '15', 'Top'],
                ['next', '30', 'Top'],
            ],
            DOUBLE,
        );
        expect(await seen(page, DOUBLE), 'a second round and a last but one have a round beside them').toEqual(twice('/Bye alone', '/Top alone', '/Top Top &'));

        await page.setViewportSize({ width: 768, height: 700 });
        await openLinked(page, write(four()), previous);
        while (!(await off(page, 'in'))) await press(page, 'in');
        await press(page, 'down');
        expect(await seen(page), 'the first match is under the titles').toEqual(twice('/Pool alone', '/Pool Pool &'));
        const stops = (): Promise<number[]> => page.locator(`${TAG} .previous`).evaluateAll((links) => (links as HTMLElement[]).map(({ tabIndex }) => tabIndex));
        await expect.poll(stops, 'and so is the keyboard kept from it').toEqual(twice(-1, 0));
    });

    test('#57: hide-arrows leaves them, a change of the page reaches them, the keyboard stays on them', async ({ page }) => {
        await page.setViewportSize({ width: 300, height: 700 });
        await openLinked(page, write(four(), 'hide-arrows'), [['next', '1', 'Losers']]);
        const arrows = (): Promise<number> => page.locator(`${TAG} .forward`).count();
        expect([await arrows(), (await seen(page)).length]).toEqual([0, 2]);

        await page.locator(`${TAG} .next`).first().focus();
        await page
            .locator('li a')
            .first()
            .evaluate((link) => link.setAttribute('href', '/elsewhere'));
        await rest(page);
        expect((await seen(page))[0]).toBe('/elsewhere alone');
        await page.keyboard.press('Enter');
        await page.waitForURL('**/elsewhere');
    });
});

/** Everything drawn, as `[left, right, top, bottom]` in the tag; from right to left, as a mirror shows it. An arrow also gives the first point of its drawing: its box does not say where it points. */
const picture = async (page: Page, tag: string): Promise<Record<string, number[]>> => {
    const { lines } = await measure(page, tag);
    return page.locator(tag).evaluate((host, lines) => {
        const tagBox = host.getBoundingClientRect();
        const rtl = host.getAttribute('direction') === 'rtl';
        const place = ({ left, right, top, bottom }: Box): number[] => [
            ...(rtl ? [tagBox.right - right, tagBox.right - left] : [left - tagBox.left, right - tagBox.left]),
            top - tagBox.top,
            bottom - tagBox.top,
        ];
        const all: Record<string, number[]> = {};
        const add = (name: string, element: Element): void => {
            if (element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) all[name] = place(element.getBoundingClientRect());
        };
        for (const [index, line] of lines.entries()) all[`line ${index}`] = place(line);
        for (const match of host.querySelectorAll<HTMLElement>('[data-match]:not([hidden])')) add(`match ${match.dataset.match}`, match);
        for (const [index, title] of host.querySelectorAll('h3').entries()) add(`title ${index}`, title);
        (host.shadowRoot as ShadowRoot).querySelectorAll('.back, .forward, .previous, .next').forEach((arrow, index) => {
            const name = `arrow ${index} ${arrow.className}`;
            add(name, arrow);
            const text = arrow.querySelector('[part=label]');
            if (text) add(`${name}, its text`, text);
            const path = arrow.querySelector('path') as SVGPathElement;
            const { x, y } = path.getPointAtLength(0).matrixTransform(path.getScreenCTM() as DOMMatrix);
            if (all[name]) all[`${name}, its first point`] = place({ left: x, right: x, top: y, bottom: y });
        });
        return all;
    }, lines);
};

const unlike = (a: Record<string, number[]>, b: Record<string, number[]>): string[] =>
    Object.keys({ ...a, ...b }).filter((name) => !a[name]?.every((edge, index) => Math.abs(edge - (b[name]?.[index] ?? Number.NaN)) <= 1.5));

test.describe('#59: from right to left', () => {
    const views = [
        {
            tag: TAG,
            data: rounds(16, { third: true }),
            links: [
                ['previous', '1', 'top'],
                ['next', '15', 'top'],
            ],
        },
        {
            tag: DOUBLE,
            data: double(16),
            links: [
                ['previous', '9', 'top'],
                ['next', '30', 'top'],
            ],
        },
    ] as const;

    test('#59: a bracket is the mirror image of the same one from left to right', async ({ page }) => {
        test.slow(); // eight views
        await page.emulateMedia({ reducedMotion: 'reduce' });
        for (const width of [390, 1280]) {
            await page.setViewportSize({ width, height: 800 });
            for (const { tag, data, links } of views) {
                const seen = async (direction: 'ltr' | 'rtl'): Promise<Record<string, number[]>[]> => {
                    await openLinked(page, write(data, `direction="${direction}"`, tag), links, tag);
                    const opening = await picture(page, tag);
                    await ask(page, direction === 'rtl' ? 'left' : 'right', tag);
                    const moved = await picture(page, tag);
                    await ask(page, 'min', tag);
                    return [opening, moved, await picture(page, tag)];
                };
                const expected = await seen('ltr');
                const mirrored = await seen('rtl');

                expected.forEach((scene, step) => {
                    expect(unlike(scene, mirrored[step] ?? {}), `${tag} at ${width} px, step ${step}`).toEqual([]);
                });
            }
        }
    });

    test('#59: halfway through a movement, matches and lines are mirrored too', async ({ page }) => {
        await page.setViewportSize({ width: 900, height: 700 });
        const halfway = async (direction: 'ltr' | 'rtl'): Promise<Record<string, number[]>> => {
            await open(page, write(rounds(16), `direction="${direction}"`));
            await page.locator(TAG).evaluate(
                (host) =>
                    new Promise<void>((done) => {
                        (host as unknown as { zoom: (way: string) => void }).zoom('out');
                        const look = (): void => {
                            const moves = document.getAnimations();
                            if (!moves.length) return void requestAnimationFrame(look);
                            for (const move of moves) {
                                move.pause();
                                move.currentTime = Number(move.effect?.getComputedTiming().endTime) / 2;
                            }
                            done();
                        };
                        look();
                    }),
            );
            await rest(page); // the scroll may still be ending
            return picture(page, TAG);
        };

        expect(unlike(await halfway('ltr'), await halfway('rtl'))).toEqual([]);
    });

    test('#59: the arrow keys reach round after round', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        const first = async (): Promise<number> => (await look(page)).lowest;
        const start = async (direction: 'ltr' | 'rtl'): Promise<void> => {
            await open(page, write(rounds(64), `direction="${direction}"`));
            await page.locator(`${TAG} .down`).focus();
        };

        await start('rtl');
        await page.keyboard.press('ArrowRight');
        await expect(page.locator(`${TAG} .frame`)).toHaveAttribute('data-edge', 'right'); // nothing that way
        for (const round of [2, 3, 4]) {
            await page.keyboard.press('ArrowLeft');
            await rest(page);
            expect(await first()).toBe(round);
        }

        for (const [direction, key] of [
            ['ltr', 'ArrowRight'],
            ['rtl', 'ArrowLeft'],
        ] as const) {
            await start(direction);
            for (let times = 0; times < 3; times++) {
                await page.keyboard.press(key);
                await page.waitForTimeout(150);
            }
            await rest(page);
            expect(await first(), `${direction}, presses close together`).toBeGreaterThan(1);
        }
    });

    test('#59: the attribute turns the bracket around on the same rounds, and not its names', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const state = async (): Promise<unknown> => {
            const { matches } = await measure(page);
            const left = (id: string): number => matches.find((match) => match.id === id)?.left ?? 0;
            // Matches 49 and 57 open the third round and the fourth one.
            return {
                on: (await look(page)).on,
                finalSide: left('57') > left('49') ? 'right' : 'left',
                names: await page
                    .locator('li')
                    .first()
                    .evaluate((name) => getComputedStyle(name).direction),
            };
        };

        for (const dir of ['ltr', 'rtl']) {
            await open(page, `<div dir="${dir}">${write(rounds(64))}</div>`);
            await ask(page, 'right');
            await ask(page, 'right');
            const before = (await state()) as { on: string[] };
            expect(before.on).toContain('49');
            expect(before).toMatchObject({ finalSide: 'right', names: dir });

            await page.locator(TAG).evaluate((tag) => tag.setAttribute('direction', 'rtl'));
            await rest(page);
            expect(await state()).toEqual({ ...before, finalSide: 'left' });
        }
    });
});
