import { expect, type Page, test } from '@playwright/test';
import { list, play, rounds, write } from './brackets.js';
import { dist, draw, listen, open, serve } from './page.ts';

const TAG = 'klados-single-circle';

type Data = ReturnType<typeof rounds>;

const circle = (data: Data, attributes = ''): string => write(data, attributes, TAG);

/** A flag of two colours, one for each name. */
const flag = (name: string): string => {
    const hue = [...name].reduce((sum, char) => sum * 31 + char.charCodeAt(0), 7) % 360;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="40" viewBox="0 0 60 40"><rect width="60" height="40" fill="hsl(${hue} 70% 45%)"/><rect width="20" height="40" fill="hsl(${(hue + 120) % 360} 70% 70%)"/></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

function flags(data: Data): Data {
    for (const side of data.flatMap(({ matches }) => matches.flatMap(({ sides }) => sides))) if (side.name !== 'to come') Object.assign(side, { image: flag(side.name) });
    return data;
}

function scored(data: Data): Data {
    for (const { sides } of data.flatMap(({ matches }) => matches)) for (const [index, side] of sides.entries()) Object.assign(side, { score: index ? '1' : '2' });
    return data;
}

/** The matches of a circle take no room: what moves is where its players stand, and its slices. */
function still(page: Page): Promise<void> {
    return page.evaluate(
        (tag) =>
            new Promise<void>((done) => {
                const look = (): string => {
                    const host = document.querySelector(tag);
                    return JSON.stringify([
                        [...(host?.querySelectorAll('[data-match] li') ?? [])].map((side) => side.getBoundingClientRect()),
                        [...(host?.shadowRoot?.querySelectorAll('svg path') ?? [])].map((path) => path.getAttribute('d')),
                    ]);
                };
                let seen = look();
                let since = performance.now();
                const tick = (): void => {
                    const now = look();
                    if (now !== seen) [seen, since] = [now, performance.now()];
                    if (performance.now() - since > 400) done();
                    else requestAnimationFrame(tick);
                };
                requestAnimationFrame(tick);
            }),
        TAG,
    );
}

async function show(page: Page, body: string): Promise<void> {
    await open(page, body, TAG);
    await still(page);
}

/** The matches whose players stand on the circle, by identifier. */
const inScene = (page: Page): Promise<number[]> =>
    page.locator(TAG).evaluate((host) => {
        const svg = ((host.shadowRoot as ShadowRoot).querySelector('svg') as SVGSVGElement).getBoundingClientRect();
        const radius = svg.height / 2;
        const on = (player: Element): boolean => {
            const { x, y } = player.getBoundingClientRect();
            return (
                new DOMMatrix(getComputedStyle(player).transform).a ** 2 + new DOMMatrix(getComputedStyle(player).transform).b ** 2 > 0 &&
                Math.hypot(x - svg.left - svg.width / 2, y - svg.bottom + radius) <= radius
            );
        };
        return [...host.querySelectorAll<HTMLElement>('[data-match]:not([hidden])')]
            .filter((match) => [...match.querySelectorAll('li')].some(on))
            .map((match) => Number(match.dataset.match))
            .sort((a, b) => a - b);
    });

async function go(page: Page, way: string): Promise<void> {
    await page.locator(TAG).evaluate((host, way) => (host as HTMLElement & { zoom(way: string): void }).zoom(way), way);
    await still(page);
}

/** A press where the first player of a match stands. */
async function press(page: Page, id: number): Promise<void> {
    const { x, y } = await page.locator(`${TAG} [data-match="${id}"] li:nth-child(1)`).evaluate((side) => side.getBoundingClientRect().toJSON());
    await page.mouse.click(x, y);
    await still(page);
}

const disabled = (page: Page): Promise<(string | null)[]> => Promise.all(['out', 'in'].map((way) => page.locator(`${TAG} [data-zoom="${way}"]`).getAttribute('aria-disabled')));

const whole = (matches: number): number[] => Array.from({ length: matches }, (_, i) => i + 1);

test.describe('C1: the rounds of the circle', () => {
    test('C1: it opens on the whole, in and out take away and bring back the outer round', async ({ page }) => {
        await show(page, circle(rounds(8)));
        expect(await inScene(page)).toEqual(whole(7));
        expect(await disabled(page)).toEqual(['true', 'false']);

        await page.locator(`${TAG} [data-zoom="in"]`).click();
        await still(page);
        expect(await inScene(page)).toEqual([5, 6, 7]);
        expect(await disabled(page)).toEqual(['false', 'false']);

        await go(page, 'in');
        expect(await inScene(page)).toEqual([7]);
        expect(await disabled(page)).toEqual(['false', 'true']);

        await go(page, 'out');
        expect(await inScene(page)).toEqual([5, 6, 7]);
        await page.locator(`${TAG} [data-zoom="out"]`).click();
        await still(page);
        expect(await inScene(page)).toEqual(whole(7));
    });
});

test('C1: hidden marks the matches that are off screen', async ({ page }) => {
    await show(page, circle(rounds(8)));
    await go(page, 'in');

    await expect(page.locator(`${TAG} [data-match][hidden="until-found"]`)).toHaveCount(4);
});

test.describe('C2: the match in the middle', () => {
    // Of 16 players: 1 to 8, then 9 to 12, 13 and 14, and the final, 15.
    test('C2: a press centres a match, a press there leads to the next, out leads back to the whole', async ({ page }) => {
        await show(page, circle(rounds(16)));

        await press(page, 9);
        expect(await inScene(page)).toEqual([1, 2, 9]);

        await press(page, 9);
        expect(await inScene(page)).toEqual([1, 2, 3, 4, 9, 10, 13]);

        await go(page, 'out');
        expect(await inScene(page)).toEqual(whole(15));

        await press(page, 9);
        await go(page, 'in');
        expect(await inScene(page)).toEqual([9]);
        await go(page, 'out');
        expect(await inScene(page)).toEqual([1, 2, 9]);
        await go(page, 'out');
        expect(await inScene(page)).toEqual([1, 2, 3, 4, 9, 10, 13]);
    });

    test('C2: back and forward put the match they lead to in the middle', async ({ page }) => {
        await show(page, circle(rounds(16)));
        const move = async (way: 'back' | 'forward', id: string, player: number): Promise<number[]> => {
            await page
                .locator(TAG)
                .evaluate(
                    (host, [way, id, player]) => (host as never as Record<string, (id: string, n: number) => void>)[way as string]?.(id as string, player as number),
                    [way, id, player],
                );
            await still(page);
            return inScene(page);
        };

        expect(await move('back', '13', 2)).toEqual([3, 4, 10]);
        expect(await move('forward', '3', 1)).toEqual([3, 4, 10]);
        expect(await move('forward', '10', 1)).toEqual([1, 2, 3, 4, 9, 10, 13]);
    });

    test('C2: on a button, the arrow keys lead to the next match and to those a match comes from', async ({ page }) => {
        const key = async (name: string): Promise<number[]> => {
            await page.keyboard.press(name);
            await still(page);
            return inScene(page);
        };
        await show(page, circle(rounds(16)));
        await page.locator(`${TAG} [data-zoom="in"]`).focus();
        expect(await key('ArrowRight'), 'nothing after the final').toEqual(whole(15));
        expect(await key('ArrowDown')).toEqual([5, 6, 7, 8, 11, 12, 14]);
        expect(await key('ArrowUp')).toEqual([5, 6, 11]);
        expect(await key('Shift+ArrowUp'), 'a shortcut is not ours').toEqual([5, 6, 11]);
        expect(await key('ArrowRight')).toEqual([5, 6, 7, 8, 11, 12, 14]);
        expect(await key('ArrowRight')).toEqual(whole(15));

        await show(page, circle(rounds(16).slice(0, 2)));
        await page.locator(`${TAG} [data-zoom="in"]`).focus();
        expect(await key('ArrowRight'), 'without a final, round the last matches').toEqual([3, 4, 10]);
        for (const _ of [11, 12]) await key('ArrowRight');
        expect(await key('ArrowRight')).toEqual([1, 2, 9]);
    });

    test("C2: without its buttons, whatever the page's ::part() rules say, the view itself takes the arrow keys", async ({ page }) => {
        const rules = `<style>${TAG}::part(button), ${TAG}::part(zoom) { display: flex }</style>`;
        await show(page, `${circle(rounds(16), 'hide-zoom-buttons')}${rules}`);
        await expect(page.locator(`${TAG} [data-zoom]`).filter({ visible: true })).toHaveCount(0);

        await page.locator(`${TAG} .room`).focus();
        await page.keyboard.press('ArrowDown');
        await still(page);

        expect(await inScene(page)).toEqual([5, 6, 7, 8, 11, 12, 14]);
    });

    test('C2: a link in the middle is followed', async ({ page }) => {
        const body = circle(rounds(8)).replace(/<section data-match="(\d+)">(.*?)<\/section>/g, '<a data-match="$1" href="#page-$1">$2</a>');
        await show(page, body);

        await press(page, 5);
        expect(await inScene(page)).toEqual([1, 2, 5]);
        expect(new URL(page.url()).hash).toBe('');

        await press(page, 5);
        expect(new URL(page.url()).hash).toBe('#page-5');
        expect(await inScene(page)).toEqual([1, 2, 5]);
    });
});

test('C3: only style and hidden are written on the page’s elements, and both are removed on leaving', async ({ page }) => {
    const body = circle(flags(scored(rounds(8, { third: true })))).replace('<section data-match="1">', '<section data-match="1" style="color: rgb(1, 2, 3);">');
    await serve(page, body, TAG);
    await page.evaluate((tag) => {
        const written: string[] = [];
        Object.assign(window, { written });
        new MutationObserver((records) => {
            for (const { type, attributeName } of records) written.push(attributeName ?? type);
        }).observe(document.querySelector(tag) as Element, { subtree: true, childList: true, attributes: true, characterData: true });
    }, TAG);
    await draw(page, TAG);
    await still(page);
    await press(page, 5);
    await go(page, 'out');
    await go(page, 'in');
    expect(await page.evaluate(() => [...new Set((window as never as { written: string[] }).written)].sort())).toEqual(['hidden', 'style']);
    const left = (selector: string): Promise<string[]> =>
        page.locator(selector).evaluateAll((all) =>
            all
                .flatMap((from) => [from, ...from.querySelectorAll('*')])
                .flatMap((element) => {
                    const own = [(element as HTMLElement).style?.cssText, element.hasAttribute('hidden') ? 'hidden' : ''].filter(Boolean).join(' ');
                    return own ? [`${element.localName} ${own}`] : [];
                }),
        );

    // A match the scene leaves out, moved out of the tag.
    await page.locator(`${TAG} [data-match="6"]`).evaluate((match) => document.body.append(match));
    await still(page);
    expect(await left('body > [data-match="6"]')).toEqual([]);

    await page.evaluate((tag) => {
        const host = document.querySelector(tag) as Element;
        host.remove();
        Object.assign(window, { gone: host });
        document.body.append(Object.assign(document.createElement('div'), { id: 'gone', hidden: true }));
        document.getElementById('gone')?.append(...host.children);
    }, TAG);
    expect(await left('#gone > fieldset')).toEqual(['section color: rgb(1, 2, 3);']);
});

/** Where the lines start and the players stand, against the slices drawn. */
function view(page: Page): Promise<{ starts: boolean[]; won: string[] }> {
    return page.locator(TAG).evaluate((host) => {
        const root = host.shadowRoot as ShadowRoot;
        const svg = root.querySelector('svg') as SVGSVGElement;
        const won = root.querySelector('.won') as SVGPathElement;
        won.style.stroke = 'transparent';
        won.style.strokeWidth = '3px';
        const on = (x: number, y: number): boolean => {
            const point = Object.assign(svg.createSVGPoint(), { x, y });
            return won.isPointInFill(point) || won.isPointInStroke(point);
        };
        const starts = [...root.querySelectorAll('.lines > path')]
            .flatMap((path) => (path.getAttribute('d') ?? '').split('M').filter(Boolean))
            .map((piece) => piece.split('L')[0]?.split(' ').map(Number) as [number, number])
            .map(([x, y]) => on(x, y));
        const origin = svg.getBoundingClientRect();
        const players = [...host.querySelectorAll<HTMLElement>('[data-match]:not([hidden]) li')].filter((side) => {
            const { x, y } = side.getBoundingClientRect();
            return on(x - origin.x, y - origin.y);
        });
        return { starts, won: players.map((side) => `${side.closest<HTMLElement>('[data-match]')?.dataset.match} ${side.textContent?.trim()}`) };
    });
}

test('C4: a result keeps the scene, the line and the slice follow the winner; so does a page replaced whole', async ({ page }) => {
    const data = rounds(16);
    await show(page, circle(data));
    await press(page, 9);
    const before = await view(page);
    expect(before.won).toEqual([]);
    expect(before.starts).toEqual([false, false]);

    await page.locator(`${TAG} [data-match="1"] li:nth-child(2)`).evaluate((side) => side.setAttribute('data-winner', ''));
    await still(page);

    expect(await inScene(page)).toEqual([1, 2, 9]);
    const after = await view(page);
    expect(after.won).toEqual(['1 Kirby']);
    expect(after.starts.filter(Boolean)).toHaveLength(1);

    play(data, '2');
    await page.locator(TAG).evaluate((host, html) => {
        host.innerHTML = html;
    }, list(data));
    await still(page);

    expect(await inScene(page)).toEqual([1, 2, 9]);
    const replaced = await view(page);
    expect(replaced.won).toHaveLength(1);
    expect(replaced.won[0]).toMatch(/^2 /);
    expect(replaced.starts.filter(Boolean)).toHaveLength(1);
});

/** How opaque the scores of the scene are, each value once. */
const scores = (page: Page): Promise<string[]> =>
    page.locator(`${TAG} [data-match]:not([hidden]) [data-score]`).evaluateAll((all) => [...new Set(all.map((score) => getComputedStyle(score).opacity))]);

test.describe('C5: scores and the way up', () => {
    test.use({ viewport: { width: 390, height: 700 } });

    test('C5: scores show all together or not at all, as soon as all can be read', async ({ page }) => {
        await show(page, circle(scored(rounds(128))));
        const seen: string[] = [];
        for (let step = 0; step < 7; step++) {
            const now = await scores(page);
            expect(now, `${7 - step} rounds`).toHaveLength(1);
            seen.push(now[0] as string);
            await go(page, 'in');
        }

        expect(seen[0]).toBe('0');
        expect(seen.at(-1)).toBe('1');
    });

    test('C5: score-rounds hides them when more rounds show', async ({ page }) => {
        await page.setViewportSize({ width: 800, height: 900 });
        await show(page, circle(scored(rounds(8)), 'score-rounds="2"'));
        expect(await scores(page)).toEqual(['0']);
        await go(page, 'in');
        expect(await scores(page)).toEqual(['1']);

        await page.locator(TAG).evaluate((host) => host.setAttribute('score-rounds', '0'));
        await still(page);
        expect(await scores(page)).toEqual(['0']);
        await go(page, 'in');
        expect(await scores(page)).toEqual(['0']);
    });

    /** Names, images and scores whose top points downwards. */
    const overturned = (page: Page): Promise<number> =>
        page.locator(`${TAG} [data-match]:not([hidden]) li`).evaluateAll(
            (sides) =>
                sides.filter((side) => {
                    const turn = new DOMMatrix(getComputedStyle(side).transform);
                    const score = side.querySelector('[data-score]');
                    const both = score ? turn.multiply(new DOMMatrix(getComputedStyle(score).transform)) : turn;
                    const down = ({ a, b }: DOMMatrix): boolean => a < -0.01 * Math.hypot(a, b);
                    return down(turn) || down(both);
                }).length,
        );

    for (const [kind, data] of [
        ['names', (): Data => scored(rounds(16, { third: true }))],
        ['images', (): Data => flags(scored(rounds(16, { third: true })))],
    ] as const) {
        test(`C5: no element is upside down unless --single-circle-upside-down-rotate says so, with ${kind}`, async ({ page }) => {
            await show(page, circle(data()));
            expect(await overturned(page)).toBe(0);
            await press(page, 14);
            expect(await overturned(page)).toBe(0);

            await page.locator(TAG).evaluate((host: HTMLElement) => host.style.setProperty('--single-circle-upside-down-rotate', '0deg'));
            await still(page);
            expect(await overturned(page)).toBeGreaterThan(0);
        });
    }
});

test('C4: a name rewritten in place gets the size of the new one, and an erased style comes back', async ({ page }) => {
    await show(page, circle(rounds(8)));
    const look = (): Promise<{ size: number; transform: string }> =>
        page
            .locator(`${TAG} [data-match="1"] li`)
            .first()
            .evaluate((side) => ({
                size:
                    Number.parseFloat(getComputedStyle(side).fontSize) *
                    Math.hypot(new DOMMatrix(getComputedStyle(side).transform).a, new DOMMatrix(getComputedStyle(side).transform).b),
                transform: getComputedStyle(side).transform,
            }));
    const before = await look();

    await page
        .locator(`${TAG} [data-match="1"] li`)
        .first()
        .evaluate((side) => side.removeAttribute('style'));
    await still(page);
    expect(await look()).toEqual(before);

    await page
        .locator(`${TAG} [data-match="1"] li`)
        .first()
        .evaluate((side) => {
            (side.firstChild as Text).data = 'Monkey D. Luffy, captain of the Straw Hats';
        });
    await still(page);
    expect((await look()).size).toBeLessThan(before.size * 0.8);
});

test('C9: a padding on the tag cuts nothing', async ({ page }) => {
    await show(page, circle(rounds(8), 'style="padding: 40px"'));
    const { slices, room } = await page.locator(TAG).evaluate((host) => ({
        slices: ((host.shadowRoot as ShadowRoot).querySelector('.lost') as Element).getBoundingClientRect().toJSON(),
        room: ((host.shadowRoot as ShadowRoot).querySelector('.room') as Element).getBoundingClientRect().toJSON(),
    }));
    expect(slices.left).toBeGreaterThanOrEqual(room.left);
    expect(slices.right).toBeLessThanOrEqual(room.right);
});

const slices = (page: Page): Promise<number> =>
    page.locator(TAG).evaluate((host) => ((host.shadowRoot as ShadowRoot).querySelector('.lost') as Element).getBoundingClientRect().height);

test('C9: the circle fills the height the page gives, once its content is replaced too', async ({ page }) => {
    await show(page, circle(rounds(16), 'style="height: 500px"'));
    expect(await slices(page)).toBeGreaterThan(430);

    await page.locator(TAG).evaluate((host) => {
        host.innerHTML = host.innerHTML.replace(/ (style|hidden)="[^"]*"/g, '');
    });
    await still(page);
    expect(await slices(page)).toBeGreaterThan(430);
});

test('C9: hidden on the tag hides it; on a match, the view decides', async ({ page }) => {
    await show(page, circle(rounds(8)).replace('data-match="1"', 'data-match="1" hidden'));
    expect(await inScene(page)).toEqual(whole(7));

    await page.locator(TAG).evaluate((host: HTMLElement) => {
        host.hidden = true;
    });
    await expect(page.locator(TAG)).toBeHidden();
});

/** How large the first name of match 1 shows, and how many slices are those of a winner. */
const first = (page: Page): Promise<{ size: number; won: number }> =>
    page.locator(TAG).evaluate((host) => {
        const side = host.querySelector('[data-match="1"] li') as HTMLElement;
        const { a, b } = new DOMMatrix(getComputedStyle(side).transform);
        const won = (host.shadowRoot as ShadowRoot).querySelector('.won')?.getAttribute('d') ?? '';
        return { size: Math.round(Number.parseFloat(getComputedStyle(side).fontSize) * Math.hypot(a, b) * 10) / 10, won: won.split('M').length - 1 };
    });

test('C7: however a side is written, the circle shows its image, else its name, and its result', async ({ page }) => {
    const written = (one: string): string => `<${TAG}>${round('1', game('1', one, side('Batman')))}</${TAG}>`;
    const goku = (content: string): string => `<li data-player="Goku" data-winner>${content}</li>`;
    const image = `<img src="${flag('Goku')}" alt="">`;
    await show(page, written(goku('Goku')));
    const name = await first(page);
    expect(name.won).toBe(1);

    await show(page, written(goku(`${image.replace('<img', '<img data-place="left"')}Goku<!-- the winner, who comes from match 12 -->`)));
    expect(await first(page), 'a flag in the left place').toEqual(name);

    await show(page, written(goku(`${image} Goku`)));
    expect((await first(page)).size, 'a text beside an image').toBe(0);
    await show(page, written(goku(`${image}<b>Goku</b>`)));
    await expect(page.locator(`${TAG} li`).first(), 'still read aloud').toMatchAriaSnapshot('- listitem: Goku');
});

test('C8: the search and the Tab key bring a match in sight, at once for whoever asks for less motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const links = circle(rounds(16), 'label-in="Closer"').replace(/<section data-match="(\d+)">(.*?)<\/section>/g, '<a data-match="$1" href="#page-$1">$2</a>');
    await show(page, links);
    await expect(page.locator(`${TAG} [data-zoom="in"]`)).toHaveAccessibleName('Closer');
    const hidden = (): Promise<number> => page.locator(`${TAG} [data-match][hidden]`).count();

    // In the same task: nothing moves.
    const after = await page.locator(TAG).evaluate((host) => {
        (host as HTMLElement & { zoom(way: string): void }).zoom('in');
        return host.querySelectorAll('[data-match][hidden]').length;
    });
    expect(after).toBe(8);

    await page.locator(`${TAG} [data-match="2"]`).evaluate((match) => match.dispatchEvent(new Event('beforematch', { bubbles: true })));
    expect(await inScene(page)).toEqual([2]);
    expect(await hidden()).toBe(14);

    await page.keyboard.press('Shift');
    await page.locator(`${TAG} [data-match="10"]`).focus();
    await page.keyboard.up('Tab');
    expect(await inScene(page)).toContain(10);
    expect(await page.locator(TAG).evaluate((host) => (host.shadowRoot as ShadowRoot).querySelector('.focus')?.getAttribute('d'))).not.toBe('');
});

const side = (name: string, origin = ''): string => `<li data-player="${name}"${origin}>${name}</li>`;
const game = (id: string, first: string, second: string): string => `<section data-match="${id}"><ul>${first}${second}</ul></section>`;
const round = (rank: string, matches: string, attributes = ''): string => `<fieldset data-round="${rank}"${attributes}>${matches}</fieldset>`;
const semis = round('1', game('a', side('Goku'), side('Batman')) + game('b', side('Pikachu'), side('Frieren')));
const final = (first: string, second: string, id = 'f'): string => game(id, side('Zelda', first), side('Naruto', second));
const fed = final(' data-winner-of="a"', ' data-winner-of="b"');

const WRONG: [name: string, rounds: string, warnings: number, below: string[]][] = [
    ['an origin not in the tag', semis + round('2', final(' data-winner-of="a"', ' data-winner-of="z"')), 0, []],
    ['an origin of the same round', semis + round('2', fed + final(' data-winner-of="f"', '', 'g')), 1, []],
    ['the same result named twice', semis + round('2', final(' data-winner-of="a"', ' data-winner-of="a"')), 1, []],
    ['the same identifier twice', semis + round('2', fed + game('a', side('Ripley'), side('Totoro'))), 1, []],
    ['a section the circle does not know', semis + round('2', fed, ' data-section="losers"'), 1, []],
    ['a match outside a round', `${semis}${round('2', fed)}<div>${game('x', side('Luffy'), side('Lupin'))}</div>`, 1, ['x']],
    ['a round without a valid rank', semis + round('2', fed) + round('two', game('x', side('Luffy'), side('Lupin')) + game('y', side('Link'), side('Mario'))), 1, ['x', 'y']],
];

test.describe('C6: wrong HTML', () => {
    for (const [name, all, warnings, below] of WRONG) {
        test(`C6: ${name}: every match stays visible, one warning`, async ({ page }) => {
            const heard = listen(page);
            await show(page, `<${TAG}>${all}</${TAG}>`);
            await page
                .locator(`${TAG} li`)
                .first()
                .evaluate((player) => player.append(' II'));
            await still(page);

            expect(heard.errors).toEqual([]);
            expect(heard.warnings).toHaveLength(warnings);
            const matches = await page.locator(TAG).evaluate((host) => {
                const bottom = ((host.shadowRoot as ShadowRoot).querySelector('svg') as SVGSVGElement).getBoundingClientRect().bottom;
                return [...host.querySelectorAll<HTMLElement>('[data-match]')].map((match) => {
                    const names = [...match.querySelectorAll('li')].map((player) => {
                        const range = document.createRange();
                        range.selectNodeContents(player);
                        return range.getBoundingClientRect();
                    });
                    return {
                        id: match.dataset.match as string,
                        hidden: match.hidden,
                        seen: names.every(({ width, height }) => width > 1 && height > 1),
                        under: names.every(({ top }) => top >= bottom - 4),
                    };
                });
            });
            expect(matches.filter(({ hidden, seen }) => hidden || !seen)).toEqual([]);
            expect(matches.filter(({ under }) => under).map(({ id }) => id)).toEqual(below);
        });
    }

    test('C6: no match at all: nothing drawn, no error', async ({ page }) => {
        const heard = listen(page);
        await open(page, `<${TAG}><fieldset data-round="1"><legend><h3>Final</h3></legend></fieldset></${TAG}>`, TAG);

        expect(heard).toEqual({ warnings: [], errors: [] });
        expect(await page.locator(TAG).evaluate((host) => host.matches(':state(drawn)'))).toBe(false);
    });
});

test('C7: a movement cut short by another keeps every line between two slices', async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 900 });
    const data = rounds(16);
    for (const id of ['1', '2', '3', '4', '9', '10']) play(data, id);
    await show(page, circle(data));

    const { frames, lines, off } = await page.locator(TAG).evaluate(async (host) => {
        const tag = host as HTMLElement & { zoom(way: string): void; back(match: string, player: number): void };
        const root = host.shadowRoot as ShadowRoot;
        const svg = root.querySelector('svg') as SVGSVGElement;
        const slices = [...root.querySelectorAll<SVGPathElement>('.lost, .won')];
        for (const path of slices) Object.assign(path.style, { stroke: 'transparent', strokeWidth: '3px' });
        const seen = { frames: 0, lines: 0, off: [] as string[] };
        const moves = [
            () => tag.zoom('in'),
            () => tag.back('15', 1),
            () => tag.back('15', 2),
            () => tag.zoom('out'),
            () => tag.back('13', 2),
            () => tag.zoom('in'),
            () => tag.zoom('out'),
            () => tag.zoom('out'),
        ];
        const { width, height } = svg.getBoundingClientRect();
        for (const [turn, move] of moves.entries()) {
            move();
            const until = performance.now() + (turn === moves.length - 1 ? 800 : 170);
            while (performance.now() < until) {
                await new Promise(requestAnimationFrame);
                seen.frames++;
                for (const path of root.querySelectorAll<SVGPathElement>('.lines > path')) {
                    if (!Number(path.style.getPropertyValue('--_share'))) continue;
                    for (const piece of (path.getAttribute('d') ?? '').split('M').filter(Boolean)) {
                        const points = piece.split('L').map((point) => point.split(' ').map(Number) as [number, number]);
                        seen.lines++;
                        for (const [x, y] of [points[0], points.at(-1)] as [number, number][]) {
                            const point = Object.assign(svg.createSVGPoint(), { x, y });
                            const inside = x > 0 && x < width && y > 0 && y < height;
                            if (inside && !slices.some((shape) => shape.isPointInFill(point) || shape.isPointInStroke(point))) seen.off.push(`move ${turn}: ${x} ${y}`);
                        }
                    }
                }
            }
        }
        return seen;
    });

    expect(frames).toBeGreaterThan(8);
    expect(lines).toBeGreaterThan(20);
    expect(off.slice(0, 8)).toEqual([]);
});

test('C8: a classic bracket on the same page changes nothing in the circle', async ({ page }) => {
    await show(page, `${circle(flags(scored(rounds(8))))}${write(rounds(4))}`);
    const players = (): Promise<string[]> =>
        page.locator(`${TAG} :is(img, [data-score])`).evaluateAll((all) =>
            all.map((element) => {
                const { x, y, width, height } = element.getBoundingClientRect();
                return [x, y, width, height].map(Math.round).join(' ');
            }),
        );
    const alone = await players();

    await page.addStyleTag({ url: dist('klados-single-classic', 'css') });
    await draw(page);
    await still(page);

    await expect(page.locator('klados-single-classic [data-match="1"]')).toHaveCSS('overflow', 'clip');
    expect(await players()).toEqual(alone);
});

test('C9: a height set on the tag is kept, with the matches for places inside it', async ({ page }) => {
    const data = scored(rounds(8, { third: true }));
    const [last] = data.slice(-1) as [Data[number]];
    for (const id of ['20', '21', '22'])
        last.matches.push({
            id,
            sides: [
                { name: 'Yoda', loserOf: '1' },
                { name: 'Leia', loserOf: '2' },
            ],
        });
    await show(page, circle(data, 'style="height: 460px"'));

    const { tall, out } = await page.locator(TAG).evaluate((host) => {
        const box = host.getBoundingClientRect();
        const inside = ({ left, right, top, bottom }: DOMRect): boolean => left >= box.left - 1 && right <= box.right + 1 && top >= box.top - 1 && bottom <= box.bottom + 1;
        const shapes = [...(host.shadowRoot?.querySelectorAll('.lost, .won, button') ?? []), ...host.querySelectorAll('[data-match] li')];
        return { tall: box.height, out: shapes.map((shape) => shape.getBoundingClientRect()).filter((rect) => !inside(rect)).length };
    });

    expect(tall).toBe(460);
    expect(out).toBe(0);
    await expect(page.locator(`${TAG} [data-match]:not([hidden])`)).toHaveCount(11);
});

test.describe('C10: the look', () => {
    test.use({ viewport: { width: 800, height: 700 } });

    test('C10: 16 players shown by images', async ({ page, browserName }) => {
        test.skip(browserName !== 'chromium', 'one screenshot, in one browser');
        const data = flags(rounds(16, { third: true }));
        for (const id of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']) play(data, id);

        await show(page, circle(data));

        await expect(page.locator(TAG)).toHaveScreenshot('single-circle.png');
    });
});
