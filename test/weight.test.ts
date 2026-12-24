import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';

const weight = (file: string): number => gzipSync(readFileSync(new URL(`../dist/${file}`, import.meta.url)), { level: 9 }).length;

test('B6: the engine weighs at most 13.25 kB gzipped', () => {
    const bytes = weight('core.js');

    assert.ok(bytes <= 13250, `${bytes} bytes`);
});

test('B6: the view alone weighs at most 2.6 kB gzipped', () => {
    const bytes = weight('single/bracket.js');

    assert.ok(bytes <= 2600, `${bytes} bytes`);
});
