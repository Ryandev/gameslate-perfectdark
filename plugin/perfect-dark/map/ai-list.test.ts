import { describe, expect, it } from 'vitest';
import { scanAiList } from './ai-list.js';
import { aiList } from './synthetic-level.js';

const END = [0x00, 0x04];
const setStageFlag = (flag: number) => [
    0x00,
    0xa1,
    flag >>> 24,
    (flag >> 16) & 0xff,
    (flag >> 8) & 0xff,
    flag & 0xff,
];
/* 0x0015 try_attack…: attack flags (2 bytes), then an entity the flags say is a pad or a chr */
const aimAt = (flags: number, entity: number) => [
    0x00,
    0x15,
    0,
    flags,
    entity >> 8,
    entity & 0xff,
    0,
];
/* 0x005b if_chr_in_room: chr, type (0 room, 2 pad), room or pad, label */
const inRoom = (chr: number, type: number, v: number) => [
    0x00,
    0x5b,
    chr,
    type,
    v >> 8,
    v & 0xff,
    0,
];
/* 0x0102 set_lights_state: a room, or 10000 + a pad */
const lights = (v: number) => [0x01, 0x02, v >> 8, v & 0xff, 0, 0, 0, 0, 0, 0, 0];
/* 0x00b5 print: a string, ended by a zero byte */
const print = (text: string) => [0x00, 0xb5, ...[...text].map(c => c.charCodeAt(0)), 0];

/* 0x006a give_object_to_chr: a tag, a chr */
const give = (tag: number, chr: number) => [0x00, 0x6a, tag, chr];

describe('scanAiList', () => {
    it('tells the props a list gives to someone from those it only names', () => {
        const { objs, given } = scanAiList(aiList(give(0x2a, 0xf8), END), 0);
        expect({ objs, given }).toEqual({ objs: [0x2a], given: [0x2a] });
    });

    it('collects the flags a list sets and what its commands name, by their sibling operands', () => {
        const b = aiList(
            setStageFlag(0x00000800),
            aimAt(0x08, 300),
            aimAt(0x04, 7),
            inRoom(2, 0, 41),
            inRoom(3, 2, 77),
            lights(12),
            lights(10_123),
            print('ignore this 0x00a1 text'),
            setStageFlag(0x00000800),
            END,
            setStageFlag(0x1000),
        );
        expect(scanAiList(b, 0)).toEqual({
            flags: [0x800],
            objs: [],
            chrs: [7, 2, 3],
            pads: [300, 77, 123],
            rooms: [41, 12],
            given: [],
        });
    });

    it('keeps both characters of a command that names two', () => {
        /* 0x001a: two chr operands; a map keyed by role kept only one */
        expect(scanAiList(aiList([0x00, 0x1a, 5, 9, 0], END), 0).chrs).toEqual([5, 9]);
    });

    it('starts where it is told', () => {
        const b = aiList(setStageFlag(1), END, setStageFlag(2), END);
        expect(scanAiList(b, 8).flags).toEqual([2]);
    });

    it('fails loud on an unknown command or a list with no end', () => {
        expect(() => scanAiList(aiList([0x0f, 0xff], END), 0)).toThrow(
            'unknown AI command 0xfff at 0x0',
        );
        expect(() => scanAiList(aiList(setStageFlag(1)), 0)).toThrow('never ends');
        expect(() => scanAiList(aiList([0x00, 0xb5, 0x41]), 0)).toThrow('print at 0x0 never ends');
    });
});
