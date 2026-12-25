import { describe, expect, it } from 'vitest';
import { zipRare } from '../synthetic-rom.js';
import { withoutCeilings } from './ceilings.js';
import { readWalkTiles } from './level-files.js';
import {
    backgroundFile,
    flagged,
    FLOOR,
    square,
    tilesFile,
    type SyntheticRoom,
    type SyntheticTile,
} from './synthetic-level.js';

const HIGH = 300;
/** A tile over the room's ground with its back up, as the game winds a ceiling. */
const over = square(0, 0, 200, HIGH).reverse();
/* rooms count from 1: the first of a tiles file is none */
const kindsOf = (tiles: readonly SyntheticTile[], room: SyntheticRoom): string[] =>
    withoutCeilings(readWalkTiles(tilesFile([[], tiles])), () =>
        backgroundFile([room], zipRare),
    ).flatMap(all => all.map(t => t.kind));
const ROOM = [flagged(square(0, 0, 200), FLOOR), flagged(over, FLOOR)];

describe('withoutCeilings', () => {
    it('HEIGHTS-03: takes a ceiling the game marks as floor for none: a room draws it from below only', () => {
        const faces = [{ corners: square(0, 0, 200) }, { corners: over }];
        expect(kindsOf(ROOM, { faces })).toEqual(['floor', 'other']);
        /* nor does something drawn from above at another height make one ground */
        const shelf = { corners: square(0, 0, 200, HIGH - 40) };
        expect(kindsOf(ROOM, { faces: [...faces, shelf] })).toEqual(['floor', 'other']);
    });

    it('HEIGHTS-03: keeps a catwalk wound as a ceiling is, that its room draws from above', () => {
        const top = { corners: square(0, 0, 200, HIGH) };
        expect(kindsOf(ROOM, { faces: [{ corners: over }, top] })).toEqual(['floor', 'floor']);
        expect(kindsOf(ROOM, { faces: [{ corners: over, bothSides: true }] })).toEqual([
            'floor',
            'floor',
        ]);
    });

    it('finds a walkway’s top however the room draws it', () => {
        const top = { corners: square(0, 0, 200, HIGH) };
        for (const how of [{ singly: true }, { seeThrough: true }, {}])
            expect(
                kindsOf(ROOM, {
                    faces: [{ corners: over }, { corners: over, ...how }, { ...top, ...how }],
                }),
                JSON.stringify(how),
            ).toEqual(['floor', 'floor']);
        /* and one list's faces seen from both sides don't make the next one's so */
        const both = { corners: square(400, 0, 200, HIGH), bothSides: true };
        expect(kindsOf(ROOM, { faces: [both, { corners: over }] })).toEqual(['floor', 'other']);
    });

    it('finds the drawn faces where their room stands', () => {
        const at = [1000, 50, -400] as const;
        const top = { corners: square(-1000, 400, 200, HIGH - 50) };
        expect(kindsOf(ROOM, { at, faces: [top] })).toEqual(['floor', 'floor']);
        expect(kindsOf(ROOM, { faces: [top] })).toEqual(['floor', 'other']);
    });

    it('reads no drawn room where no tile has its back up', () => {
        const rooms = readWalkTiles(tilesFile([[flagged(square(0, 0, 200), FLOOR)]]));
        const unread = (): Uint8Array => {
            throw new Error('the background was read');
        };
        expect(withoutCeilings(rooms, unread)).toEqual(rooms);
    });
});
