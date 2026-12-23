import { describe, expect, it } from 'vitest';
import { GUN_TABLE } from '../gun-table.js';
import { itemIdsOf } from '../ids.js';
import { ITEM_MODELS } from './item-models.js';

/* what the menu doesn't draw from the table: it hides these (mainmenu.c, func0f105948) */
const HIDDEN = ['unarmed', 'briefcase'];

describe('ITEM_MODELS', () => {
    it("INVPICS-01: names the model file the game's own weapon table does", () => {
        const pictured = new Set<string>();
        for (const [weapon, file] of GUN_TABLE) {
            const ids = itemIdsOf(weapon);
            if (file !== '') expect(ids, file).not.toEqual([]);
            for (const id of ids) {
                const ours = ITEM_MODELS[id]?.file.replace(/Z$/, '').toUpperCase();
                expect(ours, id).toBe(file === '' || HIDDEN.includes(id) ? undefined : file);
                pictured.add(id);
            }
        }
        expect(Object.keys(ITEM_MODELS).filter(id => !pictured.has(id))).toEqual([]);
    });
});
