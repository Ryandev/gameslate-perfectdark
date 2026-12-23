import { readCounter, type GamePack, type GameState } from '@gameslate/sdk';
import { EMPTY_CATALOGUE, gadgetChips, SHOOTER_METERS } from './shared-catalogue.js';
import { PD_AMMO_COUNTERS, PD_AMMO_TYPES } from './ammo.js';
import { GADGETS, PD_ITEMS, PD_REFERENCE } from './catalogue.js';
import { PD_MANUAL } from './manual.js';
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
    for (const { counter, label } of PD_AMMO_TYPES) {
        const count = readCounter(state, counter);
        if (count !== undefined) facts.push(`${label}: ${count}`);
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
    },
    /* the PC port keeps the N64 scale: about 32 world units per metre */
    world: { unitsPerMeter: 32 },
    theme: PD_THEME,
    describeState,
};

export default pack;
