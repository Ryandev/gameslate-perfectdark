import { describe, expect, it } from 'vitest';
import { readCounterView } from '@mabelguide/sdk';
import { ammoCount, ammoCounters, PD_AMMO_COUNTERS, type PdRawAmmo } from './ammo.js';
import { PD_STRUCT_OFFSETS_514BF7A as O } from './offsets.js';
import { decodePerfectDarkSnapshot, type PerfectDarkRawSnapshot } from './decode.js';

const PISTOL = 1;
const RIFLE = 4;
const DEVASTATOR = 0x0b;
const CLOAK = 0x14;

/* A SuperDragon in the right hand: rifle rounds on its first function, grenades on its second.
 * The left hand holds nothing, with a last gun's rounds still in its slot. */
const held: number[] = Array.from({ length: 33 }, () => 0);
held[PISTOL] = 40;
held[RIFLE] = 200;
held[DEVASTATOR] = 5;
const superdragon: PdRawAmmo = {
    held,
    currentTypes: [RIFLE, DEVASTATOR],
    hands: [
        { inUse: true, loaded: [30, 6] },
        { inUse: false, loaded: [900, 900] },
    ],
    ticksPerSecond: 60,
};

describe('VALUES-02: the rounds Joanna carries', () => {
    it('VALUES-02: counts the rounds loaded in her hands with those in reserve, as the game does', () => {
        expect(ammoCount(superdragon, RIFLE)).toBe(230);
        expect(ammoCount(superdragon, DEVASTATOR)).toBe(11);
        expect(ammoCount(superdragon, PISTOL)).toBe(40);
    });

    it('VALUES-02: counts both guns of a pair', () => {
        const pair = {
            held,
            currentTypes: [PISTOL, -1],
            hands: [
                { inUse: true, loaded: [8, 0] },
                { inUse: true, loaded: [3, 0] },
            ],
            ticksPerSecond: 60,
        };
        expect(ammoCount(pair, PISTOL)).toBe(51);
    });

    it('VALUES-02: shows a type she has rounds of or a weapon for, and no other', () => {
        expect(ammoCounters(superdragon, new Set(['superdragon', 'dy357']))).toEqual({
            ammo_pistol: 40,
            ammo_magnum: 0,
            ammo_rifle: 230,
            ammo_devastator: 11,
        });
    });

    it("VALUES-02: gives the cloaking device's time in seconds, rounded up, while she has it", () => {
        const seconds = (ticks: number, ticksPerSecond: number | null, item = 'cloaking_device') =>
            ammoCounters(
                {
                    ...superdragon,
                    held: held.map((n, t) => (t === CLOAK ? ticks : n)),
                    ticksPerSecond,
                },
                new Set([item]),
            ).cloak_seconds;
        expect(seconds(1800, 60)).toBe(30);
        expect(seconds(1801, 60)).toBe(31);
        expect(seconds(1500, 50)).toBe(30);
        expect(seconds(0, 60)).toBe(0);
        const inHand = {
            held,
            currentTypes: [CLOAK, -1],
            hands: [{ inUse: true, loaded: [600, 0] }],
            ticksPerSecond: 60,
        };
        expect(ammoCounters(inHand, new Set(['cloaking_device'])).cloak_seconds).toBe(10);
        expect(seconds(1800, 60, 'falcon2')).toBeUndefined();
        expect(seconds(1800, null)).toBeUndefined();
    });
});

/* AMMOTYPE_* of what is thrown or used up, and the item each is (constants.h, invitems.c) */
const THROWN = [
    ['grenade', 0x07, 'ammo_grenade'],
    ['combat_knife', 0x09, 'ammo_knife'],
    ['remote_mine', 0x0c, 'ammo_remote_mine'],
    ['proximity_mine', 0x0d, 'ammo_proximity_mine'],
    ['timed_mine', 0x0e, 'ammo_timed_mine'],
    ['nbomb', 0x12, 'ammo_nbomb'],
    ['combat_boost', 0x15, 'ammo_boost'],
] as const;

describe('VALUES-06: grenades, mines and the like, as the game lists and counts them', () => {
    const NONE = held.map(() => 0);
    const withLeft = (type: number, reserve: number, inHand: number | null): PdRawAmmo => ({
        held: NONE.map((n, t) => (t === type ? reserve : n)),
        currentTypes: [inHand === null ? PISTOL : type, -1],
        hands: [{ inUse: true, loaded: [inHand ?? 0, 0] }],
        ticksPerSecond: 60,
    });
    const shown = (ammo: PdRawAmmo, items: string[], counter: string) => {
        const counters = ammoCounters(ammo, new Set(items));
        const declared = PD_AMMO_COUNTERS.find(c => c.id === counter);
        if (!declared) throw new Error(`no counter ${counter}`);
        const state = decodePerfectDarkSnapshot(inStage);
        const reading = readCounterView(declared, { ...state, counters });
        return reading.kind === 'shown' ? reading.view.text : reading.kind;
    };

    it.each(THROWN)('counts the %s in hand with the rest', (item, type, counter) => {
        expect(shown(withLeft(type, 2, 1), [item], counter)).toBe('3');
        expect(shown(withLeft(type, 2, null), [item], counter)).toBe('2');
    });

    it.each(THROWN)('shows no %s before Joanna has it, whatever the count', (_, type, counter) => {
        expect(shown(withLeft(type, 2, null), ['falcon2'], counter)).toBe('unread');
    });

    it.each(['remote_mine', 'proximity_mine', 'timed_mine'] as const)(
        'says every %s is used once they are, for the game keeps it listed',
        mine => {
            const [, type, counter] = THROWN.find(([item]) => item === mine) ?? THROWN[0];
            expect(shown(withLeft(type, 0, 0), [mine], counter)).toBe('All used');
            expect(shown(withLeft(type, 0, 0), ['falcon2'], counter)).toBe('unread');
        },
    );

    it('still counts an empty gun as 0', () => {
        expect(shown(withLeft(PISTOL, 0, 0), ['falcon2'], 'ammo_pistol')).toBe('0');
    });
});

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
    equippedWeaponNum: 0x12,
    weaponNums: [0x12],
    ammo: superdragon,
    objectiveStatuses: [],
};
const ammoIn = (over: Partial<PerfectDarkRawSnapshot>) =>
    Object.entries(decodePerfectDarkSnapshot({ ...inStage, ...over }).counters ?? {}).filter(
        ([id]) => id.startsWith('ammo_'),
    );

/* the hands sit between the player's hands offset and the gunctrl that follows them (types.h) */
it('VALUES-02: two hands fill the player struct up to gunctrl, as the probe placed them', () => {
    expect(O.player.hands + 2 * O.hand.size).toBe(O.player.gunctrl_weaponnum);
});

describe('VALUES-02: where ammo is read', () => {
    it.each([
        ['in a stage', {}],
        ['paused', { pauseMode: 1 }],
        ['in a cutscene', { inCutscene: 1 }],
    ])('VALUES-02: is shown %s', (_, over) => {
        expect(ammoIn(over)).toEqual([
            ['ammo_pistol', 40],
            ['ammo_rifle', 230],
            ['ammo_devastator', 11],
        ]);
    });

    /* unread is left out, never nought */
    it.each([
        ['on the title', { stageNum: 0 }],
        ['in the front-end menus', { stageNum: 0x5a }],
        ['while a stage loads', { tickMode: 0 }],
        ['before the player struct is read', { ammo: null }],
        ['while the weapons list is unread', { weaponNums: null }],
    ])('VALUES-02: is left out %s', (_, over) => {
        expect(ammoIn(over)).toEqual([]);
    });
});
