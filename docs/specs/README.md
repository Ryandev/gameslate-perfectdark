# Acceptance criteria

What the maintainer asks of Perfect Dark, as criteria with ids, each held by a test that names it
(`it('SKIN-01: …')`, or the id in a comment beside the check). `plugin/spec-trace.test.ts` (the
core's, unchanged) fails on a criterion no test names, an id no file defines, or one defined
twice. The app's shared behaviour is the core's (`gameslate/docs/specs/`); only what's particular
to Perfect Dark is here.

- A request or report becomes a criterion first, then a failing test, then the fix.
- One checkable promise per criterion, in plain words, with who asked and when.

| File | Covers |
|---|---|
| `skins.md` | Perfect Dark's look |
