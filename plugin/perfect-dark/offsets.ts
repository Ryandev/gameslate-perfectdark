/**
 * Compiler-verified 64-bit struct offsets for Perfect Dark PC port commit `514bf7a`
 * (verified identical across PAL `VERSION=4` and NTSC `VERSION=2` with `-DAVOID_UB=1`).
 */
export const PD_STRUCT_OFFSETS_514BF7A = {
    g_vars: {
        lvframenum: 0x0c,
        currentplayer: 0x298,
        tickmode: 0x2d8,
        killcount: 0x2dc,
        textoverrides: 0x2e8,
        stagenum: 0x58c,
        in_cutscene: 0x5b4,
    },
    player: {
        vv_manground: 0x8c,
        prop: 0xd8,
        isdead: 0x100,
        bondhealth: 0x104,
        apparentarmour: 0x11c,
        vv_theta: 0x17c,
        hands: 0x6c0,
        gunctrl_weaponnum: 0x1720,
        gunctrl_ammotypes: 0x17c4,
        ammoheldarr: 0x19d4,
        weapons: 0x1a90,
        equipmaxitems: 0x1aa0,
        gunheldarr: 0x1aac,
        floorroom: 0x1bec,
        pausemode: 0x1c60,
    },
    /* `struct hand` (types.h), two in player->hands. Probed with probe-pd.c on 2026-12-23, PAL
     * and NTSC alike, with the player's hands, gunctrl.ammotypes and ammoheldarr. */
    hand: {
        size: 0x830,
        inuse: 0x08,
        loadedammo: 0x234,
    },
    prop: {
        type: 0x00,
        flags: 0x01,
        obj: 0x08,
        pos: 0x10,
        parent: 0x20,
        rooms: 0x40,
    },
    /* `struct stagesetup`, the running stage's (g_StageSetup), and `struct defaultobj`, the head of
     * every object in its props list (types.h). Probed with probe-pd.c on 2026-12-23, PAL and NTSC
     * alike. */
    stagesetup: {
        props: 0x20,
    },
    defaultobj: {
        hidden2: 0x02,
        type: 0x03,
        modelnum: 0x04,
        pad: 0x06,
        flags2: 0x0c,
        prop: 0x18,
        model: 0x20,
        hidden: 0x4c,
    },
    chrdata: {
        size: 0x3d0,
        chrnum: 0x00,
        headnum: 0x06,
        actiontype: 0x07,
        bodynum: 0x10,
        hidden: 0x14,
        chrflags: 0x18,
        prop: 0x20,
        model: 0x28,
        /* f32s, probed with probe-pd.c on 2026-12-25, PAL and NTSC alike */
        damage: 0x134,
        maxdamage: 0x138,
        team: 0x161,
        hidden2: 0x1de,
        floorroom: 0x2fe,
    },
    invitem: {
        type: 0x00,
        weap_weapon1: 0x08,
        prop: 0x08,
        next: 0x10,
    },
    /* `struct textoverride` (types.h): the name a mission's setup gives an object, and the weapon
     * number it goes by. Probed with probe-pd.c on 2026-12-23, PAL and NTSC alike, with g_vars'
     * list of them, prop.obj, defaultobj.flags2 and invitem's prop. */
    textoverride: {
        weapon: 0x08,
        next: 0x20,
        obj: 0x28,
    },
    /* `struct gamefile` (types.h), the loaded save `g_GameFile` (filemgr.c): its best times are
     * u16[NUM_SOLOSTAGES][3] by solo stage index and difficulty, 0 until completed
     * (endscreen.c); its co-op completions a bit per solo stage index, one s32 per difficulty.
     * Probed with probe-pd.c on 2026-12-22, PAL and NTSC alike. */
    gamefile: {
        size: 0xbc,
        besttimes: 0x20,
        coopcompletions: 0xa0,
    },
    /* `struct menudata` (g_MenuData): which menu is, or was last, open. Probed with probe-pd.c on
     * 2026-12-23, PAL and NTSC alike. */
    menudata: {
        root: 0x4,
    },
} as const;

/* Bytes each props command takes in memory (setupGetCmdLength, setuputils.c), by type. The port
 * rebuilds the ROM's list with 64-bit structs, so these aren't the file's sizes (map/setup.ts).
 * Probed with probe-pd.c on 2026-12-23, PAL and NTSC alike; the ones the game gives as a number of
 * words (objective criteria, the tank) are that times 4. */
export const PD_COMMAND_BYTES: Readonly<Record<number, number>> = {
    0x01: 256,
    0x02: 8,
    0x03: 112,
    0x04: 120,
    0x05: 112,
    0x06: 216,
    0x07: 120,
    0x08: 128,
    0x09: 44,
    0x0a: 248,
    0x0b: 632,
    0x0c: 112,
    0x0d: 208,
    0x0e: 8,
    0x0f: 112,
    0x11: 112,
    0x12: 8,
    0x13: 40,
    0x14: 192,
    0x15: 128,
    0x16: 24,
    0x17: 16,
    0x18: 4,
    0x19: 8,
    0x1a: 8,
    0x1b: 8,
    0x1c: 8,
    0x1d: 8,
    0x1e: 24,
    0x1f: 4,
    0x20: 24,
    0x21: 24,
    0x22: 4,
    0x23: 24,
    0x24: 112,
    0x25: 48,
    0x26: 32,
    0x27: 168,
    0x28: 176,
    0x2a: 120,
    0x2b: 112,
    0x2c: 40,
    0x2d: 128,
    0x2e: 28,
    0x2f: 128,
    0x30: 184,
    0x31: 40,
    0x32: 32,
    0x33: 248,
    0x35: 176,
    0x36: 136,
    0x37: 184,
    0x38: 12,
    0x39: 272,
    0x3a: 128,
    0x3b: 128,
};

/* player->ammoheldarr's length: one count per AMMOTYPE_* (types.h, constants.h) */
export const PD_AMMO_TYPE_COUNT = 33;

/* NUM_SOLOSTAGES and the difficulties a save keeps times for (DIFF_A..DIFF_PA), constants.h */
export const PD_SOLO_STAGE_COUNT = 21;
export const PD_SAVED_DIFFICULTIES = 3;

/* `ticksPerSecond`: TICKS(60), constants.h: the PAL build counts time in 50ths. */
/* ELF build ids of the binaries the offsets above were verified against (memory-offsets.md). */
export const PD_SUPPORTED_BUILDS: ReadonlyMap<string, { region: string; ticksPerSecond: number }> =
    new Map([
        ['0925a5f6e0de10051c35266dac91f2e6771078bd', { region: 'pal-final', ticksPerSecond: 50 }],
        ['78eeb068a6707049c30a08e925e643cc3cab9e6c', { region: 'ntsc-final', ticksPerSecond: 60 }],
    ]);
