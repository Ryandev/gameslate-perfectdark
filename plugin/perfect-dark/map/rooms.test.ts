import { describe, expect, it } from 'vitest';
import { zipRare } from '../synthetic-rom.js';
import { PER_CORNER, readRooms, type Room } from './rooms.js';
import { backgroundFile, square, type SyntheticRoom } from './synthetic-level.js';

const read = (...rooms: SyntheticRoom[]): Room[] => [
    ...readRooms(backgroundFile(rooms, zipRare), () => true),
];
const TEXTURE_AT = [
    [0, 0],
    [0, 8],
    [16, 8],
    [16, 0],
] as const;

describe('readRooms', () => {
    it("reads a face's place, texture, wraps and colours", () => {
        const [room] = read({
            at: [1000, 20, -300],
            faces: [
                { corners: square(0, 0, 100) },
                {
                    corners: square(0, 0, 100, 5),
                    colour: [255, 51, 0, 102],
                    texture: { id: 0x2a5, wraps: [2, 1], at: TEXTURE_AT, blends: true },
                },
            ],
        });
        expect(room?.number).toBe(1);
        expect(room?.surfaces).toHaveLength(2);
        const { corners, ...how } = room?.surfaces[1] ?? { corners: [] };
        expect(how).toEqual({
            texture: 0x2a5,
            wrapS: 'mirror',
            wrapT: 'clamp',
            blend: true,
            cull: true,
        });
        expect(corners).toHaveLength(6 * PER_CORNER);
        const rgba = [1, 0.2, 0, 0.4];
        expect(corners.slice(0, PER_CORNER)).toEqual([1000, 25, -300, 0, 0, ...rgba]);
        expect(corners.slice(2 * PER_CORNER, 3 * PER_CORNER)).toEqual([
            ...[1100, 25, -200, 16, 8],
            ...rgba,
        ]);
    });

    it('shows no colour brighter than its room is lit', () => {
        const face = { corners: square(0, 0, 100), colour: [255, 128, 0, 255] } as const;
        const colourOf = ([room]: Room[]) => room?.surfaces[0]?.corners.slice(5, 8) ?? [];
        const [red = 0, green = 0, blue] = colourOf(read({ light: 51, faces: [face] }));
        expect(red).toBeCloseTo(0.2);
        expect(green).toBeCloseTo(0.1, 2);
        expect(blue).toBe(0);
        expect(colourOf(read({ light: 255, faces: [face] }))[0]).toBe(1);
    });

    it('reads only the rooms asked for', () => {
        const file = backgroundFile(
            [1, 2, 3].map(() => ({ faces: [{ corners: square(0, 0, 100) }] })),
            zipRare,
        );
        expect([...readRooms(file, () => true, new Set([2]))].map(r => r.number)).toEqual([2]);
    });
});
