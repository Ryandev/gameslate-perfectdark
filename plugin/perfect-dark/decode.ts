import type { GamePhase, GameState, ObjectiveStatus, Position3D } from '@gameslate/sdk';
import { classifyPdChrs, type PdRawChr } from './actors.js';
import { ammoCounters, type PdRawAmmo } from './ammo.js';
import { PD_ALL_STAGE_FLAGS } from './data/stage-flags.js';
import {
    missionDoneFlag,
    PD_DIFFICULTY_IDS,
    PD_SOLO_STAGE_IDS,
    PD_STAGE_IDS,
    itemIdIn,
} from './ids.js';
import { pickupFlags, type PdPickup } from './pickups.js';
import { shooterMeterCounters } from './shared-catalogue.js';

/* What the memory source reads each tick, already split into plain fields (see source.ts). */
export interface PerfectDarkRawSnapshot {
    timestamp: number;
    frame: number;
    stageNum: number;
    /** null when g_Difficulty wasn't read */
    difficulty: number | null;
    /** null when the build has no g_StageFlags: the flags are left out, not all clear */
    stageFlags: number | null;
    /** the loaded save's completed solo stages, by solo stage index; null before a file is
     * chosen, or when the build has no g_GameFile: left out, not none completed */
    missionsDone: boolean[] | null;
    tickMode: number;
    inCutscene: number;
    pauseMode: number;
    /** null when the player struct wasn't read */
    health: number | null;
    armour: number | null;
    pos: { x: number; y: number; z: number } | null;
    thetaDeg: number;
    roomId: number | undefined;
    /** null when the player struct wasn't read (a stage still loading in) */
    equippedWeaponNum: number | null;
    /** null when the player struct wasn't read */
    weaponNums: number[] | null;
    /** null when the player struct wasn't read */
    ammo: PdRawAmmo | null;
    objectiveStatuses: number[];
    chrs?: PdRawChr[];
    /** the TEAM_* bits of Joanna's own character; absent while it isn't read */
    joannaTeam?: number | undefined;
    /** the stage's placed pickups; absent while its list isn't read */
    pickups?: PdPickup[];
}

/* the bonus mission whose opponent can be Jonathan */
const DUEL_STAGE = 'duel';
/* g_StageNum values for the front-end menus. */
const MENU_STAGES = new Set([0x5a, 0x5b, 0x5d]);
/* g_Vars.tickmode values. */
const TICKMODE_NORMAL = 1;
const TICKMODE_CUTSCENE = 6;
const TICKMODE_AUTOWALK = 7;
const POSITIONED_PHASES = new Set<GamePhase>(['in_stage', 'paused', 'cutscene']);
/* The front end and stage loads keep a stale or half-built player struct: its weapons and meters aren't Joanna's. */
const ARMED_PHASES = POSITIONED_PHASES;

function phaseFor(snap: PerfectDarkRawSnapshot): GamePhase {
    if (snap.stageNum <= 0) return 'title';
    if (MENU_STAGES.has(snap.stageNum)) return 'menu';
    if (snap.pauseMode !== 0) return 'paused';
    if (snap.inCutscene !== 0 || snap.tickMode === TICKMODE_CUTSCENE) return 'cutscene';
    if (snap.tickMode !== TICKMODE_NORMAL && snap.tickMode !== TICKMODE_AUTOWALK) return 'loading';
    return 'in_stage';
}

const round1 = (v: number): number => Math.round(v * 10) / 10;

/* Joanna's position as the game holds it, however far out (a hacked game's, past any level):
 * the fail-loud rule's "The game's own value" (decided 2026-12-17). Only a float that is no number
 * at all (NaN, infinite) is no position. */
function isFinitePosition(pos: { x: number; y: number; z: number }, thetaDeg: number): boolean {
    return [pos.x, pos.y, pos.z, thetaDeg].every(Number.isFinite);
}

function positionFor(snap: PerfectDarkRawSnapshot, phase: GamePhase): Position3D | null {
    const pos = snap.pos;
    if (!pos || !POSITIONED_PHASES.has(phase) || !isFinitePosition(pos, snap.thetaDeg)) {
        return null;
    }
    return {
        x: round1(pos.x),
        y: round1(pos.y),
        z: round1(pos.z),
        headingDeg: round1(((snap.thetaDeg % 360) + 360) % 360),
        roomId: snap.roomId !== undefined && snap.roomId >= 0 ? snap.roomId : undefined,
    };
}

/* What Joanna holds, or nothing at all ("not read") outside a stage or before her struct is read. */
function heldItems(
    snap: PerfectDarkRawSnapshot,
    phase: GamePhase,
): Pick<GameState, 'inventory' | 'equipped'> {
    if (!ARMED_PHASES.has(phase) || snap.weaponNums === null || snap.equippedWeaponNum === null) {
        return {};
    }
    const stageId = PD_STAGE_IDS[snap.stageNum] ?? '';
    const equipped = itemIdIn(stageId, snap.equippedWeaponNum) ?? null;
    const items = new Set<string>();
    for (const wnum of snap.weaponNums) {
        const id = itemIdIn(stageId, wnum);
        if (id) items.add(id);
    }
    if (equipped) items.add(equipped);
    return { inventory: Array.from(items), equipped };
}

function objectiveStatus(code: number | undefined): ObjectiveStatus {
    if (code === 1) return 'complete';
    if (code === 2) return 'failed';
    return 'incomplete';
}

function objectivesFor(snap: PerfectDarkRawSnapshot): Record<string, ObjectiveStatus> {
    const objectives: Record<string, ObjectiveStatus> = {};
    snap.objectiveStatuses.forEach((code, i) => {
        objectives[`obj_${i}`] = objectiveStatus(code);
    });
    return objectives;
}

function stageFlagsFor(locationId: string, stageFlags: number | null): Record<string, boolean> {
    const flags: Record<string, boolean> = {};
    if (stageFlags === null) return flags;
    for (const [flagName, mask] of Object.entries(PD_ALL_STAGE_FLAGS[locationId] ?? {})) {
        flags[flagName] = (stageFlags & mask) !== 0;
    }
    return flags;
}

/* The save's completions, wherever the player is: the source reads them only once a file is chosen
 * (isSaveChosen, source.ts), so before that they are left out, not read as nothing done. */
function missionFlags({ missionsDone }: PerfectDarkRawSnapshot): Record<string, boolean> {
    if (missionsDone === null) return {};
    return Object.fromEntries(
        PD_SOLO_STAGE_IDS.map((id, i) => [missionDoneFlag(id), missionsDone[i] === true]),
    );
}

/* Health and shield bars, only where they are Joanna's and were read: unknown, not full or empty.
 * Shown as the game holds them, past a full bar too (a hacked game's 250%): "The game's own
 * value" (decided 2026-12-17). */
function meters(snap: PerfectDarkRawSnapshot, phase: GamePhase): Record<string, number> {
    if (!ARMED_PHASES.has(phase) || snap.health === null || snap.armour === null) return {};
    const bars = shooterMeterCounters({ health: snap.health, shield: snap.armour });
    /* a float that is no number (NaN, infinite) can't go over the wire: that bar alone is left out */
    return Object.fromEntries(Object.entries(bars).filter(([, v]) => Number.isFinite(v)));
}

/* Ammo only where the weapons it is for were read: with no list, "none of that type" and "a gun
 * with none left" can't be told apart. */
function ammoFor(snap: PerfectDarkRawSnapshot, inventory: readonly string[] | undefined) {
    if (snap.ammo === null || inventory === undefined) return {};
    return ammoCounters(snap.ammo, new Set(inventory));
}

/* A number with no difficulty is shown raw, as a stage with no id is, never as Agent; unread,
 * it's left out. */
function difficultyOf(difficulty: number | null): Pick<GameState, 'difficulty'> {
    if (difficulty === null) return {};
    return { difficulty: PD_DIFFICULTY_IDS[difficulty] ?? `difficulty_${difficulty}` };
}

/** Pure deterministic decoder (used both at runtime and in sanitized fixture tests). */
export function decodePerfectDarkSnapshot(snap: PerfectDarkRawSnapshot): GameState {
    const locationId = PD_STAGE_IDS[snap.stageNum] ?? `stage_0x${snap.stageNum.toString(16)}`;
    const phase = phaseFor(snap);
    const actors =
        snap.chrs !== undefined && POSITIONED_PHASES.has(phase)
            ? classifyPdChrs(snap.chrs, {
                  joannaTeam: snap.joannaTeam,
                  inDuel: locationId === DUEL_STAGE,
              })
            : undefined;
    const held = heldItems(snap, phase);
    const counters = { ...meters(snap, phase), ...ammoFor(snap, held.inventory) };
    return {
        phase,
        provenance: { source: 'ram', asOf: snap.timestamp, frame: snap.frame },
        locationId,
        ...difficultyOf(snap.difficulty),
        position: positionFor(snap, phase),
        ...(actors ? { enemies: actors.enemies, npcs: actors.npcs } : {}),
        ...(Object.keys(counters).length > 0 ? { counters } : {}),
        ...held,
        objectives: objectivesFor(snap),
        flags: {
            ...stageFlagsFor(locationId, snap.stageFlags),
            ...missionFlags(snap),
            ...(snap.pickups && POSITIONED_PHASES.has(phase)
                ? pickupFlags(locationId, snap.pickups)
                : {}),
        },
    };
}
