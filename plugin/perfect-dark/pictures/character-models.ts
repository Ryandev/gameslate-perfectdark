/*! Derived from the Perfect Dark decompilation's src/game/modeldata/robot.c (g_HeadsAndBodies),
 * src/game/body.c and src/include/constants.h (https://github.com/fgsfdsfgs/perfect_dark, MIT,
 * Copyright (c) 2022 Ryan Dwyer) */

/*
 * The people and enemies of the Ref page, by their entry's id in manual-text.ts, and the models the
 * game makes them of: a body and, for most, a head of its own set on the body's neck.
 *
 * Not here: Dr. Caroll. His entry is open from the start and his picture would give away what the
 * story keeps until the villa.
 */
export interface CharacterModel {
    /** its files in the ROM */
    body: string;
    /** none: the body has its own */
    head?: string;
    /** without one: how much of its height the picture shows, from the top; all of it if not said */
    closeUp?: number;
}

export const PERSON_MODELS: Readonly<Record<string, CharacterModel>> = {
    joanna: { body: 'Cdark_combatZ', head: 'Cheaddark_combatZ' },
    carrington: { body: 'CcarringtonZ', head: 'CheadcarringtonZ' },
    cassandra: { body: 'CcassandraZ', head: 'CheadcassandraZ' },
    trent: { body: 'CtrentZ', head: 'CheadtrentZ' },
    blonde: { body: 'CmrblondeZ', head: 'CheadmrblondeZ' },
    president: { body: 'CpresidentZ', head: 'CheadpresidentZ' },
    jonathan: { body: 'CjonathonZ', head: 'CheadjonathanZ' },
    elvis: { body: 'Celvis1Z', head: 'CheadelvisZ' },
};

/* The game gives a guard any of its guards' heads (g_MaleGuardHeads), so each has one of those here;
 * dataDyne's shock troopers have a helmet of their own, as the missions' setups give them. */
export const ENEMY_MODELS: Readonly<Record<string, CharacterModel>> = {
    'datadyne-guards': { body: 'Cdd_guardZ', head: 'CheadbeauZ' },
    bodyguards: { body: 'CddshockZ', head: 'CheadddshockZ' },
    'area51-guards': { body: 'Carea51guardZ', head: 'CheadkeithZ' },
    interceptors: { body: 'Pa51interceptorZ' },
    'nsa-men': { body: 'Cnsa_lackeyZ', head: 'CheadjonesZ' },
    skedar: { body: 'CskedarZ', closeUp: 0.5 },
    'skedar-leader': { body: 'CskedarkingZ', closeUp: 0.5 },
};

/** Who a live actor's dot on the Map is a picture of, by the actor's label (actors.ts). */
export const NAMED_ACTORS: Readonly<Record<string, string>> = {
    Carrington: 'carrington',
    'Cassandra De Vries': 'cassandra',
    'Trent Easton': 'trent',
    'Mr. Blonde': 'blonde',
    'The President': 'president',
    Jonathan: 'jonathan',
    Elvis: 'elvis',
};
