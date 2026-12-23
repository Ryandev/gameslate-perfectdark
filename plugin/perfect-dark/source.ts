import type { Bytes } from '@gameslate/sdk';
import type { GamePlugin, GameMemory, PluginSession } from '@gameslate/sdk/plugin';
import { seqlockSample } from '@gameslate/sdk/plugin';
import type { PdRawChr } from './actors.js';
import type { PdRawAmmo } from './ammo.js';
import type { PerfectDarkRawSnapshot } from './decode.js';
import { decodePerfectDarkSnapshot } from './decode.js';
import { PD_SOLO_STAGE_IDS, PD_STAGE_IDS } from './ids.js';
import { createPickupReader } from './pickup-reader.js';
import {
    PD_AMMO_TYPE_COUNT,
    PD_SAVED_DIFFICULTIES,
    PD_SOLO_STAGE_COUNT,
    PD_STRUCT_OFFSETS_514BF7A as O,
    PD_SUPPORTED_BUILDS,
} from './offsets.js';

type Snapshot = Omit<PerfectDarkRawSnapshot, 'timestamp' | 'frame'>;
type PlayerFields = Pick<
    Snapshot,
    | 'pauseMode'
    | 'health'
    | 'armour'
    | 'pos'
    | 'thetaDeg'
    | 'roomId'
    | 'equippedWeaponNum'
    | 'weaponNums'
    | 'ammo'
>;

/* Bytes read per struct: enough to cover every offset used from it. */
const GVARS_BYTES = 0x600;
const PLAYER_BYTES = 0x1d00;
const PROP_BYTES = 0x58;
const INVITEM_BYTES = 0x20;
const GUNHELD_SLOTS = 10;
const GUNHELD_STRIDE = 12;
/* player->hands, and the functions (primary, secondary) a gun loads ammo for */
const HANDS = 2;
const GUN_FUNCTIONS = 2;
/*
 * The list's nodes live in player->equipment, equipmaxitems long: invInit (invreset.c) sets it to
 * 30 + setupCountCommandType(OBJTYPE_LINKGUNS) (setup.c), and no stage setup has more than 2
 * link_guns commands (setupeld.c, setuplee.c, setupwax.c). Outside 30..32 the count isn't real.
 */
const MIN_EQUIP_ITEMS = 30;
const MAX_EQUIP_ITEMS = 32;
const MAX_OBJECTIVES = 10;
const MAX_CHR_SLOTS = 256;
/* invitem.type values that carry a weapon number. */
const INVITEMTYPE_WEAP = 1;
const INVITEMTYPE_DUAL = 3;
/* Pointers below this are null-ish, never a heap list head. */
const MIN_HEAP_POINTER = 0x10000n;
/* The player struct is rebuilt while a stage loads; wait for the stage number to settle. */
const STABLE_STAGE_TICKS = 2;

/* A player still loading in: defaults the decoder treats as "nothing known yet" (weapons null: unread). */
const NO_PLAYER: PlayerFields = {
    pauseMode: 0,
    health: null,
    armour: null,
    pos: null,
    thetaDeg: 0,
    roomId: undefined,
    equippedWeaponNum: null,
    weaponNums: null,
    ammo: null,
};

interface Symbols {
    gVars: bigint;
    stageNum: bigint;
    stageFlags: bigint | null;
    difficulty: bigint | null;
    objStatuses: bigint | null;
    objLastIdx: bigint | null;
    chrSlots: bigint | null;
    numChrSlots: bigint | null;
    gameFile: bigint | null;
    stageSetup: bigint | null;
    fileState: bigint | null;
    menuData: bigint | null;
    globalMenuRoot: bigint | null;
}

const readI32 = (reader: GameMemory, at: bigint | null): number | undefined =>
    at ? reader.read(at, 4)?.readInt32LE(0) : undefined;

type InventoryWalk = { nums: number[] } | { unread: string };

/* One walk of the circle from its head, at most `maxItems` nodes. */
function walkInventoryList(reader: GameMemory, head: bigint, maxItems: number): InventoryWalk {
    const nums: number[] = [];
    const visited = new Set<bigint>();
    let cur = head;
    while (visited.size < maxItems) {
        if (!reader.isValidRange(cur, INVITEM_BYTES))
            return { unread: `item ${visited.size + 1} can't be read` };
        visited.add(cur);
        const item = reader.read(cur, INVITEM_BYTES);
        if (!item) return { unread: `item ${visited.size} can't be read` };
        const type = item.readInt32LE(O.invitem.type);
        const wnum =
            type === INVITEMTYPE_WEAP
                ? item.readInt16LE(O.invitem.weap_weapon1)
                : type === INVITEMTYPE_DUAL
                  ? item.readInt32LE(O.invitem.weap_weapon1)
                  : 0;
        if (wnum > 0) nums.push(wnum);
        const next = item.readBigUInt64LE(O.invitem.next);
        if (next === head) return { nums };
        if (next === 0n) return { unread: `item ${visited.size} links to null` };
        if (visited.has(next))
            return { unread: `item ${visited.size} links to an earlier item, not the head` };
        cur = next;
    }
    return { unread: `no way back to the head after ${maxItems} items` };
}

/*
 * The circular player->weapons list, which also holds gadgets and briefcases. A link that can't be
 * read, or a chain that never comes back to the head (a null link, a loop past it, more items than
 * the equipment array holds), gives null (unread), not the items walked so far as if they were the
 * whole list. invInsertItem (inv.c) relinks the circle while the game runs, so a broken walk is
 * walked once more before it counts, and the reason is logged.
 */
export function readInventoryList(
    reader: GameMemory,
    head: bigint,
    equipMaxItems: number,
): number[] | null {
    if (head <= MIN_HEAP_POINTER) return [];
    if (equipMaxItems < MIN_EQUIP_ITEMS || equipMaxItems > MAX_EQUIP_ITEMS) {
        reader.log?.(`inventory list unread: equipmaxitems ${equipMaxItems} is outside 30..32`);
        return null;
    }
    const first = walkInventoryList(reader, head, equipMaxItems);
    if ('nums' in first) return first.nums;
    const second = walkInventoryList(reader, head, equipMaxItems);
    if ('nums' in second) return second.nums;
    reader.log?.(`inventory list unread twice: ${first.unread}; then ${second.unread}`);
    return null;
}

/**
 * Which solo stages the loaded save (`g_GameFile`) has completed, by solo stage index: a best time
 * on any difficulty (endscreen.c writes one on completion; isStageDifficultyUnlocked, mainmenu.c,
 * reads them as completions) or a co-op completion bit. Null when the save can't be read.
 */
export function readMissionsDone(reader: GameMemory, gameFile: bigint): boolean[] | null {
    const file = reader.read(gameFile, O.gamefile.size);
    if (!file) return null;
    const coop = Array.from({ length: PD_SAVED_DIFFICULTIES }, (_, d) =>
        file.readUInt32LE(O.gamefile.coopcompletions + d * 4),
    );
    return Array.from({ length: PD_SOLO_STAGE_COUNT }, (_, stage) => {
        const timed = Array.from({ length: PD_SAVED_DIFFICULTIES }, (_, d) =>
            file.readUInt16LE(O.gamefile.besttimes + (stage * PD_SAVED_DIFFICULTIES + d) * 2),
        ).some(t => t !== 0);
        return timed || coop.some(bits => (bits & (1 << stage)) !== 0);
    });
}

function readGunheld(player: Bytes): number[] {
    const nums: number[] = [];
    for (let g = 0; g < GUNHELD_SLOTS; g++) {
        const w1 = player.readInt32LE(O.player.gunheldarr + g * GUNHELD_STRIDE);
        if (w1 > 0) nums.push(w1);
    }
    return nums;
}

/* The ammo counts and what's loaded, from a player struct read whole (PLAYER_BYTES covers them). */
function readAmmo(player: Bytes, buildId: string | null): PdRawAmmo {
    return {
        ticksPerSecond: PD_SUPPORTED_BUILDS.get(buildId ?? '')?.ticksPerSecond ?? null,
        held: Array.from({ length: PD_AMMO_TYPE_COUNT }, (_, type) =>
            player.readInt32LE(O.player.ammoheldarr + type * 4),
        ),
        currentTypes: Array.from({ length: GUN_FUNCTIONS }, (_, fn) =>
            player.readInt8(O.player.gunctrl_ammotypes + fn),
        ),
        hands: Array.from({ length: HANDS }, (_, h) => {
            const at = O.player.hands + h * O.hand.size;
            return {
                inUse: player.readInt8(at + O.hand.inuse) !== 0,
                loaded: Array.from({ length: GUN_FUNCTIONS }, (_, fn) =>
                    player.readInt32LE(at + O.hand.loadedammo + fn * 4),
                ),
            };
        }),
    };
}

function readProp(reader: GameMemory, propPtr: bigint): Pick<Snapshot, 'pos' | 'roomId'> | null {
    if (!reader.isValidRange(propPtr, PROP_BYTES)) return null;
    const prop = reader.read(propPtr, PROP_BYTES);
    if (!prop) return null;
    const room = prop.readInt16LE(O.prop.rooms);
    return {
        pos: {
            x: prop.readFloatLE(O.prop.pos + 0),
            y: prop.readFloatLE(O.prop.pos + 4),
            z: prop.readFloatLE(O.prop.pos + 8),
        },
        roomId: room >= 0 ? room : undefined,
    };
}

function readPlayer(reader: GameMemory, playerPtr: bigint): PlayerFields {
    if (!reader.isValidRange(playerPtr, PLAYER_BYTES)) return NO_PLAYER;
    const p = reader.read(playerPtr, PLAYER_BYTES);
    if (!p) return NO_PLAYER;
    const floorRoom = p.readInt16LE(O.player.floorroom);
    const prop = readProp(reader, p.readBigUInt64LE(O.player.prop));
    const listed = readInventoryList(
        reader,
        p.readBigUInt64LE(O.player.weapons),
        p.readInt32LE(O.player.equipmaxitems),
    );
    return {
        pauseMode: p.readInt32LE(O.player.pausemode),
        health: p.readFloatLE(O.player.bondhealth),
        armour: p.readFloatLE(O.player.apparentarmour),
        thetaDeg: p.readFloatLE(O.player.vv_theta),
        equippedWeaponNum: p.readInt8(O.player.gunctrl_weaponnum),
        weaponNums: listed === null ? null : [...readGunheld(p), ...listed],
        ammo: readAmmo(p, reader.buildId),
        pos: prop?.pos ?? null,
        /* The prop's room wins over the floor room when it has one. */
        roomId: prop?.roomId ?? (floorRoom >= 0 ? floorRoom : undefined),
    };
}

function readObjectives(reader: GameMemory, syms: Symbols): number[] {
    const lastIdx = readI32(reader, syms.objLastIdx) ?? -1;
    const count = Math.max(0, Math.min(MAX_OBJECTIVES, lastIdx + 1));
    if (!syms.objStatuses || count === 0) return [];
    const buf = reader.read(syms.objStatuses, count * 4);
    if (!buf) return [];
    return Array.from({ length: count }, (_, i) => buf.readUInt32LE(i * 4));
}

function readOneChrSlot(
    reader: GameMemory,
    slots: NonNullable<ReturnType<GameMemory['read']>>,
    at: number,
    playerPropPtr: bigint,
): PdRawChr | null {
    const chrnum = slots.readInt16LE(at + O.chrdata.chrnum);
    const propPtr = slots.readBigUInt64LE(at + O.chrdata.prop);
    const modelPtr = slots.readBigUInt64LE(at + O.chrdata.model);
    if (chrnum < 0 || modelPtr <= MIN_HEAP_POINTER || propPtr <= MIN_HEAP_POINTER) return null;
    if (propPtr === playerPropPtr || !reader.isValidRange(propPtr, PROP_BYTES)) return null;
    const prop = reader.read(propPtr, PROP_BYTES);
    if (!prop) return null;
    const propRoom = prop.readInt16LE(O.prop.rooms);
    const floorRoom = slots.readInt16LE(at + O.chrdata.floorroom);
    const roomId = propRoom >= 0 ? propRoom : floorRoom >= 0 ? floorRoom : undefined;
    return {
        chrnum,
        headnum: slots.readInt8(at + O.chrdata.headnum),
        actionType: slots.readInt8(at + O.chrdata.actiontype),
        bodynum: slots.readInt16LE(at + O.chrdata.bodynum),
        hidden: slots.readUInt32LE(at + O.chrdata.hidden),
        hidden2: slots.readUInt16LE(at + O.chrdata.hidden2),
        chrflags: slots.readUInt32LE(at + O.chrdata.chrflags),
        team: slots.readUInt8(at + O.chrdata.team),
        propType: prop.readUInt8(O.prop.type),
        pos: {
            x: prop.readFloatLE(O.prop.pos + 0),
            y: prop.readFloatLE(O.prop.pos + 4),
            z: prop.readFloatLE(O.prop.pos + 8),
        },
        ...(roomId !== undefined ? { roomId } : {}),
    };
}

/** Reads `g_ChrSlots[0..g_NumChrSlots)` (`chr.c`), skipping Joanna's own prop. */
export function readChrSlots(
    reader: GameMemory,
    chrSlotsSym: bigint | null,
    numChrSlotsSym: bigint | null,
    playerPropPtr = 0n,
): PdRawChr[] | undefined {
    if (!chrSlotsSym || !numChrSlotsSym) return undefined;
    const count = readI32(reader, numChrSlotsSym) ?? 0;
    const slotsPtr = reader.read(chrSlotsSym, 8)?.readBigUInt64LE(0) ?? 0n;
    const totalBytes = count * O.chrdata.size;
    if (count <= 0 || count > MAX_CHR_SLOTS || slotsPtr <= MIN_HEAP_POINTER) return [];
    if (!reader.isValidRange(slotsPtr, totalBytes)) return [];
    const slots = reader.read(slotsPtr, totalBytes);
    if (!slots) return [];
    const out: PdRawChr[] = [];
    for (let i = 0; i < count; i++) {
        const chr = readOneChrSlot(reader, slots, i * O.chrdata.size, playerPropPtr);
        if (chr) out.push(chr);
    }
    return out;
}

/* FILESTATE_SELECTED, MENUROOT_FILEMGR, MENUROOT_4MBFILEMGR (the file select of the game's 4 MB
 * mode, fmb.c) and PAUSEMODE_PAUSING (constants.h) */
const FILE_SELECTED = 1;
const MENU_FILE_SELECT = 6;
const MENU_FILE_SELECT_4MB = 10;
const PAUSING = 1;

/*
 * Whether g_GameFile is the player's chosen save, not the defaults it holds from power-on and
 * from "Change Agent" until a file is loaded (pakInit, menutick.c, filemgr.c). g_FileState turns
 * selected as the file select is asked for (menutick.c), a tick before it opens; the file select
 * has no way out but loading a file (MENUDIALOGFLAG_IGNOREBACK), which opens another menu. So the
 * save is chosen once the state says selected and the file select is neither opening (the pause
 * asked for with its root, playerTickPauseMenu) nor the last menu opened.
 * False on a build without the symbols: not known to be chosen. Null when a read failed.
 */
function isSaveChosen(reader: GameMemory, syms: Symbols, gvars: Bytes): boolean | null {
    const { fileState, menuData, globalMenuRoot } = syms;
    if (!fileState || !menuData || !globalMenuRoot) return false;
    const state = reader.read(fileState, 1)?.readUInt8(0);
    const openRoot = readI32(reader, menuData + BigInt(O.menudata.root));
    const askedRoot = readI32(reader, globalMenuRoot);
    if (state === undefined || openRoot == null || askedRoot == null) return null;
    if (state !== FILE_SELECTED) return false;
    if (openRoot === MENU_FILE_SELECT || openRoot === MENU_FILE_SELECT_4MB) return false;
    if (askedRoot !== MENU_FILE_SELECT) return true;
    const player = gvars.readBigUInt64LE(O.g_vars.currentplayer);
    if (player === 0n) return true;
    const pauseMode = readI32(reader, player + BigInt(O.player.pausemode));
    return pauseMode == null ? null : pauseMode !== PAUSING;
}

function createPdSession(reader: GameMemory, syms: Symbols): PluginSession {
    let lastStage = -1;
    let stableStageTicks = 0;
    const pickupReader = syms.stageSetup ? createPickupReader(reader, syms.stageSetup) : undefined;

    const readFrame = (): number | null =>
        reader.read(syms.gVars + BigInt(O.g_vars.lvframenum), 4)?.readInt32LE(0) ?? null;

    const readSnapshot = (): Snapshot | null => {
        const gvars = reader.read(syms.gVars, GVARS_BYTES);
        const stageBuf = reader.read(syms.stageNum, 4);
        if (!gvars || !stageBuf) return null;
        const stageNum = stageBuf.readInt32LE(0);
        /* the stage's flags decide the flag set's every status: a failed read aborts the sample
         * (testing.md, "Failed reads abort"), rather than read as every flag clear */
        const stageFlagsBuf = syms.stageFlags ? reader.read(syms.stageFlags, 4) : null;
        if (syms.stageFlags && !stageFlagsBuf) return null;
        /* the difficulty picks the stage's objectives: unread, the core would rank it as Agent's
         * and hide the harder ones, so a failed read aborts too; a build without it leaves it out */
        const difficulty = syms.difficulty ? readI32(reader, syms.difficulty) : null;
        if (difficulty === undefined) return null;
        /* the save's completions open the Ref manual's story: a failed read aborts too, rather
         * than read as nothing completed; a build without the symbol leaves them out */
        const saveChosen = isSaveChosen(reader, syms, gvars);
        if (saveChosen === null) return null;
        const missionsDone =
            saveChosen && syms.gameFile ? readMissionsDone(reader, syms.gameFile) : null;
        if (saveChosen && syms.gameFile && !missionsDone) return null;
        stableStageTicks = stageNum === lastStage ? stableStageTicks + 1 : 0;
        lastStage = stageNum;
        const playerPtr = gvars.readBigUInt64LE(O.g_vars.currentplayer);
        const stageStable = stableStageTicks >= STABLE_STAGE_TICKS;
        const playerPropPtr =
            stageStable && reader.isValidRange(playerPtr, PLAYER_BYTES)
                ? (reader.read(playerPtr, PLAYER_BYTES)?.readBigUInt64LE(O.player.prop) ?? 0n)
                : 0n;
        const chrs = stageStable
            ? readChrSlots(reader, syms.chrSlots, syms.numChrSlots, playerPropPtr)
            : undefined;
        /* only the missions' stages have pickup pins (map/pickup-pins.ts) */
        const inMission = stageStable && PD_SOLO_STAGE_IDS.includes(PD_STAGE_IDS[stageNum] ?? '');
        const pickups = inMission
            ? pickupReader?.read(stageNum, gvars.readInt32LE(O.g_vars.lvframenum))
            : pickupReader?.leave();
        /* a failed read aborts the sample, rather than read as a pickup still there */
        if (pickups === null) return null;
        return {
            stageNum,
            difficulty,
            stageFlags: stageFlagsBuf?.readUInt32LE(0) ?? null,
            missionsDone,
            tickMode: gvars.readInt32LE(O.g_vars.tickmode),
            inCutscene: gvars.readInt32LE(O.g_vars.in_cutscene),
            ...(stageStable ? readPlayer(reader, playerPtr) : NO_PLAYER),
            ...(chrs !== undefined ? { chrs } : {}),
            ...(pickups ? { pickups } : {}),
            objectiveStatuses: readObjectives(reader, syms),
        };
    };

    return {
        poll() {
            reader.refreshMappings();
            const sampled = seqlockSample(readFrame, readSnapshot);
            if (!sampled) return null;
            return decodePerfectDarkSnapshot({
                timestamp: Date.now(),
                frame: sampled.frame,
                ...sampled.value,
            });
        },
        /* nothing of its own to release: the core closes the game's memory */
        close: () => undefined,
    };
}

export const perfectDarkPlugin: GamePlugin = {
    gameId: 'perfect-dark',
    stateSchemaVersion: 1,
    capabilities: ['location', 'map_2d', 'objectives', 'inventory', 'stats', 'chat_chips'],
    supportedBuildIds: PD_SUPPORTED_BUILDS,
    executableHints: [
        'pd.pal.x86_64',
        'pd.pal.x86_64.bin',
        'pd.x86_64',
        'pd.x86_64.bin',
        'pd.jpn.x86_64',
    ],

    createSession(reader) {
        const gVars = reader.resolveSymbol('g_Vars');
        const stageNum = reader.resolveSymbol('g_StageNum');
        if (!gVars || !stageNum) return null;
        return createPdSession(reader, {
            gVars,
            stageNum,
            stageFlags: reader.resolveSymbol('g_StageFlags'),
            difficulty: reader.resolveSymbol('g_Difficulty'),
            objStatuses: reader.resolveSymbol('g_ObjectiveStatuses'),
            objLastIdx: reader.resolveSymbol('g_ObjectiveLastIndex'),
            chrSlots: reader.resolveSymbol('g_ChrSlots'),
            numChrSlots: reader.resolveSymbol('g_NumChrSlots'),
            gameFile: reader.resolveSymbol('g_GameFile'),
            stageSetup: reader.resolveSymbol('g_StageSetup'),
            fileState: reader.resolveSymbol('g_FileState'),
            menuData: reader.resolveSymbol('g_MenuData'),
            globalMenuRoot: reader.resolveSymbol('g_GlobalMenuRoot'),
        });
    },
};
