import { useCallback, useEffect, useMemo, useState } from "react";
import type { CountryCode } from "../data/countryNames.ts";
import { getSubregionName } from "../data/subregionNames.ts";
import type { CalendarEvent } from "../types/index.ts";
import { isIOSDevice } from "../utils/isIOSDevice.ts";

export type ThemeMode = "light" | "dark" | "system" | "ios" | "ios-light" | "ios-dark";
export type ResolvedTheme = "light" | "dark" | "ios" | "ios-dark";
export type WeekStart = "mon" | "sun";
export type DefaultView = "year" | "month" | "breaks";

export interface CalendarLayers {
    publicHolidays: boolean;
    schoolHolidays: boolean;
    longWeekends: boolean;
    bridgeDays: boolean;
    otherCountries: boolean;
}

export interface SubregionOption {
    code: string;
    name: string;
}

export const BREAKAWAY_THEME_KEY = "breakaway_theme";
export const LEGACY_THEME_KEY = "theme";
const BREAKAWAY_WEEK_START_KEY = "breakaway_week_start";
const BREAKAWAY_DEFAULT_VIEW_KEY = "breakaway_default_view";
const BREAKAWAY_SUBREGIONS_KEY = "breakaway_subregions";
const BREAKAWAY_LAYERS_KEY = "breakaway_layers";
const BREAKAWAY_PRIMARY_COUNTRY_KEY = "breakaway_primary_country";

export const DEFAULT_CALENDAR_LAYERS: CalendarLayers = {
    publicHolidays: true,
    schoolHolidays: true,
    longWeekends: true,
    bridgeDays: true,
    otherCountries: true,
};

function safeReadStorage(key: string): string | null {
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

function safeWriteStorage(key: string, value: string): void {
    try {
        window.localStorage.setItem(key, value);
    } catch {
        // Ignore storage write failures (e.g. private mode / quota)
    }
}

function getSystemTheme(): "light" | "dark" {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return "light";
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readInitialThemeMode(): ThemeMode {
    const saved = safeReadStorage(BREAKAWAY_THEME_KEY);
    if (
        saved === "light" ||
        saved === "dark" ||
        saved === "system" ||
        saved === "ios" ||
        saved === "ios-light" ||
        saved === "ios-dark"
    ) {
        return saved;
    }
    const legacy = safeReadStorage(LEGACY_THEME_KEY);
    if (legacy === "light" || legacy === "dark") {
        return legacy;
    }
    if (legacy === "ios-light") {
        return "ios-light";
    }
    if (legacy === "ios-dark") {
        return "ios-dark";
    }
    if (legacy === "ios") {
        return "ios";
    }
    return isIOSDevice() ? "ios" : "light";
}

function readInitialWeekStart(): WeekStart {
    const saved = safeReadStorage(BREAKAWAY_WEEK_START_KEY);
    return saved === "sun" ? "sun" : "mon";
}

export function readInitialDefaultView(): DefaultView {
    const saved = safeReadStorage(BREAKAWAY_DEFAULT_VIEW_KEY);
    if (saved === "year" || saved === "month" || saved === "breaks") {
        return saved;
    }
    return "year";
}

function readInitialSubregions(): Record<string, string> {
    const raw = safeReadStorage(BREAKAWAY_SUBREGIONS_KEY);
    if (!raw) return {};
    try {
        const parsed = JSON.parse(raw) as unknown;
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
            return {};
        }
        const clean: Record<string, string> = {};
        for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
            if (typeof val === "string" && val.length > 0) {
                clean[key] = val;
            }
        }
        return clean;
    } catch {
        return {};
    }
}

function readInitialLayers(): CalendarLayers {
    const raw = safeReadStorage(BREAKAWAY_LAYERS_KEY);
    if (!raw) return { ...DEFAULT_CALENDAR_LAYERS };
    try {
        const parsed = JSON.parse(raw) as Partial<CalendarLayers>;
        return {
            publicHolidays: typeof parsed.publicHolidays === "boolean" ? parsed.publicHolidays : DEFAULT_CALENDAR_LAYERS.publicHolidays,
            schoolHolidays: typeof parsed.schoolHolidays === "boolean" ? parsed.schoolHolidays : DEFAULT_CALENDAR_LAYERS.schoolHolidays,
            longWeekends: typeof parsed.longWeekends === "boolean" ? parsed.longWeekends : DEFAULT_CALENDAR_LAYERS.longWeekends,
            bridgeDays: typeof parsed.bridgeDays === "boolean" ? parsed.bridgeDays : DEFAULT_CALENDAR_LAYERS.bridgeDays,
            otherCountries: typeof parsed.otherCountries === "boolean" ? parsed.otherCountries : DEFAULT_CALENDAR_LAYERS.otherCountries,
        };
    } catch {
        return { ...DEFAULT_CALENDAR_LAYERS };
    }
}

/**
 * Extracts sorted unique subregion options available for `countryCode` from loaded holiday events.
 */
export function getAvailableSubregions(
    countryCode: CountryCode | string,
    holidaysData: readonly CalendarEvent[],
): SubregionOption[] {
    const upper = countryCode.toUpperCase();
    const seen = new Set<string>();
    for (const ev of holidaysData) {
        if (ev.kind === "publicHoliday" && ev.countryCode.toUpperCase() === upper && ev.subregion) {
            seen.add(ev.subregion);
        }
    }
    return Array.from(seen)
        .map((code) => ({
            code,
            name: getSubregionName(code),
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
}

export interface BreakawaySettingsResult {
    themeMode: ThemeMode;
    resolvedTheme: ResolvedTheme;
    setThemeMode: (mode: ThemeMode) => void;

    weekStart: WeekStart;
    setWeekStart: (weekStart: WeekStart) => void;

    defaultView: DefaultView;
    setDefaultView: (view: DefaultView) => void;

    layers: CalendarLayers;
    storedLayers: CalendarLayers;
    setLayers: React.Dispatch<React.SetStateAction<CalendarLayers>>;
    toggleLayer: (layer: keyof CalendarLayers) => void;
    setLayer: (layer: keyof CalendarLayers, enabled: boolean) => void;

    primaryCountry: CountryCode;
    setPrimaryCountry: (countryCode: CountryCode) => void;

    countrySubregions: Record<string, string>;
    setCountrySubregion: (countryCode: CountryCode | string, subregion: string) => void;
    clearCountrySubregion: (countryCode: CountryCode | string) => void;
    getAvailableSubregions: (countryCode: CountryCode | string, holidaysData: readonly CalendarEvent[]) => SubregionOption[];
}

export function useBreakawaySettings(selectedCountries: readonly CountryCode[] = []): BreakawaySettingsResult {
    const [themeMode, setThemeModeState] = useState<ThemeMode>(readInitialThemeMode);
    const [systemTheme, setSystemTheme] = useState<"light" | "dark">(getSystemTheme);
    const [weekStart, setWeekStartState] = useState<WeekStart>(readInitialWeekStart);
    const [defaultView, setDefaultViewState] = useState<DefaultView>(readInitialDefaultView);
    const [rawLayers, setRawLayers] = useState<CalendarLayers>(readInitialLayers);
    const isMultiCountry = selectedCountries.length > 1;
    const effectiveLayers: CalendarLayers = useMemo(
        () =>
            isMultiCountry
                ? { ...rawLayers, longWeekends: false, bridgeDays: false }
                : rawLayers,
        [isMultiCountry, rawLayers],
    );
    const [countrySubregions, setCountrySubregions] = useState<Record<string, string>>(readInitialSubregions);
    const [primaryCountryOverride, setPrimaryCountryOverride] = useState<CountryCode | null>(() => {
        const saved = safeReadStorage(BREAKAWAY_PRIMARY_COUNTRY_KEY);
        return saved ? (saved as CountryCode) : null;
    });

    useEffect(() => {
        if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
            return;
        }
        const media = window.matchMedia("(prefers-color-scheme: dark)");
        const handleChange = () => {
            setSystemTheme(media.matches ? "dark" : "light");
        };
        handleChange();

        if (typeof media.addEventListener === "function") {
            media.addEventListener("change", handleChange);
            return () => media.removeEventListener("change", handleChange);
        }
        // Fallback for older browsers / test mocks
        media.addListener(handleChange);
        return () => media.removeListener(handleChange);
    }, []);

    const resolvedTheme: ResolvedTheme =
        themeMode === "system"
            ? systemTheme
            : themeMode === "ios"
                ? systemTheme === "dark"
                    ? "ios-dark"
                    : "ios"
                : themeMode === "ios-light"
                    ? "ios"
                    : themeMode === "ios-dark"
                        ? "ios-dark"
                        : themeMode;

    useEffect(() => {
        if (typeof document !== "undefined") {
            document.documentElement.setAttribute("data-theme", resolvedTheme);
        }
    }, [resolvedTheme]);

    const setThemeMode = useCallback((mode: ThemeMode) => {
        setThemeModeState(mode);
        safeWriteStorage(BREAKAWAY_THEME_KEY, mode);
    }, []);

    const setWeekStart = useCallback((next: WeekStart) => {
        setWeekStartState(next);
        safeWriteStorage(BREAKAWAY_WEEK_START_KEY, next);
    }, []);

    const setDefaultView = useCallback((next: DefaultView) => {
        setDefaultViewState(next);
        safeWriteStorage(BREAKAWAY_DEFAULT_VIEW_KEY, next);
    }, []);

    useEffect(() => {
        safeWriteStorage(BREAKAWAY_LAYERS_KEY, JSON.stringify(rawLayers));
    }, [rawLayers]);

    const toggleLayer = useCallback(
        (layer: keyof CalendarLayers) => {
            if (isMultiCountry && (layer === "longWeekends" || layer === "bridgeDays")) {
                return;
            }
            setRawLayers((prev) => ({ ...prev, [layer]: !prev[layer] }));
        },
        [isMultiCountry],
    );

    const setLayer = useCallback(
        (layer: keyof CalendarLayers, enabled: boolean) => {
            if (isMultiCountry && (layer === "longWeekends" || layer === "bridgeDays")) {
                return;
            }
            setRawLayers((prev) => (prev[layer] === enabled ? prev : { ...prev, [layer]: enabled }));
        },
        [isMultiCountry],
    );

    const primaryCountry: CountryCode = useMemo(() => {
        if (selectedCountries.length > 0) {
            if (primaryCountryOverride && selectedCountries.includes(primaryCountryOverride)) {
                return primaryCountryOverride;
            }
            return selectedCountries[0];
        }
        return primaryCountryOverride ?? "LV";
    }, [selectedCountries, primaryCountryOverride]);

    const setPrimaryCountry = useCallback((countryCode: CountryCode) => {
        setPrimaryCountryOverride(countryCode);
        safeWriteStorage(BREAKAWAY_PRIMARY_COUNTRY_KEY, countryCode);
    }, []);

    const setCountrySubregion = useCallback((countryCode: CountryCode | string, subregion: string) => {
        const key = countryCode.toUpperCase();
        setCountrySubregions((prev) => {
            const next = { ...prev };
            if (!subregion) {
                delete next[key];
            } else {
                next[key] = subregion;
            }
            safeWriteStorage(BREAKAWAY_SUBREGIONS_KEY, JSON.stringify(next));
            return next;
        });
    }, []);

    const clearCountrySubregion = useCallback((countryCode: CountryCode | string) => {
        const key = countryCode.toUpperCase();
        setCountrySubregions((prev) => {
            if (!(key in prev)) return prev;
            const next = { ...prev };
            delete next[key];
            safeWriteStorage(BREAKAWAY_SUBREGIONS_KEY, JSON.stringify(next));
            return next;
        });
    }, []);

    return {
        themeMode,
        resolvedTheme,
        setThemeMode,
        weekStart,
        setWeekStart,
        defaultView,
        setDefaultView,
        layers: effectiveLayers,
        storedLayers: rawLayers,
        setLayers: setRawLayers,
        toggleLayer,
        setLayer,
        primaryCountry,
        setPrimaryCountry,
        countrySubregions,
        setCountrySubregion,
        clearCountrySubregion,
        getAvailableSubregions,
    };
}
