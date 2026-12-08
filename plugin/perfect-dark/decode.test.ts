import { evaluate } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { decodePerfectDarkSnapshot, type PerfectDarkRawSnapshot } from './decode.js';

/* Joanna in Chicago holding the reprogrammer (0x37) and a Falcon 2 (0x02). */
const inStage: PerfectDarkRawSnapshot = {
    timestamp: 0,
    frame: 0,
    stageNum: 0x1d,
    difficulty: 0,
    stageFlags: 0,
    tickMode: 1,
    inCutscene: 0,
    pauseMode: 0,
    health: 1,
    armour: 0,
    pos: null,
    thetaDeg: 0,
    roomId: undefined,
    equippedWeaponNum: 0x02,
    weaponNums: [0x02, 0x37],
    objectiveStatuses: [],
};

describe('what Joanna holds', () => {
    it.each([
        ['in a stage', {}],
        ['paused', { pauseMode: 1 }],
        ['in a cutscene', { inCutscene: 1 }],
    ])('is read %s', (_, over) => {
        const s = decodePerfectDarkSnapshot({ ...inStage, ...over });
        expect(s.inventory).toEqual(['falcon2', 'reprogrammer']);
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
        expect(evaluate({ has: 'reprogrammer' }, s)).toBe('unknown');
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
