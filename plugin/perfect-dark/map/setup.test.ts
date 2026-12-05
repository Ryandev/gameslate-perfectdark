import { describe, expect, it } from 'vitest';
import { readStageSetup } from './setup.js';
import {
    aiList,
    beginObjective,
    chr,
    completeFlags,
    destroyObject,
    endObjective,
    enterRoom,
    placedObject,
    setupFile,
    tag,
} from './synthetic-level.js';

const OBJFLAG_ASSIGNEDTOCHR = 0x4000;

describe('readStageSetup', () => {
    const props = [
        placedObject(5),
        tag(0x10, -1),
        tag(0x11, 2),
        tag(0x12, 2),
        placedObject(0, OBJFLAG_ASSIGNEDTOCHR),
        chr({ chrnum: 3, pad: 44, body: 0x0a, spawnflags: 0x0800, team: 0x10 }),
        placedObject(-1),
        tag(0x13, -1),
        beginObjective(0),
        destroyObject(0x10),
        enterRoom(12),
        endObjective(),
        completeFlags(0x40),
        beginObjective(1),
        completeFlags(0x80),
        endObjective(),
    ];

    it("places each tag on its prop's pad, counting from the tag as the game does", () => {
        const setup = readStageSetup(setupFile({ props }));
        /* 0x11 → a character's held object, 0x13 → an object with no pad: neither has one */
        expect([...setup.tagPads]).toEqual([
            [0x10, 5],
            [0x12, 44],
        ]);
    });

    it('reads objectives, only what lies between their begin and end', () => {
        expect(readStageSetup(setupFile({ props })).objectives).toEqual([
            { index: 0, objs: [0x10], rooms: [12], completeFlags: [] },
            { index: 1, objs: [], rooms: [], completeFlags: [0x80] },
        ]);
    });

    it('reads characters', () => {
        expect(readStageSetup(setupFile({ props })).chrs).toEqual([
            { chrnum: 3, pad: 44, body: 0x0a, spawnflags: 0x0800, team: 0x10 },
        ]);
    });

    it("finds the spawn pad past the intro's other commands, or none", () => {
        /* intro command 4 is two words long: its argument, 0, is no spawn command */
        expect(
            readStageSetup(
                setupFile({
                    intro: [
                        [4, 99],
                        [0, 9, 0],
                    ],
                    props,
                }),
            ).spawnPad,
        ).toBe(9);
        expect(readStageSetup(setupFile({ intro: [[4, 0]], props })).spawnPad).toBeUndefined();
    });

    it('reads the AI lists in file order, whatever the order of the table', () => {
        const flag = (n: number) => aiList([0x00, 0xa1, 0, 0, 0, n], [0x00, 0x04]);
        const setup = readStageSetup(
            setupFile({ props, aiLists: [flag(1), flag(2)], tableOrder: [1, 0] }),
        );
        expect(setup.aiLists.map(l => l.flags)).toEqual([[1], [2]]);
    });

    it('fails loud on a props command it cannot size', () => {
        expect(() => readStageSetup(setupFile({ props: [[0x05]] }))).toThrow(
            'unknown props command 0x5 at 0x24',
        );
    });
});
