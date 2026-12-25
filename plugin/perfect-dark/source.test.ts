import { describe, expect, it } from 'vitest';
import { PD_STRUCT_OFFSETS_514BF7A as O } from './offsets.js';
import { readChrSlots } from './source.js';
import { PROPFLAG_ENABLED } from './pickups.js';
import { fakePdProcess } from './fake-pd.js';

const BASE = 0x100000n;

describe('readChrSlots', () => {
    it('reads active g_ChrSlots entries, and of Joanna’s own slot her team, though it has no model', () => {
        const chrSlotsSym = BASE;
        const numChrSlotsSym = BASE + 0x10n;
        const slotsBase = BASE + 0x100n;
        const prop0 = BASE + 0x1000n;
        const propJoanna = BASE + 0x1100n;
        const p = fakePdProcess(BASE, 0x1400, new Map());

        p.ptr(chrSlotsSym, slotsBase);
        p.i32(numChrSlotsSym, 3);

        /* slot 0: active guard */
        const s0 = slotsBase;
        p.i16(s0 + BigInt(O.chrdata.chrnum), 7);
        p.i8(s0 + BigInt(O.chrdata.actiontype), 1);
        p.i16(s0 + BigInt(O.chrdata.bodynum), 0x6e);
        p.ptr(s0 + BigInt(O.chrdata.prop), prop0);
        p.ptr(s0 + BigInt(O.chrdata.model), 0x200000n);
        p.u8(s0 + BigInt(O.chrdata.team), 0x02);
        p.f32(s0 + BigInt(O.chrdata.damage), 1.5);
        p.f32(s0 + BigInt(O.chrdata.maxdamage), 4);
        p.i16(s0 + BigInt(O.chrdata.floorroom), 5);

        const p0 = prop0;
        p.u8(p0 + BigInt(O.prop.type), 3);
        p.u8(p0 + BigInt(O.prop.flags), PROPFLAG_ENABLED);
        p.f32(p0 + BigInt(O.prop.pos + 0), 120);
        p.f32(p0 + BigInt(O.prop.pos + 4), 10);
        p.f32(p0 + BigInt(O.prop.pos + 8), -40);
        p.i16(p0 + BigInt(O.prop.rooms), 9);

        /* slot 1: Joanna's own prop -> skipped */
        const s1 = s0 + BigInt(O.chrdata.size);
        p.i16(s1 + BigInt(O.chrdata.chrnum), 0);
        p.ptr(s1 + BigInt(O.chrdata.prop), propJoanna);
        p.u8(s1 + BigInt(O.chrdata.team), 0x32);

        /* slot 2: unused chrnum = -1 -> skipped */
        const s2 = s1 + BigInt(O.chrdata.size);
        p.i16(s2 + BigInt(O.chrdata.chrnum), -1);

        const reader = p.memory;

        expect(readChrSlots(reader, chrSlotsSym, numChrSlotsSym, propJoanna)).toEqual({
            joannaTeam: 0x32,
            chrs: [
                {
                    chrnum: 7,
                    headnum: 0,
                    actionType: 1,
                    bodynum: 0x6e,
                    hidden: 0,
                    hidden2: 0,
                    chrflags: 0,
                    team: 0x02,
                    damage: 1.5,
                    maxDamage: 4,
                    propType: 3,
                    enabled: true,
                    pos: { x: 120, y: 10, z: -40 },
                    roomId: 9,
                },
            ],
        });
    });
});
