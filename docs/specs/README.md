# Acceptance criteria

What the maintainer asks of Perfect Dark, as criteria with ids, each held by a test that names it
(`it('SKIN-01: …')`, or the id in a comment beside the check). `plugin/spec-trace.test.ts` (the
core's, unchanged) fails on a criterion no test names, an id no file defines, or one defined
twice. The app's shared behaviour is the core's (`gameslate/docs/specs/`); only what's particular
to Perfect Dark is here.

## The rules

- **A request or report becomes a criterion first,** then a failing test, then the fix.
- **One checkable promise per criterion,** in plain words: what the player sees or can do, not how
  the code does it. Then who asked and when.
- **A criterion is a line of its own** in an area file here: `- **AREA-NN** the promise (who,
when)`. The prefix is capital letters only: the trace reads no `PD-01`, and finds no criteria
  in a file that uses one.
- **Name it on the test of the promise itself.** The trace sees only the id, so a criterion is
  held by a test of what the player sees, not by one of the code under it. Prove it by breaking
  the promise, not the code under it.
- **A criterion changes only when the one who asked changes it.** Replace its text and say when;
  retire an id by deleting it with its tests, never by reusing it.

## Areas

| File            | Ids                                                             |
| --------------- | --------------------------------------------------------------- |
| `manual.md`     | the Ref page's manual (PDREF)                                   |
| `values.md`     | what the game holds, shown as it holds it (VALUES)              |
| `objectives.md` | a mission's objectives, in Missions and on the Map (OBJECTIVES) |
| `people.md`     | who is on the Map, and as what (PEOPLE)                         |
| `skins.md`      | Perfect Dark's look                                             |
| `pickups.md`    | what lies in a mission to pick up (PICKUPS)                     |
| `pictures.md`   | the Inventory's and characters' pictures (INVPICS, CHARPICS)    |
| `routes.md`     | the Map's walkable routes (ROUTES)                              |
| `heights.md`    | the Map's shaded ground and its floors (HEIGHTS)                |
| `drawn.md`      | the Map drawn with the game's own floors (DRAWN)                |
| `rom.md`        | the ROMs the maps are built from (ROM)                          |
| `pads.md`       | which of the pad's buttons each How to Play row is for (PAD)    |
