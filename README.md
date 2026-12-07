# gameslate-perfectdark

A [GameSlate](https://www.npmjs.com/package/@gameslate/sdk) plugin for Perfect Dark, read live from
the PC port ([fgsfdsfgs/perfect_dark](https://github.com/fgsfdsfgs/perfect_dark)). The game's
folder, `plugin/perfect-dark/`, carries its own `README.md` with YAML frontmatter validated
against `GameSupportSchema`.

```bash
yarn install
yarn run check   # typecheck, tests (in the core's own sandbox), build, validate, support
yarn check-and-commit -m "type(scope): description" <path>...   # the check, then a commit of only those paths, on exit 0
```

Built against `@gameslate/sdk` ^0.3.34.

## Registry data and game text

`yarn registry:build` builds the game's committed registry entry (manifest and hints, no maps)
into `plugin/registry/games/perfect-dark/`, the stage-flag and objective tables in
`plugin/perfect-dark/data/`, and the AI command and body tables in `plugin/perfect-dark/map/`,
from a local checkout of the decomp (`PD_SRC`, see `.env.local.example`). The output is
byte-stable: rebuilding changes nothing unless the inputs did.

Everything traced from the game (floorplans, room numbers, affines, spawn, objective and enemy
positions) and the game's own text are built on the player's PC from their own NTSC 1.1 ROM, by
the asset extractor (`plugin/perfect-dark/assets.ts`), and never committed. The registry numbers
the objectives ("Objective 1"); the extractor's local manifest replaces each stage with its map
and its objectives' real text. `plugin/perfect-dark/assets.rom.test.ts` runs it over every stage
of a real ROM when `N64_ROMS` is set (it skips otherwise), and `yarn rom:check` checks the text
reader against the decomp.

## Support Matrix

<!-- gameslate:support-table:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Perfect Dark](plugin/perfect-dark/README.md) | `0925a5f6…` (live), `78eeb068…` (live) | 2D surfaces · multi-floor | pan/zoom, 2D rotate | player (heading+room), enemies (dots), NPCs (dots) | exits, items, objectives, notes | items (full)+gear; missions (main) | ref (2), chips, hints, wayfind UI |

<!-- gameslate:support-table:end -->
