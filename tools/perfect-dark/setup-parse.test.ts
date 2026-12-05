import { describe, expect, it } from 'vitest';
import { pySplitLines } from '../py/py-text.js';
import { parseHexDefines, parseObjectiveHeaders, parseStageFlags } from './setup-parse.js';

const SETUP = `#define OBJ_DISK 0x0a
#define CHR_BOSS 0x10
#define STAGEFLAG_DISK_TAKEN 0x00000100
#define STAGEFLAG_1 0x2
#define STAGEFLAG_DISK_TAKEN 0x00000400

tag(OBJ_DISK, 1),
weapon(0x0100, MODEL_DISK, PAD_X_0001, OBJFLAG_NONE),
chr(0x0000, CHR_BOSS, PAD_X_0002, BODY_DD_GUARD, HEAD_RANDOM),
beginobjective(0, L_EAR_045, (DIFFBIT_A | DIFFBIT_SA))
    complete_flags(STAGEFLAG_DISK_TAKEN)
endobjective
beginobjective(1, L_EAR_046, (DIFFBIT_PD))
    collect_obj(OBJ_DISK)
endobjective
ai_disk:
    if_chr_dead(CHR_BOSS, /*goto*/ 0x06)
    set_stage_flag(STAGEFLAG_DISK_TAKEN)
    goto_pad(PAD_X_0002) room(ROOM_X_0003)
endlist
`;

const defs = { objs: parseHexDefines(SETUP, 'OBJ') };

describe('setup*.c parsing', () => {
    it('reads defines; a redefined stage flag keeps its first position, and numeric names keep file order', () => {
        expect(defs.objs).toEqual(new Map([['OBJ_DISK', 0x0a]]));
        expect([...parseStageFlags(SETUP)]).toEqual([
            ['disk_taken', 0x400],
            ['1', 2],
        ]);
    });

    it('reads objective headers', () => {
        expect(parseObjectiveHeaders(SETUP)).toEqual([
            { index: '0', langId: 'L_EAR_045', bank: 'EAR', diffBits: '(DIFFBIT_A | DIFFBIT_SA)' },
            { index: '1', langId: 'L_EAR_046', bank: 'EAR', diffBits: '(DIFFBIT_PD)' },
        ]);
    });
});

describe('Python semantics', () => {
    it('splits lines like str.splitlines()', () => {
        expect(pySplitLines('a\r\nb\rc\n')).toEqual(['a', 'b', 'c']);
        expect(pySplitLines('')).toEqual([]);
    });
});
