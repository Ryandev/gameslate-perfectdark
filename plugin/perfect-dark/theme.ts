import type { PackTheme } from '@mabelguide/sdk';

/*
 * Perfect Dark's look, from its own menus: the standard (blue) palette, g_MenuColours[1] in the
 * decomp's src/game/menu.c. Its colours all carry alpha 0x7f. The base is the dialog body
 * (0x00002f) blended over black, #000017, since the app's base sits behind everything as the
 * dialog sits over the dark scene. The accent is the cyan inner border (0x00f0ff). The page runs
 * from the outer border's blue (0x0060bf) to the title bar's navy (0x000050) unblended: blended,
 * #00305f to #000028 would all but vanish into the base, and the app draws its pages opaque.
 * The other fields are laid out as mabelguide-n64 0.151.0's plugin/n64-theme.ts lays out every
 * N64 game's theme from those four seeds (a copy, since a plugin can't import another plugin;
 * re-derive it if that file changes), so Perfect Dark matches the other N64 games. theme.test.ts
 * holds the text pairs to 4.5:1 and the base to dark. One field departs from the layout: the bar
 * (panelBg) sits a shade under the base, not lifted, because the current tab's plate (a 13% tint of
 * the page's top over the base) stood 1.03:1 off the lifted bar and 1.079:1 off the base itself,
 * under the sdk's 1.08 (SHELL-16); #000010 gives 1.085 and keeps the decomp's page colours.
 */
export const PD_THEME: PackTheme = {
    colors: {
        appBg: '#000017',
        panelBg: '#000010',
        mapBg: '#0d0d23',
        surface: '#17172c',
        surfaceSubtle: '#242437',
        border: '#333345',
        borderStrong: '#006c7f',
        ink: '#f4f1e6',
        muted: '#aba9a8',
        accent: '#00f0ff',
        activeBg: '#00f0ff',
        activeInk: '#00000e',
        trim: '#00f0ff',
        pageTop: '#0060bf',
        pageBottom: '#000050',
        pageRim: '#000034',
        pageInk: '#fff8e6',
        cursor: '#59f5ff',
        highlight: '#33f3ff',
    },
    frame: 'page',
};
