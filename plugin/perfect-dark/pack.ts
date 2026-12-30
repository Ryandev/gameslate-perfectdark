import { readCounter, type GamePack, type GameState } from '@mabelguide/sdk';
import { EMPTY_CATALOGUE, gadgetChips, SHOOTER_METERS } from './shared-catalogue.js';
import { PD_AMMO_COUNTERS } from './ammo.js';
import { GADGETS, PD_ITEMS, PD_REFERENCE } from './catalogue.js';
import { PD_MANUAL } from './manual.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { PD_THEME } from './theme.js';

export { GADGETS };

const ITEM_LABELS = new Map(PD_ITEMS.map(item => [item.id, item.label]));

function describeState(state: GameState): string[] {
    const facts: string[] = [];
    if (state.difficulty) facts.push(`difficulty: ${state.difficulty.replace(/_/g, ' ')}`);
    const health = readCounter(state, 'healthPct');
    const shield = readCounter(state, 'shieldPct');
    if (health !== undefined) {
        facts.push(`health ${health}%${shield ? `, shield ${shield}%` : ''}`);
    }
    if (state.equipped) {
        facts.push(`holding ${ITEM_LABELS.get(state.equipped) ?? state.equipped}`);
    }
    if (state.enemies && state.enemies.length > 0) {
        facts.push(`${state.enemies.length} active hostile(s) in stage`);
    }
    if (state.npcs && state.npcs.length > 0) {
        facts.push(`${state.npcs.length} ally/civilian character(s) in stage`);
    }
    return facts;
}

const pack: GamePack = {
    id: 'perfect-dark',
    title: 'Perfect Dark',
    catalogue: {
        ...EMPTY_CATALOGUE,
        items: PD_ITEMS,
        counters: [...SHOOTER_METERS, ...PD_AMMO_COUNTERS],
        inventoryLayouts: [
            /* the health meter the app draws at the top of the page has no shield beside it */
            {
                kind: 'counters',
                id: 'joanna',
                title: 'Joanna',
                counters: ['shieldPct'],
                hideMissing: true,
            },
            {
                kind: 'counters',
                id: 'ammo',
                title: 'Ammo',
                counters: PD_AMMO_COUNTERS.map(c => c.id),
                /* absent is "none, and no weapon for it"; all of it unread comes with the
                 * inventory itself unread, which the page says */
                hideMissing: true,
            },
        ],
        /* the manual first, as a booklet reads; then the difficulty and gadget tables */
        reference: [...PD_MANUAL, ...PD_REFERENCE],
        chips: gadgetChips(GADGETS),
        /* what lies in a mission (map/pickup-pins.ts), built on the player's PC */
        pinCategories: [
            { id: PIN_CATEGORIES.weapons, label: 'Weapons', shownByDefault: true, icon: 'weapon' },
            { id: PIN_CATEGORIES.ammo, label: 'Ammo', shownByDefault: true, icon: 'ammo' },
            { id: PIN_CATEGORIES.shields, label: 'Shields', shownByDefault: true, icon: 'armor' },
            { id: PIN_CATEGORIES.gadgets, label: 'Gadgets', shownByDefault: true, icon: 'item' },
        ],
    },
    /* centimetres: Joanna's eyes are 159 up (vv_eyeheight, player.c) */
    world: { unitsPerMeter: 100 },
    theme: PD_THEME,
    describeState,
};

export default pack;
