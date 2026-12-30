import type { CatalogueCounter } from '@mabelguide/sdk';

/*
 * Joanna's ammo by type, as the game counts it (`bgunGetAmmoCount`, bondgun.c): the rounds not
 * loaded in a gun plus those loaded in the guns in her hands.
 */

/** What the player struct holds about ammo. */
export interface PdRawAmmo {
    /** `ammoheldarr`: rounds not loaded in a gun, by AMMOTYPE_* number */
    held: number[];
    /** `gunctrl.ammotypes`: the current weapon's ammo type per function, -1 for none */
    currentTypes: number[];
    /** `hands[]`: whether each holds a gun, and the rounds loaded in it per function */
    hands: Array<{ inUse: boolean; loaded: number[] }>;
    /** the build's game ticks in a second, which its timed counts are in; null for an unknown build */
    ticksPerSecond: number | null;
}

interface AmmoType {
    /** AMMOTYPE_* (constants.h) */
    type: number;
    counter: string;
    label: string;
    /** the items that fire or are this ammo on either function (invitems.c) */
    usedBy: readonly string[];
    /** thrown or used up, not fired: the ammo is the item itself. The game hands over the item with
     * the ammo (`propPickupByPlayer`, propobj.c), so with no item it lists none, whatever count a
     * mission starts with (Escape's two mines, before Joanna finds them) */
    isItem?: true;
    /** what the count says at nought, for an item the game keeps in the list once all are used */
    whenUsedUp?: string;
}

/* The game drops an empty grenade, N-Bomb, knife or boost from the list, but none of these mines (bondgun.c,
 * "Remove throwable items from inventory if there's no more left"): the detonator of the remote
 * ones stays in Joanna's hand, and the screen counts 0. */
const MINES_USED_UP = 'All used';

/*
 * The ammo the page counts, in the weapons' order. Left out: the types no weapon uses, and the
 * cloaking device's, which is time (`cloakSeconds`).
 */
export const PD_AMMO_TYPES: readonly AmmoType[] = [
    {
        type: 0x01,
        counter: 'ammo_pistol',
        label: 'Pistol Ammo',
        usedBy: [
            'falcon2',
            'falcon2_silencer',
            'falcon2_scope',
            'magsec4',
            'mauler',
            'phoenix',
            'pp9i',
            'cc13',
            'tester',
        ],
    },
    { type: 0x0a, counter: 'ammo_magnum', label: 'Magnum Ammo', usedBy: ['dy357', 'dy357_lx'] },
    {
        type: 0x02,
        counter: 'ammo_smg',
        label: 'SMG Ammo',
        usedBy: [
            'cmp150',
            'cyclone',
            'callisto',
            'rcp120',
            'laptop_gun',
            'kl01313',
            'zzt',
            'dmc',
            'rcp45',
            'watch_laser',
        ],
    },
    {
        type: 0x04,
        counter: 'ammo_rifle',
        label: 'Rifle Ammo',
        usedBy: [
            'dragon',
            'k7_avenger',
            'ar34',
            'superdragon',
            'sniper_rifle',
            'kf7_special',
            'ar53',
        ],
    },
    { type: 0x05, counter: 'ammo_shotgun', label: 'Shotgun Ammo', usedBy: ['shotgun'] },
    { type: 0x0f, counter: 'ammo_reaper', label: 'Reaper Ammo', usedBy: ['reaper'] },
    { type: 0x06, counter: 'ammo_farsight', label: 'FarSight Ammo', usedBy: ['farsight'] },
    {
        type: 0x0b,
        counter: 'ammo_devastator',
        /* no item's name: a count of 0 whose label names a weapon she doesn't hold is masked by
         * the app (SPOILERS-07), and the SuperDragon fires these too */
        label: 'Launcher Rounds',
        usedBy: ['devastator', 'superdragon'],
    },
    {
        type: 0x08,
        counter: 'ammo_rocket',
        label: 'Rockets',
        usedBy: ['rocket_launcher', 'slayer'],
    },
    { type: 0x03, counter: 'ammo_crossbow', label: 'Crossbow Bolts', usedBy: ['crossbow'] },
    { type: 0x13, counter: 'ammo_sedative', label: 'Tranquilizer Ammo', usedBy: ['tranquilizer'] },
    { type: 0x16, counter: 'ammo_psychosis', label: 'Psychosis Ammo', usedBy: ['psychosis_gun'] },
    {
        type: 0x09,
        counter: 'ammo_knife',
        label: 'Combat Knives',
        usedBy: ['combat_knife'],
        isItem: true,
    },
    { type: 0x07, counter: 'ammo_grenade', label: 'Grenades', usedBy: ['grenade'], isItem: true },
    { type: 0x12, counter: 'ammo_nbomb', label: 'N-Bombs', usedBy: ['nbomb'], isItem: true },
    {
        type: 0x0e,
        counter: 'ammo_timed_mine',
        label: 'Timed Mines',
        usedBy: ['timed_mine'],
        isItem: true,
        whenUsedUp: MINES_USED_UP,
    },
    {
        type: 0x0d,
        counter: 'ammo_proximity_mine',
        label: 'Proximity Mines',
        usedBy: ['proximity_mine'],
        isItem: true,
        whenUsedUp: MINES_USED_UP,
    },
    {
        type: 0x0c,
        counter: 'ammo_remote_mine',
        label: 'Remote Mines',
        usedBy: ['remote_mine'],
        isItem: true,
        whenUsedUp: MINES_USED_UP,
    },
    { type: 0x20, counter: 'ammo_ecm_mine', label: 'ECM Mines', usedBy: ['ecmmine'] },
    {
        /* one count for all three (AMMOTYPE_BUG); a mission gives only one of them */
        type: 0x18,
        counter: 'ammo_bug',
        label: 'Gadgets to Place',
        usedBy: ['comms_rider', 'tracer_bug', 'target_amplifier'],
    },
    {
        type: 0x15,
        counter: 'ammo_boost',
        label: 'Combat Boosts',
        usedBy: ['combat_boost'],
        isItem: true,
    },
];

const AMMO_CLOAK = 0x14;
const CLOAK_COUNTER = 'cloak_seconds';

const amount = (id: string, label: string): CatalogueCounter => ({ id, label, amount: true });

export const PD_AMMO_COUNTERS: readonly CatalogueCounter[] = [
    ...PD_AMMO_TYPES.map(({ counter, label, whenUsedUp }) => ({
        ...amount(counter, label),
        ...(whenUsedUp === undefined ? {} : { display: { '0': whenUsedUp } }),
    })),
    amount(CLOAK_COUNTER, 'Cloak Seconds'),
];

/** `bgunGetAmmoCount` (bondgun.c). */
export function ammoCount(ammo: PdRawAmmo, type: number): number {
    const reserve = ammo.held[type];
    if (reserve === undefined) throw new Error(`no ammo count for type ${type}`);
    const loaded = ammo.hands
        .filter(hand => hand.inUse)
        .flatMap(hand => hand.loaded.filter((_, fn) => ammo.currentTypes[fn] === type));
    return loaded.reduce((sum, rounds) => sum + rounds, reserve);
}

/* The seconds the cloaking device has left, rounded up as the game's quick menu writes them
 * ("Cloak 30", activemenu.c). A mission can hold cloak time without the device, so it needs both. */
function cloakSeconds(ammo: PdRawAmmo, items: ReadonlySet<string>): Record<string, number> {
    if (ammo.ticksPerSecond === null || !items.has('cloaking_device')) return {};
    return { [CLOAK_COUNTER]: Math.ceil(ammoCount(ammo, AMMO_CLOAK) / ammo.ticksPerSecond) };
}

/** The ammo types Joanna has rounds of, or carries a weapon for (so an empty gun reads 0), of what
 * is thrown only what she carries, and the cloaking device's time. */
export function ammoCounters(ammo: PdRawAmmo, items: ReadonlySet<string>): Record<string, number> {
    const counts = Object.fromEntries(
        PD_AMMO_TYPES.map(({ type, counter, usedBy, isItem }) => ({
            counter,
            isItem,
            count: ammoCount(ammo, type),
            carried: usedBy.some(id => items.has(id)),
        }))
            .filter(({ count, carried, isItem }) => carried || (count !== 0 && !isItem))
            .map(({ counter, count }) => [counter, count]),
    );
    return { ...counts, ...cloakSeconds(ammo, items) };
}
