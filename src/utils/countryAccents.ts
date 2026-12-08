import type { CountryCode } from "../data/countryNames.ts";

export interface CountryAccent {
    main: string;
    soft: string;
    ink: string;
    schoolBg: string;
    schoolInk: string;
}

export const COUNTRY_ACCENT_LIGHT_PALETTE: readonly CountryAccent[] = [
    { main: "#5B5BD6", soft: "#EEF2FF", ink: "#3B3BB2", schoolBg: "#4F46E5", schoolInk: "#FFFFFF" },
    { main: "#F2555A", soft: "#FEF2F2", ink: "#C82E34", schoolBg: "#C81E24", schoolInk: "#FFFFFF" },
    { main: "#F5A524", soft: "#FFFBEB", ink: "#92400E", schoolBg: "#F5A524", schoolInk: "#111827" },
    { main: "#12A594", soft: "#F0FDFA", ink: "#0B786B", schoolBg: "#0D7A6E", schoolInk: "#FFFFFF" },
    { main: "#8B5CF6", soft: "#F5F3FF", ink: "#5B21B6", schoolBg: "#6D28D9", schoolInk: "#FFFFFF" },
    { main: "#0284C7", soft: "#F0F9FF", ink: "#075985", schoolBg: "#0369A1", schoolInk: "#FFFFFF" },
    { main: "#DB2777", soft: "#FDF2F8", ink: "#9D174D", schoolBg: "#BE185D", schoolInk: "#FFFFFF" },
    { main: "#16A34A", soft: "#F0FDF4", ink: "#166534", schoolBg: "#15803D", schoolInk: "#FFFFFF" },
] as const;

export const COUNTRY_ACCENT_DARK_PALETTE: readonly CountryAccent[] = [
    { main: "#7B7BF2", soft: "rgba(123, 123, 242, 0.18)", ink: "#A5B4FC", schoolBg: "#5B5BD6", schoolInk: "#FFFFFF" },
    { main: "#FF6B70", soft: "rgba(255, 107, 112, 0.18)", ink: "#FCA5A5", schoolBg: "#DC2626", schoolInk: "#FFFFFF" },
    { main: "#FFB838", soft: "rgba(255, 184, 56, 0.18)", ink: "#FCD34D", schoolBg: "#FFB838", schoolInk: "#0B0D12" },
    { main: "#2DD4BF", soft: "rgba(45, 212, 191, 0.18)", ink: "#5EEAD4", schoolBg: "#2DD4BF", schoolInk: "#0B0D12" },
    { main: "#A78BFA", soft: "rgba(167, 139, 250, 0.18)", ink: "#DDD6FE", schoolBg: "#7C3AED", schoolInk: "#FFFFFF" },
    { main: "#38BDF8", soft: "rgba(56, 189, 248, 0.18)", ink: "#BAE6FD", schoolBg: "#0284C7", schoolInk: "#FFFFFF" },
    { main: "#F472B6", soft: "rgba(244, 114, 182, 0.18)", ink: "#FBCFE8", schoolBg: "#DB2777", schoolInk: "#FFFFFF" },
    { main: "#4ADE80", soft: "rgba(74, 222, 128, 0.18)", ink: "#BBF7D0", schoolBg: "#16A34A", schoolInk: "#0B0D12" },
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

/**
 * Returns concrete hex/rgba accent colors for contexts that cannot resolve CSS variables (e.g. canvas export).
 */
export function getCountryAccentHex(
    countryCode: CountryCode | string,
    index?: number,
    isDark = false,
): CountryAccent {
    const slot = resolveAccentSlot(countryCode, index);
    return isDark ? COUNTRY_ACCENT_DARK_PALETTE[slot] : COUNTRY_ACCENT_LIGHT_PALETTE[slot];
}
