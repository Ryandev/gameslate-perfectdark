import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
    checkCatalogue,
    packViewsFor,
    progressCountProblems,
    spoilerProblems,
    type GameState,
} from '@mabelguide/sdk';
import { buildPlugin } from '@mabelguide/sdk/build';
import {
    inspectPlugin,
    loadQuickJs,
    readPluginManifest,
    type InspectedPlugin,
} from '@mabelguide/sdk/host';
import { beforeAll, describe, expect, it } from 'vitest';
import { fakePdProcess } from './perfect-dark/fake-pd.js';
import { PD_COMMAND_BYTES, PD_STRUCT_OFFSETS_514BF7A as O } from './perfect-dark/offsets.js';
import { PROPFLAG_ENABLED } from './perfect-dark/pickups.js';
import perfectDarkPack from './perfect-dark/pack.js';
import { perfectDarkPlugin } from './perfect-dark/source.js';

/*
 * The plugin as the core runs it: built with the sdk's builder, checked and loaded by the sdk's
 * host (the core's own sandbox), and compared with the same code run natively. Moved from the
 * core's tests/sandbox-plugins.test.ts.
 */

/*
 * A clock that never moves: this test isn't about the sandbox's time budgets, and on the real
 * clock a load or poll slow on a loaded machine was cut off as over its budget (2026-12-18).
 * The core holds each budget with its own test. The plugin's code here must end by itself.
 */
const stillClock = (): number => 0;

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'perfect-dark-sandbox-'));
let plugin: InspectedPlugin;

beforeAll(async () => {
    await buildPlugin({ srcDir: path.resolve(__dirname), outDir: out, testedWith: ['test'] });
    const read = readPluginManifest(out);
    if ('problem' in read) throw new Error(read.problem);
    const inspected = inspectPlugin(await loadQuickJs(), out, read.manifest, {
        coreVersion: 'test',
        log: () => {},
        now: stillClock,
    });
    if (typeof inspected === 'string') throw new Error(inspected);
    plugin = inspected;
}, 60_000);

const BASE = 0x100000n;
/* pd.x86_64, the NTSC build the offsets were verified against */
const NTSC_FINAL = '78eeb068a6707049c30a08e925e643cc3cab9e6c';
const PAL_FINAL = '0925a5f6e0de10051c35266dac91f2e6771078bd';
const SYMBOLS = {
    g_Vars: BASE,
    g_StageNum: BASE + 0x800n,
    g_StageFlags: BASE + 0x810n,
    g_Difficulty: BASE + 0x820n,
    g_ObjectiveStatuses: BASE + 0x830n,
    g_ObjectiveLastIndex: BASE + 0x870n,
    g_ChrSlots: BASE + 0x880n,
    g_NumChrSlots: BASE + 0x890n,
    g_GameFile: BASE + 0x900n,
    g_StageSetup: BASE + 0xf00n,
    g_FileState: BASE + 0xf40n,
    g_MenuData: BASE + 0xf50n,
    g_GlobalMenuRoot: BASE + 0xf60n,
};
const PLAYER = BASE + 0x1000n;
const PLAYER_PROP = BASE + 0x3000n;
const SLOTS = BASE + 0x3100n;
const GUARD_PROP = BASE + 0x3600n;

/* Joanna in Chicago on Special Agent with one objective done, the reprogrammer in hand and a
 * guard nearby: every struct the session reads. */
function chicago(
    tweak: (p: ReturnType<typeof fakePdProcess>) => void = () => undefined,
    buildId = NTSC_FINAL,
) {
    const p = fakePdProcess(BASE, 0x4000, new Map(Object.entries(SYMBOLS)), buildId);
    const g = (o: number) => SYMBOLS.g_Vars + BigInt(o);
    p.i32(g(O.g_vars.lvframenum), 420);
    p.ptr(g(O.g_vars.currentplayer), PLAYER);
    p.i32(g(O.g_vars.tickmode), 1);
    p.i32(SYMBOLS.g_StageNum, 0x1d);
    p.u32(SYMBOLS.g_StageFlags, 0x800);
    p.i32(SYMBOLS.g_Difficulty, 1);
    p.i32(SYMBOLS.g_ObjectiveLastIndex, 2);
    p.u32(SYMBOLS.g_ObjectiveStatuses, 1);
    const pl = (o: number) => PLAYER + BigInt(o);
    p.ptr(pl(O.player.prop), PLAYER_PROP);
    p.f32(pl(O.player.bondhealth), 0.75);
    p.f32(pl(O.player.apparentarmour), 0.5);
    p.f32(pl(O.player.vv_theta), 90);
    p.i8(pl(O.player.gunctrl_weaponnum), 0x36);
    p.i16(pl(O.player.floorroom), 12);
    p.f32(PLAYER_PROP + BigInt(O.prop.pos), -1412);
    p.f32(PLAYER_PROP + BigInt(O.prop.pos + 4), -75);
    p.f32(PLAYER_PROP + BigInt(O.prop.pos + 8), 1930);
    p.i16(PLAYER_PROP + BigInt(O.prop.rooms), 78);
    p.ptr(SYMBOLS.g_ChrSlots, SLOTS);
    p.i32(SYMBOLS.g_NumChrSlots, 1);
    p.i16(SLOTS + BigInt(O.chrdata.chrnum), 7);
    p.i16(SLOTS + BigInt(O.chrdata.bodynum), 0x6e);
    p.ptr(SLOTS + BigInt(O.chrdata.prop), GUARD_PROP);
    p.ptr(SLOTS + BigInt(O.chrdata.model), 0x200000n);
    p.u8(GUARD_PROP + BigInt(O.prop.type), 3);
    p.u8(GUARD_PROP + BigInt(O.prop.flags), PROPFLAG_ENABLED);
    p.f32(GUARD_PROP + BigInt(O.prop.pos), -1300);
    p.i16(GUARD_PROP + BigInt(O.prop.rooms), 78);
    /* the save: Defection on Agent, Investigation on Special Agent and Extraction on Perfect
     * Agent by best time; the Villa by a co-op completion on Agent, Chicago by one on Special
     * Agent and the G5 Building by one on Perfect Agent; the first and last special assignments
     * (Mr. Blonde's Revenge, the Duel) by best time; Area 51 not yet */
    const file = (o: number) => SYMBOLS.g_GameFile + BigInt(o);
    const bestTime = (stage: number, difficulty: number) =>
        file(O.gamefile.besttimes + (stage * 3 + difficulty) * 2);
    /* chosen: the file select (menu 6) gave way to the main menu (2) */
    p.u8(SYMBOLS.g_FileState, 1);
    p.i32(SYMBOLS.g_MenuData + BigInt(O.menudata.root), 2);
    p.i32(SYMBOLS.g_GlobalMenuRoot, 2);
    p.i16(bestTime(0, 0), 312);
    p.i16(bestTime(1, 1), 455);
    p.i16(bestTime(2, 2), 0xfff);
    p.u32(file(O.gamefile.coopcompletions + 0 * 4), 1 << 3);
    p.u32(file(O.gamefile.coopcompletions + 1 * 4), 1 << 4);
    p.u32(file(O.gamefile.coopcompletions + 2 * 4), 1 << 5);
    p.i16(bestTime(17, 0), 600);
    p.i16(bestTime(20, 2), 90);
    tweak(p);
    return p.memory;
}

const INVITEM = BASE + 0x3800n;

/* One weapon in the weapons circle, linked back to itself, under invInit's equipmaxitems. */
function chicagoHolding(
    equipMaxItems: number,
    tweak: (p: ReturnType<typeof fakePdProcess>) => void = () => undefined,
) {
    return chicago(p => {
        tweak(p);
        p.ptr(PLAYER + BigInt(O.player.weapons), INVITEM);
        p.i32(PLAYER + BigInt(O.player.equipmaxitems), equipMaxItems);
        p.i32(INVITEM + BigInt(O.invitem.type), 1);
        p.i16(INVITEM + BigInt(O.invitem.weap_weapon1), 0x02);
        p.ptr(INVITEM + BigInt(O.invitem.next), INVITEM);
    });
}

const withoutClock = (s: GameState | null | undefined) =>
    s ? { ...s, provenance: { ...s.provenance, asOf: 0 } } : s;

describe('in the sandbox', () => {
    it('is accepted by the core, with no warnings, and its catalogue is whole', () => {
        expect(plugin.live.sources.map(s => s.gameId)).toEqual(['perfect-dark']);
        expect(plugin.warnings).toEqual([]);
        for (const pack of plugin.live.packs) expect(checkCatalogue(pack.catalogue)).toEqual([]);
        /* always-drawn text names nothing the pack gates with revealWhen (sdk 0.6.0's spoiler levels) */
        for (const pack of plugin.live.packs) expect(spoilerProblems(pack.catalogue)).toEqual([]);
        /* design rule 12: a count toward a whole opens the checklist of what's left */
        for (const pack of plugin.live.packs)
            expect(progressCountProblems(pack.catalogue)).toEqual([]);
    });

    it('decodes the PC port exactly as natively, poll after poll', () => {
        const boxed = plugin.live.sources[0]?.createSession(chicago());
        const native = perfectDarkPlugin.createSession(chicago());
        /* the player is read once the stage number has held for two polls */
        const polls = [1, 2, 3].map(() => [boxed?.poll(), native?.poll()]);
        for (const [b, n] of polls) expect(withoutClock(b)).toEqual(withoutClock(n));
        /* before the stage number settles the player isn't read: what she holds is unknown, not nothing */
        expect(polls[0]?.[0]).not.toHaveProperty('inventory');
        expect(polls[0]?.[0]).not.toHaveProperty('equipped');
        expect(polls[0]?.[0]).not.toHaveProperty('counters');
        expect(polls[0]?.[0]).not.toHaveProperty('stats');
        const last = polls[2]?.[0];
        expect(last).toMatchObject({
            locationId: 'chicago',
            difficulty: 'special_agent',
            objectives: { obj_0: 'complete' },
            counters: { healthPct: 75, shieldPct: 50 },
        });
        expect(last?.inventory).toContain('data_uplink');
        expect(last?.enemies?.length).toBe(1);
        const pack = plugin.live.packs[0];
        expect(pack && last && packViewsFor(pack, last)).toEqual(
            last && packViewsFor(perfectDarkPack, last),
        );
    });

    it("VALUES-05: lists a key card Joanna has by the stage's own name for it", () => {
        const [prop, obj, override] = [INVITEM + 0x100n, INVITEM + 0x200n, INVITEM + 0x300n];
        const memory = chicago(p => {
            p.ptr(PLAYER + BigInt(O.player.weapons), INVITEM);
            p.i32(PLAYER + BigInt(O.player.equipmaxitems), 30);
            p.i32(INVITEM + BigInt(O.invitem.type), 2);
            p.ptr(INVITEM + BigInt(O.invitem.prop), prop);
            p.ptr(INVITEM + BigInt(O.invitem.next), INVITEM);
            p.u8(prop + BigInt(O.prop.type), 1);
            p.ptr(prop + BigInt(O.prop.obj), obj);
            p.ptr(override + BigInt(O.textoverride.obj), obj);
            p.i32(override + BigInt(O.textoverride.weapon), 0x45);
            p.ptr(SYMBOLS.g_Vars + BigInt(O.g_vars.textoverrides), override);
        });
        const session = perfectDarkPlugin.createSession(memory);
        const last = [1, 2, 3].map(() => session?.poll()).at(-1);
        expect(last?.inventory).toEqual(['keycard_1', 'data_uplink']);
    });

    /* Regression: a grenade she had thrown stayed in Gear: gunheldarr times all she has ever held. */
    it('VALUES-05: leaves out what Joanna held and no longer has', () => {
        const session = perfectDarkPlugin.createSession(
            chicagoHolding(30, p => p.i32(PLAYER + BigInt(O.player.gunheldarr), 0x1e)),
        );
        const last = [1, 2, 3].map(() => session?.poll()).at(-1);
        expect(last?.inventory).toEqual(['falcon2', 'data_uplink']);
    });

    /* the walk's cap is the player's own equipmaxitems: a count invInit can't set leaves it unread */
    it("reads the weapons list under the player struct's equipmaxitems", () => {
        const thirdPoll = (memory: ReturnType<typeof chicago>) => {
            const session = perfectDarkPlugin.createSession(memory);
            return [1, 2, 3].map(() => session?.poll()).at(-1);
        };
        expect(thirdPoll(chicagoHolding(30))).toHaveProperty('inventory');
        expect(thirdPoll(chicagoHolding(0))).not.toHaveProperty('inventory');
    });

    it('VALUES-02: reads the ammo in reserve and in each hand from the player struct', () => {
        const memory = chicago(p => {
            const pl = (o: number) => PLAYER + BigInt(o);
            /* reserves: pistol (1) 40, rifle (4) 200, ECM mines (0x20, the array's last) 2 */
            p.i32(pl(O.player.ammoheldarr + 1 * 4), 40);
            p.i32(pl(O.player.ammoheldarr + 4 * 4), 200);
            p.i32(pl(O.player.ammoheldarr + 0x20 * 4), 2);
            /* the gun in hand takes pistol rounds first, Devastator grenades (0xb) second */
            p.i8(pl(O.player.gunctrl_ammotypes), 1);
            p.i8(pl(O.player.gunctrl_ammotypes + 1), 0x0b);
            const hand = (h: number, o: number) => pl(O.player.hands + h * O.hand.size + o);
            p.i8(hand(0, O.hand.inuse), 1);
            p.i32(hand(0, O.hand.loadedammo), 8);
            p.i32(hand(0, O.hand.loadedammo + 4), 6);
            p.i8(hand(1, O.hand.inuse), 1);
            p.i32(hand(1, O.hand.loadedammo), 5);
        });
        const session = plugin.live.sources[0]?.createSession(memory);
        const last = [1, 2, 3].map(() => session?.poll()).at(-1);
        expect(last?.counters).toEqual({
            healthPct: 75,
            shieldPct: 50,
            ammo_pistol: 53,
            ammo_rifle: 200,
            ammo_devastator: 6,
            ammo_ecm_mine: 2,
        });
    });

    it.each([
        ['NTSC', NTSC_FINAL, 30],
        ['PAL', PAL_FINAL, 36],
    ])(
        "VALUES-02: tells the cloaking device's time by the %s build's clock",
        (_, build, seconds) => {
            const memory = chicago(p => {
                p.i8(PLAYER + BigInt(O.player.gunctrl_weaponnum), 0x31);
                p.i32(PLAYER + BigInt(O.player.ammoheldarr + 0x14 * 4), 1800);
            }, build);
            const session = perfectDarkPlugin.createSession(memory);
            const last = [1, 2, 3].map(() => session?.poll()).at(-1);
            expect(last?.counters?.cloak_seconds).toBe(seconds);
        },
    );

    it('VALUES-02: counts no rounds of a hand not in use', () => {
        const memory = chicago(p => {
            const pl = (o: number) => PLAYER + BigInt(o);
            p.i32(pl(O.player.ammoheldarr + 1 * 4), 40);
            p.i8(pl(O.player.gunctrl_ammotypes), 1);
            p.i8(pl(O.player.gunctrl_ammotypes + 1), -1);
            p.i32(pl(O.player.hands + O.hand.size + O.hand.loadedammo), 5);
        });
        const session = perfectDarkPlugin.createSession(memory);
        const last = [1, 2, 3].map(() => session?.poll()).at(-1);
        expect(last?.counters?.ammo_pistol).toBe(40);
    });

    /* a shield still there, then one the player has: the stage's list is a shield's command (0x15,
     * pad 0x21) and the end's */
    const chicagoWithShield = (parentType: number | null, stage = 0x1d) =>
        chicago(p => {
            const list = BASE + 0x3900n;
            const prop = BASE + 0x3a00n;
            const parent = BASE + 0x3b00n;
            const obj = (o: number) => list + BigInt(o);
            p.i32(SYMBOLS.g_StageNum, stage);
            p.ptr(SYMBOLS.g_StageSetup + BigInt(O.stagesetup.props), list);
            p.u8(obj(O.defaultobj.type), 0x15);
            p.i16(obj(O.defaultobj.pad), 0x21);
            p.ptr(obj(O.defaultobj.prop), prop);
            p.ptr(obj(O.defaultobj.model), 0x200000n);
            p.u8(obj((PD_COMMAND_BYTES[0x15] ?? 0) + O.defaultobj.type), 0x34);
            p.u8(prop + BigInt(O.prop.flags), 0x04);
            if (parentType === null) return;
            p.ptr(prop + BigInt(O.prop.parent), parent);
            p.u8(parent, parentType);
        });
    const pickupFlagsAfter = (memory: ReturnType<typeof chicago>, polls = 3) => {
        const session = plugin.live.sources[0]?.createSession(memory);
        const last = Array.from({ length: polls }, () => session?.poll()).at(-1);
        return Object.entries(last?.flags ?? {}).filter(([f]) => /^(taken|gone)-/.test(f));
    };

    it('PICKUPS-02: reads whether a pickup was taken, in a mission once its stage has settled', () => {
        const flags = (taken: boolean) => [
            ['taken-chicago-0-33', taken],
            ['gone-chicago-0-33', false],
        ];
        expect(pickupFlagsAfter(chicagoWithShield(null))).toEqual(flags(false));
        expect(pickupFlagsAfter(chicagoWithShield(6))).toEqual(flags(true));
        expect(pickupFlagsAfter(chicagoWithShield(6), 1)).toEqual([]);
        /* the Institute is no mission, and a build without g_StageSetup reads none */
        expect(pickupFlagsAfter(chicagoWithShield(6, 0x26))).toEqual([]);
        expect(pickupFlagsAfter(chicago())).toEqual([]);
    });

    const peopleIn = (tweak: (p: ReturnType<typeof fakePdProcess>) => void) => {
        const session = plugin.live.sources[0]?.createSession(chicago(tweak));
        const last = [1, 2, 3].map(() => session?.poll()).at(-1);
        return { enemies: last?.enemies, npcs: last?.npcs };
    };

    it("PEOPLE-01: takes Joanna's team from her own character, as the Institute's script sets it", () => {
        const HERS = SLOTS + BigInt(O.chrdata.size);
        const institute = (joannaTeam: number) =>
            peopleIn(p => {
                p.i32(SYMBOLS.g_StageNum, 0x26);
                p.i32(SYMBOLS.g_NumChrSlots, 2);
                p.u8(SLOTS + BigInt(O.chrdata.team), 0x20);
                p.ptr(HERS + BigInt(O.chrdata.prop), PLAYER_PROP);
                p.u8(HERS + BigInt(O.chrdata.team), joannaTeam);
            });
        expect(institute(0x32)).toMatchObject({ enemies: [], npcs: [{ id: 'chr_7' }] });
        expect(institute(0x10)).toMatchObject({ enemies: [{ id: 'chr_7' }], npcs: [] });
    });

    it("PEOPLE-03: has Escape's Elvis on the bed, not where his character waits", () => {
        const LIST = BASE + 0x3900n;
        const BED_PROP = BASE + 0x3b00n;
        const people = peopleIn(p => {
            p.i32(SYMBOLS.g_StageNum, 0x19);
            p.i16(SLOTS + BigInt(O.chrdata.chrnum), 0x22);
            p.u8(SLOTS + BigInt(O.chrdata.team), 0x10);
            p.ptr(SYMBOLS.g_StageSetup + BigInt(O.stagesetup.props), LIST);
            p.u8(LIST + BigInt(O.defaultobj.type), 0x35);
            p.i16(LIST + BigInt(O.defaultobj.modelnum), 0x33);
            p.i16(LIST + BigInt(O.defaultobj.pad), 0x3bd);
            p.ptr(LIST + BigInt(O.defaultobj.prop), BED_PROP);
            p.u8(LIST + BigInt((PD_COMMAND_BYTES[0x35] ?? 0) + O.defaultobj.type), 0x34);
            p.u8(BED_PROP + BigInt(O.prop.flags), PROPFLAG_ENABLED);
            p.f32(BED_PROP + BigInt(O.prop.pos), 777);
            p.i16(BED_PROP + BigInt(O.prop.rooms), 77);
        });
        expect(people.npcs).toMatchObject([{ id: 'chr_34', x: 777, roomId: 77 }]);
    });

    it('PEOPLE-04, PEOPLE-05: reads each enemy’s damage from their own slot, in the sandbox', () => {
        const hurt = (stage: number, body: number) =>
            peopleIn(p => {
                p.i32(SYMBOLS.g_StageNum, stage);
                p.i16(SLOTS + BigInt(O.chrdata.bodynum), body);
                p.f32(SLOTS + BigInt(O.chrdata.damage), 3);
                p.f32(SLOTS + BigInt(O.chrdata.maxdamage), 4);
            }).enemies;
        const health = { left: 13, full: 50 };
        expect(hurt(0x1d, 0x6e)).toMatchObject([{ id: 'chr_7', health }]);
        expect(hurt(0x1d, 0x6e)?.[0]).not.toHaveProperty('boss');
        expect(hurt(0x16, 0x93)).toMatchObject([{ label: 'Skedar Leader', health, boss: true }]);
        expect(hurt(0x2a, 0x93)?.[0]).not.toHaveProperty('health');
    });

    /* a failed read of one address the state's statuses hang on aborts the sample */
    const thirdPollBlocking = (blocked: bigint) => {
        const memory = chicago();
        const session = perfectDarkPlugin.createSession({
            ...memory,
            read: (address, length) => (address === blocked ? null : memory.read(address, length)),
        });
        return [1, 2, 3].map(() => session?.poll()).at(-1);
    };

    it('VALUES-01: reads nothing while the difficulty cannot be read, never reading it as Agent', () => {
        expect(thirdPollBlocking(SYMBOLS.g_Difficulty)).toBeNull();
        /* the same poll with nothing blocked has a state, so the null is the difficulty's */
        expect(thirdPollBlocking(SYMBOLS.g_ChrSlots + 0x10000n)).toMatchObject({
            locationId: 'chicago',
        });
    });

    it('PEOPLE-01: reads nothing while Joanna or anyone near her cannot be read, never friends as enemies', () => {
        for (const [what, address] of Object.entries({
            count: SYMBOLS.g_NumChrSlots,
            pointer: SYMBOLS.g_ChrSlots,
            slots: SLOTS,
            guard: GUARD_PROP,
            joanna: PLAYER,
        }))
            expect(thirdPollBlocking(address), what).toBeNull();
    });

    it("reads the save's completed missions, by best time on any difficulty or co-op", () => {
        const flags = thirdPollBlocking(SYMBOLS.g_ChrSlots + 0x10000n)?.flags ?? {};
        expect(Object.entries(flags).filter(([f, on]) => f.startsWith('done-') && on)).toEqual([
            ['done-defection', true],
            ['done-investigation', true],
            ['done-extraction', true],
            ['done-villa', true],
            ['done-chicago', true],
            ['done-g5_building', true],
            ['done-mbr', true],
            ['done-duel', true],
        ]);
        /* every solo stage is read, the rest as not done: 17 missions and 4 special assignments */
        expect(Object.keys(flags).filter(f => f.startsWith('done-'))).toHaveLength(21);
        expect(flags['done-infiltration']).toBe(false);
        expect(flags['done-war']).toBe(false);
    });

    it('reads nothing while the save cannot be read, rather than no mission done', () => {
        expect(thirdPollBlocking(SYMBOLS.g_GameFile)).toBeNull();
    });

    it("PICKUPS-02: reads nothing while the stage's props list cannot be read, not every pickup there", () => {
        expect(thirdPollBlocking(SYMBOLS.g_StageSetup + BigInt(O.stagesetup.props))).toBeNull();
    });

    /* what the running game held at each step, power-on to "Change Agent" (2026-12-23); the 4 MB
     * mode's row is read from fmb.c, not seen */
    it.each([
        ['at power-on', { state: 0, open: 0, asked: 0, pause: 0 }, false],
        ['with the file select open', { state: 1, open: 6, asked: 6, pause: 3 }, false],
        ['with the 4 MB file select open', { state: 1, open: 10, asked: 0, pause: 3 }, false],
        ['in the menu a loaded file opens', { state: 1, open: 2, asked: 6, pause: 3 }, true],
        ['walking the Institute', { state: 1, open: 2, asked: 6, pause: 0 }, true],
        ['paused there', { state: 1, open: 2, asked: 2, pause: 3 }, true],
        ['once a stage loaded', { state: 1, open: 0, asked: 2, pause: 0 }, true],
        ['as another agent is asked for', { state: 2, open: 2, asked: 2, pause: 3 }, false],
        ['before the file select reopens', { state: 0, open: 0, asked: 2, pause: 0 }, false],
        ['as it is asked for', { state: 1, open: 0, asked: 6, pause: 1 }, false],
    ])('PDREF-02: the save %s is read only when it is a chosen one', (_, menu, read) => {
        const session = plugin.live.sources[0]?.createSession(
            chicago(p => {
                p.i32(SYMBOLS.g_StageNum, 0x26);
                p.u8(SYMBOLS.g_FileState, menu.state);
                p.i32(SYMBOLS.g_MenuData + BigInt(O.menudata.root), menu.open);
                p.i32(SYMBOLS.g_GlobalMenuRoot, menu.asked);
                p.i32(PLAYER + BigInt(O.player.pausemode), menu.pause);
            }),
        );
        const last = [1, 2, 3].map(() => session?.poll()).at(-1);
        expect(last?.locationId).toBe('ci_training');
        expect(last?.flags['done-defection']).toBe(read ? true : undefined);
        expect(last?.flags['done-infiltration']).toBe(read ? false : undefined);
    });

    it.each(['g_FileState', 'g_GlobalMenuRoot'] as const)(
        'reads nothing while %s cannot be read, rather than guess whether a save is chosen',
        name => {
            expect(thirdPollBlocking(SYMBOLS[name])).toBeNull();
        },
    );

    it('leaves the missions out on a build without g_GameFile', () => {
        const memory = chicago();
        const session = perfectDarkPlugin.createSession({
            ...memory,
            resolveSymbol: name => (name === 'g_GameFile' ? null : memory.resolveSymbol(name)),
        });
        const last = [1, 2, 3].map(() => session?.poll()).at(-1);
        expect(last).toMatchObject({ locationId: 'chicago' });
        expect(Object.keys(last?.flags ?? {}).filter(f => f.startsWith('done-'))).toEqual([]);
    });

    it('reads nothing while the stage flags cannot be read, rather than every flag clear', () => {
        expect(thirdPollBlocking(SYMBOLS.g_StageFlags)).toBeNull();
        expect(thirdPollBlocking(SYMBOLS.g_ChrSlots + 0x10000n)).not.toBeNull();
    });
});
