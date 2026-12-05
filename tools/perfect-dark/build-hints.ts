/*
 * Perfect Dark hint graph builder (TS port of the retired build-pd-hints.py, verified
 * byte-identical). Writes plugin/registry/games/perfect-dark/hints.json.
 *
 *   yarn registry:build
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pyJsonDumps } from '../../plugin/py.js';
import { HINTS } from './data/hints.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HINTS_OUT = path.join(REPO_ROOT, 'plugin/registry/games/perfect-dark/hints.json');

writeFileSync(
    HINTS_OUT,
    `${pyJsonDumps({ schemaVersion: 1, gameId: 'perfect-dark', hints: HINTS }, { indent: 2 })}\n`,
);
console.log(
    `Wrote ${HINTS_OUT} with ${HINTS.length} gated 3-tier hint nodes across all 22 locations!`,
);
