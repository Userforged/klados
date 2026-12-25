import { expect, type Page, test } from '@playwright/test';
import { double, list, play, rounds, write } from '../demo/brackets.js';
import { arrow, type Box, DOUBLE, inside, joins, listen, look, measure, middle, near, off, open, overlaps, press, rest, SINGLE, seat } from './page.ts';

type Data = ReturnType<typeof double>;

const bracket = (data: Data, attributes = ''): string => write(data, attributes, DOUBLE);
const start = (page: Page, data: Data, attributes = ''): Promise<void> => open(page, bracket(data, attributes), DOUBLE);
const onScreen = async (page: Page): Promise<string[]> => (await look(page, DOUBLE)).on.sort();

async function go(page: Page, way: string): Promise<void> {
    await page.locator(DOUBLE).evaluate((host, way) => (host as unknown as { go(way: string): void }).go(way), way);
    await rest(page, DOUBLE);
}

async function replace(page: Page, data: Data): Promise<void> {
    await page.locator(DOUBLE).evaluate((host, html) => {
        host.innerHTML = html;
    }, list(data));
    await rest(page, DOUBLE);
}

const losers = (data: Data): Data => data.filter(({ section }) => section === 'losers');
const winners = (data: Data): Data => data.filter(({ section }) => !section);
const ids = (data: Data): string[] => data.flatMap(({ matches }) => matches.map(({ id }) => id));

/** The losers' side on ranks that skip numbers, unlike those of the winners' side. */
const skipped = (data: Data): Data => data.map((round) => (round.section ? { ...round, rank: round.rank * 4 + 3 } : round));

/** Every size up to 17, then those around the powers of two. */
const SIZES = [...Array.from({ length: 16 }, (_, index) => index + 2), 24, 31, 32, 33, 48, 63, 64, 65, 96, 127, 128];

test.describe('B16: the arithmetic of the contract', () => {
    test.use({ viewport: { width: 3200, height: 1000 } });

    test('B16: matches, columns of each side and lines, from 128 players down to 2', async ({ page }) => {
        test.slow(); // the whole bracket, on a tag 8,000 pixels high
        const tall = 'style="height: 8000px"';
        await start(page, double(128), tall);

        for (const players of [...SIZES].reverse()) {
            const second = players % 2 === 1;
            const k = Math.ceil(Math.log2(players));
            const matches = players - 1 + (players - 2) + (second ? 2 : 1);
            const low = players === 2 ? 0 : players <= 0.75 * 2 ** k ? 2 * k - 3 : 2 * k - 2;

            const data = double(players, { second });
            await page.locator(DOUBLE).evaluate(async (host, html) => {
                host.innerHTML = html;
                await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
            }, list(data));
            const { frame, matches: all, lines } = await measure(page, DOUBLE);
            const shown = all.filter((match) => !match.hidden && inside(match, frame) && match.top >= frame.top - 1 && match.bottom <= frame.bottom + 1);
            const columns = (side: Data): number => new Set(shown.filter(({ id }) => ids(side).includes(id)).map(({ left }) => Math.round(left))).size;
            const final = shown.find(({ id }) => id === ids(losers(data)).at(-1));
            const starts = (line: Box, from: Box): boolean => near(line.left, from.right) && (near(line.top, middle(from)) || near(line.bottom, middle(from)));
            const drawn = {
                matches: shown.length,
                winners: columns(winners(data)),
                losers: columns(losers(data)),
                lines: lines.length,
                fromFinal: final ? lines.filter((line) => starts(line, final)).length : 0,
            };

            expect(drawn, `${players} players`).toEqual({
                matches,
                winners: k + (second ? 2 : 1),
                losers: low,
                lines: matches - (players === 2 ? 1 : 2),
                fromFinal: 0,
            });
        }
    });
});

interface Sight {
    /** Matches whole in the frame, and those of which only a part shows. */
    on: { id: string; side: string }[];
    cut: string[];
    /** Every match that is not hidden. */
    boxes: (Box & { id: string })[];
    /** The sides of the titles that show, at the top of the frame when one side shows. */
    titles: string[];
    total: number;
}

/**
 * What shows at every stop from where the drawing stands to the end that way: nothing, `down` or `up`.
 * The walk runs in the page: hundreds of stops, one call.
 */
function walk(page: Page, way?: 'down' | 'up'): Promise<Sight[]> {
    return page.evaluate(
        async ([tag, way]) => {
            const host = document.querySelector(tag as string) as HTMLElement & { go(way: string): void };
            const root = host.shadowRoot as ShadowRoot;
            const frames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
            const side = (element: Element): string => element.closest<HTMLElement>('[data-round]')?.dataset.section ?? 'winners';
            const see = (): Sight => {
                const box = (element: Element) => element.getBoundingClientRect();
                const frame = box(root.querySelector('.frame') as Element);
                const down = box(root.querySelector('.down') as Element);
                const titles = [...host.querySelectorAll('h3')].map((title) => ({ title, ...box(title).toJSON() }) as DOMRect & { title: Element });
                const window = {
                    left: Math.max(frame.left, down.left),
                    right: Math.min(frame.right, down.right),
                    top: Math.max(down.top, ...titles.filter((title) => title.height && title.top <= down.top + 5).map((title) => title.bottom)),
                    bottom: Math.min(down.bottom, frame.bottom),
                };
                const shown = [...host.querySelectorAll<HTMLElement>('[data-match]:not([hidden])')].map((match) => ({ match, at: box(match) }));
                const whole = ({ at }: (typeof shown)[number]) =>
                    at.left >= window.left - 1 && at.right <= window.right + 1 && at.top >= window.top - 1 && at.bottom <= window.bottom + 1;
                const hit = (x: number, y: number) => document.elementFromPoint(x, y);
                // Browsers round each row: at a tenth of its size, the next group may show a pixel of its border.
                const peeking = shown.filter(({ match, at }) => {
                    if (whole({ match, at })) return false;
                    const [left, right, top, bottom] = [
                        Math.max(at.left, window.left),
                        Math.min(at.right, window.right),
                        Math.max(at.top, window.top),
                        Math.min(at.bottom, window.bottom),
                    ];
                    if (right - left < 1 || bottom - top < 1.5) return false;
                    return [0.05, 0.5, 0.95].some((h) => [0.1, 0.5, 0.9].some((v) => hit(left + (right - left) * h, top + (bottom - top) * v)?.closest('[data-match]') === match));
                });
                const on = shown.filter(whole);
                return {
                    on: on.map(({ match }) => ({ id: match.dataset.match ?? '', side: side(match) })),
                    cut: peeking.map(({ match }) => match.dataset.match ?? ''),
                    boxes: shown.map(({ match, at }) => ({ id: match.dataset.match ?? '', left: at.left, right: at.right, top: at.top, bottom: at.bottom })),
                    titles: [
                        ...new Set(
                            titles.filter(({ title, left, width, top, height }) => height && hit(left + width / 2, top + height / 2) === title).map(({ title }) => side(title)),
                        ),
                    ],
                    total: host.querySelectorAll('[data-match]').length,
                };
            };
            const seen = [see()];
            const button = way && root.querySelector(`[data-go="${way}"]`);
            while (button && button.getAttribute('aria-disabled') !== 'true' && seen.length < 100) {
                const rested = new Promise((done) => {
                    root.querySelector('.down')?.addEventListener('scrollend', done, { once: true });
                    setTimeout(done, 250); // longer than the drawing waits for a scroll that says nothing
                });
                host.go(way as string);
                await rested;
                await frames();
                seen.push(see());
            }
            return seen;
        },
        [DOUBLE, way] as const,
    );
}

/** Goes sideways until nothing changes any more. */
async function sideways(page: Page, way: 'left' | 'right'): Promise<void> {
    for (let turns = 0, before = ''; turns < 20; turns++) {
        const now = JSON.stringify(await onScreen(page));
        if (now === before) return;
        before = now;
        await go(page, way);
    }
    throw new Error(`no end to the ${way}`);
}

function faults(seen: Sight[]): string[] {
    return seen.flatMap(({ on, cut, boxes, titles, total }, stop) => {
        const found: string[] = [];
        if (!on.length) found.push('no match on screen');
        if (cut.length) found.push(`cut: ${cut}`);
        found.push(...overlaps(boxes));
        const sides = [...new Set(on.map(({ side }) => side))];
        if (on.length < total) {
            if (sides.length > 1) found.push('both sides without the whole bracket');
            if (String(titles) !== String(sides)) found.push(`titles of ${titles || 'nothing'} over ${sides}`);
        }
        return found.map((fault) => `stop ${stop}: ${fault}`);
    });
}

/** From the top to the bottom and back, in the first rounds, then in the last ones of each side. */
async function everyStop(page: Page, level: string): Promise<void> {
    const seen = async (way: 'down' | 'up'): Promise<Sight[]> => {
        const stops = await walk(page, way);
        expect(faults(stops), `${level}, ${way}`).toEqual([]);
        return stops;
    };
    await seen('up'); // a zoom, like the way back from the last rounds, keeps the visitor where they were
    const down = await seen('down');
    expect(new Set(down.flatMap(({ on }) => on.map(({ side }) => side))), `${level}: down leads to the losers`).toEqual(new Set(['winners', 'losers']));
    await seen('up');
    await sideways(page, 'right');
    await seen('down');
    await sideways(page, 'right');
    await seen('up');
    await sideways(page, 'left');
}

/** 4 players on the winners' side, 12 more who start on the losers' side, which is then the taller one. */
function lateLosers(): Data {
    let name = 0;
    const player = () => ({ name: ['Frieren', 'Zelda', 'Naruto', 'Ripley'][name++ % 4] as string });
    const won = (id: string) => ({ name: 'to come', winnerOf: id });
    const lost = (id: string) => ({ name: 'to come', loserOf: id });
    const match = (id: string, ...sides: object[]) => ({ id, sides });
    const round = (rank: number, section: string | undefined, ...matches: object[]) => ({ rank, section, title: `${section ?? 'Winners'} ${rank}`, matches });
    return [
        round(1, undefined, match('1', player(), player()), match('2', player(), player())),
        round(2, undefined, match('3', won('1'), won('2'))),
        round(3, undefined, match('17', won('3'), won('16'))),
        round(1, 'losers', ...['4', '5', '6', '7', '8', '9'].map((id) => match(id, player(), player()))),
        round(2, 'losers', match('10', won('4'), won('5')), match('11', won('6'), won('7')), match('12', won('8'), won('9'))),
        round(3, 'losers', match('13', lost('1'), won('10')), match('14', lost('2'), won('11'))),
        round(4, 'losers', match('15', won('13'), won('14'))),
        round(5, 'losers', match('18', won('15'), won('12'))),
        round(6, 'losers', match('16', lost('3'), won('18'))),
    ] as unknown as Data;
}

const shapes: { name: string; data: () => Data }[] = [
    { name: '8 players and a second grand final', data: () => double(8, { second: true }) },
    { name: '16 players', data: () => double(16) },
    { name: '32 players', data: () => double(32) },
    { name: '11 players', data: () => double(11) },
    { name: 'a pool cut with two last matches on each side', data: () => double(16).filter(({ rank, section }) => rank <= (section ? 4 : 3)) },
    { name: "a losers' side taller than the winners' side", data: lateLosers },
];

test.describe('B17: whole groups of one side on every stop', () => {
    for (const [width, height] of [
        [390, 844],
        [1440, 900],
    ] as const) {
        for (const { name, data } of shapes) {
            for (const way of ['out', 'in']) {
                test(`B17: ${name}, ${width} wide, at every level of the zoom ${way}`, async ({ page }) => {
                    test.slow();
                    await page.emulateMedia({ reducedMotion: 'reduce' });
                    await page.setViewportSize({ width, height });
                    await start(page, data());
                    if (way === 'out') await everyStop(page, 'the opening');
                    for (let level = 1; !(await off(page, way, DOUBLE)); level++) {
                        expect(level, `${way} comes to an end`).toBeLessThan(20);
                        await press(page, way, DOUBLE);
                        await everyStop(page, `${level} ${way}`);
                    }
                });
            }
        }
    }

    test('B17: one step in then one step out shows the opening again, whatever side is the longer', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 720 });
        await start(page, double(8));
        const opening = await onScreen(page);

        await press(page, 'in', DOUBLE);
        await press(page, 'out', DOUBLE);

        expect(await onScreen(page)).toEqual(opening);
    });

    test("B17: the whole bracket on screen, --klados-section-gap between the winners' side and the titles of the losers'", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await start(page, double(8), 'style="height: 800px; --klados-section-gap: 1rem"');
        const space = (): Promise<number> =>
            page.locator(DOUBLE).evaluate((host) => {
                const titles = Math.min(...[...host.querySelectorAll('[data-section="losers"] h3')].map((title) => title.getBoundingClientRect().top));
                const groups = [...(host.shadowRoot as ShadowRoot).querySelectorAll('.group')].map((group) => group.getBoundingClientRect().bottom);
                return titles - Math.max(...groups.filter((bottom) => bottom <= titles));
            });
        expect((await walk(page))[0]?.on).toHaveLength(14);
        const before = await space();

        await page.locator(DOUBLE).evaluate((host: HTMLElement) => host.style.setProperty('--klados-section-gap', '4rem'));
        await rest(page, DOUBLE);

        expect((await walk(page))[0]?.on).toHaveLength(14);
        expect((await space()) - before).toBeCloseTo(48, 0);
    });
});

test.describe('B18: from one side to the other', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    for (const players of [8, 16, 32]) {
        test(`B18: ${players} players, each side has its own end, and the side button keeps the rounds`, async ({ page }) => {
            const data = double(players);
            const grand = winners(data).at(-1)?.matches[0]?.id as string;
            const final = losers(data).at(-1)?.matches[0]?.id as string;
            await start(page, data);
            /** The side of the matches on screen, and their rounds. */
            const where = async (): Promise<{ sides: string[]; rounds: number[] }> => {
                const on = await onScreen(page);
                const rounds = data.filter(({ matches }) => matches.some(({ id }) => on.includes(id)));
                return {
                    sides: [...new Set(rounds.map(({ section }) => section ?? 'winners'))],
                    rounds: [...new Set(rounds.map(({ rank }) => rank))].sort((a, b) => a - b),
                };
            };
            const opening = await where();

            await press(page, 'side', DOUBLE);
            expect(await where()).toEqual({ sides: ['losers'], rounds: opening.rounds });
            await go(page, 'side');
            expect(await where()).toEqual(opening);

            await sideways(page, 'right');
            expect(await onScreen(page)).toContain(grand);
            const last = await where();
            await go(page, 'side');
            expect(await where(), 'the same rounds on the other side').toEqual({ sides: ['losers'], rounds: last.rounds });

            await sideways(page, 'right');
            expect(await onScreen(page)).toContain(final);
            expect((await where()).sides).toEqual(['losers']);
            await press(page, 'side', DOUBLE);
            expect((await where()).sides, 'rounds the other side does not have').toEqual(['winners']);
            expect(await onScreen(page)).toContain(grand);
        });

        test(`B18: ${players} players, the arrows between the losers' final and the grand final`, async ({ page }) => {
            const data = double(players);
            const grand = winners(data).at(-1)?.matches[0]?.id as string;
            const final = losers(data).at(-1)?.matches[0]?.id as string;
            await start(page, data);
            await go(page, 'side');
            await sideways(page, 'right');

            await arrow(page, 'forward', `[data-match="${final}"]`, DOUBLE);
            expect(await onScreen(page)).toContain(grand);
            await arrow(page, 'back', seat(grand, 2), DOUBLE);
            expect(await onScreen(page)).toContain(final);
        });
    }
});

test.describe('B18: the side the visitor is on', () => {
    test("B18: a wheel that turns from the grand final down to the losers' side, longer than the scroll needs, then on to the losers' final", async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        const data = double(16);
        await start(page, data);
        await sideways(page, 'right');
        await page.mouse.move(200, 300);
        for (let turns = 0; turns < 40; turns++) {
            await page.mouse.wheel(0, 120);
            await page.waitForTimeout(40);
        }
        await rest(page, DOUBLE);

        await sideways(page, 'right');

        expect(await onScreen(page)).toContain(ids(losers(data)).at(-1));
    });

    test("B18: a losers' side that has titles and no match yet is reached up to its last round, and left still", async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        const data = double(16).map((round) => (round.section ? { ...round, matches: [] } : round));
        await start(page, data);
        for (let presses = 0; !(await off(page, 'down', DOUBLE)); presses++) {
            expect(presses, "the losers' side is below").toBeLessThan(12);
            await press(page, 'down', DOUBLE);
        }

        const redraws = await page.locator(DOUBLE).evaluate(async (host) => {
            let changes = 0;
            const seen = new MutationObserver((records) => {
                changes += records.length;
            });
            seen.observe(host.shadowRoot as ShadowRoot, { subtree: true, attributes: true, childList: true });
            await new Promise((done) => setTimeout(done, 500));
            return changes;
        });
        expect(redraws).toBe(0);
        for (let turns = 0; turns < 6; turns++) await go(page, 'right');
        await expect(page.locator(`${DOUBLE} h3`, { hasText: losers(data).at(-1)?.title })).toBeInViewport({ ratio: 1 });
    });
});

test.describe('B19: the page replaced', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("B19: two rounds into the losers' side, on ranks that the winners' side does not have", async ({ page }) => {
        const data = skipped(double(16));
        await start(page, data);
        for (const way of ['side', 'right', 'right']) await go(page, way);
        const before = await onScreen(page);
        expect(ids(losers(data))).toEqual(expect.arrayContaining(before));
        expect(before).not.toContain(ids(losers(data))[0]);

        await replace(page, data);

        expect(await onScreen(page)).toEqual(before);
    });

    test('B19: as many columns on both sides, the losers reached by a scroll down', async ({ page }) => {
        const data = skipped(double(12));
        await start(page, data);
        await go(page, 'right');
        const isDown = async (): Promise<boolean> => (await onScreen(page)).every((id) => ids(losers(data)).includes(id));
        for (let presses = 0; !(await isDown()); presses++) {
            expect(presses, "the losers' side is below").toBeLessThan(12);
            await press(page, 'down', DOUBLE);
        }
        const before = await onScreen(page);

        await replace(page, data);

        expect(await onScreen(page)).toEqual(before);
    });

    test('B19: a last round that has no match yet is reached, its title alone', async ({ page }) => {
        const data = double(8);
        const last = winners(data).at(-1) as Data[number];
        last.matches = [];
        await start(page, data);

        await sideways(page, 'right');

        await expect(page.locator(`${DOUBLE} h3`, { hasText: last.title })).toBeInViewport({ ratio: 1 });
    });

    test("B19: a bracket with a losers' side only opens on its first round", async ({ page }) => {
        const data = losers(double(16));
        await start(page, data);

        const { lowest, on } = await look(page, DOUBLE);

        expect(on).not.toEqual([]);
        expect(lowest).toBe(1);
    });

    test('B19: the side on screen removed by the page, what is left shows from its first round', async ({ page }) => {
        const data = skipped(double(16));
        await start(page, data);
        for (const way of ['side', 'right', 'right']) await go(page, way);

        await page.locator(DOUBLE).evaluate((host) => {
            for (const round of host.querySelectorAll('[data-section="losers"]')) round.remove();
        });
        await rest(page, DOUBLE);

        const { lowest, on } = await look(page, DOUBLE);
        expect(on).not.toEqual([]);
        expect(lowest).toBe(1);
    });
});

test("B16: the lines of the losers' side meet their matches when a match for third place makes the groups of the winners' side taller", async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 1000 });
    const match = (id: string, ...sides: object[]) => ({ id, sides: sides.length ? sides : [{ name: 'Goku' }, { name: 'Zelda' }] });
    const won = (id: string) => ({ name: 'to come', winnerOf: id });
    const lost = (id: string) => ({ name: 'to come', loserOf: id });
    const last = [match('5', won('1'), won('2')), match('6', won('3'), won('4')), match('7', lost('5'), lost('6'))];
    const next: Record<string, string> = { a: 'e', b: 'e', c: 'f', d: 'f', e: 'g', f: 'g' };
    const data = [
        { rank: 1, title: 'Winners Round 1', matches: ['1', '2', '3', '4'].map((id) => match(id)) },
        { rank: 2, title: 'Winners Round 2', matches: last },
        { rank: 1, section: 'losers', title: 'Losers Round 1', matches: ['a', 'b', 'c', 'd'].map((id) => match(id)) },
        { rank: 2, section: 'losers', title: 'Losers Round 2', matches: [match('e', won('a'), won('b')), match('f', won('c'), won('d'))] },
        { rank: 3, section: 'losers', title: 'Losers Round 3', matches: [match('g', won('e'), won('f'))] },
    ] as unknown as Data;
    await start(page, data);
    await go(page, 'side');

    const { matches, lines } = await measure(page, DOUBLE);

    const at = (id: string) => matches.find((one) => one.id === id) as (typeof matches)[number];
    const missed = Object.entries(next).filter(([from, to]) => !lines.some((line) => joins(lines, line, at(from), at(to))));
    expect(missed).toEqual([]);
});

test.describe('B4: a result from the other side', () => {
    test("B4: a losers' side player said to have won on the winners' side gets no line", async ({ page }) => {
        const heard = listen(page);
        const match = (id: string, ...sides: object[]) => ({ id, sides });
        const data = [
            { rank: 1, title: 'Winners Final', matches: [match('1', { name: 'Goku' }, { name: 'Batman' }), match('2', { name: 'Pikachu' }, { name: 'Luffy' })] },
            {
                rank: 1,
                section: 'losers',
                title: 'Losers Round 1',
                matches: [match('3', { name: 'Goku', winnerOf: '1' }, { name: 'Frieren', loserOf: '2' }), match('4', { name: 'Zelda' }, { name: 'Naruto' })],
            },
            { rank: 2, section: 'losers', title: 'Losers Final', matches: [match('5', { name: 'to come', winnerOf: '3' }, { name: 'to come', winnerOf: '4' })] },
        ] as unknown as Data;

        await start(page, data, 'style="height: 700px"');

        const { matches, lines } = await measure(page, DOUBLE);
        const at = (id: string) => matches.find((one) => one.id === id) as (typeof matches)[number];
        expect(lines).toHaveLength(2);
        for (const from of ['3', '4'])
            expect(
                lines.filter((line) => joins(lines, line, at(from), at('5'))),
                `line from ${from}`,
            ).toHaveLength(1);
        await expect(page.locator('[data-match="3"] p:visible')).toHaveCount(2);
        expect(heard.warnings).toHaveLength(1);
        expect(heard.errors).toEqual([]);
    });
});

test.describe('B13: the words on the side button', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('B13: label-winners and label-losers holding markup are shown as text, and the button follows a change', async ({ page }) => {
        const label = (key: string, turn: string): string => `${turn} <img src=x onerror="window.ran=1"><b>${key}</b> &amp;`;
        const escaped = (text: string): string => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
        await start(page, double(16), ['winners', 'losers'].map((key) => `label-${key}="${escaped(label(key, 'first'))}"`).join(' '));
        const button = page.locator(`${DOUBLE} [data-go="side"]`);
        const shows = (key: string, turn: string): Promise<void> => expect(button).toHaveText(label(key, turn), { useInnerText: true });

        await shows('losers', 'first');
        await press(page, 'side', DOUBLE);
        await shows('winners', 'first');

        await page.locator(DOUBLE).evaluate(
            (host, labels) => {
                for (const [name, value] of labels) host.setAttribute(name as string, value as string);
            },
            ['winners', 'losers'].map((key) => [`label-${key}`, label(key, 'then')]),
        );
        await rest(page, DOUBLE);

        await shows('winners', 'then');
        await press(page, 'side', DOUBLE);
        await shows('losers', 'then');
        await expect(page.locator(`${DOUBLE} img, ${DOUBLE} b`)).toHaveCount(0);
        expect(await page.evaluate(() => 'ran' in window)).toBe(false);
    });
});

test.describe('B16: the look', () => {
    test.use({ viewport: { width: 1200, height: 900 } });

    test('B16: 8 players, both sides on screen, a few results', async ({ page, browserName }) => {
        test.skip(browserName !== 'chromium', 'one screenshot, in one browser');
        const data = double(8);
        for (const id of ['1', '2']) play(data, id);

        await start(page, data, 'style="height: 800px"');
        expect(await onScreen(page)).toHaveLength(14);

        await expect(page.locator(DOUBLE)).toHaveScreenshot('double-classic.png');
    });
});

/** A double elimination cut to its top 24: one round left on the winners' side, four on the losers'. Unlinked, no match feeds another. */
function top24(linked = true): Data {
    let next = 0;
    const player = () => ({ name: ['Goku', 'Batman', 'Pikachu', 'Frieren', 'Zelda', 'Naruto', 'Ripley', 'Totoro'][next++ % 8] as string });
    const won = (id: number) => (linked ? { name: 'to come', winnerOf: `${id}` } : player());
    const lost = (id: number) => (linked ? { name: 'to come', loserOf: `${id}` } : player());
    const round = (rank: number, section: string | undefined, first: number, count: number, sides: (at: number) => object[]) => ({
        rank,
        section,
        title: `${section ?? 'Winners'} ${rank}`,
        matches: Array.from({ length: count }, (_, at) => ({ id: `${first + at}`, sides: sides(at) })),
    });
    return [
        round(1, undefined, 1, 4, () => [player(), player()]),
        round(1, 'losers', 5, 8, () => [player(), player()]),
        round(2, 'losers', 13, 4, (at) => [won(5 + 2 * at), won(6 + 2 * at)]),
        round(3, 'losers', 17, 4, (at) => [lost(1 + at), won(13 + at)]),
        round(4, 'losers', 21, 2, (at) => [won(17 + 2 * at), won(18 + 2 * at)]),
    ] as unknown as Data;
}

/** Every level of the zoom, from the closest to the furthest. */
async function levels(page: Page, tag = DOUBLE): Promise<{ on: string[]; width: number }[]> {
    const see = async () => {
        const { on, width } = await look(page, tag);
        return { on: on.sort(), width };
    };
    for (let presses = 0; !(await off(page, 'in', tag)); presses++) {
        expect(presses, 'in comes to an end').toBeLessThan(20);
        await press(page, 'in', tag);
    }
    const seen = [await see()];
    while (!(await off(page, 'out', tag))) {
        expect(seen.length, 'out comes to an end').toBeLessThan(20);
        await press(page, 'out', tag);
        seen.push(await see());
    }
    return seen;
}

test.describe('B8: the levels of the zoom', () => {
    test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

    for (const { name, data, width, height, attributes } of [
        { name: '13 players', data: () => double(13), width: 1280, height: 800 },
        { name: '13 players', data: () => double(13), width: 1440, height: 900 },
        { name: 'a top 24', data: top24, width: 1280, height: 1000 },
        { name: '24 players, whose two sides never show together,', data: () => double(24), width: 1280, height: 900, attributes: 'min-zoom="0.7"' },
    ]) {
        test(`B8: ${name} at ${width} x ${height}, each step out shows more matches, smaller by a tenth but for the first and the last`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await start(page, data(), attributes);

            const seen = await levels(page);

            const idle = seen.slice(1).flatMap((level, index) => {
                const closer = seen[index] as (typeof seen)[number];
                const isSmaller = index === 0 || index === seen.length - 2 || closer.width / level.width > 1.09;
                return level.on.length > closer.on.length && isSmaller ? [] : [`${closer.on.length} at ${closer.width}, then ${level.on.length} at ${level.width}`];
            });
            expect(idle).toEqual([]);
        });
    }

    test('B8: a top 24 opens on the level of its 4 winners matches, larger than 100 %', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 1000 });
        await start(page, top24(false));
        const opening = await look(page, DOUBLE);

        const seen = await levels(page);

        expect(opening.on.sort()).toEqual(['1', '2', '3', '4']);
        expect(opening.width, 'larger than the 180 pixels of 100 %').toBeGreaterThan(200);
        expect(seen.filter(({ on }) => on.length === 4).map(({ width }) => Math.round(width))).toEqual([Math.round(opening.width)]);
    });

    test('B8: the final is reached, even when it takes matches hardly smaller than 100 %', async ({ page }) => {
        await page.setViewportSize({ width: 800, height: 900 });
        await open(page, write(rounds(16)), SINGLE);

        expect((await levels(page, SINGLE)).at(-1)?.on.length).toBe(15);
    });

    test('B8: back on a side that a closer step shows as well, in changes what shows', async ({ page }) => {
        await page.setViewportSize({ width: 1000, height: 900 });
        await start(page, top24(false));
        for (const way of ['side', 'out', 'side']) await press(page, way, DOUBLE);
        const before = await onScreen(page);

        await press(page, 'in', DOUBLE);

        expect(before).toEqual(['1', '2', '3', '4']);
        expect(await onScreen(page)).not.toEqual(before);
    });

    test('B8: a match that grows taller leaves the rounds on screen as they were', async ({ page }) => {
        await page.setViewportSize({ width: 700, height: 800 });
        await start(page, top24(false));
        const count = () => page.locator(DOUBLE).evaluate((host) => host.shadowRoot?.querySelector<HTMLElement>('.board')?.style.getPropertyValue('--_count'));
        const before = await count();

        await page.locator('[data-match="1"] > :first-child').evaluate((side) => side.insertAdjacentHTML('beforeend', '<span data-place="above">Tatooine</span>'));
        await rest(page, DOUBLE);

        expect(await count()).toBe(before);
    });

    test('B8: a result leaves the rounds the visitor chose as they were', async ({ page }) => {
        await page.setViewportSize({ width: 800, height: 800 });
        await start(page, double(13));
        await press(page, 'out', DOUBLE);
        const before = (await look(page, DOUBLE)).rounds;

        await page
            .locator('[data-match]')
            .first()
            .locator(':scope > :first-child')
            .evaluate((side) => side.insertAdjacentHTML('beforeend', '<span data-place="above">Tatooine</span>'));
        await rest(page, DOUBLE);

        expect((await look(page, DOUBLE)).rounds).toBe(before);
    });

    test('B8: a press leads back from the furthest view of a side, although the other side has one more', async ({ page }) => {
        await page.setViewportSize({ width: 930, height: 900 });
        await start(page, double(13), 'min-zoom="0.7"');
        const opening = await onScreen(page);
        while (!(await off(page, 'out', DOUBLE))) await press(page, 'out', DOUBLE);
        const furthest = await onScreen(page);

        await page.locator(`${DOUBLE} [data-match="1"]`).click();
        await rest(page, DOUBLE);

        expect(furthest).not.toEqual(opening);
        expect(await onScreen(page)).toEqual(opening);
    });

    test("B8: the losers' rounds written first change nothing to the opening", async ({ page }) => {
        await page.setViewportSize({ width: 1000, height: 900 });
        await start(page, top24(false));
        const { width } = await look(page, DOUBLE);

        await start(page, top24(false).reverse());

        expect((await look(page, DOUBLE)).width).toBeCloseTo(width, 0);
    });

    test('B8: links added to matches already there give the levels of a new drawing', async ({ page }) => {
        await page.setViewportSize({ width: 1000, height: 900 });
        const linked = double(8);
        await start(page, linked);
        const expected = (await levels(page)).map(({ on }) => on.length);
        const html = await page.locator(DOUBLE).evaluate((host) => host.innerHTML);

        await open(page, bracket(linked).replace(/ data-(winner|loser)-of="[^"]*"/g, ''), DOUBLE);
        await page.locator(DOUBLE).evaluate((host, html) => {
            const wanted = new DOMParser().parseFromString(html, 'text/html').querySelectorAll('[data-match] > *');
            for (const [index, side] of [...host.querySelectorAll('[data-match] > *')].entries())
                for (const { name, value } of wanted[index]?.attributes ?? []) if (name.endsWith('-of')) side.setAttribute(name, value);
        }, html);
        await rest(page, DOUBLE);

        expect((await levels(page)).map(({ on }) => on.length)).toEqual(expected);
    });

    test('B8: with no match yet, a press inside the tag stays with the page', async ({ page }) => {
        const { errors } = listen(page);
        await open(page, `<${DOUBLE}><details><summary>Soon</summary>Tatooine</details></${DOUBLE}>`, DOUBLE);

        await page.locator('summary').click();

        await expect(page.locator('details')).toHaveAttribute('open');
        expect(errors).toEqual([]);
    });

    test('B8: back from the furthest view, the side the visitor was on', async ({ page }) => {
        const data = top24();
        await page.setViewportSize({ width: 1280, height: 800 });
        await start(page, data);
        await press(page, 'side', DOUBLE);
        for (let presses = 0; !(await off(page, 'out', DOUBLE)); presses++) {
            expect(presses, 'out comes to an end').toBeLessThan(20);
            await press(page, 'out', DOUBLE);
        }

        await press(page, 'in', DOUBLE);

        const on = await onScreen(page);
        expect(on).not.toEqual([]);
        expect(ids(losers(data))).toEqual(expect.arrayContaining(on));
    });
});
