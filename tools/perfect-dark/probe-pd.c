/*
 * Compiler-verified 64-bit struct offset probe for Perfect Dark PC port (`fgsfdsfgs/perfect_dark`,
 * commit `514bf7a`). Reproduces every offset already in `games/perfect-dark/offsets.ts`, then
 * prints `struct chrdata` and `struct prop` layout for live map actors, and `struct gamefile`'s
 * mission completions (`g_GameFile`, the save the Ref manual's story opens by).
 * Then the ammo and hand fields, the objects a stage places and the bytes each setup command
 * takes in memory.
 *
 * Compile & run against PAL (`VERSION=4, PAL=1`) and NTSC (`VERSION=2, PAL=0`):
 *   mkdir -p /tmp/pd-stubs && : > /tmp/pd-stubs/animations.h && : > /tmp/pd-stubs/sequences.h
 *   cc -std=c11 -funsigned-char -DMATCHING=0 -DPIRACYCHECKS=0 -DROM_SIZE=32 -DAVOID_UB=1 \
 *      -D_LANGUAGE_C=1 -DPLATFORM_64BIT=1 -DPAL=1 -DVERSION=4 \
 *      -I/tmp/pd-stubs -I$PD/include -I$PD/include/PR -I$PD/src/include \
 *      -I$PD/src/lib/ultra/audio -I$PD/port/include \
 *      games/perfect-dark/tools/probe-pd.c -o /tmp/probe-pd && /tmp/probe-pd
 */
#include <stddef.h>
#include <stdio.h>
#include <ultra64.h>
/* Skip build-time generated enum-only include lists (lang, pads, tiles). */
#define _IN_LANG_H
#define _IN_PADS_H
#define _IN_TILES_H
#include "constants.h"
#include "types.h"

int main(void) {
    printf("sizeof(g_vars)    = 0x%zx\n", sizeof(struct g_vars));
    printf("g_vars.lvframenum = 0x%zx\n", offsetof(struct g_vars, lvframenum));
    printf("g_vars.currentplayer = 0x%zx\n", offsetof(struct g_vars, currentplayer));
    printf("g_vars.tickmode   = 0x%zx\n", offsetof(struct g_vars, tickmode));
    printf("g_vars.stagenum   = 0x%zx\n", offsetof(struct g_vars, stagenum));
    printf("g_vars.in_cutscene = 0x%zx\n", offsetof(struct g_vars, in_cutscene));
    printf("player.prop       = 0x%zx\n", offsetof(struct player, prop));
    printf("player.bondhealth = 0x%zx\n", offsetof(struct player, bondhealth));
    printf("player.floorroom  = 0x%zx\n", offsetof(struct player, floorroom));
    printf("player.pausemode  = 0x%zx\n", offsetof(struct player, pausemode));
    printf("player.weapons    = 0x%zx\n", offsetof(struct player, weapons));
    printf("player.equipmaxitems = 0x%zx\n", offsetof(struct player, equipmaxitems));
    printf("prop.type         = 0x%zx\n", offsetof(struct prop, type));
    printf("prop.pos          = 0x%zx\n", offsetof(struct prop, pos));
    printf("prop.rooms        = 0x%zx\n", offsetof(struct prop, rooms));
    printf("prop.chr          = 0x%zx\n", offsetof(struct prop, chr));
    printf("sizeof(chrdata)   = 0x%zx\n", sizeof(struct chrdata));
    printf("chrdata.chrnum    = 0x%zx\n", offsetof(struct chrdata, chrnum));
    printf("chrdata.headnum   = 0x%zx\n", offsetof(struct chrdata, headnum));
    printf("chrdata.actiontype = 0x%zx\n", offsetof(struct chrdata, actiontype));
    printf("chrdata.bodynum   = 0x%zx\n", offsetof(struct chrdata, bodynum));
    printf("chrdata.hidden    = 0x%zx\n", offsetof(struct chrdata, hidden));
    printf("chrdata.chrflags  = 0x%zx\n", offsetof(struct chrdata, chrflags));
    printf("chrdata.prop      = 0x%zx\n", offsetof(struct chrdata, prop));
    printf("chrdata.model     = 0x%zx\n", offsetof(struct chrdata, model));
    printf("chrdata.damage    = 0x%zx\n", offsetof(struct chrdata, damage));
    printf("chrdata.maxdamage = 0x%zx\n", offsetof(struct chrdata, maxdamage));
    printf("chrdata.team      = 0x%zx\n", offsetof(struct chrdata, team));
    printf("chrdata.hidden2   = 0x%zx\n", offsetof(struct chrdata, hidden2));
    printf("chrdata.floorroom = 0x%zx\n", offsetof(struct chrdata, floorroom));
    printf("menudata.root     = 0x%zx\n", offsetof(struct menudata, root));
    printf("sizeof(gamefile)  = 0x%zx\n", sizeof(struct gamefile));
    printf("gamefile.besttimes = 0x%zx\n", offsetof(struct gamefile, besttimes));
    printf("gamefile.coopcompletions = 0x%zx\n", offsetof(struct gamefile, coopcompletions));
    printf("NUM_SOLOSTAGES    = %d\n", NUM_SOLOSTAGES);
    /* the rounds carried (bgunGetAmmoCount, bondgun.c) */
    printf("player.hands = 0x%zx\n", offsetof(struct player, hands));
    printf("player.gunctrl = 0x%zx\n", offsetof(struct player, gunctrl));
    printf("player.ammoheldarr = 0x%zx\n", offsetof(struct player, ammoheldarr));
    printf("hand.inuse = 0x%zx\n", offsetof(struct hand, inuse));
    printf("hand.loadedammo = 0x%zx\n", offsetof(struct hand, loadedammo));
    printf("gunctrl.ammotypes = 0x%zx\n", offsetof(struct gunctrl, ammotypes));
    printf("stagesetup.props = 0x%zx\n", offsetof(struct stagesetup, props));
    printf("prop.flags = 0x%zx\n", offsetof(struct prop, flags));
    printf("prop.parent = 0x%zx\n", offsetof(struct prop, parent));
    printf("defaultobj.hidden2 = 0x%zx\n", offsetof(struct defaultobj, hidden2));
    printf("defaultobj.type = 0x%zx\n", offsetof(struct defaultobj, type));
    printf("defaultobj.modelnum = 0x%zx\n", offsetof(struct defaultobj, modelnum));
    printf("defaultobj.pad = 0x%zx\n", offsetof(struct defaultobj, pad));
    printf("defaultobj.flags = 0x%zx\n", offsetof(struct defaultobj, flags));
    printf("defaultobj.flags2 = 0x%zx\n", offsetof(struct defaultobj, flags2));
    printf("defaultobj.prop = 0x%zx\n", offsetof(struct defaultobj, prop));
    printf("defaultobj.model = 0x%zx\n", offsetof(struct defaultobj, model));
    printf("defaultobj.hidden = 0x%zx\n", offsetof(struct defaultobj, hidden));
    printf("weaponobj.weaponnum = 0x%zx\n", offsetof(struct weaponobj, weaponnum));
    printf("sizeof(hand)      = 0x%zx\n", sizeof(struct hand));
    printf("ammoheldarr count = %zu\n", sizeof(((struct player *)0)->ammoheldarr) / sizeof(s32));
    /* a stage's props list in memory: bytes per command, as setupGetCmdLength (setuputils.c)
     * counts them; the ones it gives in words are fixed there */
#define CMD(type, name) printf("cmd 0x%02x = %zu\n", type, sizeof(struct name) / sizeof(u32) * 4)
    CMD(OBJTYPE_CHR, packedchr);
    CMD(OBJTYPE_DOOR, doorobj);
    CMD(OBJTYPE_DOORSCALE, doorscaleobj);
    CMD(OBJTYPE_BASIC, defaultobj);
    CMD(OBJTYPE_DEBRIS, debrisobj);
    CMD(OBJTYPE_GLASS, glassobj);
    CMD(OBJTYPE_TINTEDGLASS, tintedglassobj);
    CMD(OBJTYPE_SAFE, safeobj);
    CMD(OBJTYPE_GASBOTTLE, gasbottleobj);
    CMD(OBJTYPE_KEY, keyobj);
    CMD(OBJTYPE_ALARM, alarmobj);
    CMD(OBJTYPE_CCTV, cctvobj);
    CMD(OBJTYPE_AMMOCRATE, ammocrateobj);
    CMD(OBJTYPE_WEAPON, weaponobj);
    CMD(OBJTYPE_SINGLEMONITOR, singlemonitorobj);
    CMD(OBJTYPE_MULTIMONITOR, multimonitorobj);
    CMD(OBJTYPE_HANGINGMONITORS, hangingmonitorsobj);
    CMD(OBJTYPE_AUTOGUN, autogunobj);
    CMD(OBJTYPE_LINKGUNS, linkgunsobj);
    CMD(OBJTYPE_HAT, hatobj);
    CMD(OBJTYPE_GRENADEPROB, grenadeprobobj);
    CMD(OBJTYPE_LINKLIFTDOOR, linkliftdoorobj);
    CMD(OBJTYPE_SAFEITEM, safeitemobj);
    CMD(OBJTYPE_MULTIAMMOCRATE, multiammocrateobj);
    CMD(OBJTYPE_SHIELD, shieldobj);
    CMD(OBJTYPE_TAG, tag);
    CMD(OBJTYPE_RENAMEOBJ, textoverride);
    CMD(OBJTYPE_BEGINOBJECTIVE, objective);
    CMD(OBJTYPE_BRIEFING, briefingobj);
    CMD(OBJTYPE_PADLOCKEDDOOR, padlockeddoorobj);
    CMD(OBJTYPE_TRUCK, truckobj);
    CMD(OBJTYPE_HELI, heliobj);
    CMD(OBJTYPE_CAMERAPOS, cameraposobj);
    CMD(OBJTYPE_LIFT, liftobj);
    CMD(OBJTYPE_CONDITIONALSCENERY, linksceneryobj);
    CMD(OBJTYPE_BLOCKEDPATH, blockedpathobj);
    CMD(OBJTYPE_HOVERBIKE, hoverbikeobj);
    CMD(OBJTYPE_HOVERPROP, hoverpropobj);
    CMD(OBJTYPE_FAN, fanobj);
    CMD(OBJTYPE_HOVERCAR, hovercarobj);
    CMD(OBJTYPE_CHOPPER, chopperobj);
    CMD(OBJTYPE_PADEFFECT, padeffectobj);
    CMD(OBJTYPE_MINE, weaponobj);
    CMD(OBJTYPE_ESCASTEP, escalatorobj);
    CMD(OBJECTIVETYPE_HOLOGRAPH, criteria_holograph);
    CMD(OBJECTIVETYPE_ENTERROOM, criteria_roomentered);
    CMD(OBJECTIVETYPE_THROWINROOM, criteria_throwinroom);
    printf("g_vars.textoverrides = 0x%zx\n", offsetof(struct g_vars, textoverrides));
    printf("sizeof(textoverride) = 0x%zx\n", sizeof(struct textoverride));
    printf("textoverride.weapon = 0x%zx\n", offsetof(struct textoverride, weapon));
    printf("textoverride.next = 0x%zx\n", offsetof(struct textoverride, next));
    printf("textoverride.obj  = 0x%zx\n", offsetof(struct textoverride, obj));
    printf("invitem.prop      = 0x%zx\n", offsetof(struct invitem, type_prop.prop));
    printf("prop.obj          = 0x%zx\n", offsetof(struct prop, obj));
    printf("defaultobj.flags2 = 0x%zx\n", offsetof(struct defaultobj, flags2));
    return 0;
}
