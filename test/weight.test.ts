import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';

const weight = (file: string): number => gzipSync(readFileSync(new URL(`../dist/${file}`, import.meta.url)), { level: 9 }).length;

test('B6: the engine weighs at most 8 kB gzipped', () => {
    const bytes = weight('core.js');

    assert.ok(bytes <= 8000, `${bytes} bytes`);
});

test('B6: the drawing alone weighs at most 1.75 kB gzipped', () => {
    const bytes = weight('single/bracket.js');

    assert.ok(bytes <= 1750, `${bytes} bytes`);
});
