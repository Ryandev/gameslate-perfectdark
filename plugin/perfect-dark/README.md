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
        wayfinding: true
panels:
    vitals: [health, shield]
    inventory:
        items: full
        equipment: true
        counters: true
        icons: rom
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
- **Registry**: the committed registry (`plugin/registry/games/perfect-dark/`, built by `yarn registry:build` from a local decomp checkout) lists the stages with their objectives numbered as the game's own list numbers them on each difficulty ("Objective 1", `objective-numbers.ts`), the items, chips and 98 gated 3-tier hint nodes. It has no maps.
- **Maps and objective text, from the player's ROM**: `plugin/perfect-dark/assets.ts` is the asset extractor (the cog's build button, or `gameslate extract-assets`). From the player's own NTSC 1.1 ROM (`NPDE.1`, the port's `pd.ntsc-final.z64`) or PAL ROM (`NPDP.0`, `pd.pal-final.z64`; `PD_ROMS`, `rom-files.ts`) it builds, per stage: the schematic floorplans (`eld-l1..l2`, `dish-l1`, `dish-s2`, `dish-l2`, `chicago-streets`/`drains`, etc.) traced from the floor tiles, the layers' room numbers, height ranges and affines, the calibration, entry, objective and enemy pins placed on the setup file's pads, and the objectives in the game's own text, in Missions behind their number ("2. …") and on their pins without it: a pin has one label, and the number depends on the difficulty. The local manifest replaces the registry's stages. Other versions of the ROM are named and refused. The cog offers the ROM from `~/Games/PerfectDark/data` (beside the port) or the usual N64 ROM folders (`~/ROMs/n64`, `~/roms/n64`, `~/Emulation/roms/n64`, `~/retrodeck/roms/n64`, `~/.local/share/chimera/content/n64`).

## Map

- **Routes** (`nav/`): each stage's walk graphs come from the pads file's waypoints, the points the game's own characters walk by. The floor tiles are cut into areas whose tiles see each other and the same waypoints (`ground.ts`: from middle to middle, no wall between, no step over 50 units), so a route leaves for the best of them, follows the waypoints and leaves the last for the pin. A way to another floor is marked where it leaves its own floor's ground (a flight's end, a lift's door), which the ROM test checks on every stage (ROUTES-03). They are most of a stage's build: up to about 45 seconds for the largest (Crash Site), on a busy laptop.
- **Geometry & Camera**: Multi-floor vector schematic floorplans (`multi_floor`) across solo missions, with pan/zoom and two-finger 2D rotation.
- **Ground by height** (`map/drawing.ts`, `map/surface.ts`): each floor hands the app the game's own floor tiles with their heights, and the walls that stand on them, so the ground is shaded relative to Joanna: her own height is always the same mid grey, higher ground lighter, lower darker. The game gives her height at her eyes (159 units up, `vv_eyeheight`), so the ground is handed over that much higher. The game marks some ceilings as floor; those are left out, by what the room draws there (`map/ceilings.ts`). Below the floor shown, the lower floors show, darker; a floor above is only an outline. A device that can't shade draws the rooms flat, as before.
- **Floors** (`map/clusters.ts`, `map/storeys.ts`, HEIGHTS-06): a level's rooms are parted into two or three floors at the largest gaps between their heights. Where a quarter or more of such a floor lies over its own ground, the level is cut again at the heights that part the most ground from ground under it: dataDyne's tower has eight floors ("Level 1" the lowest), Pelagic II and the Attack Ship four, the Institute and Air Force One three. A stair's room is on both floors it joins, and Joanna's height says which she is shown on. A storey with nine tenths of one of the floors there were keeps that floor's id, so the notes a player put there stay; the Map puts the others by their saved height (the core's MAP-250).
- **Drawn** (`map/painted/`, DRAWN-01 to DRAWN-04): under the app's Render and Hybrid views lies the level's own floor, seen from straight above, painted from the ROM's room meshes (`map/rooms.ts`), textures and light. It is in the outline's frame, two pixels to a unit of its page. Cut away are roofs over ground the game's characters walk (`nav/walked.ts`), ceilings, what stands more than 150 units over the ground, and more than 40 past its edge, and what of another room pokes through. The light is raised in dark levels, the lower floors are darker, there's a soft shadow at the foot of every fall, and no line is painted in. The light is what the rooms hold for each corner of a face, so a glow can lie on the floor as a wedge (the orange ones by the east wall of dataDyne's Level 1): the game has them so. The pictures are built last, about 6 MB in all: they take about three minutes of the five the whole build does with two builders on a quiet laptop (eight on a busy one), which hold 1.1 to 1.4 GB of memory at the most.
- **Live Entities**: Joanna's live 3D position, heading (`vv_theta`), and active room ID (`prop->rooms` / `floorroom`), plus live guards, Skedar, allies (Elvis, Carrington, Jonathan, Dr. Caroll), and civilians read from `g_ChrSlots` (excluding dead, hidden and cloaked characters and those the mission has switched off until later, and filtered to the active floor via `roomId`). Friend or foe is the game's own rule, what turns its sight blue or red (`friends.ts`: `sightIsPropFriendly`, `sight.c`, with Joanna's own team read live, which the Institute's script changes), and the story's friends by name whatever team a mission has them on. Escape's Elvis is part of the hover bed Joanna pushes, and his own character waits in a far room until he comes round, so his dot follows the bed until then (`carried.ts`); no other mission has her push or carry anyone. In an app that draws health bars, a hurt enemy has one under the dot, and a Skedar leader in WAR! one along the top once he is hurt (`enemy-health.ts`: the character's `damage` and `maxdamage`, as percent of Joanna's own full health).
- **Pins**: Mission objectives, exits, the stage start, enemy spawn points, and custom player map notes. Each is on the floor of the ground it stands on or beside (`standsAt`, `nav/ground.ts`), and on no other.
- **Pickups** (`map/pickup-pins.ts`): the weapons, gadgets, ammo and shields the stage's setup file puts down, each kind a category with its own toggle, shown only on the difficulties the setup places it for (many shields lie only on Agent, or on Agent and Special Agent). A pin is ticked once the game's memory says Joanna took it, and goes when the pickup is gone some other way (`pickups.ts`, `pickup-reader.ts`: the object's own record in `g_StageSetup.props`). What a stage's script changes at the start is written out with its source: Rescue's disguise is in one of five places on Perfect Agent and up, and with the game running only the right one has a pin; Extraction's rocket launchers move on Agent; the G5 Building's N-Bomb depends on how Chicago was played; Skedar Ruins' two Phoenixes appear once its five pillars are destroyed, and Investigation's hidden pair of CMP150s is behind a terminal.

## Vitals, Inventory, Missions & Reference

- **Vitals**: the Health meter at the top of the Items page and Joanna's Shield as a percentage under it (`SHOOTER_METERS`), plus current Agent / Special Agent / Perfect Agent difficulty.
- **Inventory**: Full weapon, classic weapon, keycard, disguise, and mission gadget catalogue, with what a mission has Joanna carry (key cards, a disguise, a bomb) by the names its setup file gives them (`inventory-list.ts`: `player.weapons`, listed as the game's own menu does, `invGetItemByIndex`), with currently equipped item highlighted.
- **Pictures** (`pictures/`): the game has no flat icons, so the asset step draws the 3D model its own inventory menu turns for each item, from the player's ROM: the model file, its textures, the menu's tilt and light, and the parts it hides (`item-models.ts`; the magazine in the air, the muzzle flash, the Falcon 2's other fittings). Drawn at 128 px, seen straight on; near-black guns are lightened so they show on the app's navy (`liftDark`). It is one asset, about a minute's work. The characters' pictures (`character-models.ts`, `character-pictures.ts`) are another: a body with its head set on its neck as the game does (`body0f02ce8c`), arms let down from the model's rest pose, cut to head and shoulders with every head the same size; for Ref's Characters and Enemies, and for the named people's dots on the Map.
- **Ammo**: a count for each type Joanna has rounds of or carries a weapon for (an empty gun reads 0), the rounds loaded in her hands included, as the game's own total counts them (`bgunGetAmmoCount`, `bondgun.c`; `ammo.ts`). It is one number, where the game's screen shows the magazine and the reserve apart. What is thrown or used up is counted only while Joanna has it, and once every mine is laid the count reads "All used": the game keeps the mines in her list, the detonator in her hand, where it drops an empty grenade. The Comms Rider, Tracer Bug and Target Amplifier share one count in the game, shown as "Gadgets to Place". The cloaking device's time is "Cloak Seconds", rounded up as the game's quick menu writes it. The Devastator's rounds, which the SuperDragon's launcher fires too, are "Launcher Rounds".
- **Look**: the app takes the game's blue menu palette (`g_MenuColours[1]`, `theme.ts`): the dialog body's navy, the cyan inner border for what's picked, and the outer border's blue down to the title bar's navy for the pages.
- **Ref, read like the game's manual** (`manual.ts`, `manual-text.ts`, the Nintendo 64 release): a Backstory, The Story So Far (one part per campaign mission, each opening once the loaded save has that mission complete on any difficulty, solo or co-op), the Characters and Enemies (each named once the mission they are met in is complete; those in Joanna's first briefing and dataDyne's guards from the start), and How to Play (the N64 controller's default layout, Control Style 1.1, and the weapons' second functions). The save is `g_GameFile` (`filemgr.c`): a best time on any difficulty, or a co-op completion bit, marks a mission complete (`readMissionsDone`, `source.ts`; offsets probed with `tools/perfect-dark/probe-pd.c` on 2026-12-22, PAL and NTSC alike). A run finished with cheats on or in Perfect Dark mode doesn't count, as in the game's own menus (`endscreen.c`). It is read once an agent is chosen: until then, at power-on and after "Change Agent", the game holds a blank save (`isSaveChosen`, `source.ts`).
- **Missions, Reference & AI**: Live per-difficulty stage objective statuses (`incomplete`, `complete`, `failed`), difficulty & field-gadget quick reference, live state facts (`describeState`), gadget-specific AI prompt chips, and 98 curated 3-tier stage hints.

## Caveats

What ships with a known gap, in a line or two each. [Limitations](#limitations) has the detail.

- **The Ref manual's story (untested):** its parts, characters and enemies open by the loaded
  save's completed missions (`g_GameFile`). When a save counts as chosen was watched in the running
  game; opening a part by finishing a mission was not. Until an agent is chosen the gated entries
  are a "?" with a Reveal.
- **The leaders' health bar in WAR! (untested in play):** an ordinary enemy's health was watched
  falling in the running game, but no run has hurt a Skedar leader, so his bar on the Map hasn't
  been seen. The rule is read from the mission's script.

## Limitations

- **Not tracked:** on the title, in the front-end menus and while a stage loads, the inventory, the weapon in hand and the health and shield bars read "Not tracked": the player struct there is stale or half built (`heldItems`, `meters`, `decode.ts`). So does the inventory when, on two walks in a row, a link of the weapons list can't be read or the list never comes back to its head (a null link, a loop past the head, or more items than the player's `equipmaxitems` says the equipment array holds), or when `equipmaxitems` isn't a count `invInit` sets (30 to 32) (`readInventoryList`, `inventory-list.ts`), or when the object a carried item is, or its name, can't be read; the reason goes to the plugin debug log.
- **Not tracked:** a pickup taken before the app was watching, if the game has since used its place in memory for another gun: its pin is not ticked (`pickups.ts`).
- **Not shown:** until the player builds the assets, stages have no map and objectives show as "Objective N".
- **Not shown:** an objective's number on its pin, only on the card a tap on it opens; and its text there, for maps built before 0.5.11, until the player builds them again.
- **Not shown:** floorplans have no room titles (the registry's SVGs had them; a floorplan drawing has no text).
- **Not shown:** what gets no pin among the pickups: weapons and keycards characters carry, planted mines, what a mission's script hands to Joanna, and mission items that aren't weapons or gadgets of the game's own list; Air Base's shield in the safe, which the game never makes visible; guns that appear only if Joanna is quick (the Villa's pair of CMP150s, Escape's remote mines); an item an objective is about has the objective's pin (`liesInStage`, `map/pickup-pins.ts`).
- **Not shown:** enemy pins mark at most 24 guards per stage, at most one per 160 units; the rest appear only as live dots (`MAX_ENEMIES`, `SAME_ENEMY_SPOT`, `map/pins.ts`).
- **Not shown:** an enemy's armour and shield, which aren't health: the bar stays away until both are worn off, which for a Skedar leader in WAR! is most of the fight. The leader in Skedar Ruins has no bar at all: his shield never runs out, and the spikes behind him are what to destroy. Nor has an enemy knocked out cold.
- **Not shown:** the opponents of the Duel and the other missions' named targets (the President's clone, the dataDyne Captain, Cassandra's bodyguards) aren't marked as bosses: each has a guard's bar, under the dot.
- **Not shown:** cloaked, hidden and dead characters have no live dot, and live characters show only on the floor Joanna is on (`actors.ts`).
- **Not shown:** pictures of a few Inventory items, which stay a name: the two disguises (the game
  poses a whole character for them), bare hands and the briefcase (its menu hides them), and the
  hammer, screwdriver and watch laser (no model). The eight keycards share one picture, as they
  share one model in the game; so do the CamSpy, DrugSpy and BombSpy; so do the Tranquilizer and Psychosis Gun, and the Comms Rider and
  Tracer Bug.
- **Not shown:** the guns the All Guns cheat gives: the game's menu lists every one while it is on, the Inventory only what Joanna picked up or was given.
- **Not shown:** Dr. Caroll's picture, in Ref and on the Map: his entry is open from the start, and it would give away what the story keeps back. The other guards, soldiers and staff keep a plain dot: they have no Ref entry of their own.
- **Not shown:** the characters' pictures until the player builds "Character pictures" from the cog; a player who built the maps before 0.5.11 builds again for them. A guard's is with one of the many heads the game gives its guards. Pictures built with 0.5.12 or before show a shock trooper for Cassandra's bodyguards until they are built again.
- **Not shown:** the Inventory's pictures until the player builds "Inventory pictures" from the
  cog; a player who built the maps before 0.5.9 builds again for them.
- **Not shown:** other players (co-op, counter-operative, Combat Simulator) aren't on the map (front matter: `rivalsOrPlayers: none`).
- **Not shown:** a route doesn't know the doors: it goes through a locked one without saying what opens it (`nav/graph.ts`). Few have a key; most are opened by a mission's script, which the setup file doesn't tie to the door.
- **Not shown:** in Deep Sea (its and the next lines' objectives counted in the setup file's order, not Missions'), a walkable route past a teleport: the game's waypoints stop at each, and which one leads where depends on the difficulty (`func100a_bond_teleports`), which a walk graph can't say, so the line there is straight. So it is to a pin the game's characters have no way within 240 units of: an objective pin each in the Villa (2), the G5 Building (one of objective 2's), Infiltration (2), Escape (5) and Defense (one of objective 1's), two each in Air Force One (1 and 2), Attack Ship (2 and 4) and Skedar Ruins (2 and 5), a few enemies there and in Air Force One, and some rooms' name pins.
- **Not shown:** the second of the two places Escape's objective 5 is about: it is far above every floor drawn.
- **Not shown:** where a wall stands at a route's end: in the G5 Building the last steps to objectives 2 and 5 pass one, from the nearest ground the game's characters reach.
- **Not shown:** walkable routes until the player builds the maps again, for maps built before 0.5.9.
- **Not shown:** the ground shaded by height, for maps built before it was added, until the player builds them again.
- **Not shown:** the Render and Hybrid views' floors, and dataDyne's, the Institute's, Air Force One's, Pelagic II's and the Attack Ship's storeys, for maps built with 0.5.14 or before, until the player builds them again.
- **Not shown:** the way out by a few drops from ledges on no ground of the floor they're shown on, two in Deep Sea and two in Infiltration's level; and a route from a few ground pieces a step wide, five over dataDyne and the Institute, which no way off is near (`nav/graph.ts`, ROUTES-03).
- **Not shown:** in the pictures, whatever is an object and not part of the level (doors, lifts, desks, crates), water moving and lights changing. Where an object stands on ground the level itself doesn't paint, such as a roof's fans, a small gap takes the colours round it and a large one is dark.
- **Not shown:** ground and walls that are objects, not part of the level: lifts, doors, crates, desks. A lift's shaft shows the ground at its foot.
- **Not shown:** the Ref manual's story past the Backstory until an agent is chosen (at power-on
  and after "Change Agent"): the gated parts, characters and enemies are a "?" with a Reveal
  there. A mission finished with cheats on or in Perfect Dark mode doesn't open its part
  (the game records no completion for it). The four special assignments have no part.
- **Not shown:** in the pictures, a place under ground of the same floor that is walked too: about 1 place in 15 of those the game's characters walk. Most is under a stair, a gallery or a bridge. The largest is Area 51's Lower Level (Infiltration, Rescue, Escape, Maian SOS), whose lowest rooms lie under the ones over them; then Pelagic II's Level 3, the Attack Ship's Level 4, the Institute's Level 2 and Air Base's Upper Levels. Joanna's arrow and the pins are still drawn there, over the ground above. The roof the Villa's objective 2 pin is on isn't painted either: the room under it is.
- **Can be wrong:** the floor of a note the player put before building the maps again, on dataDyne Central's Upper Levels, the Attack Ship's Mid Levels, either floor of Pelagic II or Air Force One, or the Institute's Lower Level. Those floors are now several, and the note is shown on the one its saved height says. That is right for a note put on Joanna; one tapped onto the map may land on the wrong floor.
- **Can be wrong:** maps built with 0.5.13 or before take a few ceilings for ground, until the player builds them again: spots of the Institute's lower level and of most missions but dataDyne Central's are shaded as if higher than they are.
- **Can be wrong:** halfway up a stair between two storeys Joanna is shown on the upper one already, where that stair is drawn darker, as lower ground: her eyes are over its floor.
- **Can be wrong:** some ground still lies under other ground of its own floor: a few of the places the game's characters walk by in dataDyne's tower and the Attack Ship, and some in the Villa, Infiltration and the G5 Building, which hide too little to be cut.
- **Can be wrong:** a bystander the game's own sight turns red on is an enemy here too: Air Force One's stewards and crew, Rescue's and the Maian ship's lab technicians.
- **Can be wrong:** crouching brings Joanna's eyes down, and the shading takes them for her height, so all the ground at her level goes lighter while she is down, about a quarter of the way to the lightest.
- **Not supported:** only the NTSC 1.1 and PAL ROMs are read: a player with only an NTSC 1.0 or Japanese dump gets no maps.
- **Not supported:** the N64 ROM (`NPDE`) in an emulator is not covered here (only the native Linux x86_64 port).

## Verification

- Enemies' health: on 2026-12-25, `pd.pal.x86_64` on ChimeraOS, headless, WAR! left to itself for two and a half minutes with nothing pressed: 27 Skedar warriors fighting the Maians started whole (188) and 24 of them lost health step by step in the pack's own reading, down to as little as 3, until they died and left the Map; two knocked out had no health from then on; the leader, whom nobody reached, stayed whole. Bars weren't watched in the app beside the game. The whole reading took 0.6 ms (2.6 ms at worst) with up to 12 people sent.
- Friend and foe: on 2026-12-24, every stage's setup file and scripts read for who is on which team (the decompilation's `src/setups/`), and `pd.x86_64` on the dev machine, headless: in the Institute, Joanna's team and her people's as the script sets them, Carrington and all eight others friends.
- Escape's Elvis: on 2026-12-24, `pd.x86_64` on the dev machine, headless: from the opening scene on, his dot was in Joanna's room, just ahead of her, and stayed there as she pushed the bed back and forth through three rooms. The scene where he comes round was read in the script, not seen.
- Routes: on 2026-12-23, over every stage of the real ROM: the core's own planner drew routes from the entry to the objective pins of Chicago, Investigation, the G5 Building, the Villa, Skedar Ruins and Deep Sea, looked at over the floors. Again for 0.5.10, planned to every pin as the app does it, on the first floor that lists the pin: all but the pins [Limitations](#limitations) names have a route. Of the routes' 3,345 straight stretches, 118 pass a wall: 69 from one waypoint to another (the game's own ways: lifts, ledges, doorways), 49 as they leave or reach the waypoints, across a corner. In a running game (`pd.pal.x86_64` on ChimeraOS, headless) Joanna was placed at 49 points along two of them, the Villa's way to objective 6 and the G5 Building's to objective 4: at each the game kept her in the room, on the ground and on the floor the map gives, and her arrow, replayed in the app at nine of them, was on the route. Neither route was walked.
- Ground by height: on 2026-12-23, all 22 stages built from the NTSC 1.1 ROM: at each of the game's waypoints that has ground, the shaded floor has ground at Joanna's height (the most it was off is under 25 units, on a few tiles that aren't flat). Looked at in the app at phone and iPad size with her put at places of 14 stages, not in a running game.
- Floors and pictures: on 2026-12-25, all 22 stages built from the NTSC 1.1 ROM: at each of the game's waypoints that has ground, the floor the app picks for Joanna shows that ground, and on the levels cut into storeys every pin is on the storey of the ground nearest it. Each picture has every spot of its outline's ground and nothing more than 60 units past it. On 2026-12-27, over the same 22 stages: painted ground under Joanna at every one of those waypoints, on the floor the app picks for her, and under every pin or, for what hangs on a wall or lies off the ground, right beside it; fewer than one waypoint in 50 is on the plain dark tint, a third of them in the Institute's training room with the dark grid floor. Looked at in the app at phone and iPad size, with Joanna put at places of three levels, not in a running game; no picture was compared with the game's own screen.
- ROMs: on 2026-12-23, all 22 stages' maps, routes and objective text and the 75 pictures were built from the NTSC 1.1 and the PAL ROM and compared: the same, byte for byte. The floors drawn from above and the split into storeys came later and have been built from the NTSC 1.1 ROM only: from PAL they are untested. In the decomp the two releases' ground for the missions differs only in two upright walls in Area 51; whether the drawn rooms and the textures themselves are the same is not known.
- Item names: on 2026-12-23, read from the NTSC 1.1 ROM's gun names and each mission's setup file (its text overrides). "De Vries' Necklace", "Hammer", "Screwdriver" and "Watch Laser" are ours: the game writes "Necklace" and has no name for the others. "Presidential Scanner" is how Crash Site's text has it (the gun table: "President Scanner"), and Defense calls the briefcase "Sensitive info". The running game's own inventory menu was compared in three missions (`pd.pal.x86_64` on ChimeraOS, headless): Defection's Falcon 2 (Silencer), and Mr. Blonde's Revenge's whole list: Unarmed, Mauler, BombSpy, Cloaking Device, Skedar Bomb; and Air Base's: Unarmed, Crossbow, DrugSpy, Horizon Scanner. No other mission's menu was, a key card's among them.
- Character pictures: on 2026-12-24, all 15 built from the NTSC 1.1 ROM and looked at large, in Ref and as dots, at phone and tablet size. Not compared with the running game; the PAL ROM gives the same pictures, byte for byte.
- Item pictures: on 2026-12-23, all 75 looked at large and at 32 px; every bank texture not packed with zlib (616) unpacked the same by the decompilation's own C. Seen on the app's Items page at phone and tablet size, on the files the asset step built. Four (Mauler, Crossbow, DrugSpy, Horizon Scanner) were looked at beside the running game's own menu: the same models, which the menu turns. The rest were not.
- The save: on 2026-12-23, `pd.pal.x86_64` on the dev machine with a new agent: from power-on through the file select, the Institute, its pause menu and "Change Agent", the plugin's rule for a chosen save matched what the game's menus showed at each step.
- Pickups: on 2026-12-23, `pd.pal.x86_64` on the dev machine, with Joanna moved onto them: Defection's and Investigation's shield, weapons and ammo each ticked as the shield bar or ammo count rose; in Skedar Ruins a crate broken by gunfire left its Mauler's pin, which ticked as the game said "Picked up a Mauler"; Rescue on Perfect Agent had one of the five disguises; Extraction's rocket launchers lay where the Agent pins are. The pickups of the PAL and NTSC setup files are the same in every stage. Not seen in a running game: a pickup destroyed, Escape's Autosurgeon and the G5 Building's N-Bomb present, and the hidden guns of Skedar Ruins and Investigation appearing.
- Mines: on 2026-12-24, `pd.x86_64` on the dev machine, headless, Crash Site: three remote mines thrown one by one, and the count was the game's own at each step (3, 2, 1, 0), with the detonator still in hand and Remote Mine still in the list at 0. The other thrown things were read in the code, not thrown.
- Ammo: on 2026-12-23, `pd.pal.x86_64` on the dev machine, Defection: the count fell by three with three shots and held through a reload, equal each time to the magazine plus the reserve on the game's screen; which weapon uses which ammo matched the running game's `g_Weapons`. On ChimeraOS the same day, headless: Defection's, Mr. Blonde's Revenge's and Air Base's counts equalled the magazine plus the reserve, and with the cloaking device on, Cloak Seconds counted down with the game's quick menu (30, 27, 22, 16) and held at 14 once it was off, for both.
- Verified live on ChimeraOS (`pd.pal.x86_64` and `pd.x86_64`) and covered by unit/demo checks (`source.test.ts`, `live.test.ts`, the core's `yarn ui:demo`).
