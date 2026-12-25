# gameslate-perfectdark

A [GameSlate](https://www.npmjs.com/package/@gameslate/sdk) plugin for Perfect Dark, read live from
the PC port ([fgsfdsfgs/perfect_dark](https://github.com/fgsfdsfgs/perfect_dark)). The game's
folder, `plugin/perfect-dark/`, carries its own `README.md` with YAML frontmatter validated
against `GameSupportSchema`.

```bash
yarn install
yarn run check   # typecheck, lint caps, tests (in the core's own sandbox), build, validate, support
yarn check-and-commit -m "type(scope): description" <path>...   # the check, then a commit of only those paths, on exit 0
```

Built against `@gameslate/sdk` ^0.4.5. The agent skills in `.claude/skills/` are the how-to, and
`.claude/rules/` the rules they cite.

## Registry data and game text

`yarn registry:build` builds the game's committed registry entry (manifest and hints, no maps)
into `plugin/registry/games/perfect-dark/`, the stage-flag and objective tables in
`plugin/perfect-dark/data/`, and the AI command and body tables in `plugin/perfect-dark/map/`,
from a local checkout of the decomp (`PD_SRC`, see `.env.local.example`). The output is
byte-stable: rebuilding changes nothing unless the inputs did.

Everything traced from the game (floorplans, room numbers, affines, spawn, objective and enemy
positions) and the game's own text are built on the player's PC from their own NTSC 1.1 or PAL ROM, by
the asset extractor (`plugin/perfect-dark/assets.ts`), and never committed. The registry numbers
the objectives ("Objective 1"); the extractor's local manifest replaces each stage with its map
and its objectives' real text. `plugin/perfect-dark/assets.rom.test.ts` runs it over every stage
of a real ROM when `N64_ROMS` is set (it skips otherwise), and `yarn rom:check` checks the text
reader against the decomp.

## Tests against your own files

Tests that need the game's files (the ROM, the decomp) run only when their variable is set, and
the normal check skips them. `.env.local.example` lists every variable the repo reads: copy it to
`.env.local` (git-ignored) and fill in your paths. Code ported from another project is named in
`THIRD_PARTY_NOTICES.md` (`plugin/notices.test.ts` checks every `Derived from` file is).

## Themes

The game's look comes from four seed colours taken from its own menus
(`plugin/perfect-dark/theme.ts`). `plugin/theme.test.ts` holds its text to 4.5:1, its base dark
and its accent out of the done green, as the sdk's `themeProblems` checks every game.

## Support Matrix

<!-- gameslate:support-table:start -->

| Game | Builds | Map & Layers | Camera | Live on Map | Pins & Wayfind | Inventory & Missions | Ref & AI |
|---|---|---|---|---|---|---|---|
| [Perfect Dark](plugin/perfect-dark/README.md) | `0925a5f6…` (live), `78eeb068…` (live) | 2D surfaces · multi-floor | pan/zoom, 2D rotate | player (heading+room), enemies (dots), NPCs (dots) | exits, items, objectives, wayfind, notes | items (full)+gear+game icons; missions (main) | ref (7), chips, hints, wayfind UI |

<!-- gameslate:support-table:end -->

## Release

Bump the version in `package.json` and `plugin/manifest.json`, then push a `vX.Y.Z` tag. The release
workflow runs the whole check, then uploads `perfect-dark-X.Y.Z.zip`, its `.sha256` and
`manifest.json`. Players add the plugin in GameSlate's settings (the cog, "Add plugin") with
`https://github.com/<owner>/gameslate-perfectdark/releases/latest/download/manifest.json`, and
GameSlate checks that URL for updates.

## Disclaimer

GameSlate is an unofficial, free, open source project. It is not made, endorsed or sponsored by, or
affiliated with, any game's publisher or developer, or any console maker. Game and console names
are trademarks of their owners and are used only to say what GameSlate works with. This repository
contains no games, ROMs, or artwork or audio copied from them: maps and pictures are built on your
own PC from your own copy of the game.

If you hold rights in something you think this repository contains, please
[open an issue](https://github.com/Ryandev/gameslate-perfectdark/issues/new) saying what and where, and
it will be looked at promptly.
