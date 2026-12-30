import {
    createEvaluationContext,
    namesMatcher,
    unseenNames,
    variantShuffling,
} from '@mabelguide/sdk';
import { PD_AMMO_TYPES } from './ammo.js';
import { PD_WEAPON_IDS, itemIdsOf } from './ids.js';
import { PD_AMMO_TYPE_COUNT } from './offsets.js';
import { decodePerfectDarkSnapshot, type PerfectDarkRawSnapshot } from './decode.js';
import { describe, expect, it } from 'vitest';
import pack from './pack.js';
import { ITEM_MODELS } from './pictures/item-models.js';

const snapshot: PerfectDarkRawSnapshot = {
    timestamp: 0,
    frame: 0,
    stageNum: 0x09,
    difficulty: 0,
    stageFlags: 0,
    missionsDone: null,
    tickMode: 1,
    inCutscene: 0,
    pauseMode: 0,
    health: 0.5,
    armour: 0.25,
    pos: null,
    thetaDeg: 0,
    roomId: undefined,
    equippedWeaponNum: 0,
    weaponNums: [],
    ammo: null,
    objectiveStatuses: [],
};

describe('perfect-dark pack ↔ decoder', () => {
    it('emits every catalogue counter: health and shield as percents, then ammo by type', () => {
        const state = decodePerfectDarkSnapshot({
            ...snapshot,
            /* a different count for every type, so each counter proves which one it reads */
            ammo: {
                held: Array.from({ length: PD_AMMO_TYPE_COUNT }, (_, type) => 100 + type),
                currentTypes: [-1, -1],
                hands: [],
                ticksPerSecond: 50,
            },
            /* what is thrown is counted only while she has it */
            weaponNums: Object.keys(PD_WEAPON_IDS).map(Number),
        });
        expect(state.counters).toMatchObject({ healthPct: 50, shieldPct: 25 });
        expect(Object.keys(state.counters ?? {}).sort()).toEqual(
            pack.catalogue.counters.map(c => c.id).sort(),
        );
        for (const { type, counter } of PD_AMMO_TYPES)
            expect(state.counters?.[counter], counter).toBe(100 + type);
        /* 120 ticks at 50 a second */
        expect(state.counters?.cloak_seconds).toBe(3);
    });

    it('VALUES-02: the Items page has an Ammo row of every ammo counter, absent types left out', () => {
        expect(pack.catalogue.inventoryLayouts).toContainEqual({
            kind: 'counters',
            id: 'ammo',
            title: 'Ammo',
            counters: [...PD_AMMO_TYPES.map(a => a.counter), 'cloak_seconds'],
            hideMissing: true,
        });
    });

    it("VALUES-04: the Items page shows the shield, which the app's own meters leave out", () => {
        expect(pack.catalogue.inventoryLayouts.map(l => l.id)).toEqual(['joanna', 'ammo']);
        expect(pack.catalogue.inventoryLayouts[0]).toEqual({
            kind: 'counters',
            id: 'joanna',
            title: 'Joanna',
            counters: ['shieldPct'],
            hideMissing: true,
        });
        expect(pack.catalogue.counters.find(c => c.id === 'shieldPct')?.format).toBe('percent');
    });

    it("ROUTES-02: measures by Joanna's height: her eyes, 159 units up, are about 1.6 m", () => {
        expect(159 / pack.world.unitsPerMeter).toBeCloseTo(1.6, 1);
    });

    /* AMMOTYPE_* per weapon number, both functions: read from g_Weapons in the running PAL build
     * (2026-12-23) and matched to invitems.c. Written out, so the table under test can't vouch
     * for itself. The unused hammer's and screwdriver's are left out. */
    const WEAPON_AMMO: Readonly<Record<number, readonly number[]>> = {
        0x02: [1],
        0x03: [1],
        0x04: [1],
        0x05: [1],
        0x06: [1],
        0x07: [1],
        0x08: [10],
        0x09: [10],
        0x0a: [2],
        0x0b: [2],
        0x0c: [2],
        0x0d: [2],
        0x0e: [2],
        0x0f: [4],
        0x10: [4],
        0x11: [4],
        0x12: [4, 11],
        0x13: [5],
        0x14: [15],
        0x15: [4],
        0x16: [6],
        0x17: [11],
        0x18: [8],
        0x19: [8],
        0x1a: [9],
        0x1b: [3],
        0x1c: [19],
        0x1e: [7],
        0x1f: [18],
        0x20: [14],
        0x21: [13],
        0x22: [12],
        0x23: [21],
        0x24: [1],
        0x25: [1],
        0x26: [2],
        0x27: [4],
        0x28: [2],
        0x29: [2],
        0x2a: [4],
        0x2b: [2],
        0x2c: [22],
        0x31: [20],
        0x33: [1],
        0x34: [8],
        0x35: [32],
        0x3d: [24],
        0x3e: [24],
        0x3f: [24],
        0x5a: [2],
    };
    const LABELS: Readonly<Record<number, string>> = {
        1: 'Pistol Ammo',
        2: 'SMG Ammo',
        3: 'Crossbow Bolts',
        4: 'Rifle Ammo',
        5: 'Shotgun Ammo',
        6: 'FarSight Ammo',
        7: 'Grenades',
        8: 'Rockets',
        9: 'Combat Knives',
        10: 'Magnum Ammo',
        11: 'Launcher Rounds',
        12: 'Remote Mines',
        13: 'Proximity Mines',
        14: 'Timed Mines',
        15: 'Reaper Ammo',
        18: 'N-Bombs',
        19: 'Tranquilizer Ammo',
        21: 'Combat Boosts',
        22: 'Psychosis Ammo',
        24: 'Gadgets to Place',
        32: 'ECM Mines',
        20: 'Cloak Seconds',
    };
    const ammoCards = (weaponnum: number, held: number[]) => {
        const state = decodePerfectDarkSnapshot({
            ...snapshot,
            weaponNums: [weaponnum],
            ammo: { held, currentTypes: [-1, -1], hands: [], ticksPerSecond: 60 },
        });
        const cards = pack.catalogue.counters
            .filter(c => !c.id.endsWith('Pct') && state.counters?.[c.id] !== undefined)
            .map(c => ({ label: c.label, count: state.counters?.[c.id] }));
        return { state, cards };
    };
    const noAmmo = Array.from({ length: PD_AMMO_TYPE_COUNT }, () => 0);

    it.each(Object.keys(PD_WEAPON_IDS).map(Number))(
        'VALUES-02: weapon %i alone, empty, shows its own ammo at 0 and no other, never masked',
        weaponnum => {
            const { state, cards } = ammoCards(weaponnum, noAmmo);
            const labels = (WEAPON_AMMO[weaponnum] ?? []).map(type => LABELS[type]);
            expect(cards.map(c => c.label).sort()).toEqual([...labels].sort());
            expect(cards.every(c => c.count === 0)).toBe(true);
            /* the app masks a 0 whose label names an item she doesn't hold (SPOILERS-07) */
            for (const level of ['found', 'left'] as const) {
                const unseen = namesMatcher(
                    unseenNames({
                        catalogue: pack.catalogue,
                        state,
                        ctx: createEvaluationContext(pack.catalogue, state),
                        level,
                        isRevealed: () => false,
                        unvisitedAreas: [],
                    }),
                );
                expect(cards.filter(c => unseen(c.label))).toEqual([]);
            }
        },
    );

    it('VALUES-02: each ammo type’s rounds are counted under its own name', () => {
        const { 20: _time, ...rounds } = LABELS;
        for (const [type, label] of Object.entries(rounds)) {
            const held = noAmmo.map((_, t) => (t === Number(type) ? 7 : 0));
            const weapon = Object.entries(WEAPON_AMMO).find(([, t]) => t.includes(Number(type)));
            const { cards } = ammoCards(Number(weapon?.[0]), held);
            expect(cards.filter(c => c.count !== 0)).toEqual([{ label, count: 7 }]);
        }
    });

    it('VALUES-01: tells the AI a difficulty number with no difficulty as its number', () => {
        const state = decodePerfectDarkSnapshot({ ...snapshot, difficulty: 7 });
        expect(state.difficulty).toBe('difficulty_7');
        expect(pack.describeState?.(state)).toContain('difficulty: difficulty 7');
    });

    it('decodes a variant the pack treats as plain (curated hints apply)', () => {
        expect(variantShuffling(decodePerfectDarkSnapshot(snapshot), pack.catalogue)).toBe('plain');
    });

    it('catalogue items and decoder emittable weapon/gadget ids match 1:1', () => {
        const emittable = new Set(Object.keys(PD_WEAPON_IDS).flatMap(n => itemIdsOf(Number(n))));
        const declared = new Set(pack.catalogue.items.map(i => i.id));
        expect([...declared].filter(id => !emittable.has(id))).toEqual([]);
        expect([...emittable].filter(id => !declared.has(id))).toEqual([]);
    });

    it('INVPICS-01: every item has a picture but those the game itself draws no single model for', () => {
        const items = pack.catalogue.items;
        for (const id of Object.keys(ITEM_MODELS))
            expect(items.find(i => i.id === id)?.icon, id).toBe(id);
        expect(items.filter(i => i.icon === undefined).map(i => i.id)).toEqual([
            'unarmed',
            'watch_laser',
            'disguise_lab',
            'disguise_stewardess',
            'briefcase',
            'hammer',
            'screwdriver',
        ]);
    });

    it('CHARPICS-01: every person and enemy in Ref has a picture but Dr. Caroll, whose would tell', () => {
        const entries = (id: string) =>
            pack.catalogue.reference?.find(s => s.id === id)?.entries ?? [];
        const met = [...entries('people'), ...entries('enemies')];
        expect(met.length).toBeGreaterThan(10);
        expect(met.filter(e => e.icon === undefined).map(e => e.id)).toEqual(['person_caroll']);
        for (const e of met.filter(x => x.icon)) expect(e.icon).toBe(e.id);
    });

    it('classifies live g_ChrSlots into enemies vs allies/civilians and drops dead, hidden, and cloaked chrs', () => {
        const state = decodePerfectDarkSnapshot({
            ...snapshot,
            equippedWeaponNum: 0x0e,
            chrs: [
                {
                    chrnum: 1,
                    actionType: 1,
                    bodynum: 0x6e,
                    hidden: 0,
                    chrflags: 0,
                    team: 0x02,
                    damage: 0,
                    maxDamage: 4,
                    propType: 3,
                    enabled: true,
                    pos: { x: 100.44, y: 20, z: -50.26 },
                    roomId: 12,
                },
                {
                    chrnum: 2,
                    actionType: 1,
                    bodynum: 0x57,
                    headnum: 0x05,
                    hidden: 0,
                    chrflags: 0,
                    team: 0x32,
                    damage: 0,
                    maxDamage: 4,
                    propType: 3,
                    enabled: true,
                    pos: { x: -10, y: 0, z: 30 },
                    roomId: 12,
                },
                {
                    /* Villa Carrington / AF1 attendant: non-ally team but CHRH2FLAG_BLUESIGHT */
                    chrnum: 5,
                    actionType: 1,
                    bodynum: 0x5a,
                    hidden: 0,
                    hidden2: 0x0008,
                    chrflags: 0,
                    team: 0x20,
                    damage: 0,
                    maxDamage: 4,
                    propType: 3,
                    enabled: true,
                    pos: { x: 5, y: 0, z: 15 },
                },
                {
                    /* Disguised Jonathan in Area 51: guard body + enemy team, HEAD_JONATHAN (0x28) */
                    chrnum: 6,
                    headnum: 0x28,
                    actionType: 1,
                    bodynum: 0x58,
                    hidden: 0,
                    chrflags: 0,
                    team: 0x04,
                    damage: 0,
                    maxDamage: 4,
                    propType: 3,
                    enabled: true,
                    pos: { x: 12, y: 0, z: 18 },
                },
                {
                    /* dead guard -> omitted */
                    chrnum: 3,
                    actionType: 5,
                    bodynum: 0x6e,
                    hidden: 0,
                    chrflags: 0,
                    team: 0x02,
                    damage: 0,
                    maxDamage: 4,
                    propType: 3,
                    enabled: true,
                    pos: { x: 1, y: 2, z: 3 },
                },
                {
                    /* cloaked Skedar -> omitted */
                    chrnum: 4,
                    actionType: 1,
                    bodynum: 0x5c,
                    hidden: 0x20000000,
                    chrflags: 0,
                    team: 0x02,
                    damage: 0,
                    maxDamage: 4,
                    propType: 3,
                    enabled: true,
                    pos: { x: 4, y: 5, z: 6 },
                },
            ],
        });
        expect(state.enemies).toEqual([
            {
                id: 'chr_1',
                label: 'dataDyne Guard',
                x: 100.4,
                y: 20,
                z: -50.3,
                roomId: 12,
                health: { left: 50, full: 50 },
            },
        ]);
        expect(state.npcs).toEqual([
            { id: 'chr_2', label: 'Elvis', x: -10, y: 0, z: 30, roomId: 12 },
            { id: 'chr_5', label: 'Carrington', x: 5, y: 0, z: 15 },
            { id: 'chr_6', label: 'Jonathan', x: 12, y: 0, z: 18 },
        ]);
        expect(pack.describeState?.(state)).toContain('holding Laptop Gun');
        expect(pack.describeState?.(state)).toContain('1 active hostile(s) in stage');
        expect(pack.describeState?.(state)).toContain('3 ally/civilian character(s) in stage');
    });
});
