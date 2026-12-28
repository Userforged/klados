import { expect, test } from '@playwright/test';
import { rounds, write } from './brackets.js';
import { listen, open, rest } from './page.ts';

const side = (id: string, attributes = ''): string => `<li data-player="${id}" ${attributes}>${id}</li>`;
const pool = (tag: string): string => `<${tag}><section data-match="1"><ul>${side('Goku', 'data-winner')}${side('Batman')}</ul></section></${tag}>`;

/** Each view, with something to draw, and the box of its shadow root the drawing stands in. */
const views: readonly [tag: string, body: string, frame: string][] = [
    ['klados-single-classic', write(rounds(4)), '.frame'],
    ['klados-double-classic', write(rounds(4), '', 'klados-double-classic'), '.frame'],
    ['klados-single-circle', write(rounds(4), '', 'klados-single-circle'), '.room'],
    ['klados-robin-crosstable', pool('klados-robin-crosstable'), '.frame'],
    ['klados-robin-standings', pool('klados-robin-standings'), '.frame'],
];

for (const [tag, body, frame] of views) {
    for (const [what, content] of [
        ['a drawn tag', body],
        ['a tag with nothing to draw', `<${tag}><p>Nobody yet</p></${tag}>`],
    ] as const) {
        test(`B4: ${tag}: what is added to ${what} shows, its title included`, async ({ page }) => {
            await page.setViewportSize({ width: 600, height: 1200 }); // the whole circle, and what stands below it
            const heard = listen(page);
            await open(page, content, tag);

            await page.locator(tag).evaluate((host) => {
                host.insertAdjacentHTML('afterbegin', '<h2 id="title">Kame House Cup</h2>');
                host.insertAdjacentHTML('beforeend', '<p id="note">Frieren rests</p>');
                host.append(document.createComment('a server may write one'), ' A bare word');
            });
            await rest(page, tag);

            const added = page.locator(`${tag} :is(#title, #note)`);
            for (const element of await added.all()) {
                await expect(element).toBeInViewport();
                const written = await element.evaluate((element) => element.getAttributeNames().filter((name) => !['id', 'style', 'hidden'].includes(name)));
                expect(written).toEqual([]);
            }
            await expect(added).toHaveCount(2);
            await expect(page.locator(tag), 'a bare text too').toContainText('A bare word', { useInnerText: true });
            if (content === body) {
                const [title, view, note] = await Promise.all([
                    page.locator('#title').boundingBox(),
                    page.locator(`${tag} ${frame}`).boundingBox(),
                    page.locator('#note').boundingBox(),
                ]);
                expect((title?.y ?? 0) + (title?.height ?? 0), 'the title above the view').toBeLessThanOrEqual((view?.y ?? 0) + 1);
                expect(note?.y ?? 0, 'the rest below it').toBeGreaterThanOrEqual((view?.y ?? 0) + (view?.height ?? 0) - 1);
            }
            expect(heard.errors).toEqual([]);
        });
    }
}
