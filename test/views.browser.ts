import { expect, test } from '@playwright/test';
import { rounds, write } from './brackets.js';
import { open, rest } from './page.ts';

const side = (id: string, attributes = ''): string => `<li data-player="${id}" ${attributes}>${id}</li>`;
const pool = (tag: string): string => `<${tag}><section data-match="1"><ul>${side('Goku', 'data-winner')}${side('Batman')}</ul></section></${tag}>`;

/** Each view, with something to draw, and the box of its shadow root the drawing stands in. */
const views: readonly [tag: string, body: string, frame: string][] = [
    ['klados-single-classic', write(rounds(4)), '.frame'],
    ['klados-double-classic', write(rounds(4), '', 'klados-double-classic'), '.frame'],
    ['klados-single-circle', write(rounds(4), '', 'klados-single-circle'), '.room'],
    ['klados-robin-crosstable', pool('klados-robin-crosstable'), '.frame'],
    ['klados-robin-standings', pool('klados-robin-standings'), '.frame'],
    ['klados-swiss-standings', pool('klados-swiss-standings'), '.frame'],
];

for (const [tag, body, frame] of views) {
    test(`B4: ${tag}: what is added to it shows, the title above the view and the rest below, or with nothing drawn`, async ({ page }) => {
        await page.setViewportSize({ width: 600, height: 1200 }); // the whole circle, and what stands below it
        const add = async (): Promise<void> => {
            await page.locator(tag).evaluate((host) => {
                host.insertAdjacentHTML('afterbegin', '<h2 id="title">Kame House Cup</h2>');
                host.insertAdjacentHTML('beforeend', '<p id="note">Frieren rests</p>');
                host.append(document.createComment('a server may write one'));
            });
            await rest(page, tag);
            for (const id of ['#title', '#note']) await expect(page.locator(id)).toBeInViewport();
        };
        await open(page, `<${tag}></${tag}>`, tag);
        await add();

        await open(page, body, tag);
        await add();
        const [title, view, note] = await Promise.all(['#title', `${tag} ${frame}`, '#note'].map((part) => page.locator(part).boundingBox()));
        expect((title?.y ?? 0) + (title?.height ?? 0)).toBeLessThanOrEqual((view?.y ?? 0) + 1);
        expect(note?.y ?? 0).toBeGreaterThanOrEqual((view?.y ?? 0) + (view?.height ?? 0) - 1);
    });

    test(`B5: ${tag}: a match that hides costs nothing to a long page around it`, async ({ page }) => {
        await open(page, `${body}<div>${'<i>-</i>'.repeat(8000)}</div>`, tag);
        const spent = await page
            .locator(`${tag} [data-match]`)
            .first()
            .evaluate((match) => {
                const { offsetHeight: _before } = document.body;
                const start = performance.now();
                match.toggleAttribute('hidden');
                const { offsetHeight: _after } = document.body;
                return performance.now() - start;
            });
        expect(spent).toBeLessThan(500); // two seconds when a rule asks every parent of the page what it holds
    });
}
