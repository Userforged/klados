import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';

const dist = new URL('../dist/', import.meta.url);
const views = ['single', 'double', 'robin', 'swiss'].flatMap((format) =>
    readdirSync(new URL(`../src/${format}/`, import.meta.url))
        .filter((file) => file.endsWith('.ts'))
        .map((file) => `${format}/${file.replace(/ts$/, 'js')}`),
);

test('B1: the only scripts of the package are the views, each without any import', () => {
    const scripts = readdirSync(dist, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.js'));
    const importing = scripts.filter((file) => /\bimport\b\s*[\w${}*("'`]|\bfrom\s*["']/.test(readFileSync(new URL(file, dist), 'utf8')));

    assert.deepEqual(scripts.sort(), views.sort());
    assert.deepEqual(importing, []);
});

const ceilings: Record<string, number> = {
    'single/classic.js': 20000,
    'double/classic.js': 20500,
    'single/circle.js': 11100,
    'robin/crosstable.js': 6500,
    'robin/standings.js': 6000,
    'swiss/standings.js': 11700,
};

for (const view of views) {
    const ceiling = ceilings[view] ?? 0;
    test(`B2: ${view} weighs at most ${ceiling / 1000} kB gzipped`, () => {
        const bytes = gzipSync(readFileSync(new URL(view, dist)), { level: 9 }).length;

        assert.ok(bytes <= ceiling, `${bytes} bytes`);
    });
}
