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
    reference: [difficulties, gadgets_guide]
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
- **Maps and objective text, from the player's ROM**: `plugin/perfect-dark/assets.ts` is the asset extractor (the cog's build button, or `gameslate extract-assets`). From the player's own NTSC 1.1 ROM (`NPDE.1`, the `pd.ntsc-final.z64` the PC port runs from) it builds, per stage: the schematic floorplans (`ame-l1..l3`, `dish-l1..l2`, `chicago-streets`/`drains`, etc.) traced from the floor tiles, the layers' room numbers, height ranges and affines, the calibration, entry, objective and enemy pins placed on the setup file's pads, and the objectives in the game's own text. The local manifest replaces the registry's stages. Other versions of the ROM are named and refused.

## Map

- **Geometry & Camera**: Multi-floor vector schematic floorplans (`multi_floor`) across solo missions, with pan/zoom and two-finger 2D rotation.
- **Live Entities**: Joanna's live 3D position, heading (`vv_theta`), and active room ID (`prop->rooms` / `floorroom`), plus live guards, Skedar, allies (Elvis, Carrington, Jonathan, Dr. Caroll), and civilians read from `g_ChrSlots` (excluding dead, hidden, and cloaked characters, and filtered to the active floor via `roomId`).
- **Pins**: Key mission objectives, gadgets, exits, and custom player map notes.

## Vitals, Inventory, Missions & Reference

- **Vitals**: Health and shield meters (`SHOOTER_METERS`), plus current Agent / Special Agent / Perfect Agent difficulty.
- **Inventory**: Full weapon, classic weapon, keycard, disguise, and mission gadget catalogue (`readGunheld` + `player.weapons`), with currently equipped item highlighted.
- **Missions, Reference & AI**: Live per-difficulty stage objective statuses (`incomplete`, `complete`, `failed`), difficulty & field-gadget quick reference, live state facts (`describeState`), gadget-specific AI prompt chips, and 98 curated 3-tier stage hints.

## Known Gaps

- Until the player builds the assets, stages have no map and objectives show as "Objective N".
- Only the NTSC 1.1 ROM is read: a player with only a PAL or Japanese dump gets no maps.
- Floorplans have no room titles (the registry's SVGs had them; a floorplan drawing has no text).
- N64 ROM (`NPDE`) in an emulator is not covered here (only the native Linux x86_64 port).

## Verification

- Verified live on ChimeraOS (`pd.pal.x86_64` and `pd.x86_64`) and covered by unit/demo checks (`source.test.ts`, `live.test.ts`, the core's `yarn ui:demo`).
