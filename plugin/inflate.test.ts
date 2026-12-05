import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { inflateRaw } from './inflate.js';

describe('inflateRaw', () => {
    /* text compresses to dynamic blocks, a short run to fixed ones, level 0 to stored ones */
    const text = new TextEncoder().encode(
        'the quick brown fox jumps over the lazy dog. '.repeat(100),
    );
    const noise = Uint8Array.from({ length: 20_000 }, (_, i) => (i * 2654435761) >>> 24);
    it.each([
        ['dynamic', text, 9],
        ['fixed', new Uint8Array([1, 2, 3, 1, 2, 3, 1, 2, 3]), 9],
        ['stored', noise, 0],
        ['mixed', noise, 6],
    ])('unpacks %s blocks as zlib packed them', (_kind, data, level) => {
        expect(inflateRaw(deflateRawSync(data, { level }))).toEqual(data);
    });

    it('refuses block type 3', () => {
        expect(() => inflateRaw(new Uint8Array([0x07]))).toThrow('block type 3');
    });
});
