import type { CatalogueItem, ReferenceSection } from '@mabelguide/sdk';
import { ITEM_MODELS } from './pictures/item-models.js';

export const GADGETS: CatalogueItem[] = [
    { id: 'night_vision', label: 'Night Vision', category: 'gadget' },
    { id: 'xray_scanner', label: 'X-Ray Scanner', category: 'gadget' },
    { id: 'ir_scanner', label: 'IR Scanner', category: 'gadget' },
    { id: 'horizon_scanner', label: 'Horizon Scanner', category: 'gadget' },
    { id: 'eyespy', label: 'CamSpy', category: 'gadget' },
    { id: 'drugspy', label: 'DrugSpy', category: 'gadget' },
    { id: 'bombspy', label: 'BombSpy', category: 'gadget' },
    { id: 'data_uplink', label: 'Data Uplink / Reprogrammer', category: 'gadget' },
    { id: 'rtracker', label: 'R-Tracker', category: 'gadget' },
    { id: 'door_decoder', label: 'Door Decoder', category: 'gadget' },
    { id: 'cloaking_device', label: 'Cloaking Device', category: 'gadget' },
    { id: 'combat_boost', label: 'Combat Boost', category: 'gadget' },
    { id: 'ecmmine', label: 'ECM Mine', category: 'gadget' },
    { id: 'comms_rider', label: 'Comms Rider', category: 'gadget' },
    { id: 'tracer_bug', label: 'Tracer Bug', category: 'gadget' },
    { id: 'target_amplifier', label: 'Target Amplifier', category: 'gadget' },
    { id: 'explosives', label: 'Explosives', category: 'gadget' },
    { id: 'skedar_bomb', label: 'Skedar Bomb', category: 'gadget' },
    { id: 'autosurgeon', label: 'Alien Medpack', category: 'gadget' },
    { id: 'president_scanner', label: 'Presidential Scanner', category: 'gadget' },
    { id: 'tester', label: 'Tester', category: 'gadget' },
];

const WEAPONS_AND_ITEMS: ReadonlyArray<readonly [string, string, string]> = [
    ['unarmed', 'Unarmed', 'weapon'],
    ['falcon2', 'Falcon 2', 'weapon'],
    ['falcon2_silencer', 'Falcon 2 (Silencer)', 'weapon'],
    ['falcon2_scope', 'Falcon 2 (Scope)', 'weapon'],
    ['magsec4', 'MagSec 4', 'weapon'],
    ['mauler', 'Mauler', 'weapon'],
    ['phoenix', 'Phoenix', 'weapon'],
    ['dy357', 'DY357 Magnum', 'weapon'],
    ['dy357_lx', 'DY357-LX', 'weapon'],
    ['cmp150', 'CMP150', 'weapon'],
    ['cyclone', 'Cyclone', 'weapon'],
    ['callisto', 'Callisto NTG', 'weapon'],
    ['rcp120', 'RC-P120', 'weapon'],
    ['laptop_gun', 'Laptop Gun', 'weapon'],
    ['dragon', 'Dragon', 'weapon'],
    ['k7_avenger', 'K7 Avenger', 'weapon'],
    ['ar34', 'AR34', 'weapon'],
    ['superdragon', 'SuperDragon', 'weapon'],
    ['shotgun', 'Shotgun', 'weapon'],
    ['reaper', 'Reaper', 'weapon'],
    ['sniper_rifle', 'Sniper Rifle', 'weapon'],
    ['farsight', 'FarSight XR-20', 'weapon'],
    ['devastator', 'Devastator', 'weapon'],
    ['rocket_launcher', 'Rocket Launcher', 'weapon'],
    ['slayer', 'Slayer', 'weapon'],
    ['combat_knife', 'Combat Knife', 'weapon'],
    ['crossbow', 'Crossbow', 'weapon'],
    ['tranquilizer', 'Tranquilizer', 'weapon'],
    ['laser', 'Laser', 'weapon'],
    ['grenade', 'Grenade', 'weapon'],
    ['nbomb', 'N-Bomb', 'weapon'],
    ['timed_mine', 'Timed Mine', 'weapon'],
    ['proximity_mine', 'Proximity Mine', 'weapon'],
    ['remote_mine', 'Remote Mine', 'weapon'],
    ['psychosis_gun', 'Psychosis Gun', 'weapon'],
    ['pp9i', 'PP9i', 'weapon'],
    ['cc13', 'CC13', 'weapon'],
    ['kl01313', 'KL01313', 'weapon'],
    ['kf7_special', 'KF7 Special', 'weapon'],
    ['zzt', 'ZZT (9mm)', 'weapon'],
    ['dmc', 'DMC', 'weapon'],
    ['ar53', 'AR53', 'weapon'],
    ['rcp45', 'RC-P45', 'weapon'],
    ['watch_laser', 'Watch Laser', 'weapon'],
    ['disguise_lab', 'Lab Clothes', 'item'],
    ['disguise_stewardess', 'Stewardess Disguise', 'item'],
    ['flight_plans', 'Flight Plans', 'item'],
    ['research_tape', 'Research Data Disk', 'item'],
    ['backup_disk', 'Backup Disk', 'item'],
    ['keycard_1', 'Level 1 Key Card', 'key'],
    ['keycard_2', 'Level 2 Key Card', 'key'],
    ['keycard_3', 'Medlab 2 Key Card', 'key'],
    ['keycard_4', 'Op Room Key Card', 'key'],
    ['keycard_5', 'Key Card', 'key'],
    ['keycard_6', 'Door Key', 'key'],
    ['keycard_7', 'Lift Key Card', 'key'],
    ['keycard_8', 'Office Key Card', 'key'],
    ['suitcase', 'Suitcase', 'item'],
    ['briefcase', 'Briefcase', 'item'],
    ['shield_tech', 'Shield Tech Item', 'item'],
    ['necklace', "De Vries' Necklace", 'item'],
    ['hammer', 'Hammer', 'item'],
    ['screwdriver', 'Screwdriver', 'item'],
];

/* an item's picture is named by its id: the Items tab's list looks it up so (INVPICS-01) */
export const PD_ITEMS: CatalogueItem[] = [
    ...GADGETS,
    ...WEAPONS_AND_ITEMS.map(([id, label, category]) => ({ id, label, category })),
].map(item => (Object.hasOwn(ITEM_MODELS, item.id) ? { ...item, icon: item.id } : item));

export const PD_REFERENCE: ReferenceSection[] = [
    {
        id: 'difficulties',
        title: 'Difficulty Tiers',
        entries: [
            {
                id: 'diff_tiers',
                title: 'Solo Mission Difficulties',
                rows: [
                    {
                        label: 'Agent',
                        detail: 'Primary objectives only; generous guard accuracy, extra shields on map',
                    },
                    {
                        label: 'Special Agent',
                        detail: 'Adds mid-tier objectives and tighter security patrols',
                    },
                    {
                        label: 'Perfect Agent',
                        detail: 'All mission objectives required; minimal shield pickups, high enemy accuracy',
                    },
                    {
                        label: 'Perfect Dark',
                        detail: 'Custom enemy health, damage, accuracy, and reaction sliders',
                    },
                ],
            },
        ],
    },
    {
        id: 'gadgets_guide',
        title: 'Field Gadgets & Secondary Modes',
        entries: [
            {
                id: 'core_gadgets',
                title: 'Carrington Institute Gadgets',
                rows: [
                    {
                        label: 'Data Uplink',
                        detail: 'Stand next to encrypted terminals/PCs and hold Fire until link completes',
                    },
                    {
                        label: 'CamSpy / DrugSpy / BombSpy',
                        detail: 'Remote hovering camera for recon, hologram recording, dart stunning, or blowing things up',
                    },
                    {
                        label: 'Door Decoder',
                        detail: 'Attach directly to keypad locks and guard while it cracks the code',
                    },
                    {
                        label: 'ECM Mine',
                        detail: 'Toss onto power hubs or communication consoles to disable subsystems',
                    },
                    {
                        label: 'X-Ray / IR Scanner',
                        detail: 'Spot wall switches, concealed wiring, and cloaked threats',
                    },
                ],
            },
        ],
    },
];
