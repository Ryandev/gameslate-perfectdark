import { describe, expect, it } from 'vitest';
import { PyPairSet } from './py-set.js';

describe('PyPairSet', () => {
    it('iterates a set of int pairs in CPython 3.12 order', () => {
        /* list(s) printed by CPython 3.12 after s.add() of these pairs in this order. */
        const s = new PyPairSet();
        for (const [a, b] of [
            [0, 0],
            [1, 0],
            [0, 1],
            [-1, -1],
            [5, 3],
            [2, 2],
            [-3, 4],
        ] as const)
            s.add(a, b);
        expect([...s]).toEqual(PYTHON_ORDER);
    });
});

const PYTHON_ORDER: Array<readonly [number, number]> = [
    [0, 1],
    [-3, 4],
    [-1, -1],
    [0, 0],
    [5, 3],
    [2, 2],
    [1, 0],
];
