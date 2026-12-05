import { describe, expect, it } from 'vitest';
import { readPads, readTiles } from './level-files.js';
import { padsFile, square, tilesFile } from './synthetic-level.js';

describe('readTiles', () => {
    it("reads each room's tiles by room number, rooms without tiles included", () => {
        const b = tilesFile([
            [square(0, 0, 10, -5)],
            [],
            [
                square(-20, 30, 4),
                [
                    [1, 2, 3],
                    [4, 5, 6],
                    [7, 8, 9],
                ],
            ],
        ]);
        const rooms = readTiles(b);
        expect(rooms).toHaveLength(3);
        expect(rooms[0]).toEqual([
            [
                { x: 0, y: -5, z: 0 },
                { x: 10, y: -5, z: 0 },
                { x: 10, y: -5, z: 10 },
                { x: 0, y: -5, z: 10 },
            ],
        ]);
        expect(rooms[1]).toEqual([]);
        expect(rooms[2]?.[1]).toEqual([
            { x: 1, y: 2, z: 3 },
            { x: 4, y: 5, z: 6 },
            { x: 7, y: 8, z: 9 },
        ]);
    });

    it('fails loud on a tile type it does not know, and on a file that runs short', () => {
        const b = tilesFile([[square(0, 0, 10)]]);
        const bad = b.slice();
        bad[12] = 1;
        expect(() => readTiles(bad)).toThrow('room 0: tile type 1 at 0xc');
        expect(() => readTiles(b.subarray(0, b.length - 2))).toThrow('runs off the end');
    });
});

describe('readPads', () => {
    it('reads integer pads as integers and float pads as floats', () => {
        expect(
            readPads(
                padsFile([
                    [1, -2, 3],
                    [-400, 50, 6],
                ]),
            ),
        ).toEqual([
            [1, -2, 3],
            [-400, 50, 6],
        ]);
        expect(readPads(padsFile([[1.5, -2.25, 3]], false))).toEqual([[1.5, -2.25, 3]]);
    });

    it('fails loud on a pad past the end of the file', () => {
        const b = padsFile([[1, 2, 3]]);
        expect(() => readPads(b.subarray(0, b.length - 4))).toThrow('pad 0');
    });
});
