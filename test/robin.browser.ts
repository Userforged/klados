import { expect, type Page, test } from '@playwright/test';
import { escapeHtml } from './brackets.js';
import { draw, listen, open, overlaps, rest, serve } from './page.ts';

const CROSS = 'klados-robin-crosstable';
const STANDINGS = 'klados-robin-standings';

const player = (id: string, name: string, attributes = '', figures = ''): string => `<li data-player="${id}" ${attributes}><b>${name}</b>${figures}</li>`;

const side = (id: string, score: string, won = false): string => `<li data-player="${id}" ${won ? 'data-winner' : ''}>${id} <span data-score>${score}</span></li>`;

const lists = (players: string[], matches: string[]): string => `<section><ol data-standings>${players.join('')}</ol></section><section>${matches.join('')}</section>`;

const pool = (tag: string, players: string[], matches: string[], attributes = ''): string => `<${tag} aria-label="Pool A" ${attributes}>${lists(players, matches)}</${tag}>`;

for (const tag of [CROSS, STANDINGS]) {
    test(`B2: ${tag} keeps every player and every match in the table or readable below, wrong HTML included`, async ({ page }) => {
        const heard = listen(page);
        const players = [player('goku', 'Goku'), player('batman', 'Batman'), player('pikachu', 'Pikachu'), player('goku', 'Vegeta')];
        const match = (id: string, ...sides: [player: string, score: string][]): string =>
            `<section data-match="${id}"><ul>${sides.map(([who, score]) => side(who, score)).join('')}</ul></section>`;
        // Scores no other text holds: a match is told by them.
        const matches = [
            match('1', ['goku', '1x'], ['batman', '2x']),
            match('2', ['goku', '3x'], ['batman', '4x']),
            match('3', ['goku', '5x'], ['pikachu', '6x']),
            match('3', ['batman', '7x'], ['pikachu', '8x']),
            match('4', ['goku', '9x'], ['sauron', '10x']),
            match('5', ['batman', '11x']),
            match('6', ['pikachu', '12x'], ['pikachu', '13x']),
        ];
        await open(page, pool(tag, players, matches), tag);

        const lost = (): Promise<string[]> =>
            page.locator(tag).evaluate((host) => {
                const table = host.shadowRoot?.querySelector('table')?.textContent ?? '';
                const readable = (element: Element): boolean => {
                    const { width, height } = element.getBoundingClientRect();
                    return width > 0 && height > 0 && element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
                };
                return [...host.querySelectorAll('[data-match], [data-player]:not([data-match] *)')]
                    .filter((own) => {
                        const scores = [...own.querySelectorAll('[data-score]')].map((score) => score.textContent);
                        return !readable(own) && !table.includes(own.querySelector('b')?.textContent ?? scores.join('–'));
                    })
                    .map((own) => own.textContent);
            });
        expect(await lost()).toEqual([]);
        // Who meets how often is the cross table's affair.
        const faults = tag === CROSS ? 5 : 4;
        expect(heard.warnings).toHaveLength(faults);
        expect(new Set(heard.warnings).size).toBe(faults);

        await page
            .locator(`${tag} [data-player] > b`)
            .first()
            .evaluate((name) => name.replaceChildren('Gohan'));
        await rest(page, tag);

        await expect(page.locator(`${tag} table`)).toContainText('Gohan');
        expect(await lost()).toEqual([]);
        expect(heard.warnings).toHaveLength(faults);
    });
}

test('B3: markup, quotes and braces in a name, a heading or a group show as written, and add no rule to a stylesheet', async ({ page }) => {
    const heard = listen(page);
    const markup = (word: string): string => `"'} * { display: none } </style><img src=x onerror="window.ran='${word}'">`;
    const group = `"> ${markup('group')}`;
    const players = [
        `<li data-player="goku" data-qualified="${escapeHtml(group)}" data-short="${escapeHtml(markup('short'))}"><b>${escapeHtml(markup('name'))}</b> <i data-stat="${escapeHtml(markup('heading'))}">3</i></li>`,
        player('batman', 'Batman'),
    ];
    const settings = `label-player="${escapeHtml(markup('label'))}"`;
    const read = (tag: string) =>
        page.locator(tag).evaluate((host) => {
            const root = host.shadowRoot as ShadowRoot;
            return {
                text: root.querySelector('table')?.textContent ?? '',
                made: root.querySelectorAll('img').length,
                parts: [...root.querySelectorAll('tr[part]')].map((row) => row.getAttribute('part')),
                // Each rule whole, but for the widths: they follow the length of the texts.
                rules: [...root.adoptedStyleSheets, ...root.styleSheets, ...document.styleSheets].map((sheet) =>
                    [...sheet.cssRules].map((rule) => rule.cssText.replace(/[\d.]+rem/g, 'N')),
                ),
                ran: (window as Window & { ran?: string }).ran,
            };
        });

    const plain = [player('goku', 'Goku', 'data-qualified="europa"', ' <i data-stat="Points">3</i>'), player('batman', 'Batman')];
    await open(page, pool(CROSS, plain, []), CROSS);
    const plainCross = await read(CROSS);
    await open(page, pool(STANDINGS, plain, []), STANDINGS);
    const plainStandings = await read(STANDINGS);

    await open(page, pool(CROSS, players, [], settings), CROSS);
    const cross = await read(CROSS);
    await open(page, pool(STANDINGS, players, [], settings), STANDINGS);
    const standings = await read(STANDINGS);

    for (const word of ['name', 'short', 'label']) expect(cross.text).toContain(markup(word));
    for (const word of ['name', 'heading', 'label']) expect(standings.text).toContain(markup(word));
    const swiss = async (list: string[], title: string, rest: string) => {
        const round = `<fieldset data-round="1"><legend>${title}</legend><section data-match="1"><ul><li data-player="goku"></li><li>${rest}</li></ul></section></fieldset>`;
        await open(page, `<klados-swiss-standings><ol data-standings>${list.join('')}</ol>${round}</klados-swiss-standings>`, 'klados-swiss-standings');
        return read('klados-swiss-standings');
    };
    const [usual, marked] = [await swiss(plain, 'Round 1', 'bye'), await swiss(players, escapeHtml(markup('title')), escapeHtml(markup('bye')))];
    for (const word of ['name', 'title', 'bye']) expect(marked.text).toContain(markup(word));
    expect([marked.made, marked.ran, marked.rules.map((rules) => rules.length)]).toEqual([0, undefined, usual.rules.map((rules) => rules.length)]);
    expect(standings.parts).toEqual([`qualified ${group} row`, 'row even']);
    expect([cross.made, standings.made]).toEqual([0, 0]);
    expect([cross.ran, standings.ran]).toEqual([undefined, undefined]);
    expect([cross.rules, standings.rules]).toEqual([plainCross.rules, plainStandings.rules]);
    expect(heard.errors).toEqual([]);
});

test('B4: after a change of the page, the keyboard is on the same link, and the table is not made again', async ({ page }) => {
    const players = [player('goku', 'Goku'), player('batman', 'Batman'), player('pikachu', 'Pikachu')];
    const match = (score: string): string => `<a data-match="1" href="/match/1"><ul>${side('goku', score, true)}${side('batman', '0')}</ul></a>`;
    await open(page, pool(CROSS, players, [match('2')]), CROSS);
    // The row of Goku, the column of Batman.
    const cell = page.locator(`${CROSS} tbody tr`).nth(0).locator(':scope > *').nth(2).locator('a');
    await cell.focus();
    const held = async (): Promise<void> => {
        await rest(page, CROSS);
        await expect(cell).toBeFocused();
        const box = await cell.boundingBox();
        expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThan(10);
    };

    await page
        .locator(`${CROSS} a[data-match] [data-score]`)
        .first()
        .evaluate((score) => score.replaceChildren('3'));
    await held();
    await expect(cell).toContainText('3–0');

    await page.locator(CROSS).evaluate(
        (host, html) => {
            host.innerHTML = html;
        },
        lists(players, [match('4')]),
    );
    await held();
    await expect(cell).toContainText('4–0');

    const made = await page.locator(CROSS).evaluate(
        (host) =>
            new Promise<number>((done) => {
                let count = 0;
                new MutationObserver((records) => {
                    count += records.length;
                }).observe(host.shadowRoot as ShadowRoot, { subtree: true, childList: true, attributes: true, characterData: true });
                let frames = 30;
                const tick = (): void => {
                    if (--frames) requestAnimationFrame(tick);
                    else done(count);
                };
                requestAnimationFrame(tick);
            }),
    );
    expect(made).toBe(0);
});

test.describe('B5: a direct link to a match', () => {
    test.use({ viewport: { width: 390, height: 500 } });

    const NAMES = ['Goku', 'Batman', 'Pikachu', 'Frieren', 'Mario', 'Link', 'Samus', 'Kirby', 'Sonic', 'Zelda', 'Lara', 'Fern', 'Vegeta', 'Stark', 'Ashe', 'Yoshi'];
    // Sonic at home against Zelda: low in the table and far to the right, so both have to be scrolled to.
    const [HOME, AWAY] = [8, 9];

    const body = (): string => {
        const match = `<a data-match="1" id="bout" href="/match/1"><ul>${side(NAMES[HOME] as string, '2', true)}${side(NAMES[AWAY] as string, '1')}</ul></a>`;
        const players = NAMES.map((name) => player(name, name));
        return `<p><a href="#bout">The bout</a></p>${pool(CROSS, players, [match])}<div style="height: 900px"></div>`;
    };

    /** Where the cell of the row of the player written first stands, and where the keyboard is. */
    const sight = (page: Page) =>
        page.locator(CROSS).evaluate(
            (host, [row, column]) => {
                const root = host.shadowRoot as ShadowRoot;
                const line = root.querySelectorAll<HTMLTableRowElement>('tbody tr')[row] as HTMLTableRowElement;
                const cell = line.cells[column + 1] as HTMLTableCellElement;
                const box = cell.getBoundingClientRect();
                const frame = (root.querySelector('.frame') as Element).getBoundingClientRect();
                const name = (line.cells[0] as Element).getBoundingClientRect();
                return {
                    seen: box.left >= name.right - 1 && box.right <= frame.right + 1 && box.top >= -1 && box.bottom <= window.innerHeight + 1,
                    focused: root.activeElement !== null && root.activeElement === cell.querySelector('a'),
                };
            },
            [HOME, AWAY] as const,
        );

    test('B5: a direct link leads to the cell of the player written first, when the page opens and after', async ({ page }) => {
        await serve(page, body(), CROSS);
        await page.goto('/case.html#bout');

        await draw(page, CROSS);

        expect(await sight(page)).toEqual({ seen: true, focused: true });

        for (const time of ['first', 'second']) {
            await page.locator(CROSS).evaluate((host) => {
                const root = host.shadowRoot as ShadowRoot;
                (root.activeElement as HTMLElement | null)?.blur();
                const frame = root.querySelector('.frame') as Element;
                // To the far end: the cell is then under the names.
                frame.scrollLeft = frame.scrollWidth;
                window.scrollTo(0, 0);
            });
            expect(await sight(page), `before the ${time} press`).toEqual({ seen: false, focused: false });

            await page.locator('a[href="#bout"]').click();
            await rest(page, CROSS);

            expect(await sight(page), `after the ${time} press`).toEqual({ seen: true, focused: true });
        }
    });
});

test.describe('the look', () => {
    test.use({ viewport: { width: 700, height: 500 } });

    // The points come first: in a site's own ranking, the first figure is the record.
    const figures = (...values: string[]): string => ['Pts', 'P', 'W', 'D', 'L'].map((figure, index) => ` <span data-stat="${figure}">${values[index]}</span>`).join('');
    const players = [
        player('goku', 'Goku', 'value="1" data-qualified', figures('7', '3', '2', '1', '0')),
        player('batman', 'Batman', 'value="2" data-qualified="europa"', figures('5', '3', '1', '2', '0')),
        player('pikachu', 'Pikachu', 'value="3"', figures('1', '2', '0', '1', '1')),
        player('frieren', 'Frieren', 'value="4"', figures('0', '2', '0', '0', '2')),
    ];
    const match = (id: string, one: string, mine: string, other: string, theirs: string): string =>
        `<section data-match="${id}" ${mine && mine === theirs ? 'data-draw' : ''}><ul>${side(one, mine, mine > theirs)}${side(other, theirs, theirs > mine)}</ul></section>`;
    const matches = [
        match('1', 'goku', '2', 'batman', '1'),
        match('2', 'pikachu', '', 'frieren', ''),
        match('3', 'goku', '1', 'pikachu', '1'),
        match('4', 'batman', '2', 'frieren', '1'),
        match('5', 'goku', '3', 'frieren', '0'),
        match('6', 'batman', '0', 'pikachu', '0'),
    ];

    for (const tag of [CROSS, STANDINGS]) {
        test(`${tag}: 4 players, a few results`, async ({ page, browserName }) => {
            test.skip(browserName !== 'chromium', 'one screenshot, in one browser');

            const rounds = [0, 1, 2].map(
                (round) => `<fieldset data-round="${round + 1}"><legend><h4>Round ${round + 1}</h4></legend>${matches.slice(2 * round, 2 * round + 2).join('')}</fieldset>`,
            );
            await open(page, pool(tag, players, rounds), tag);

            await expect(page.locator(tag)).toHaveScreenshot(`${tag.replace('klados-', '')}.png`);
        });
    }
});

test('B6: a match taken from a drawn table shows in the other view', async ({ page }) => {
    const players = [player('goku', 'Goku'), player('batman', 'Batman')];
    await open(page, pool(CROSS, players, [`<section data-match="1"><ul>${side('goku', '2', true)}${side('batman', '1')}</ul></section>`]), CROSS);
    const drawn = await page.locator(CROSS).innerHTML();
    await open(page, `<${STANDINGS}>${drawn}</${STANDINGS}>`, STANDINGS);

    await expect(page.locator(`${STANDINGS} [data-match]`)).toBeVisible();
});

test('B7: the keyboard never stops on a match that shows in the table', async ({ page }) => {
    const players = [player('goku', 'Goku'), player('batman', 'Batman')];
    const matches = `<a data-match="1" href="/match/1"><ul>${side('goku', '2', true)}${side('batman', '1')}</ul></a>`;
    await open(page, `<${CROSS}><ol data-standings>${players.join('')}</ol>${matches}</${CROSS}>`, CROSS);
    const stops = await page.locator(CROSS).evaluate((host) => {
        const own = host.querySelector<HTMLElement>(':scope > a[data-match]');
        own?.focus();
        return document.activeElement === own;
    });

    expect(stops).toBe(false);
});

test('B8: in a table taller than the window, the headings stay in sight, a change moves nothing, and a cell reached stands below them', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 300 });
    const names = ['Goku', 'Batman', 'Pikachu', 'Frieren', 'Mario', 'Link', 'Samus', 'Kirby', 'Sonic', 'Zelda', 'Lara', 'Fern'];
    const match = `<a data-match="1" id="bout" href="/match/1"><ul>${side('Pikachu', '2', true)}${side('Goku', '1')}</ul></a>`;
    // A short name on three lines: the headings are taller than a row.
    const players = names.map((name) => player(name, name, `data-short="${name === 'Mario' ? 'Mario Super Bros' : name}"`));
    await open(page, `<p><a href="#bout">The bout</a></p>${pool(CROSS, players, [match])}`, CROSS);
    const sight = () =>
        page.locator(CROSS).evaluate((host) => {
            const root = host.shadowRoot as ShadowRoot;
            const frame = root.querySelector('.frame') as Element;
            const top = (selector: string): number => (root.querySelector(selector) as Element).getBoundingClientRect().top;
            const headings = (root.querySelector('thead th') as Element).getBoundingClientRect();
            return {
                headings: Math.abs(headings.top - frame.getBoundingClientRect().top) <= 1,
                scrolled: Math.round(frame.scrollTop),
                clear: top('tbody tr:nth-child(3) a') >= headings.bottom - 1,
            };
        });
    await page.locator(`${CROSS} .frame`).evaluate((frame) => frame.scrollTo(0, frame.scrollHeight));
    const low = await sight();
    expect(low).toMatchObject({ headings: true, clear: false });
    expect(low.scrolled).toBeGreaterThan(100);

    await page
        .locator(`${CROSS} [data-player] > b`)
        .last()
        .evaluate((name) => name.replaceChildren('Stark'));
    await rest(page, CROSS);
    expect(await sight()).toEqual(low);

    await page.locator('a[href="#bout"]').evaluate((link) => (link as HTMLElement).click());
    await rest(page, CROSS);
    expect(await sight()).toMatchObject({ headings: true, clear: true });
});

test('B9: under the standings, the matches of a round share a line, whatever holds them, and a page without rounds has one grid', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 700 });
    const sides = `<ul>${side('goku', '112', true)}${side('batman', '98')}</ul>`;
    const link = (id: string): string => `<a data-match="${id}" href="/match/${id}">${sides}</a>`;
    const match = (id: string, isLink = false): string => (isLink ? `<li>${link(id)}</li>` : `<li data-match="${id}">${sides}</li>`);
    const players = [player('goku', 'Goku'), player('batman', 'Batman')];
    const list = `<ol data-standings>${players.join('')}</ol>`;
    const rows = () =>
        page.locator(STANDINGS).evaluate((host) => {
            const byLine = Map.groupBy(host.querySelectorAll('[data-match]'), (match) => Math.round(match.getBoundingClientRect().top));
            return [...byLine.values()].map((line) => line.map((match) => match.getAttribute('data-match')).join(' '));
        });

    const rounds = `<ol><li data-round="1"><h4>Round 1</h4><ol>${match('1', true)}${match('2', true)}</ol></li></ol><fieldset data-round="2">${link('3')}</fieldset>
        <section data-round="3"><h4>Round 3</h4><div data-match="4"><ul>${side('goku', '1')}${side('batman', '2')}</ul></div></section>`;
    await open(page, `<${STANDINGS}>${list}${rounds}</${STANDINGS}>`, STANDINGS);
    expect(await rows()).toEqual(['1 2', '3', '4']);

    await page.locator(STANDINGS).evaluate((host, html) => host.setHTMLUnsafe(html), `${list}<ol>${match('1')}${match('2', true)}${match('3')}</ol>`);
    await rest(page, STANDINGS);
    expect(await rows()).toEqual(['1 2 3']);
});

const bout = (id: string, one: string, two: string, more = ''): string => `<section data-match="${id}" ${more}><ul>${side(one, '2', true)}${side(two, '1')}</ul></section>`;
const turn = (rank: number, match: string): string => `<fieldset data-round="${rank}"><legend><h4>Round ${rank}</h4></legend>${match}</fieldset>`;
const ranked = (...names: string[]): string[] => names.map((name) => player(name, name));

test('B10: the standings have a tab for every round and for each, one alone keeps the table, and a match outside them stays', async ({ page }) => {
    const three = ranked('Goku', 'Batman', 'Pikachu');
    const matches = [bout('1', 'Goku', 'Batman'), bout('2', 'Goku', 'Pikachu'), bout('3', 'Batman', 'Pikachu')] as const;
    const rounds = [turn(1, matches[0]), turn(2, matches[1]), matches[2]];
    const tabs = page.locator(`${STANDINGS} [part~="rounds"] > button`);
    const shown = () => page.locator('[data-match]:visible').evaluateAll((all) => all.map((match) => match.getAttribute('data-match')).join(' '));
    await open(page, pool(STANDINGS, three, rounds), STANDINGS);
    await expect(tabs).toHaveText(['All', 'Round 1', 'Round 2']);
    const table = await page.locator(`${STANDINGS} table`).textContent();
    expect(await shown()).toBe('1 2 3');
    await tabs.nth(2).click();
    expect([await shown(), await page.locator(`${STANDINGS} table`).textContent()]).toEqual(['2 3', table]);
    await open(page, pool(STANDINGS, three, rounds, 'open-at="2"'), STANDINGS);
    expect(await shown()).toBe('2 3');
    await open(page, pool(STANDINGS, three, [turn(1, matches[0] + matches[1])], 'per-page="1"'), STANDINGS);
    await expect(tabs).toHaveText(['Round 1']);
    expect([await tabs.getAttribute('aria-current'), await shown()]).toEqual(['true', '1']);
    await open(page, pool(STANDINGS, three, [...matches]), STANDINGS);
    await expect(tabs).toHaveCount(0);
});

test('B11: with the table alone, a link to a match leads to the row of its first player, and the tag leaves nothing written behind', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 300 });
    const players = ranked('Goku', 'Batman', 'Pikachu', 'Frieren', 'Mario', 'Link', 'Samus', 'Kirby', 'Sonic', 'Zelda', 'Lara', 'Fern');
    const table = pool(STANDINGS, players, [bout('1', 'Fern', 'Goku', 'id="bout"')], 'show="table"');
    await open(page, `<p><a href="#bout">The bout</a></p>${table}<div style="height: 900px"></div>`, STANDINGS);
    const row = page.locator(`${STANDINGS} tbody tr`).nth(11);
    await expect(page.locator('#bout')).toBeHidden();
    await expect(row).not.toBeInViewport();
    await page.locator('a[href="#bout"]').click();
    await rest(page, STANDINGS);
    await expect(row).toBeInViewport({ ratio: 0.9 });
    const own = await page.locator(STANDINGS).evaluateHandle((host) => [host, ...host.querySelectorAll('*')]);
    await own.evaluate(([host]) => host?.remove());
    await rest(page, STANDINGS);
    expect(await own.evaluate((all) => all.filter((element) => element.matches('[hidden], [style]:not([style=""])')).map((element) => element.outerHTML))).toEqual([]);
});

test('B12: in the standings a width of the site holds without taking the names, and a row height holds in both tables', async ({ page }) => {
    const players = ranked('Goku', 'Princess Zelda');
    const styled = (tag: string, css: string): Promise<void> =>
        open(page, `<style>${tag} { ${css} }</style>${pool(tag, players, [bout('1', 'Goku', 'Princess Zelda')]).replace(' data-standings', '')}`, tag);
    // Figures counted by Klados (no ranking of the site). In a row: rank, name, played, won (the record), drawn, lost.
    const row = page.locator(`${STANDINGS} tbody tr:first-child`);
    for (const [column, at] of Object.entries({ rank: 0, record: 3, stat: 2 })) {
        await styled(STANDINGS, `--robin-standings-${column}-column-width: 9rem`);
        for (const width of [360, 540, 900]) {
            await page.setViewportSize({ width, height: 600 });
            const [name, own] = await row.evaluate((row, at) => [1, at].map((index) => row.children[index]?.getBoundingClientRect().width ?? 0), at);
            expect(name, `${column} at ${width}`).toBeGreaterThanOrEqual(48);
            if (width === 900) expect(Math.round(own as number), column).toBe(144);
        }
    }
    for (const tag of [CROSS, STANDINGS]) {
        await styled(tag, `--${tag.replace('klados-', '')}-row-height: 4rem`);
        const heights = await page.locator(`${tag} tbody tr`).evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().height));
        expect(Math.min(...heights), tag).toBeGreaterThanOrEqual(63.5);
    }
});

test('B13: the cross table gives what a player played to the cell of their row, and takes the widths of the site without hiding the cells', async ({ page }) => {
    const played = (id: string, what: string, rest = ''): string => `<li data-player="${id}" data-played="${what}" ${rest}>${id}</li>`;
    const one = `<section data-match="1"><ul>${played('Goku', 'white', 'data-winner')}${side('Batman', '1')}</ul></section>`;
    const two = `<section data-match="2"><ul>${played('Pikachu', 'home')}<li data-player="Frieren">Frieren</li></ul></section>`;
    const table = pool(CROSS, ranked('Goku', 'Batman', 'Pikachu', 'Frieren'), [one, two]);
    await open(page, `<style>${CROSS} { --robin-crosstable-cell-width: 8rem } ${CROSS}::part(white)::before { content: "W " }</style>${table}`, CROSS);
    const found = await page
        .locator(`${CROSS} [part~="played"]`)
        .evaluateAll((all) => all.map((own) => [own.closest('tr')?.sectionRowIndex, (own.closest('td')?.cellIndex ?? 0) - 1, ...[...own.part].sort()].join(' ')));
    expect(found).toEqual(['0 1 played result white won', '2 3 home played result']);
    await expect(page.locator(`${CROSS} tbody tr`).nth(2).locator(':scope > *').nth(4)).toContainText('To play');
    expect(await page.locator(`${CROSS} [part~="white"]`).evaluate((own) => getComputedStyle(own, '::before').content)).toBe('"W "');
    const widths = await page.locator(`${CROSS} [part~="cell"]`).evaluateAll((cells) => cells.map((cell) => cell.getBoundingClientRect().width));
    for (const width of widths) expect(Math.abs(width - 128)).toBeLessThanOrEqual(2);
    await page.setViewportSize({ width: 390, height: 600 });
    await open(page, `<style>${CROSS} { --robin-crosstable-player-column-width: 40rem }</style>${table}`, CROSS);
    const [name, cell, frame] = await Promise.all(
        [`tbody th`, `tbody tr:first-child > :nth-child(3)`, `.frame`].map((part) => page.locator(`${CROSS} ${part}`).first().boundingBox()),
    );
    expect(cell?.x).toBeGreaterThanOrEqual((name?.x ?? 0) + (name?.width ?? 0) - 1);
    expect((cell?.x ?? 0) + (cell?.width ?? 0)).toBeLessThanOrEqual((frame?.x ?? 0) + (frame?.width ?? 0) + 1);
});

test('B14: the cross table shows all the matches of two players who meet twice, none over another', async ({ page }) => {
    const table = pool(CROSS, ranked('Goku', 'Batman', 'Pikachu'), [bout('1', 'Goku', 'Batman'), bout('2', 'Batman', 'Goku')], 'meetings="2"');
    for (const css of ['', `<style>${CROSS} { --robin-crosstable-row-height: 1.25rem }</style>`]) {
        await open(page, `${css}${table}`, CROSS);
        const boxes = await page.locator(`${CROSS} .stack > *`).evaluateAll((all) => all.map((own, id) => ({ ...own.getBoundingClientRect().toJSON(), id: `${id}` })));
        expect([boxes.length, overlaps(boxes)], css).toEqual([12, []]);
    }
});

test('B15: a figure keeps its images and its links, its name reaches its whole column, and that of a player their row', async ({ page }) => {
    const result = (match: string): string => `<a href="#${match}"><svg viewBox="0 0 2 2"><rect width="2" height="2" /></svg></a>`;
    const figures = (attribute = ''): string =>
        ` <i data-stat="Points">9</i> <i data-stat="Form" ${attribute}>${result('one')} ${result('two')}</i> <a data-stat="Replay" href="#replay">Watch</a>`;
    // Named by the last one alone, and the one before has no form: all three follow.
    const players = [player('goku', 'Goku', '', figures()), player('yamcha', 'Yamcha', 'part="relegated"'), player('batman', 'Batman', '', figures('part="form"'))];
    for (const tag of [CROSS, STANDINGS, 'klados-swiss-standings']) {
        await page.setViewportSize({ width: 200, height: 600 }); // too little for the last figure
        await open(page, `<style>${tag}::part(form) { display: table-cell }</style>${pool(tag, players, [])}`, tag);
        const shown = await page.locator(tag).evaluate((host) => {
            const rows = [...(host.shadowRoot?.querySelectorAll('tr') ?? [])];
            const figures = rows.map((row) => [...row.cells].slice(-2));
            return {
                rows: rows.slice(1).map((row) => row.getAttribute('part')),
                visible: figures.map((cells) => cells.map((cell) => cell.checkVisibility())),
                links: figures[1]?.flatMap((cells) => [...cells.querySelectorAll('a')].map((link) => `${link.hash} ${link.querySelectorAll('svg').length}`)),
            };
        });
        expect(shown.rows, tag).toEqual(['row', 'relegated row even', 'row']);
        if (tag === CROSS) continue;
        expect(shown.visible, tag).toEqual([0, 1, 2, 3].map(() => [true, false]));
        expect(shown.links, tag).toEqual(['#one 1', '#two 1', '#replay 0']);
        const second = page.locator(`${tag} table a[href="#two"]`).first();
        await second.focus();
        await page
            .locator(`${tag} [data-stat="Points"]`)
            .first()
            .evaluate((points) => points.replaceChildren('12'));
        await rest(page, tag);
        await expect(second).toBeFocused();
    }
});
