import { describe, expect, it } from 'vitest';
import pack from './pack.js';
import { PD_THEME } from './theme.js';

function luminance(hex: string): number {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (m === null) throw new Error(`${hex} isn't a #rrggbb colour`);
    const [r = 0, g = 0, b = 0] = [m[1], m[2], m[3]].map(v => {
        const s = parseInt(v ?? '', 16) / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
};

describe("Perfect Dark's theme", () => {
    /* SKIN-01 */
    it("is the pack's, and takes its seeds from the game's blue menu palette", () => {
        expect(pack.theme).toBe(PD_THEME);
        const c = PD_THEME.colors ?? {};
        expect([c.appBg, c.accent, c.pageTop, c.pageBottom]).toEqual([
            '#000017',
            '#00f0ff',
            '#0060bf',
            '#000050',
        ]);
    });

    /* SKIN-02 */
    /* text on what it sits on, as the app draws it: mabelguide-n64's n64-theme.test.ts pairs */
    it.each([
        ['ink', 'appBg'],
        ['ink', 'surface'],
        ['ink', 'surfaceSubtle'],
        ['muted', 'appBg'],
        ['muted', 'surface'],
        ['accent', 'appBg'],
        ['accent', 'surface'],
        ['activeInk', 'activeBg'],
        ['highlight', 'appBg'],
        ['pageInk', 'pageTop'],
        ['pageInk', 'pageBottom'],
    ] as const)('%s reads on %s at 4.5:1 or better', (fg, bg) => {
        const c = PD_THEME.colors ?? {};
        expect(contrast(c[fg] ?? '', c[bg] ?? '')).toBeGreaterThanOrEqual(4.5);
    });

    /* SKIN-02 */
    it('sits on a dark base: the app is dark only', () => {
        expect(luminance(PD_THEME.colors?.appBg ?? '')).toBeLessThan(0.03);
    });
});
