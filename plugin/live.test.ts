import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
    checkCatalogue,
    packViewsFor,
    progressCountProblems,
    spoilerProblems,
    type GameState,
} from '@gameslate/sdk';
import { buildPlugin } from '@gameslate/sdk/build';
import {
    inspectPlugin,
    loadQuickJs,
    readPluginManifest,
    type InspectedPlugin,
} from '@gameslate/sdk/host';
import { beforeAll, describe, expect, it } from 'vitest';
import { fakePdProcess } from './perfect-dark/fake-pd.js';
import { PD_STRUCT_OFFSETS_514BF7A as O } from './perfect-dark/offsets.js';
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
const SYMBOLS = {
    g_Vars: BASE,
    g_StageNum: BASE + 0x800n,
    g_StageFlags: BASE + 0x810n,
    g_Difficulty: BASE + 0x820n,
    g_ObjectiveStatuses: BASE + 0x830n,
    g_ObjectiveLastIndex: BASE + 0x870n,
    g_ChrSlots: BASE + 0x880n,
    g_NumChrSlots: BASE + 0x890n,
};
const PLAYER = BASE + 0x1000n;
const PLAYER_PROP = BASE + 0x3000n;
const SLOTS = BASE + 0x3100n;
const GUARD_PROP = BASE + 0x3600n;

/* Joanna in Chicago on Special Agent with one objective done, the reprogrammer in hand and a
 * guard nearby: every struct the session reads. */
function chicago(tweak: (p: ReturnType<typeof fakePdProcess>) => void = () => undefined) {
    const p = fakePdProcess(BASE, 0x4000, new Map(Object.entries(SYMBOLS)), NTSC_FINAL);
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
    p.i8(pl(O.player.gunctrl_weaponnum), 0x37);
    p.i32(pl(O.player.gunheldarr), 0x37);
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
    p.f32(GUARD_PROP + BigInt(O.prop.pos), -1300);
    p.i16(GUARD_PROP + BigInt(O.prop.rooms), 78);
    tweak(p);
    return p.memory;
}

const INVITEM = BASE + 0x3800n;

/* One weapon in the weapons circle, linked back to itself, under invInit's equipmaxitems. */
function chicagoHolding(equipMaxItems: number) {
    return chicago(p => {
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
        for (const pack of plugin.live.packs) expect(progressCountProblems(pack.catalogue)).toEqual([]);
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
        expect(last?.inventory).toContain('reprogrammer');
        expect(last?.enemies?.length).toBe(1);
        const pack = plugin.live.packs[0];
        expect(pack && last && packViewsFor(pack, last)).toEqual(
            last && packViewsFor(perfectDarkPack, last),
        );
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

    it('reads nothing while the stage flags cannot be read, rather than every flag clear', () => {
        expect(thirdPollBlocking(SYMBOLS.g_StageFlags)).toBeNull();
        expect(thirdPollBlocking(SYMBOLS.g_ChrSlots + 0x10000n)).not.toBeNull();
    });
});
