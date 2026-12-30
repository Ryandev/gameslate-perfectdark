import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildPlugin } from '@mabelguide/sdk/build';
import { AssetSandbox, InputSet, loadQuickJs, readPluginManifest } from '@mabelguide/sdk/host';
import { expect, it } from 'vitest';
import {
    CHARACTERS_ASSET,
    perfectDarkExtractor,
    PICTURE_PARTS,
    PICTURES_ASSET,
} from './perfect-dark/assets.js';
import { STAGES } from './perfect-dark/data/stages.js';
import { romWithMadeUpText } from './perfect-dark/synthetic-defection.js';

/*
 * A clock that never moves: this test isn't about the sandbox's time budgets, and on the real
 * clock a load or poll slow on a loaded machine was cut off as over its budget (2026-12-18).
 * The core holds each budget with its own test. The plugin's code here must end by itself.
 */
const stillClock = (): number => 0;

/* Building the bundle and starting the sandbox ran past vitest's 5 s default under load in
 * mabelguide-n64 (2026-12-06): this test gets room for its own work, the
 * pictures drawn in QuickJS (about 10 s) included. */
const BUILD_AND_SANDBOX_TIMEOUT_MS = 120_000;

/*
 * The extractor as the core runs it: bundled, in the asset sandbox (QuickJS, no TextDecoder, no
 * zlib), reading a made-up ROM from disk by range, and building what it builds natively.
 */
it(
    'lists every asset, and builds Defection and the pictures in the sandbox as it does natively',
    async () => {
        const out = fs.mkdtempSync(path.join(os.tmpdir(), 'perfect-dark-assets-'));
        await buildPlugin({ srcDir: path.resolve(__dirname), outDir: out, testedWith: ['test'] });
        const read = readPluginManifest(out);
        if ('problem' in read) throw new Error(read.problem);
        const assetsFile = read.manifest.assets?.file;
        if (assetsFile === undefined) throw new Error('the build made no assets bundle');

        const rom = romWithMadeUpText();
        const gameDir = fs.mkdtempSync(path.join(os.tmpdir(), 'perfect-dark-files-'));
        const romPath = path.join(gameDir, 'pd.ntsc-final.z64');
        fs.writeFileSync(romPath, rom);
        const inputs = new InputSet([romPath], gameDir);
        const sandbox = new AssetSandbox(await loadQuickJs(), {
            name: 'perfect-dark',
            code: fs.readFileSync(path.join(out, assetsFile), 'utf8'),
            inputs,
            log: () => {},
            now: stillClock,
        });
        try {
            expect(sandbox.games()).toEqual(['perfect-dark']);
            const list = sandbox.list('perfect-dark', 'folder');
            const pictures = new Set(STAGES.map(s => s.bg)).size * PICTURE_PARTS;
            expect(list.assets).toHaveLength(STAGES.length + pictures + 2);
            const input = {
                name: 'pd.ntsc-final.z64',
                size: rom.length,
                read: (offset: number, length: number) => rom.subarray(offset, offset + length),
            };
            for (const id of ['defection', PICTURES_ASSET, CHARACTERS_ASSET]) {
                const { outputs, binaries } = sandbox.build('perfect-dark', id);
                /* the sandbox hands an image's pixels and a drawing's heights over beside the
                 * outputs, by number */
                const whole = outputs.map(o => {
                    if (o.kind === 'image') return { ...o, pixels: binaries[o.pixels] };
                    if (o.kind !== 'floorplan' || !o.drawing.heights) return o;
                    const { data, reach } = o.drawing.heights;
                    const heights = { data: binaries[data], reach };
                    return { ...o, drawing: { ...o.drawing, heights } };
                });
                expect(whole).toEqual(perfectDarkExtractor().buildAsset(id, [input]));
            }
        } finally {
            sandbox.dispose();
            inputs.close();
        }
    },
    BUILD_AND_SANDBOX_TIMEOUT_MS,
);
