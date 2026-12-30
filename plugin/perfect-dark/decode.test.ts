import { evaluate } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { decodePerfectDarkSnapshot, type PerfectDarkRawSnapshot } from './decode.js';
import pack from './pack.js';

/* Joanna in Chicago holding the reprogrammer (0x36) and a Falcon 2 (0x02). */
const inStage: PerfectDarkRawSnapshot = {
    timestamp: 0,
    frame: 0,
    stageNum: 0x1d,
    difficulty: 0,
    stageFlags: 0,
    missionsDone: null,
    tickMode: 1,
    inCutscene: 0,
    pauseMode: 0,
    health: 1,
    armour: 0,
    pos: null,
    thetaDeg: 0,
    roomId: undefined,
    equippedWeaponNum: 0x02,
    weaponNums: [0x02, 0x36],
    ammo: null,
    objectiveStatuses: [],
};

describe('what Joanna holds', () => {
    it.each([
        ['in a stage', {}],
        ['paused', { pauseMode: 1 }],
        ['in a cutscene', { inCutscene: 1 }],
    ])('is read %s', (_, over) => {
        const s = decodePerfectDarkSnapshot({ ...inStage, ...over });
        expect(s.inventory).toEqual(['falcon2', 'data_uplink']);
        expect(s.equipped).toBe('falcon2');
    });

    /* The player struct there is stale or half built: its weapons aren't Joanna's, so unread, not empty. */
    it.each([
        ['on the title', { stageNum: 0 }],
        ['in the front-end menus', { stageNum: 0x5a }],
        ['while a stage loads', { tickMode: 0 }],
        ['before the player struct is read', { equippedWeaponNum: null, weaponNums: null }],
    ])('is left out %s', (_, over) => {
        const s = decodePerfectDarkSnapshot({ ...inStage, ...over });
        expect(s).not.toHaveProperty('inventory');
        expect(s).not.toHaveProperty('equipped');
        expect(evaluate({ has: 'data_uplink' }, s)).toBe('unknown');
    });
});

describe('the camera Joanna sends ahead', () => {
    it.each([
        ['Chicago', 0x1d, 'bombspy', 'BombSpy'],
        ["Mr. Blonde's Revenge", 0x37, 'bombspy', 'BombSpy'],
        ['the Air Base', 0x27, 'drugspy', 'DrugSpy'],
        ['Defection', 0x30, 'eyespy', 'CamSpy'],
    ])('VALUES-03: goes by the name it has in %s', (_, stageNum, id, label) => {
        const s = decodePerfectDarkSnapshot({
            ...inStage,
            stageNum,
            weaponNums: [0x2e],
            equippedWeaponNum: 0x2e,
        });
        expect([s.inventory, s.equipped]).toEqual([[id], id]);
        expect(pack.catalogue.items.find(i => i.id === id)?.label).toBe(label);
    });
});

describe('the health and shield bars', () => {
    it('are read in a stage', () => {
        const s = decodePerfectDarkSnapshot({ ...inStage, health: 0.75, armour: 0.5 });
        expect(s.counters).toEqual({ healthPct: 75, shieldPct: 50 });
        /* contract 4: the counters only, no `stats` copy */
        expect(s).not.toHaveProperty('stats');
    });

    /* Regression: before the player struct was read they showed 100% health and 0% shield. */
    it.each([
        ['on the title', { stageNum: 0 }],
        ['in the front-end menus', { stageNum: 0x5a }],
        ['while a stage loads', { tickMode: 0 }],
        ['before the player struct is read', { health: null, armour: null }],
    ])('are left out %s', (_, over) => {
        const s = decodePerfectDarkSnapshot({ ...inStage, ...over });
        expect(s).not.toHaveProperty('counters');
        expect(s).not.toHaveProperty('stats');
    });
});

/* the maintainer, 2026-12-17: "If someone has hacked the game, we should be as authentic to the
 * game memory data as we can" */
describe("VALUES-01: a hacked game's values, shown as the game holds them", () => {
    it.each([
        ['health past a full bar', { health: 2.5, armour: 0.5 }, { healthPct: 250, shieldPct: 50 }],
        ['a shield past a full bar', { health: 1, armour: 4 }, { healthPct: 100, shieldPct: 400 }],
        ['negative health', { health: -0.25, armour: 0 }, { healthPct: -25, shieldPct: 0 }],
        /* a float that is no number can't be sent: that bar alone is left out */
        ['an infinite health, without it', { health: Infinity, armour: 0.5 }, { shieldPct: 50 }],
        ['a NaN shield, without it', { health: 0.75, armour: NaN }, { healthPct: 75 }],
    ])('shows %s', (_, over, counters) => {
        const s = decodePerfectDarkSnapshot({ ...inStage, ...over });
        expect(s).not.toBeNull();
        expect(s.counters).toEqual(counters);
    });

    it('shows a position far outside any level', () => {
        const s = decodePerfectDarkSnapshot({
            ...inStage,
            pos: { x: 90_000, y: -50_000, z: 1e6 },
            thetaDeg: 90,
        });
        expect(s.position).toMatchObject({ x: 90_000, y: -50_000, z: 1e6, headingDeg: 90 });
    });

    it('leaves out a position that is no number, keeping the rest', () => {
        const s = decodePerfectDarkSnapshot({ ...inStage, pos: { x: NaN, y: 0, z: 0 } });
        expect(s.position).toBeNull();
        expect(s.equipped).toBe('falcon2');
    });

    it('shows a difficulty number with no difficulty raw, never as Agent, keeping the rest', () => {
        const s = decodePerfectDarkSnapshot({ ...inStage, difficulty: 7 });
        expect(s.difficulty).toBe('difficulty_7');
        expect(s.locationId).toBe('chicago');
        expect(s.equipped).toBe('falcon2');
    });

    it('leaves out a difficulty that was not read, never reading it as Agent', () => {
        const s = decodePerfectDarkSnapshot({ ...inStage, difficulty: null });
        expect(s).not.toHaveProperty('difficulty');
        expect(s.locationId).toBe('chicago');
    });

    it('leaves out the stage flags of a build without g_StageFlags, not all clear', () => {
        expect(decodePerfectDarkSnapshot({ ...inStage, stageFlags: null }).flags).toEqual({});
    });
});

describe("PDREF-02: the save's completed missions", () => {
    /* the first four solo stages done, the rest not */
    const done = Array.from({ length: 21 }, (_, i) => i < 4);

    it.each([
        ['in a stage', {}],
        ['paused', { pauseMode: 1 }],
        ['in a cutscene', { inCutscene: 1 }],
        ['in the Carrington Institute hub', { stageNum: 0x26 }],
        ['on the title', { stageNum: 0 }],
        ['in the front-end menus', { stageNum: 0x5a }],
        ['while a stage loads', { tickMode: 0 }],
    ])('are read %s, one flag per solo stage', (_, over) => {
        const flags = decodePerfectDarkSnapshot({ ...inStage, ...over, missionsDone: done }).flags;
        expect(flags['done-defection']).toBe(true);
        expect(flags['done-villa']).toBe(true);
        expect(flags['done-chicago']).toBe(false);
        expect(flags['done-skedar_ruins']).toBe(false);
        expect(Object.keys(flags).filter(f => f.startsWith('done-'))).toHaveLength(21);
    });

    /* no file chosen yet, or a build without g_GameFile: unknown, not "none done" */
    it('are left out while no save is read', () => {
        const s = decodePerfectDarkSnapshot({ ...inStage, missionsDone: null });
        expect(Object.keys(s.flags).filter(f => f.startsWith('done-'))).toEqual([]);
        expect(evaluate({ flag: 'done-defection' }, s)).toBe('unknown');
    });
});
