import { describe, expect, it } from 'vitest';
import { classifyPdChrs, type PdRawChr } from './actors.js';

/* the teams and marks are the setup files' (src/setups/, src/include/constants.h) */
const ALLY = 0x10;
const ENEMY = 0x02;
const NONCOMBAT = 0x80;
const STAFF = 0x20;
const JOANNA_IN_THE_INSTITUTE = 0x32;
const BLUE_SIGHT = 0x0008;

const person = (c: Partial<PdRawChr>): PdRawChr => ({
    chrnum: 1,
    headnum: 0x0d,
    actionType: 1,
    bodynum: 0x6e,
    hidden: 0,
    hidden2: 0,
    chrflags: 0,
    team: ENEMY,
    damage: 0,
    maxDamage: 4,
    propType: 3,
    enabled: true,
    pos: { x: 0, y: 0, z: 0 },
    ...c,
});

function shown(c: Partial<PdRawChr>, joannaTeam: number | undefined = ALLY, stageId = 'chicago') {
    const { enemies, npcs } = classifyPdChrs([person(c)], { joannaTeam, stageId });
    return [...enemies.map(e => `enemy ${e.label}`), ...npcs.map(n => `friend ${n.label}`)];
}

describe('PEOPLE-01: friend and foe as the game’s own sight has them', () => {
    it('shows the Institute’s people as friends, on whichever of her teams there', () => {
        const at = (c: Partial<PdRawChr>) => shown(c, JOANNA_IN_THE_INSTITUTE);
        expect(at({ bodynum: 0x5a, team: STAFF })).toEqual(['friend Carrington']);
        expect(at({ bodynum: 0x8f, team: STAFF })).toEqual(['friend CI Technician']);
        expect(at({ bodynum: 0x8e, team: ENEMY })).toEqual(['friend CI Technician']);
        /* the holo-training's guards are on none of them */
        expect(at({ bodynum: 0x92, team: 0x01 })).toEqual(['enemy CI Soldier']);
    });

    it('elsewhere shows the same teams as enemies', () => {
        expect(shown({ bodynum: 0x6e, team: STAFF })).toEqual(['enemy dataDyne Guard']);
        expect(shown({ bodynum: 0x8e, team: ENEMY })).toEqual(['enemy CI Technician']);
    });

    it('shows whoever the sight is blue on, or is on her team, as a friend', () => {
        expect(shown({ team: ENEMY, hidden2: BLUE_SIGHT })).toEqual(['friend dataDyne Guard']);
        expect(shown({ team: ALLY }, undefined)).toEqual(['friend dataDyne Guard']);
    });

    it('shows a guard who isn’t alerted yet as the enemy he is', () => {
        expect(shown({ bodynum: 0x7f, team: NONCOMBAT })).toEqual(['enemy G5 Guard']);
        expect(shown({ bodynum: 0x80, team: NONCOMBAT })).toEqual(['enemy Pelagic Guard']);
    });

    it('shows her named friends as friends whatever team a mission has them on', () => {
        const JON = 0x28;
        const ELVIS = 0x05;
        expect(shown({ bodynum: 0x57, headnum: ELVIS, team: NONCOMBAT })).toEqual(['friend Elvis']);
        expect(shown({ bodynum: 0x67, headnum: ELVIS, team: ENEMY })).toEqual(['friend Elvis']);
        expect(shown({ bodynum: 0x94, headnum: ELVIS, team: NONCOMBAT })).toEqual(['friend Elvis']);
        expect(shown({ bodynum: 0x75, headnum: JON, team: ENEMY })).toEqual(['friend Jonathan']);
        expect(shown({ bodynum: 0x79, team: ENEMY })).toEqual(['friend The President']);
        expect(shown({ bodynum: 0x6b, team: ENEMY })).toEqual(['friend Dr. Caroll']);
        expect(shown({ bodynum: 0x90, team: ENEMY })).toEqual(['friend Carrington']);
        expect(shown({ bodynum: 0x85, headnum: 0x3d, team: ENEMY })).toEqual([
            'enemy President Clone',
        ]);
    });

    it('shows Jonathan as the enemy when he is the duel’s opponent', () => {
        expect(shown({ bodynum: 0x92, headnum: 0x28, team: ENEMY }, ALLY, 'duel')).toEqual([
            'enemy Jonathan',
        ]);
    });
});

describe('PEOPLE-02: only who is really in the level, by the right name', () => {
    it('leaves out someone the mission has switched off until later', () => {
        expect(shown({ enabled: false })).toEqual([]);
        expect(shown({ enabled: true })).not.toEqual([]);
    });

    it('calls a Maian who isn’t Elvis a Maian soldier', () => {
        expect(shown({ bodynum: 0x57, headnum: 0x29, team: ALLY })).toEqual([
            'friend Maian Soldier',
        ]);
    });
});
