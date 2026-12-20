import type { CountryCode } from "../data/countryNames.ts";

export interface CountryAccent {
    main: string;
    soft: string;
    ink: string;
    schoolBg: string;
    schoolInk: string;
}

const COUNTRY_ACCENT_LIGHT_PALETTE: readonly CountryAccent[] = [
    { main: "#5B5BD6", soft: "#EEF2FF", ink: "#3B3BB2", schoolBg: "#4F46E5", schoolInk: "#FFFFFF" },
    { main: "#F2555A", soft: "#FEF2F2", ink: "#C82E34", schoolBg: "#C81E24", schoolInk: "#FFFFFF" },
    { main: "#F5A524", soft: "#FFFBEB", ink: "#92400E", schoolBg: "#F5A524", schoolInk: "#111827" },
    { main: "#12A594", soft: "#F0FDFA", ink: "#0B786B", schoolBg: "#0D7A6E", schoolInk: "#FFFFFF" },
    { main: "#8B5CF6", soft: "#F5F3FF", ink: "#5B21B6", schoolBg: "#6D28D9", schoolInk: "#FFFFFF" },
    { main: "#0284C7", soft: "#F0F9FF", ink: "#075985", schoolBg: "#0369A1", schoolInk: "#FFFFFF" },
    { main: "#DB2777", soft: "#FDF2F8", ink: "#9D174D", schoolBg: "#BE185D", schoolInk: "#FFFFFF" },
    { main: "#16A34A", soft: "#F0FDF4", ink: "#166534", schoolBg: "#15803D", schoolInk: "#FFFFFF" },
] as const;

const DEFAULT_COUNTRY_SLOTS: Partial<Record<string, number>> = {
    DE: 0,
    FR: 1,
    ES: 2,
    GB: 3,
};

function resolveAccentSlot(countryCode: string, index?: number): number {
    const paletteSize = COUNTRY_ACCENT_LIGHT_PALETTE.length;
    if (typeof index === "number" && Number.isFinite(index)) {
        return ((Math.trunc(index) % paletteSize) + paletteSize) % paletteSize;
    }

    const upper = countryCode.toUpperCase();
    const mapped = DEFAULT_COUNTRY_SLOTS[upper];
    if (mapped !== undefined) {
        return mapped;
    }

    let hash = 0;
    for (let i = 0; i < upper.length; i++) {
        hash = (hash * 31 + upper.charCodeAt(i)) >>> 0;
    }
    return hash % paletteSize;
}

/**
 * Returns CSS custom-property-backed accent tokens (with light-mode hex fallbacks)
 * so UI surfaces automatically adapt to `[data-theme="dark"]`.
 */
export function getCountryAccent(countryCode: CountryCode | string, index?: number): CountryAccent {
    const slot = resolveAccentSlot(countryCode, index);
    const fallback = COUNTRY_ACCENT_LIGHT_PALETTE[slot];
    return {
        main: `var(--accent-${slot}-main, ${fallback.main})`,
        soft: `var(--accent-${slot}-soft, ${fallback.soft})`,
        ink: `var(--accent-${slot}-ink, ${fallback.ink})`,
        schoolBg: `var(--accent-${slot}-sch-bg, ${fallback.schoolBg})`,
        schoolInk: `var(--accent-${slot}-sch-ink, ${fallback.schoolInk})`,
    };
}
