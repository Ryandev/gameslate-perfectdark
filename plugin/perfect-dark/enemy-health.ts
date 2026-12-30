import type { EnemyActor } from '@mabelguide/sdk';

/*
 * An enemy's health and a boss's mark, from what the game counts per character: the damage taken
 * (`chrdata.damage`) and the damage that kills (`chrdata.maxdamage`; `chrBeginDeath` once the first
 * reaches the second, chraction.c). Constants from `src/include/constants.h`, commit `514bf7a`.
 */

/** Joanna's full health bar, 100%, is 8 of the units a character's damage is counted in
 * (`bondhealth = (chrGetMaxDamage(chr) - chr->damage) * 0.125f`, player.c). */
const PERCENT_PER_UNIT = 100 / 8;
/* the script's tenths, held as 32-bit floats, come out a hair over the whole number they mean */
const FLOAT_SLACK = 1e-3;

/* falling, out cold, or going under from a drug: out of the fight, though not dead */
const ACT_DRUGGEDDROP = 30;
const ACT_DRUGGEDKO = 31;
const ACT_DRUGGEDCOMINGUP = 32;
const OUT_COLD: ReadonlySet<number> = new Set([
    ACT_DRUGGEDDROP,
    ACT_DRUGGEDKO,
    ACT_DRUGGEDCOMINGUP,
]);

const BODY_SKEDARKING = 0x93;
/* WAR!, whose objectives are to kill each of its Skedar leaders (setupstat.c) */
const LEADERS_KILLED_STAGE = 'war';
/* where his shield never runs out (CHRHFLAG_INFINITESHIELD) and the spikes behind him are what
 * ends the fight (func040d_king_combat, setupsho.c): his health wouldn't show how it goes */
const LEADER_SHIELDED_STAGE = 'skedar_ruins';

export interface PdFighter {
    bodynum: number;
    actionType: number;
    /** below 0 while there is armour left: it wears off before any health does (chrGetArmor, chr.c) */
    damage: number;
    maxDamage: number;
}

/* rounded up, so nobody with any health left reads 0 */
const percentOfJoannas = (units: number): number =>
    Math.max(0, Math.ceil(units * PERCENT_PER_UNIT - FLOAT_SLACK));

/** The health left and the full amount, on the scale of Joanna's own health bar, and whether they
 * are a boss in a fight. Armour and shield aren't health: neither is in it. */
export function enemyFight(chr: PdFighter, stageId: string): Pick<EnemyActor, 'health' | 'boss'> {
    const isLeader = chr.bodynum === BODY_SKEDARKING;
    if (OUT_COLD.has(chr.actionType) || (isLeader && stageId === LEADER_SHIELDED_STAGE)) return {};
    const full = percentOfJoannas(chr.maxDamage);
    /* no number, or a character the script gives no health to lose: nothing to show a part of */
    if (!Number.isFinite(chr.damage) || !Number.isFinite(full) || full === 0) return {};
    const left = percentOfJoannas(chr.maxDamage - Math.max(0, chr.damage));
    const fighting = isLeader && stageId === LEADERS_KILLED_STAGE && left < full;
    return { health: { left, full }, ...(fighting ? { boss: true } : {}) };
}
