import { expect, test } from '@playwright/test';
import { ask, open, rest } from './page.ts';

const SWISS = 'klados-swiss-standings';
const side = (id: string, score = '', attributes = ''): string => `<li data-player="${id}" ${attributes}><b>${id}</b> <span data-score>${score}</span></li>`;
const match = (id: number, one: string, other = '', attributes = ''): string => `<a data-match="${id}" id="m${id}" href="/match/${id}" ${attributes}><ul>${one}${other}</ul></a>`;
const round = (rank: number | string, ...matches: string[]): string => `<fieldset data-round="${rank}"><legend><h4>Round ${rank}</h4></legend>${matches.join('')}</fieldset>`;
const ROUNDS = [
    round(1, match(1, side('Goku', '2', 'data-winner'), side('Batman', '1'))),
    round(1, match(2, side('Pikachu', '1'), side('Frieren', '1'), 'data-draw'), match(3, side('Mario', '', 'data-winner'), '<li>bye</li>')),
    round(2, match(4, side('Goku', '2', 'data-winner'), side('Pikachu', '0')), match(5, side('Frieren', '1'), side('Mario', '0'))),
    round(3),
].join('');
const swiss = (content = ROUNDS, attributes = ''): string => `<${SWISS} aria-label="Stage" qualified-wins="2" eliminated-losses="1" ${attributes}>${content}</${SWISS}>`;

test('B1: a row holds the record, who is through and one cell per rank of round', async ({ page, browserName }) => {
    await open(page, swiss(), SWISS);

    const rows = await page.locator(`${SWISS} tbody tr`).evaluateAll((all) =>
        (all as HTMLTableRowElement[]).map((row) => {
            const [, name, record, ...rounds] = [...row.cells];
            const fate = record?.part[1] ?? '-';
            return [name?.textContent?.trim(), record?.firstChild?.textContent, fate, ...rounds.map((cell) => cell.querySelectorAll('.stack > *').length)].join(' ');
        }),
    );

    expect(rows.join('; ')).toBe(
        'Goku 2–0–0 record-qualified 1 1 0; Mario 1–0–0 - 1 1 0; Frieren 0–0–1 - 1 1 0; Batman 0–1–0 record-eliminated 1 0 0; Pikachu 0–1–1 record-eliminated 1 1 0',
    );
    if (browserName === 'chromium') await expect(page.locator(SWISS)).toHaveScreenshot('swiss-standings.png');
});

test('B2: every match and player shows or is in a round the buttons reach, and nothing stays hidden once the tag lets go', async ({ page }) => {
    const list = `<ol data-standings><li data-player="Goku"><b>Goku</b></li><li data-player="Goku"><b>Vegeta</b></li></ol><ol data-standings><li data-player="Zelda"><b>Zelda</b></li></ol>`;
    const faults =
        match(6, side('Goku'), side('Batman')) + round('final', match(7, side('Goku'), side('Mario'))) + round(2, match(8, side('Batman')), match(8, side('Link'), side('Link')));
    for (const settings of ['', 'show="table"', 'show="rounds"', 'show="rounds table" per-page="1"', 'open-at="nowhere" points="3"']) {
        await open(page, swiss(list + ROUNDS + faults, settings), SWISS);
        const look = () =>
            page.locator(SWISS).evaluate((host) => {
                const table = host.shadowRoot?.querySelector('table');
                const lost = [...host.querySelectorAll<HTMLElement>('[data-match], [data-player]:not([data-match] *)')].filter((own) => {
                    const isListed = own.dataset.match
                        ? table?.querySelector(`a[href="${own.getAttribute('href')}"]`)
                        : host.getAttribute('show') === 'rounds' || table?.textContent.includes(own.textContent);
                    return !isListed && !own.getBoundingClientRect().height && !own.closest('[data-round][hidden="until-found"]');
                });
                return {
                    lost: lost.map((own) => own.outerHTML),
                    on: [...host.querySelectorAll('[data-round]')].flatMap((own, index) => (own.hasAttribute('hidden') ? [] : [index])),
                };
            });
        const seen = new Set<number>();
        for (const way of ['out', 'in', 'right', 'right']) {
            await ask(page, way, SWISS);
            const { lost, on } = await look();
            expect(lost, `${settings} ${way}`).toEqual([]);
            if (way !== 'out') for (const index of on) seen.add(index);
        }
        expect(seen.size, settings).toBe(await page.locator(`${SWISS} [data-round]`).count());

        for (const leaving of ['remove', 'replaceChildren'] as const) {
            const own = await page.locator(SWISS).evaluateHandle((host) => [host, [...host.querySelectorAll('*')]] as const);
            await own.evaluate(([host], leaving) => host[leaving](), leaving);
            await rest(page, SWISS);
            const left = await own.evaluate(([, all]) => all.filter((element) => element.matches('[hidden], [style]:not([style=""])')).map((element) => element.outerHTML));
            expect(left, `${settings} ${leaving}`).toEqual([]);
            await own.evaluate(([host]) => host.isConnected || document.body.append(host));
            await ask(page, 'in', SWISS);
        }
    }
});

test('B3: a change of the page keeps the round and the focus, and a link to a hidden match shows it', async ({ page }) => {
    await open(page, `<a href="#m1">The opener</a>${swiss()}`, SWISS);
    const second = page.locator(`${SWISS} [part~="round"]`).nth(1);
    await second.press('Enter');
    await page.locator('fieldset #m4 li:first-child [data-score]').evaluate((score) => score.replaceChildren('3'));
    await rest(page, SWISS);
    await expect(second).toBeFocused();
    await expect(page.locator('fieldset #m4')).toBeVisible();
    await expect(page.locator('fieldset #m1')).toBeHidden();
    await page.locator('a[href="#m1"]').click();
    await rest(page, SWISS);
    await expect(page.locator('fieldset #m1')).toBeInViewport();
});

test('B4: a result carries what its player played, beside the rank of the opponent, and the points stand in large before the name', async ({ page }) => {
    const played = (id: string, what: string, score: string, attributes = '') => side(id, score, `data-played="${what}" ${attributes}`);
    const matches = [
        match(1, played('Goku', 'ryu', '2', 'data-winner'), played('Batman', 'chun li', '1')),
        match(2, played('Mario', 'ken', ''), side('Frieren')),
        match(3, played('Zelda', 'ken', '2', 'data-winner'), '<li data-rank="149">Link</li>'),
    ];
    await open(
        page,
        `<style>${SWISS}::part(ryu)::before { content: "R" }</style>${swiss(round(1, ...matches), 'points="3 1 0" large-record opponent="rank" score-separator=":"')}`,
        SWISS,
    );

    const rows = await page.locator(`${SWISS} tbody tr`).evaluateAll((all) =>
        (all as HTMLTableRowElement[]).map((row) => {
            const result = row.querySelector('.rival + .wide');
            const drawn = result && getComputedStyle(result, '::before').content;
            return [
                row.cells[1]?.firstChild?.textContent,
                row.cells[2]?.textContent?.trim(),
                row.querySelector('.rival')?.firstChild?.textContent,
                result?.part,
                drawn,
                result?.textContent,
                result?.querySelector('[part="winner"]')?.textContent,
            ].join(', ');
        }),
    );

    expect(rows).toEqual([
        '3, Goku, 3, result won played ryu, "R", 2:1, 2',
        '3, Zelda, 149, result won played ken, none, W, ',
        '0, Batman, 1, result lost played chun li, none, 1:2, 2',
        '0, Mario, 3, result played ken, none, , ',
        '0, Frieren, 3, , , , ',
    ]);
});

test('B5: a width set by the site never takes the room of the names', async ({ page }) => {
    const list = `<ol data-standings><li data-player="Goku"><b>Goku</b> <i data-stat="Points">6</i> <i data-stat="Buchholz">9</i></li></ol>`;
    for (const column of ['round', 'stat', 'record', 'rank']) {
        await open(page, `<style>${SWISS} { --swiss-standings-${column}-column-width: 9rem }</style>${swiss(list + ROUNDS)}`, SWISS);
        for (const width of [360, 540, 720, 900]) {
            await page.setViewportSize({ width, height: 600 });
            const name = await page.locator(`${SWISS} thead .name`).evaluate((cell) => cell.getBoundingClientRect().width);
            expect(name, `${column} at ${width}`).toBeGreaterThanOrEqual(48);
        }
    }
});

test('B6: a tab for every round and for each says which one shows, in the words of the page, and the rounds go before the table on request', async ({ page }) => {
    const titled = '<fieldset data-round="4" id="last"><legend data-short="Last"><h4><small>Sunday</small> <a href="/4">The end</a></h4></legend></fieldset>';
    await open(page, swiss(ROUNDS + titled, 'open-at="4" label-out="Every one"'), SWISS);
    const look = () =>
        page.locator(SWISS).evaluate((host) => {
            const root = host.shadowRoot as ShadowRoot;
            const tabs = [...root.querySelectorAll('[part~="rounds"] > button')];
            return {
                tabs: tabs.map((tab) => tab.textContent),
                inside: tabs.at(-1)?.querySelectorAll('a, h4').length,
                on: tabs.filter((tab) => tab.ariaCurrent && tab.part.contains('current')).map((tab) => tab.textContent),
                shown: [...host.querySelectorAll<HTMLElement>('[data-round]:not([hidden])')].map(({ dataset }) => dataset.round).join(''),
                heading: root.querySelector('thead th:last-child [aria-hidden]')?.textContent,
                order: [...root.children].filter((part) => part.matches('.frame, [part~="rounds"]')).map((part) => part.localName + part.className),
            };
        });
    const tabs = ['Every one', 'Round 1', 'Round 2', 'Round 3', 'Sunday The end'];
    expect(await look()).toEqual({ tabs, inside: 0, on: ['Round 2'], shown: '2', heading: 'Last', order: ['divframe', 'divrounds'] });

    for (const [rank, on, shown] of [
        [4, 'Sunday The end', '4'],
        [9, 'Sunday The end', '4'],
    ] as const) {
        await page.locator(SWISS).evaluate((host, rank) => (host as HTMLElement & { showRound(rank: number): void }).showRound(rank), rank);
        expect(await look()).toMatchObject({ on: [on], shown });
    }
    await page.locator(SWISS).evaluate((host) => host.setAttribute('show', 'rounds table'));
    await rest(page, SWISS);
    expect(await look()).toMatchObject({ on: ['Sunday The end'], order: ['divrounds', 'divframe'] });
    await page.locator(`${SWISS} [part~="out"]`).click();
    expect(await look()).toMatchObject({ on: ['Every one'], shown: '11234' });
});

test('B7: a round shows page by page, and a link, a new size or a match that leaves keeps every match within reach', async ({ page }) => {
    const pages = round(1, match(1, side('Goku'), side('Mario'))) + round(2, ...[11, 12, 13, 14, 15].map((id) => match(id, side('Goku'), side('Batman'))));
    await open(page, `<a href="#m15">The last one</a>${swiss(pages, 'open-at="13" per-page="2 3"')}`, SWISS);
    const shown = async () => [
        await page.locator(`${SWISS} [part~="shown"]`).textContent(),
        await page.locator('fieldset [data-match]:visible').evaluateAll((all) => all.map(({ id }) => id).join()),
    ];
    const press = (part: string, index = 0) => page.locator(`${SWISS} [part~="${part}"]`).nth(index).click();
    expect(await shown()).toEqual(['3–4 of 5', 'm13,m14']);
    const own = await page.addStyleTag({ content: '[data-match] { inline-size: 100%; block-size: 80px }' });
    await page.locator('fieldset #m13').click({ trial: true }); // no match of another page stands over it
    await own.evaluate((style) => style.parentNode?.removeChild(style));

    await press('down');
    expect(await shown()).toEqual(['5–5 of 5', 'm15']);
    await ask(page, 'down', SWISS);
    expect(await shown()).toEqual(['5–5 of 5', 'm15']);
    await page.locator('fieldset #m14').evaluate((own) => own.remove());
    await rest(page, SWISS);
    expect(await shown()).toEqual(['3–4 of 4', 'm13,m15']);
    await press('size', 1);
    expect(await shown()).toEqual(['1–3 of 4', 'm11,m12,m13']);

    await press('round', 0);
    await expect(page.locator(`${SWISS} [part~="pager"]`)).toBeHidden();
    await page.getByText('The last one').click();
    await rest(page, SWISS);
    expect(await shown()).toEqual(['4–4 of 4', 'm15']);
    await press('out');
    await expect(page.locator('fieldset [data-match]:visible')).toHaveCount(5);
});
