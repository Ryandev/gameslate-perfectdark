/* Landmarks with our own labels, placed where the setup file puts what they mark. */
import type { Landmark, LandmarkKind } from './landmarks.js';
import { roundWorld } from './landmarks.js';
import type { Vec3 } from './level-files.js';
import { toWorld } from './pins.js';
import type { StageSetup } from './setup.js';

export interface PlacedLandmarkSpec {
    id: string;
    label: string;
    kind: LandmarkKind;
    requiresObjective?: string;
    spoilerFree?: boolean;
    /** the intro's spawn pad, or the pad of the prop a setup tag names */
    on: { spawn: true } | { tag: number };
}

function padOf(spec: PlacedLandmarkSpec, setup: StageSetup): number {
    const pad = 'tag' in spec.on ? setup.tagPads.get(spec.on.tag) : setup.spawnPad;
    const what = 'tag' in spec.on ? `tag 0x${spec.on.tag.toString(16)}` : 'the spawn';
    if (pad === undefined) throw new Error(`${spec.id}: the setup has no pad for ${what}`);
    return pad;
}

export function placeLandmarks(
    specs: readonly PlacedLandmarkSpec[],
    setup: StageSetup,
    pads: readonly Vec3[],
): Landmark[] {
    return specs.map(spec => {
        const pad = padOf(spec, setup);
        const pos = pads[pad];
        if (!pos) throw new Error(`${spec.id}: pad ${pad} is not in the pads file`);
        const { on: _on, ...rest } = spec;
        return { ...rest, world: roundWorld(toWorld(pos)) };
    });
}
