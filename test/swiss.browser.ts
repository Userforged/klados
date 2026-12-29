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

test('B1: a row holds the record, the sign and one cell per rank of round', async ({ page, browserName }) => {
    await open(page, swiss(), SWISS);

    const rows = await page.locator(`${SWISS} tbody tr`).evaluateAll((all) =>
        (all as HTMLTableRowElement[]).map((row) => {
            const [, name, record, ...rounds] = [...row.cells];
            const sign = row.querySelector('[part^=sign]')?.getAttribute('part') ?? '-';
            return [name?.textContent?.trim(), record?.firstChild?.textContent, sign, ...rounds.map((cell) => cell.querySelectorAll('.stack > *').length)].join(' ');
        }),
    );

    expect(rows.join('; ')).toBe(
        'Goku 2–0–0 sign-qualified 1 1 0; Mario 1–0–0 - 1 1 0; Frieren 0–0–1 - 1 1 0; Batman 0–1–0 sign-eliminated 1 0 0; Pikachu 0–1–1 sign-eliminated 1 1 0',
    );
    if (browserName === 'chromium') await expect(page.locator(SWISS)).toHaveScreenshot('swiss-standings.png');
});

test('B2: every match and player shows or is in a round the buttons reach, and nothing stays hidden once the tag lets go', async ({ page }) => {
    const list = `<ol data-standings><li data-player="Goku"><b>Goku</b></li><li data-player="Goku"><b>Vegeta</b></li></ol><ol data-standings><li data-player="Zelda"><b>Zelda</b></li></ol>`;
    const faults =
        match(6, side('Goku'), side('Batman')) + round('final', match(7, side('Goku'), side('Mario'))) + round(2, match(8, side('Batman')), match(8, side('Link'), side('Link')));
    for (const settings of ['', 'show="table"', 'show="rounds"', 'open-at="nowhere" points="3"']) {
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
    await ask(page, 'in', SWISS);
    const right = page.locator(`${SWISS} [data-move="right"]`);
    await right.press('Enter');
    await page.locator('fieldset #m4 li:first-child [data-score]').evaluate((score) => score.replaceChildren('3'));
    await rest(page, SWISS);
    await expect(right).toBeFocused();
    await expect(page.locator('fieldset #m4')).toBeVisible();
    await expect(page.locator('fieldset #m1')).toBeHidden();
    await page.locator('a[href="#m1"]').click();
    await rest(page, SWISS);
    await expect(page.locator('fieldset #m1')).toBeInViewport();
});
