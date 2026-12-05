import type { PlacedLandmarkSpec } from '../map/placed-landmarks.js';

/*
 * Chicago's street layer shows these landmarks instead of generated ones: our own labels, each
 * placed by the extractor on what it sits on in the player's ROM (the intro's spawn pad, or the
 * pad of the prop carrying a setup tag). No positions here: they are the game's data.
 */
export const CHICAGO_STREET_LAYER = 'chicago-streets';

export const CHICAGO_STREET_LANDMARKS: readonly PlacedLandmarkSpec[] = [
    {
        id: 'spawn_alley',
        label: 'Alley Start',
        kind: 'entry',
        spoilerFree: true,
        on: { spawn: true },
    },
    {
        id: 'drop_point',
        label: 'Drop Point',
        kind: 'objective',
        requiresObjective: 'obj_0',
        on: { tag: 0x06 },
    },
    {
        id: 'vcab_taxi',
        label: 'Parked V-Cab',
        kind: 'objective',
        requiresObjective: 'obj_3',
        on: { tag: 0x0a },
    },
    {
        id: 'fbi_limo',
        label: 'Parked Limousine',
        kind: 'objective',
        requiresObjective: 'obj_1',
        on: { tag: 0x0c },
    },
    {
        id: 'g5_switch',
        label: 'G5 Garage Exit',
        kind: 'exit',
        requiresObjective: 'obj_4',
        on: { tag: 0x0e },
    },
];
