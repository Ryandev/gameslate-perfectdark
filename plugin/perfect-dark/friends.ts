/*! Derived from the Perfect Dark decompilation's src/game/sight.c, src/game/chraction.c and
 * src/include/constants.h (https://github.com/fgsfdsfgs/perfect_dark, MIT, Copyright (c) 2022
 * Ryan Dwyer) */

/* Who is Joanna's friend, as the game itself decides it (commit `514bf7a`). */

export const TEAM_ALLY = 0x10;
export const HEAD_JONATHAN = 0x28;
const HEAD_ELVIS = 0x05;
const HEAD_ELVIS_GOGGLES = 0x3a;
const ELVIS_HEADS: ReadonlySet<number> = new Set([HEAD_ELVIS, HEAD_ELVIS_GOGGLES]);

/** BODY_ELVIS1 (constants.h): any Maian's body, Elvis's only with his head. */
export const BODY_MAIAN = 0x57;

/*
 * Bodies only a friend has, whatever team a mission has them on: Carrington (0x5a and 0x90, in his
 * evening suit), Dr. Caroll (0x6b), the President (0x79) and Elvis (0x67, 0x94). Rescue has Elvis
 * on the non-combatants' team and Air Force One on the enemy's until he is met.
 */
const FRIENDS_BODIES: ReadonlySet<number> = new Set([0x5a, 0x90, 0x6b, 0x79, 0x67, 0x94]);

export interface PdPerson {
    body: number;
    /** undefined when it wasn't read */
    head: number | undefined;
    /** a bitmask of TEAM_* */
    team: number;
    /** CHRH2FLAG_BLUESIGHT, SPAWNFLAG_BLUESIGHT in a setup file: the sight turns blue on them */
    blueSight: boolean;
}

/** Whether this is Elvis, not another of his kind in the same body. */
export function isElvis({ body, head }: Pick<PdPerson, 'body' | 'head'>): boolean {
    return body === BODY_MAIAN && head !== undefined && ELVIS_HEADS.has(head);
}

/**
 * Whether the game's sight would turn blue on them (`sightIsPropFriendly`, sight.c): they are
 * marked for it, or are on a team of Joanna's (`chrCompareTeams`, chraction.c). Her team is
 * TEAM_ALLY but in the Carrington Institute, whose script puts her on its people's teams too
 * (`func1001_set_jo_team`, setupdish.c).
 *
 * The named friends are friends whatever their team. Jonathan is by his head, as the game has it
 * (his bodies are guards' ones), but for the duel against him, where the game's own sight is wrong.
 * TEAM_NONCOMBAT is no friend's team: the G5 Building's and Pelagic II's guards are on it until
 * they are alerted.
 */
export function isFriend(
    person: PdPerson,
    { joannaTeam, inDuel }: { joannaTeam: number; inDuel: boolean },
): boolean {
    if (person.blueSight || (person.team & joannaTeam) !== 0) return true;
    if (person.head === HEAD_JONATHAN) return !inDuel;
    return FRIENDS_BODIES.has(person.body) || isElvis(person);
}
