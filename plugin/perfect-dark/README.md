---
gameId: perfect-dark
title: Perfect Dark
builds:
    - id: 0925a5f6e0de10051c35266dac91f2e6771078bd
      label: PC port PAL final (pd.pal.x86_64)
      verification: live_played
    - id: 78eeb068a6707049c30a08e925e643cc3cab9e6c
      label: PC port NTSC final (pd.x86_64)
      verification: live_played
map:
    status: done
    assetSource: local_rom
    geometry: vector_surfaces
    layers: multi_floor
    controls:
        panZoom: true
        rotate2d: true
        tilt3d: false
    player:
        position: true
        heading: true
        roomOrFloor: true
    actors:
        enemies: dots
        npcs: dots
        rivalsOrPlayers: none
    pins:
        exits: true
        collectiblesOrItems: true
        objectives: true
        pointsOfInterest: false
        autoHideCollected: false
        customNotes: true
        wayfinding: false
panels:
    vitals: [health, shield]
    inventory:
        items: full
        equipment: true
        counters: true
        icons: glyphs
    missions:
        main: true
        side: false
        collectibles: false
    reference: [backstory, story_so_far, people, how_to_play, enemies, difficulties, gadgets_guide]
    timelines: false
    ai:
        stateFacts: true
        chips: true
        curatedHints: true
        wayfindNudges: true
---

# Perfect Dark

## Builds & Asset Extraction

- **Supported Builds**: Native Linux x86_64 PC port (`fgsfdsfgs/perfect_dark`), supporting both PAL (`0925a5f6…`, `pd.pal.x86_64`) and NTSC (`78eeb068…`, `pd.x86_64`) executables with symbol-resolved offsets (`g_Vars`, `g_StageNum`, `g_Objectives`, `g_ChrSlots`, `g_NumChrSlots`, verified via `tools/perfect-dark/probe-pd.c`).
- **Registry**: the committed registry (`plugin/registry/games/perfect-dark/`, built by `yarn registry:build` from a local decomp checkout) lists the stages with their objectives numbered ("Objective 1"), the items, chips and 98 gated 3-tier hint nodes. It has no maps.
- **Maps and objective text, from the player's ROM**: `plugin/perfect-dark/assets.ts` is the asset extractor (the cog's build button, or `gameslate extract-assets`). From the player's own NTSC 1.1 ROM (`NPDE.1`, the `pd.ntsc-final.z64` the PC port runs from) it builds, per stage: the schematic floorplans (`ame-l1..l3`, `dish-l1..l2`, `chicago-streets`/`drains`, etc.) traced from the floor tiles, the layers' room numbers, height ranges and affines, the calibration, entry, objective and enemy pins placed on the setup file's pads, and the objectives in the game's own text. The local manifest replaces the registry's stages. Other versions of the ROM are named and refused. The cog offers the ROM from `~/Games/PerfectDark/data` (beside the port) or the usual N64 ROM folders (`~/ROMs/n64`, `~/roms/n64`, `~/Emulation/roms/n64`, `~/retrodeck/roms/n64`, `~/.local/share/chimera/content/n64`).

## Map

- **Geometry & Camera**: Multi-floor vector schematic floorplans (`multi_floor`) across solo missions, with pan/zoom and two-finger 2D rotation.
- **Live Entities**: Joanna's live 3D position, heading (`vv_theta`), and active room ID (`prop->rooms` / `floorroom`), plus live guards, Skedar, allies (Elvis, Carrington, Jonathan, Dr. Caroll), and civilians read from `g_ChrSlots` (excluding dead, hidden, and cloaked characters, and filtered to the active floor via `roomId`).
- **Pins**: Mission objectives, exits, the stage start, enemy spawn points, and custom player map notes.

## Vitals, Inventory, Missions & Reference

- **Vitals**: Health and shield meters (`SHOOTER_METERS`), plus current Agent / Special Agent / Perfect Agent difficulty.
- **Inventory**: Full weapon, classic weapon, keycard, disguise, and mission gadget catalogue (`readGunheld` + `player.weapons`), with currently equipped item highlighted.
- **Ammo**: a count for each type Joanna has rounds of or carries a weapon for (an empty gun reads 0), the rounds loaded in her hands included, as the game's own total counts them (`bgunGetAmmoCount`, `bondgun.c`; `ammo.ts`). It is one number, where the game's screen shows the magazine and the reserve apart. The Comms Rider, Tracer Bug and Target Amplifier share one count in the game, shown as "Gadgets to Place". The Devastator's rounds, which the SuperDragon's launcher fires too, are "Launcher Rounds".
- **Look**: the app takes the game's blue menu palette (`g_MenuColours[1]`, `theme.ts`): the dialog body's navy, the cyan inner border for what's picked, and the outer border's blue down to the title bar's navy for the pages.
- **Ref, read like the game's manual** (`manual.ts`, `manual-text.ts`, the Nintendo 64 release): a Backstory, The Story So Far (one part per campaign mission, each opening once the loaded save has that mission complete on any difficulty, solo or co-op), the Characters and Enemies (each named once the mission they are met in is complete; those in Joanna's first briefing and dataDyne's guards from the start), and How to Play (the N64 controller's default layout, Control Style 1.1, and the weapons' second functions). The save is `g_GameFile` (`filemgr.c`): a best time on any difficulty, or a co-op completion bit, marks a mission complete (`readMissionsDone`, `source.ts`; offsets probed with `tools/perfect-dark/probe-pd.c` on 2026-12-22, PAL and NTSC alike). A run finished with cheats on or in Perfect Dark mode doesn't count, as in the game's own menus (`endscreen.c`). The save is read only in a mission: in the Carrington Institute hub, where the file select opens, and on the title it may still be the defaults (`menutick.c`).
- **Missions, Reference & AI**: Live per-difficulty stage objective statuses (`incomplete`, `complete`, `failed`), difficulty & field-gadget quick reference, live state facts (`describeState`), gadget-specific AI prompt chips, and 98 curated 3-tier stage hints.

## Caveats

What ships with a known gap, in a line or two each. [Limitations](#limitations) has the detail.

- **The Ref manual's story (untested):** its parts, characters and enemies open by the loaded save's
  completed missions (`g_GameFile`), a read the decomp names and a probe placed but no screen has
  shown yet. Outside a mission (the Institute hub, the title, the menus) it isn't read, so there
  the gated entries are a "?" with a Reveal.

## Limitations

- **Not tracked:** on the title, in the front-end menus and while a stage loads, the inventory, the weapon in hand and the health and shield bars read "Not tracked": the player struct there is stale or half built (`heldItems`, `meters`, `decode.ts`). So does the inventory when, on two walks in a row, a link of the weapons list can't be read or the list never comes back to its head (a null link, a loop past the head, or more items than the player's `equipmaxitems` says the equipment array holds), or when `equipmaxitems` isn't a count `invInit` sets (30 to 32) (`readInventoryList`, `source.ts`; the reason goes to the plugin debug log).
- **Not shown:** until the player builds the assets, stages have no map and objectives show as "Objective N".
- **Not shown:** floorplans have no room titles (the registry's SVGs had them; a floorplan drawing has no text).
- **Not shown:** weapon, ammo, shield and gadget pickups lying in a stage have no pins: the extractor pins objectives, exits, entries and enemies only (`map/pins.ts`, `map/landmarks.ts`).
- **Not shown:** enemy pins mark at most 24 guards per stage, at most one per 160 units; the rest appear only as live dots (`MAX_ENEMIES`, `SAME_ENEMY_SPOT`, `map/pins.ts`).
- **Not shown:** cloaked, hidden and dead characters have no live dot, and live characters show only on the floor Joanna is on (`actors.ts`).
- **Not shown:** pictures in the Inventory: every weapon, gadget, keycard and disguise is its name
  alone. The game has no flat icon to build for them: its inventory menu draws the item's 3D model,
  turning. A picture would mean rendering each model from the player's ROM, as gameslate-gamecube
  draws The Wind Waker's figurines; that isn't built.
- **Not shown:** the cloaking device's time left: the game keeps it as an ammo count in ticks, and the Ammo counts leave it out (`ammo.ts`).
- **Not shown:** the map has no wayfinding routes, and other players (co-op, counter-operative, Combat Simulator) aren't on it (front matter: `wayfinding: false`, `rivalsOrPlayers: none`).
- **Not shown:** the Ref manual's story past the Backstory on the title, in the menus, in the
  Carrington Institute hub and while a stage loads: the save (`g_GameFile`) is read only in a
  mission (`missionFlags`, `decode.ts`), so the gated parts, characters and enemies are a "?" with a
  Reveal there. A mission finished with cheats on or in Perfect Dark mode doesn't open its part
  (the game records no completion for it). The four special assignments have no part.
- **Not supported:** only the NTSC 1.1 ROM is read: a player with only a PAL or Japanese dump gets no maps.
- **Not supported:** the N64 ROM (`NPDE`) in an emulator is not covered here (only the native Linux x86_64 port).

## Verification

- Ammo: on 2026-12-23, `pd.pal.x86_64` on the dev machine, Defection: the count fell by three with three shots and held through a reload, equal each time to the magazine plus the reserve on the game's screen; which weapon uses which ammo matched the running game's `g_Weapons`.
- Verified live on ChimeraOS (`pd.pal.x86_64` and `pd.x86_64`) and covered by unit/demo checks (`source.test.ts`, `live.test.ts`, the core's `yarn ui:demo`).
