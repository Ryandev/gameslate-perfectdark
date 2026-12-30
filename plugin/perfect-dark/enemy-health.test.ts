import { GameStateSchema } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { classifyPdChrs, type PdRawChr } from './actors.js';

const ENEMY = 0x02;
const ALLY = 0x10;
const GUARD = 0x6e;
const LEADER = 0x93;

const chr = (c: Partial<PdRawChr>): PdRawChr => ({
    chrnum: 1,
    actionType: 1,
    bodynum: GUARD,
    hidden: 0,
    chrflags: 0,
    team: ENEMY,
    damage: 0,
    maxDamage: 4,
    propType: 3,
    enabled: true,
    pos: { x: 0, y: 0, z: 0 },
    ...c,
});

const enemiesOf = (c: Partial<PdRawChr>, stageId = 'chicago') =>
    classifyPdChrs([chr(c)], { stageId }).enemies;
const fight = (c: Partial<PdRawChr>, stageId?: string) =>
    enemiesOf(c, stageId).map(({ health, boss }) => ({ health, boss }));
const ordinary = (health: { left: number; full: number } | undefined) => [
    { health, boss: undefined },
];

describe('PEOPLE-04: an enemy’s health on the Map', () => {
    it.each<[string, Partial<PdRawChr>, number, number]>([
        ['unhurt', {}, 50, 50],
        ['hurt', { damage: 1.5 }, 32, 50],
        ['as tough as Joanna, half gone', { damage: 4, maxDamage: 8 }, 50, 100],
        ['with a sliver left, which isn’t none', { damage: Math.fround(3.99) }, 1, 50],
        ['shot dead and not fallen yet', { damage: 9 }, 0, 50],
        /* the script's 230 tenths, as the game multiplies and stores them */
        ['set in tenths', { maxDamage: Math.fround(230 * Math.fround(0.1)) }, 288, 288],
        ['set in tenths, to a whole', { maxDamage: Math.fround(44 * Math.fround(0.1)) }, 55, 55],
    ])('is on the scale of Joanna’s own bar: %s', (_, c, left, full) => {
        expect(fight(c)).toEqual(ordinary({ left, full }));
    });

    it('leaves armour out: full while it lasts, and falling once it is gone', () => {
        expect(fight({ damage: -30 })).toEqual(ordinary({ left: 50, full: 50 }));
        expect(fight({ damage: -0.1 })).toEqual(ordinary({ left: 50, full: 50 }));
        expect(fight({ damage: 0.4 })).toEqual(ordinary({ left: 45, full: 50 }));
    });

    it.each<[string, Partial<PdRawChr>]>([
        ['one with no health to lose', { maxDamage: 0 }],
        ['a damage that is no number', { damage: NaN }],
        ['a full amount that is no number', { maxDamage: NaN }],
        ['an endless full amount', { maxDamage: Infinity }],
        ['one falling from a drug', { damage: 3.9, actionType: 30 }],
        ['one out cold', { damage: 3.9, actionType: 31 }],
        ['one going under', { damage: 3.9, actionType: 32 }],
    ])('shows the enemy with none for %s', (_, c) => {
        expect(fight(c)).toEqual(ordinary(undefined));
    });

    it('has no dead enemy, and no health for a friend', () => {
        expect(enemiesOf({ damage: 4, actionType: 4 })).toEqual([]);
        expect(enemiesOf({ damage: 4, actionType: 5 })).toEqual([]);
        const { enemies, npcs } = classifyPdChrs([chr({ team: ALLY, damage: 2 })], {
            stageId: 'chicago',
        });
        expect(enemies).toEqual([]);
        expect(npcs).toHaveLength(1);
        expect(npcs[0]).not.toHaveProperty('health');
    });

    it('is what the sdk takes', () => {
        const enemies = enemiesOf({ damage: 1.234, maxDamage: 28.0000019 });
        expect(GameStateSchema.shape.enemies.safeParse(enemies).success).toBe(true);
    });
});

describe('PEOPLE-05: a Skedar leader’s bar', () => {
    it('is up in WAR! once he is hurt, not while he is unhurt or in his armour', () => {
        const leader = { bodynum: LEADER };
        expect(fight(leader, 'war')).toEqual(ordinary({ left: 50, full: 50 }));
        expect(fight({ ...leader, damage: -12 }, 'war')).toEqual(ordinary({ left: 50, full: 50 }));
        expect(fight({ ...leader, damage: 2 }, 'war')).toEqual([
            { health: { left: 25, full: 50 }, boss: true },
        ]);
    });

    it('is no other Skedar’s there, and no leader’s elsewhere', () => {
        expect(fight({ bodynum: LEADER, damage: 2 })).toEqual(ordinary({ left: 25, full: 50 }));
        expect(fight({ bodynum: 0x5c, damage: 2 }, 'war')).toEqual(
            ordinary({ left: 25, full: 50 }),
        );
    });

    it('isn’t shown in Skedar Ruins, where his health isn’t what ends the fight', () => {
        expect(fight({ bodynum: LEADER, damage: 2 }, 'skedar_ruins')).toEqual(ordinary(undefined));
        expect(fight({ bodynum: 0x5c, damage: 2 }, 'skedar_ruins')).toEqual(
            ordinary({ left: 25, full: 50 }),
        );
    });
});
