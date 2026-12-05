import { FloorplanDrawingSchema } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { extractBackground } from './background.js';

const square = (x: number, z: number, y: number) => [
    [
        { x, y, z },
        { x: x + 200, y, z },
        { x: x + 200, y, z: z + 200 },
        { x, y, z: z + 200 },
    ],
];

describe('layerDrawing', () => {
    /* four rooms low, four high beside them: two layers */
    const rooms = [0, 1, 2, 3, 4, 5, 6, 7].map(i =>
        square((i % 4) * 400, i < 4 ? 0 : 400, i < 4 ? 0 : 600),
    );
    const bgi = extractBackground('tst', rooms);

    it("draws the layer's rooms bright over the other layers' ghosts and a grid", () => {
        expect(bgi.drawings.map(d => d.id)).toEqual(['tst-l2', 'tst-l1']);
        const upper = bgi.drawings[0]?.drawing;
        expect(FloorplanDrawingSchema.parse(upper)).toEqual(upper);
        const [grid, ghostFill, ghostStroke, fill, stroke] = upper?.layers ?? [];
        /* 13 columns and 12 rows, as the registry SVGs had */
        expect(grid?.paths).toHaveLength(25);
        expect(grid?.paths[0]).toBe('M50,0 L50,950');
        /* one closed loop per room */
        expect(fill?.paths).toHaveLength(4);
        expect(stroke).toMatchObject({ stroke: '#38bdf8', strokeWidth: 1.5, lineCap: 'round' });
        expect(stroke?.paths).toBe(fill?.paths);
        expect(ghostFill?.paths).toHaveLength(4);
        expect(ghostStroke).toMatchObject({ strokeOpacity: 0.5, paths: ghostFill?.paths });
        expect(fill?.paths[0]).toMatch(/^M[\d.]+,[\d.]+( L[\d.]+,[\d.]+){3,} Z$/);
        expect(new Set(fill?.paths).size).toBe(4);
        expect(fill?.paths.some(p => ghostFill?.paths.includes(p))).toBe(false);
    });
});
