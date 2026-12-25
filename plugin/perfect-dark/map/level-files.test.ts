import { describe, expect, it } from 'vitest';
import { readPads, readTiles, readWalkTiles, readWaypoints } from './level-files.js';
import {
    DEADLY,
    DOWN_ONLY,
    flagged,
    FLOOR,
    FROM_ONLY,
    ON_LIFT,
    padsFile,
    square,
    tilesFile,
    WAITS_FOR_LIFT,
    wall,
    waypointsFile,
} from './synthetic-level.js';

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
                { x: 0, y: -5, z: 10 },
                { x: 10, y: -5, z: 10 },
                { x: 10, y: -5, z: 0 },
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

describe('readWalkTiles', () => {
    it('tells ground from walls, and neither from a floor that kills', () => {
        const floor = square(0, 0, 10);
        const rooms = readWalkTiles(
            tilesFile([
                [
                    flagged(floor, FLOOR),
                    flagged(floor, 0x0001),
                    flagged(floor, 0x0002),
                    wall([0, 0], [10, 0]),
                ],
                [flagged(floor, FLOOR | DEADLY), flagged(floor, 0x0008)],
            ]),
        );
        expect(rooms.map(tiles => tiles.map(t => t.kind))).toEqual([
            ['floor', 'floor', 'floor', 'wall'],
            ['other', 'other'],
        ]);
    });
});

describe('readWaypoints', () => {
    const PADS = [
        [1, 2, 3],
        [10, 20, 30],
        [100, 200, 300],
    ] as const;

    it('reads where each stands, its room, its lift, and the ways on that can be taken', () => {
        const file = waypointsFile(PADS, [
            { pad: 2, room: 5, ways: [1 | DOWN_ONLY] },
            { pad: 0, room: 0x3ff, padFlags: ON_LIFT, ways: [0 | FROM_ONLY, 1] },
            { pad: 1, padFlags: WAITS_FOR_LIFT, ways: [] },
        ]);
        expect(readWaypoints(file)).toEqual([
            { at: [100, 200, 300], room: 5, lift: false, ways: [{ to: 1, drop: true }] },
            { at: [1, 2, 3], room: 0x3ff, lift: true, ways: [{ to: 1, drop: false }] },
            { at: [10, 20, 30], room: 0, lift: true, ways: [] },
        ]);
    });

    it('reads none from a file without any, and refuses a pad or a way that is not there', () => {
        expect(readWaypoints(padsFile(PADS))).toEqual([]);
        expect(() => readWaypoints(waypointsFile(PADS, [{ pad: 0, ways: [3] }]))).toThrow(
            'waypoint 0 leads to no waypoint 3',
        );
        const file = waypointsFile(PADS, [{ pad: 0, ways: [] }]);
        const view = new DataView(file.buffer);
        view.setUint32(view.getUint32(8), 9);
        expect(() => readWaypoints(file)).toThrow('waypoint 0 stands on no pad 9');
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
