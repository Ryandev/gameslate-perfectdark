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
        pos: 0x10,
        rooms: 0x40,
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
        team: 0x161,
        hidden2: 0x1de,
        floorroom: 0x2fe,
    },
    invitem: {
        type: 0x00,
        weap_weapon1: 0x08,
        next: 0x10,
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
} as const;

/* player->ammoheldarr's length: one count per AMMOTYPE_* (types.h, constants.h) */
export const PD_AMMO_TYPE_COUNT = 33;

/* NUM_SOLOSTAGES and the difficulties a save keeps times for (DIFF_A..DIFF_PA), constants.h */
export const PD_SOLO_STAGE_COUNT = 21;
export const PD_SAVED_DIFFICULTIES = 3;

/* ELF build ids of the binaries the offsets above were verified against (memory-offsets.md). */
export const PD_SUPPORTED_BUILDS: ReadonlyMap<string, { region: string }> = new Map([
    ['0925a5f6e0de10051c35266dac91f2e6771078bd', { region: 'pal-final' }],
    ['78eeb068a6707049c30a08e925e643cc3cab9e6c', { region: 'ntsc-final' }],
]);
