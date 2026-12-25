import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';

const weight = (file: string): number => gzipSync(readFileSync(new URL(`../dist/${file}`, import.meta.url)), { level: 9 }).length;

test('B6: the engine weighs at most 15.75 kB gzipped', () => {
    const bytes = weight('core.js');

    assert.ok(bytes <= 15750, `${bytes} bytes`);
});

test('B6: the single drawing alone weighs at most 2.6 kB gzipped', () => {
    const bytes = weight('single/classic.js');

    assert.ok(bytes <= 2600, `${bytes} bytes`);
});

test('B6: the double drawing alone weighs at most 3.1 kB gzipped', () => {
    const bytes = weight('double/classic.js');

    assert.ok(bytes <= 3100, `${bytes} bytes`);
});

test('B6: the circle alone weighs at most 7.75 kB gzipped', () => {
    const bytes = weight('single/circle.js');

    assert.ok(bytes <= 7750, `${bytes} bytes`);
});
