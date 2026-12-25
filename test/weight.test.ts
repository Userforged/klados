import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';

const weight = (file: string): number => gzipSync(readFileSync(new URL(`../dist/${file}`, import.meta.url)), { level: 9 }).length;

test('B6: the engine weighs at most 14.75 kB gzipped', () => {
    const bytes = weight('core.js');

    assert.ok(bytes <= 14750, `${bytes} bytes`);
});

test('B6: the single drawing alone weighs at most 2.5 kB gzipped', () => {
    const bytes = weight('single/bracket.js');

    assert.ok(bytes <= 2500, `${bytes} bytes`);
});

test('B6: the double drawing alone weighs at most 3 kB gzipped', () => {
    const bytes = weight('double/bracket.js');

    assert.ok(bytes <= 3000, `${bytes} bytes`);
});
