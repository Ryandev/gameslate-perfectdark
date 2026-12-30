/* Pins of the weapons, ammo, shields and gadgets a stage's setup file puts down. */
import type { Condition, MapLandmark } from '@mabelguide/sdk';
import { PD_AMMO_TYPES } from '../ammo.js';
import { PD_ITEMS } from '../catalogue.js';
import { PD_DIFFICULTY_IDS, itemIdIn } from '../ids.js';
import {
    isLeftOutAt,
    OBJFLAG_ASSIGNEDTOCHR,
    OBJFLAG_INSIDEANOTHEROBJ,
    OBJFLAG_UNCOLLECTABLE,
    OBJFLAG2_INVISIBLE,
    OBJTYPE,
    pickupGoneFlag,
    pickupTakenFlag,
    type PickupName,
} from '../pickups.js';
import { PIN_CATEGORIES } from '../pin-categories.js';
import { roundWorld } from './landmarks.js';
import type { Vec3 as PadPos } from './level-files.js';
import { toWorld, type Pin } from './pins.js';
import type { SetupPickup, StageSetup } from './setup.js';

const AGENT = 0;
const SPECIAL_AGENT = 1;

/* What a stage's script does to a pickup at its start, by setup file and command index. The
 * weapon number is checked, so a ROM whose list differs fails rather than bends another object. */
interface ScriptedPickup {
    weapon: number;
    /** not there on these difficulties */
    notOn?: readonly number[];
    /** moved to this pad on Agent */
    agentPad?: number;
    /** the setup hides it and the script shows it later */
    shownLater?: boolean;
    context?: string;
}
const LAB_COAT = 0x40;
const labCoat: ScriptedPickup = {
    weapon: LAB_COAT,
    notOn: [AGENT, SPECIAL_AGENT],
    context: 'One of five places it can be, picked at random each time the mission starts.',
};
const phoenix: ScriptedPickup = {
    weapon: 0x07,
    shownLater: true,
    context: 'It appears once the five pillars are destroyed.',
};
const cachedGun: ScriptedPickup = {
    weapon: 0x0a,
    shownLater: true,
    context: 'In a closed compartment: a terminal opens it, unless Joanna has been detected.',
};
const SCRIPTED: ReadonlyMap<string, ScriptedPickup> = new Map([
    /* setupark.c, func100f_move_rocket_ammo */
    ['ark:364', { weapon: 0x18, agentPad: 0x0f }],
    ['ark:366', { weapon: 0x18, agentPad: 0x0d }],
    /* setupdepo.c, func1023_hide_nbomb_crate: a save flag set in Chicago */
    ['depo:238', { weapon: 0x1f, context: 'It is only there after some ways of playing Chicago.' }],
    /* setuplip.c, func102f_shuffle_disguise: below Perfect Agent a lab technician has it */
    ...[164, 167, 170, 173, 176].map(i => [`lip:${i}`, labCoat] as const),
    /* setupsho.c, func1020_show_phoenix */
    ...[309, 310].map(i => [`sho:${i}`, phoenix] as const),
    /* setupear.c, func1009_weaponscache */
    ...[497, 498].map(i => [`ear:${i}`, cachedGun] as const),
    /* setuptra.c, func100b_check_jonathan_dead: below Perfect Agent Joanna is given it */
    ['tra:373', { weapon: 0x3a, notOn: [AGENT, SPECIAL_AGENT] }],
]);

const ITEMS = new Map(PD_ITEMS.map(item => [item.id, item]));

function weaponPin(stageId: string, weapon: number): Pick<MapLandmark, 'label' | 'category'> {
    const item = ITEMS.get(itemIdIn(stageId, weapon) ?? '');
    if (!item) throw new Error(`setup: no item for weapon ${weapon}`);
    return item.category === 'weapon'
        ? { label: item.label, category: PIN_CATEGORIES.weapons }
        : { label: item.label, category: PIN_CATEGORIES.gadgets };
}

function ammoLabel(type: number): string {
    const ammo = PD_AMMO_TYPES.find(a => a.type === type);
    if (!ammo) throw new Error(`setup: no name for ammo type ${type}`);
    return ammo.label;
}

/* A pickup's name and category, or null for a kind no stage puts down (keys are always carried,
 * and mixed ammo crates are the Combat Simulator's). */
function describePickup(
    stageId: string,
    p: SetupPickup,
): Pick<MapLandmark, 'label' | 'category'> | null {
    if (p.type === OBJTYPE.weapon) return weaponPin(stageId, p.detail);
    if (p.type === OBJTYPE.ammoCrate)
        return { label: ammoLabel(p.detail), category: PIN_CATEGORIES.ammo };
    if (p.type === OBJTYPE.shield) return { label: 'Shield', category: PIN_CATEGORIES.shields };
    return null;
}

/* Whether it lies in the stage to be found: not carried, given by a script, hidden, or an
 * objective's own object, which the objective's pin marks. */
function liesInStage(
    setup: StageSetup,
    p: SetupPickup,
    scripted: ScriptedPickup | undefined,
): boolean {
    if (p.flags & OBJFLAG_ASSIGNEDTOCHR) return false;
    const hidden = p.flags & OBJFLAG_UNCOLLECTABLE || p.flags2 & OBJFLAG2_INVISIBLE;
    if (hidden && !scripted?.shownLater) return false;
    const given = p.tags.some(tag => setup.aiLists.some(list => list.given.includes(tag)));
    const wanted = p.tags.some(tag => setup.objectives.some(o => o.objs.includes(tag)));
    return !wanted && (scripted !== undefined || !given);
}

const takenOrGone = (name: PickupName): Condition => ({
    any: [{ flag: pickupTakenFlag(name) }, { flag: pickupGoneFlag(name) }],
});

const anyOf = (conditions: Condition[]): Condition | undefined =>
    conditions.length > 1 ? { any: conditions } : conditions[0];

interface Place {
    suffix: string;
    pad: number;
    /** difficulties it isn't here on */
    notOn: readonly number[];
}

/* Where it lies: one place, or two when a script moves it on Agent. */
function placesOf(p: SetupPickup, scripted: ScriptedPickup | undefined): Place[] {
    const difficulties = Object.keys(PD_DIFFICULTY_IDS).map(Number);
    const notOn = difficulties.filter(
        d => isLeftOutAt(p.flags2, d) || (scripted?.notOn?.includes(d) ?? false),
    );
    if (p.standsOn === undefined) return [];
    if (scripted?.agentPad === undefined) return [{ suffix: '', pad: p.standsOn, notOn }];
    return [
        { suffix: '', pad: p.standsOn, notOn: [...notOn, AGENT] },
        {
            suffix: '_agent',
            pad: scripted.agentPad,
            notOn: difficulties.filter(d => d !== AGENT || notOn.includes(d)),
        },
    ];
}

/** The stage's pickup pins. Two of the same on one pad (a pair of pistols) are one pin. */
export function pickupPins(
    stage: { locId: string; setupCode: string },
    setup: StageSetup,
    pads: readonly PadPos[],
): Pin[] {
    for (const key of SCRIPTED.keys()) {
        const [code, index] = key.split(':');
        if (code === stage.setupCode && !setup.pickups.some(p => p.index === Number(index)))
            throw new Error(`setup ${code}: command ${index} is no pickup`);
    }
    const groups = new Map<string, { pin: Pin; names: SetupPickup[]; notOn: readonly number[] }>();
    for (const p of setup.pickups) {
        const scripted = SCRIPTED.get(`${stage.setupCode}:${p.index}`);
        if (scripted && (p.type !== OBJTYPE.weapon || p.detail !== scripted.weapon))
            throw new Error(
                `setup ${stage.setupCode}: command ${p.index} isn't the object expected`,
            );
        if (!liesInStage(setup, p, scripted)) continue;
        const what = describePickup(stage.locId, p);
        if (!what) continue;
        const context =
            scripted?.context ??
            (p.flags & OBJFLAG_INSIDEANOTHEROBJ
                ? 'It is inside something here: break it open.'
                : undefined);
        for (const { suffix, pad, notOn } of placesOf(p, scripted)) {
            const at = pads[pad];
            if (!at) throw new Error(`setup ${stage.setupCode}: no pad ${pad}`);
            const key = `${what.label}:${pad}:${notOn.join()}`;
            const group = groups.get(key);
            if (group) {
                group.names.push(p);
                continue;
            }
            const pin: Pin = {
                id: `pickup_${p.index}${suffix}`,
                ...what,
                world: roundWorld(toWorld(at)),
                room: null,
                kind: 'poi',
                spoilerFree: false,
                ...(context === undefined ? {} : { context }),
            };
            groups.set(key, { pin, names: [p], notOn });
        }
    }
    return [...groups.values()].map(({ pin, names, notOn }) => {
        const flagged = names.map(p => ({ stageId: stage.locId, index: p.index, pad: p.pad }));
        const taken = flagged.map((n): Condition => ({ flag: pickupTakenFlag(n) }));
        const gone = flagged.map((n): Condition => ({ flag: pickupGoneFlag(n) }));
        const [onlyTaken] = taken;
        const [onlyGone] = gone;
        if (!onlyTaken || !onlyGone) throw new Error(`pin ${pin.id} marks nothing`);
        const hiddenWhen = anyOf([
            ...notOn.map((d): Condition => ({ difficulty: PD_DIFFICULTY_IDS[d] ?? '' })),
            /* nothing left there, and not because she took it all */
            gone.length > 1 ? { all: [{ any: gone }, ...flagged.map(takenOrGone)] } : onlyGone,
        ]);
        return {
            ...pin,
            label: names.length > 1 ? `${pin.label} ×${names.length}` : pin.label,
            collectedBy: taken.length > 1 ? { all: taken } : onlyTaken,
            ...(hiddenWhen ? { hiddenWhen } : {}),
        };
    });
}
