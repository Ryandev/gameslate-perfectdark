/*! Derived from the Perfect Dark decompilation's src/game/invitems.c, src/game/mainmenu.c
 * (func0f105948) and src/include/files.h (https://github.com/fgsfdsfgs/perfect_dark, MIT,
 * Copyright (c) 2022 Ryan Dwyer) */
import type { Rotation } from './model.js';

/*
 * The model the game's own Inventory menu turns for each item, by the item's id: its file, the
 * parts the menu leaves out (muzzle flashes, a spare magazine, the Falcon 2's other fittings) and
 * its tilt. The menu's model spins; `yaw` is the moment of the turn that shows the item best small.
 */
export interface ItemModel {
    /** its file in the ROM */
    file: string;
    /** radians about the picture's own left-right line, before the turn */
    tilt: number;
    /** degrees about the upright */
    yaw: number;
    /** part numbers (MODELPART_*) */
    hidden?: readonly number[];
}

/* every key card is the same card in the menu */
const KEYCARD: ItemModel = { file: 'PkeycardZ', tilt: -0.84, yaw: 165 };

/* Not here, so they keep their names: the menu shows nothing for bare hands or the briefcase, the
 * hammer, screwdriver and watch laser have no model, and a disguise is a whole character. */
export const ITEM_MODELS: Readonly<Record<string, ItemModel>> = {
    falcon2: {
        file: 'Gfalcon2Z',
        tilt: 0.131,
        yaw: -70,
        hidden: [0x5a, 0x2a, 0x2b, 0x2c, 0x2d, 0x2e, 0x2f],
    },
    falcon2_silencer: {
        file: 'Gfalcon2Z',
        tilt: 0.16,
        yaw: -70,
        hidden: [0x5a, 0x2a, 0x2b, 0x2c, 0x2e],
    },
    falcon2_scope: {
        file: 'Gfalcon2Z',
        tilt: 0.09,
        yaw: -70,
        hidden: [0x5a, 0x2a, 0x2b, 0x2d, 0x2f],
    },
    magsec4: { file: 'Gleegun1Z', tilt: 0.151, yaw: -70, hidden: [0x5a, 0x29, 0x2a] },
    mauler: { file: 'GskpistolZ', tilt: -0.52, yaw: -70, hidden: [0x2b, 0x5a] },
    phoenix: { file: 'GmaianpistolZ', tilt: 0.094, yaw: -70, hidden: [0x28] },
    dy357: {
        file: 'Gdy357Z',
        tilt: 0.19,
        yaw: -70,
        hidden: [0x5a, 0x28, 0x29, 0x2a, 0x2b, 0x2c, 0x2d],
    },
    dy357_lx: {
        file: 'Gdy357trentZ',
        tilt: 0.19,
        yaw: -70,
        hidden: [0x5a, 0x28, 0x29, 0x2a, 0x2b, 0x2c, 0x2d],
    },
    cmp150: { file: 'Gcmp150Z', tilt: 0.221, yaw: -70, hidden: [0x5a, 0x2b] },
    cyclone: { file: 'GcycloneZ', tilt: 0.036, yaw: -70, hidden: [0x5a, 0x28] },
    callisto: { file: 'GmaiansmgZ', tilt: 0.034, yaw: -70, hidden: [0x28] },
    rcp120: { file: 'Grcp120Z', tilt: 0.049, yaw: -70, hidden: [0x5a, 0x29] },
    laptop_gun: { file: 'GpcgunZ', tilt: -0.172, yaw: -70, hidden: [0x5a, 0x29, 0x2a] },
    dragon: { file: 'GdydragonZ', tilt: 0.089, yaw: -70, hidden: [0x28, 0x5a] },
    k7_avenger: { file: 'Gk7avengerZ', tilt: 0.067, yaw: -70, hidden: [0x2a, 0x5a] },
    ar34: { file: 'Gar34Z', tilt: -0.095, yaw: -70, hidden: [0x2a, 0x5a] },
    superdragon: { file: 'GdysuperdragonZ', tilt: 0.089, yaw: -70, hidden: [0x28, 0x29, 0x5a] },
    shotgun: { file: 'GshotgunZ', tilt: 0.034, yaw: -70, hidden: [0x2b, 0x5a] },
    reaper: { file: 'GskminigunZ', tilt: -0.11, yaw: -70, hidden: [0x5a, 0x5b, 0x5c, 0x2b] },
    sniper_rifle: { file: 'GsniperrifleZ', tilt: -0.094, yaw: -70, hidden: [0x29] },
    farsight: { file: 'Gz2020Z', tilt: -0.017, yaw: -70, hidden: [0x28] },
    devastator: { file: 'GdydevastatorZ', tilt: 0.02, yaw: -70, hidden: [0x29] },
    rocket_launcher: { file: 'GdyrocketZ', tilt: -0.033, yaw: -70, hidden: [0x28] },
    slayer: { file: 'GskrocketZ', tilt: 0.075, yaw: -70 },
    combat_knife: { file: 'GknifeZ', tilt: -1.653, yaw: -45 },
    crossbow: { file: 'GcrossbowZ', tilt: -0.493, yaw: 200, hidden: [0x28, 0x29, 0x2a] },
    tranquilizer: { file: 'GdruggunZ', tilt: -0.055, yaw: -70, hidden: [0x28, 0x29, 0x2a] },
    laser: { file: 'GlaserZ', tilt: 0, yaw: -70 },
    grenade: { file: 'GgrenadeZ', tilt: -0.829, yaw: 225 },
    nbomb: { file: 'GnbombZ', tilt: -0.829, yaw: 225 },
    timed_mine: { file: 'GtimedmineZ', tilt: -0.829, yaw: 165 },
    proximity_mine: { file: 'GproximitymineZ', tilt: -0.829, yaw: 165 },
    remote_mine: { file: 'GremotemineZ', tilt: -0.829, yaw: 165, hidden: [0x29] },
    combat_boost: { file: 'PchrspeedpillZ', tilt: -0.694, yaw: -45 },
    pp9i: { file: 'GwppkZ', tilt: 0.273, yaw: -70, hidden: [0x5a] },
    cc13: { file: 'Gtt33Z', tilt: 0.272, yaw: -70, hidden: [0x5a] },
    kl01313: { file: 'GskorpionZ', tilt: 0.217, yaw: -70, hidden: [0x5a] },
    kf7_special: { file: 'Gak47Z', tilt: 0.048, yaw: -70, hidden: [0x5a] },
    zzt: { file: 'GuziZ', tilt: 0.276, yaw: -70, hidden: [0x5a] },
    dmc: { file: 'Gmp5kZ', tilt: 0.129, yaw: -70, hidden: [0x5a] },
    ar53: { file: 'Gm16Z', tilt: 0.052, yaw: -70, hidden: [0x5a] },
    rcp45: { file: 'Gfnp90Z', tilt: 0.096, yaw: -70, hidden: [0x5a] },
    psychosis_gun: { file: 'GdruggunZ', tilt: -0.055, yaw: -70, hidden: [0x28, 0x29, 0x2a] },
    night_vision: { file: 'PchrnightsightZ', tilt: 0.274, yaw: 25 },
    eyespy: { file: 'CeyespyZ', tilt: 0.487, yaw: 45 },
    drugspy: { file: 'CeyespyZ', tilt: 0.487, yaw: 45 },
    bombspy: { file: 'CeyespyZ', tilt: 0.487, yaw: 45 },
    xray_scanner: { file: 'PxrayspecsZ', tilt: 0.274, yaw: 25 },
    ir_scanner: { file: 'GirscannerZ', tilt: 0.284, yaw: 25 },
    cloaking_device: { file: 'PchrcloakerZ', tilt: 0.773, yaw: -30 },
    horizon_scanner: { file: 'PbinocularsZ', tilt: -0.267, yaw: 30 },
    tester: { file: 'GtestgunZ', tilt: 0.284, yaw: 225 },
    ecmmine: { file: 'GecmmineZ', tilt: -0.803, yaw: 160 },
    data_uplink: { file: 'GcommsuplinkZ', tilt: -0.717, yaw: 165 },
    rtracker: { file: 'PrussdarZ', tilt: 0.84, yaw: 165 },
    president_scanner: { file: 'PrussdarZ', tilt: 0.84, yaw: 165 },
    door_decoder: { file: 'PchrdoordecoderZ', tilt: 0.988, yaw: 20 },
    autosurgeon: { file: 'PautosurgeonZ', tilt: -0.383, yaw: 30 },
    explosives: { file: 'PexplosivebrickZ', tilt: -0.658, yaw: 160 },
    skedar_bomb: { file: 'PskedarbombZ', tilt: -1.845, yaw: 30 },
    comms_rider: { file: 'PchrbugZ', tilt: -0.593, yaw: -45 },
    tracer_bug: { file: 'PchrbugZ', tilt: -0.593, yaw: -45 },
    target_amplifier: { file: 'PtargetampZ', tilt: -0.593, yaw: -45 },
    flight_plans: { file: 'PsafeitemZ', tilt: -0.59, yaw: 15 },
    research_tape: { file: 'PresearchtapeZ', tilt: -0.59, yaw: 165 },
    backup_disk: { file: 'PziggycardZ', tilt: -0.77, yaw: 165 },
    keycard_1: KEYCARD,
    keycard_2: KEYCARD,
    keycard_3: KEYCARD,
    keycard_4: KEYCARD,
    keycard_5: KEYCARD,
    keycard_6: KEYCARD,
    keycard_7: KEYCARD,
    keycard_8: KEYCARD,
    suitcase: { file: 'PchrbriefcaseZ', tilt: -1.28, yaw: -45 },
    shield_tech: { file: 'PchrshieldZ', tilt: -0.608, yaw: 165 },
    necklace: { file: 'PchrchainZ', tilt: -0.383, yaw: 15 },
};

const DEGREES = Math.PI / 180;

/** The menu's turn: tilted first, then spun about the upright. */
export function poseOf({ tilt, yaw }: ItemModel): Rotation {
    const [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
    const [cy, sy] = [Math.cos(yaw * DEGREES), Math.sin(yaw * DEGREES)];
    return [
        [cy, sy * st, sy * ct],
        [0, ct, -st],
        [-sy, cy * st, cy * ct],
    ];
}
