import type { PluginAssetsModule } from '@mabelguide/sdk/plugin';
import { perfectDarkExtractor } from './perfect-dark/assets.js';

/* What the cog's extraction jobs build from the player's ROM, in the core's sandbox. */
const assets: PluginAssetsModule = {
    id: 'perfect-dark',
    extractors: new Map([['perfect-dark', perfectDarkExtractor]]),
};
export default assets;
