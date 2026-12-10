import type { PackTheme } from '@gameslate/sdk';

/*
 * Perfect Dark's look, from its own menus: the standard (blue) palette, g_MenuColours[1] in the
 * decomp's src/game/menu.c. The base is the dialog body (0x00002f at alpha 0x7f, so #000017 over
 * black), the accent the cyan inner border (0x00f0ff), the page the outer border's blue (0x0060bf)
 * down to the title bar's navy (0x000050). The rest is laid out as gameslate-n64's n64-theme.ts
 * lays out every N64 game's theme from those four seeds, so Perfect Dark matches the other N64
 * games; theme.test.ts holds every pair to 4.5:1.
 */
export const PD_THEME: PackTheme = {
    colors: {
        appBg: '#000017',
        panelBg: '#08081e',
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
