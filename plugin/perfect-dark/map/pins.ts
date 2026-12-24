/* Objective and enemy pins of a stage, placed on the pads its setup file puts props on. */
import { append, type Condition } from '@gameslate/sdk';
import { num, pyFloat, type PyNum } from '../../py.js';
import type { AiListRefs } from './ai-list.js';
import type { Background } from './background.js';
import { isFriend, TEAM_ALLY } from '../friends.js';
import { ENEMY_LABELS } from './body-labels.js';
import { roundWorld, type LandmarkKind, type Vec3 } from './landmarks.js';
import type { Vec3 as PadPos } from './level-files.js';
import type { ChrPlacement, StageSetup } from './setup.js';

export interface Pin {
    id: string;
    label: string;
    world: Vec3;
    room: number | null;
    kind: LandmarkKind;
    requiresObjective?: string;
    spoilerFree: boolean;
    /** a pickup's (pickup-pins.ts) */
    category?: string;
    collectedBy?: Condition;
    hiddenWhen?: Condition;
    context?: string;
}

interface PinContext {
    setup: StageSetup;
    pads: readonly PadPos[];
    roomCount: number;
    bgi: Background;
    chrPads: Map<number, number>;
}

interface Spot {
    pos: Vec3;
    room: number | null;
}

const SAME_OBJECTIVE_SPOT = 80;
const SAME_ENEMY_SPOT = 160;
const MAX_ENEMIES = 24;
const MAX_PINS_PER_OBJECTIVE = 2;
const EXIT_RE = /^(escape|exit|evacuate|rendezvous|enter|gain entrance)/i;
/* chr ids from here up are the engine's (CHR_BOND, CHR_SELF, CHR_TARGET…), not the setup's */
const FIRST_SPECIAL_CHR = 0xf0;
const SPAWNFLAG_DONTSHOOTME = 0x0800;
const SPAWNFLAG_BLUESIGHT = 0x00010000;
const TEAM_NONCOMBAT = 0x80;

/* A float pad keeps its float position: roundWorld rounds it to one decimal, an int it keeps. */
export function toWorld(p: PadPos): Vec3 {
    const v = (n: number): PyNum => (Number.isInteger(n) ? n : pyFloat(n));
    return [v(p[0]), v(p[1]), v(p[2])];
}

/* Pads carry no room: a pin on one is placed on a layer by its height. */
function padSpot(ctx: PinContext, pad: number | undefined): Spot[] {
    const pos = pad === undefined ? undefined : ctx.pads[pad];
    return pos ? [{ pos: toWorld(pos), room: null }] : [];
}

const objSpots = (ctx: PinContext, tags: number[]): Spot[] =>
    tags.flatMap(tag => padSpot(ctx, ctx.setup.tagPads.get(tag)));

function roomSpots(ctx: PinContext, rooms: number[]): Spot[] {
    return rooms.flatMap(rnum => {
        const o = ctx.bgi.outlines.get(rnum);
        return o ? [{ pos: [o.cx, o.medY, o.cz] as const, room: rnum }] : [];
    });
}

export interface FlagTargets {
    objs: number[];
    chrs: number[];
    pads: number[];
    rooms: number[];
}

function addUnique(into: number[], items: number[]): void {
    for (const item of items) if (!into.includes(item)) into.push(item);
}

/** For each stage flag an AI list sets: the props, characters, pads and rooms that list names. */
export function collectFlagTargets(
    lists: readonly AiListRefs[],
    padCount: number,
    roomCount: number,
): Map<number, FlagTargets> {
    const targets = new Map<number, FlagTargets>();
    for (const list of lists) {
        for (const flag of list.flags) {
            let t = targets.get(flag);
            if (!t) {
                t = { objs: [], chrs: [], pads: [], rooms: [] };
                targets.set(flag, t);
            }
            addUnique(t.objs, list.objs);
            addUnique(
                t.chrs,
                list.chrs.filter(c => c < FIRST_SPECIAL_CHR),
            );
            addUnique(
                t.pads,
                list.pads.filter(p => p < padCount),
            );
            addUnique(
                t.rooms,
                list.rooms.filter(r => r < roomCount),
            );
        }
    }
    return targets;
}

/* An objective that names no prop or room is located through the stage flags it completes:
 * the first props, else character, pad or room the AI list setting that flag names. */
function flagSpots(ctx: PinContext, flags: number[], targets: Map<number, FlagTargets>): Spot[] {
    const spots: Spot[] = [];
    for (const flag of flags) {
        const ft = targets.get(flag) ?? { objs: [], chrs: [], pads: [], rooms: [] };
        append(spots, objSpots(ctx, ft.objs.slice(0, 2)));
        if (spots.length === 0) {
            append(
                spots,
                ft.chrs.slice(0, 1).flatMap(chr => padSpot(ctx, ctx.chrPads.get(chr))),
            );
        }
        if (spots.length === 0)
            append(
                spots,
                ft.pads.slice(0, 1).flatMap(p => padSpot(ctx, p)),
            );
        if (spots.length === 0) append(spots, roomSpots(ctx, ft.rooms.slice(0, 1)));
    }
    return spots;
}

function planarDistance(a: Vec3, b: Vec3): number {
    return Math.hypot(num(a[0]) - num(b[0]), num(a[2]) - num(b[2]));
}

function dedupeSpots(spots: Spot[]): Spot[] {
    const kept: Spot[] = [];
    for (const s of spots) {
        if (kept.every(k => planarDistance(s.pos, k.pos) > SAME_OBJECTIVE_SPOT)) kept.push(s);
    }
    return kept;
}

/** "Objective 3" for obj_2: the game's own text is the publisher's, read on the player's PC. */
export function objectiveNumberLabel(objectiveId: string): string {
    const index = /^obj_(\d+)$/.exec(objectiveId)?.[1];
    if (index === undefined) throw new Error(`not an objective id: ${objectiveId}`);
    return `Objective ${Number(index) + 1}`;
}

/* `labels` (the game's text, from the player's ROM) decides whether a pin is an exit; the pin
 * itself is labelled with the objective's number, as the objectives list is. */
function objectivePins(ctx: PinContext, labels: ReadonlyMap<string, string>): Pin[] {
    const targets = collectFlagTargets(ctx.setup.aiLists, ctx.pads.length, ctx.roomCount);
    return ctx.setup.objectives.flatMap(({ index, objs, rooms, completeFlags }) => {
        const oid = `obj_${index}`;
        let spots = [...objSpots(ctx, objs), ...roomSpots(ctx, rooms)];
        if (spots.length === 0) spots = flagSpots(ctx, completeFlags, targets);
        const exit = EXIT_RE.test(labels.get(oid) ?? '');
        return dedupeSpots(spots)
            .slice(0, MAX_PINS_PER_OBJECTIVE)
            .map((s, k) => ({
                id: k === 0 ? `pin_${oid}` : `pin_${oid}_${k + 1}`,
                label: objectiveNumberLabel(oid),
                world: roundWorld(s.pos),
                room: s.room,
                kind: exit ? 'exit' : 'objective',
                requiresObjective: oid,
                spoilerFree: false,
            }));
    });
}

/* Someone Joanna fights from the start: no friend of hers (friends.ts), nobody she must not shoot,
 * and no non-combatant: a script turns some of those on her later, and shows it live. */
function isHostile({ body, head, team, spawnflags }: ChrPlacement): boolean {
    if ((spawnflags & SPAWNFLAG_DONTSHOOTME) !== 0 || (team & TEAM_NONCOMBAT) !== 0) return false;
    const blueSight = (spawnflags & SPAWNFLAG_BLUESIGHT) !== 0;
    return !isFriend(
        { body, head, team, blueSight },
        /* the Institute, where her team is another, has nobody with an enemy pin's label */
        { joannaTeam: TEAM_ALLY, inDuel: false },
    );
}

/** Hostile characters, at most one per 160 units and 24 per stage. */
function enemyPins(ctx: PinContext): Pin[] {
    const enemies: Pin[] = [];
    for (const chr of ctx.setup.chrs) {
        const pos = ctx.pads[chr.pad];
        const label = ENEMY_LABELS[chr.body];
        if (!isHostile(chr) || !pos || label === undefined) continue;
        const world = toWorld(pos);
        if (enemies.some(p => planarDistance(world, p.world) < SAME_ENEMY_SPOT)) continue;
        if (enemies.length + 1 > MAX_ENEMIES) break;
        enemies.push({
            id: `enemy_${enemies.length + 1}`,
            label,
            world: roundWorld(world),
            room: null,
            kind: 'enemy',
            spoilerFree: false,
        });
    }
    return enemies;
}

export function extractStagePins(
    setup: StageSetup,
    bgi: Background,
    level: { pads: readonly PadPos[]; roomCount: number },
    labels: ReadonlyMap<string, string>,
): Pin[] {
    const chrPads = new Map(setup.chrs.map(c => [c.chrnum, c.pad]));
    const ctx: PinContext = { setup, pads: level.pads, roomCount: level.roomCount, bgi, chrPads };
    return [...objectivePins(ctx, labels), ...enemyPins(ctx)];
}
