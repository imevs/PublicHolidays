import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ALLOW_PNG_EXPORT } from "../../../config/edition.ts";
import type { CountryCode } from "../../../data/countryNames.ts";
import { type ContinentId, isAllowedCountry } from "../../../data/holidays_v2/continents/index.ts";
import {
    DEFAULT_CALENDAR_LAYERS,
    useBreakawaySettings,
    type BreakawaySettingsResult,
} from "../../../hooks/useBreakawaySettings.ts";
import { getLocalizedHolidayName } from "../../../i18n/holidayNames.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent, CalendarMode } from "../../../types/index.ts";
import {
    computeBreaksForYear,
    filterHolidaysBySubregion,
    type BreakOpportunity,
} from "../../../utils/breakPlanner.ts";
import { captureElementAsPng } from "../../../utils/saveCalendarImage.ts";
import { type DateString, UTCDate } from "../../../utils/UTCDate.ts";
import { SeoInfoPage } from "../SeoInfoPage.tsx";
import { FlagStack } from "../CountryFlag.tsx";
import { HolidayDetailSheet } from "./HolidayDetailSheet.tsx";
import { LayersFilterSheet } from "./LayersFilterSheet.tsx";
import { MobileBreaksView } from "./MobileBreaksView.tsx";
import { MobileCountriesView } from "./MobileCountriesView.tsx";
import { MobileMonthView } from "./MobileMonthView.tsx";
import styles from "./MobileShell.module.css";
import { MobileSettingsView } from "./MobileSettingsView.tsx";
import {
    formatCompactDateRange,
    formatShortDate,
    isSchoolHolidayEvent,
} from "./mobileUtils.ts";
import { MobileYearView } from "./MobileYearView.tsx";

export type MobileTab = "calendar" | "breaks" | "countries" | "settings" | "about";

const MOBILE_TABS: readonly MobileTab[] = ["calendar", "breaks", "countries", "settings", "about"];

export interface MobileShellProps {
    currentDate: UTCDate;
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    mode: CalendarMode;
    initialTab?: MobileTab;
    settings?: BreakawaySettingsResult;
    breaksCountryFilter?: CountryCode | "ALL";
    onBreaksCountryFilterChange?: (country: CountryCode | "ALL") => void;
    onOpenCountryBreaks?: (countryCode: CountryCode) => void;
    onDateChange: (date: UTCDate) => void;
    onNavigateMonth: (delta: number) => void;
    onModeChange: (mode: CalendarMode, month?: number) => void;
    onToggleCountry: (countryCode: CountryCode) => void;
    loadedContinents?: ReadonlySet<string>;
    loadingContinents?: ReadonlySet<ContinentId>;
    onLoadContinent?: (continentId: ContinentId) => void;
    onOpenCustomEvents?: () => void;
    onOpenAbout?: () => void;
}

interface DetailState {
    date: DateString;
    breakOpp: BreakOpportunity | null;
}

interface SearchResultItem {
    id: string;
    date: DateString;
    dateLabel: string;
    title: string;
    subtitle: string;
    countries: CountryCode[];
    kindLabel: string;
}

export const MobileShell: React.FC<MobileShellProps> = ({
    currentDate,
    holidaysData,
    selectedCountries,
    mode,
    initialTab,
    settings: externalSettings,
    breaksCountryFilter: controlledBreaksCountryFilter,
    onBreaksCountryFilterChange,
    onOpenCountryBreaks,
    onDateChange,
    onNavigateMonth,
    onModeChange,
    onToggleCountry,
    loadedContinents,
    loadingContinents,
    onLoadContinent,
    onOpenCustomEvents,
    onOpenAbout,
}) => {
    const internalSettings = useBreakawaySettings(selectedCountries);
    const settings = externalSettings ?? internalSettings;
    const { t, format, language, intlLocale, getCountryName } = useTranslation();

    const [activeTab, setActiveTab] = useState<MobileTab>(() => {
        if (initialTab) {
            return initialTab;
        }
        if (mode === "countries") {
            return "countries";
        }
        return mode === "breaks" ? "breaks" : "calendar";
    });
    const [internalBreaksCountryFilter, setInternalBreaksCountryFilter] = useState<CountryCode | "ALL">("ALL");
    const breaksCountryFilter = controlledBreaksCountryFilter ?? internalBreaksCountryFilter;
    const setBreaksCountryFilter = onBreaksCountryFilterChange ?? setInternalBreaksCountryFilter;
    const [lastCalendarMode, setLastCalendarMode] = useState<"year" | "month">(() =>
        mode === "month" ? "month" : "year",
    );
    const [detailState, setDetailState] = useState<DetailState | null>(null);
    const [layersOpen, setLayersOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const searchTitleId = useId();
    const searchInputRef = useRef<HTMLInputElement | null>(null);
    const calendarCaptureRef = useRef<HTMLDivElement | null>(null);
    const prevModeRef = useRef<CalendarMode>(mode);
    const [calendarTransition, setCalendarTransition] = useState<"zoomIn" | "zoomOut" | null>(null);

    const effectiveCalendarMode: "year" | "month" =
        mode === "month" ? "month" : mode === "year" ? "year" : lastCalendarMode;
    const prevCalendarModeRef = useRef<"year" | "month">(effectiveCalendarMode);

    useEffect(() => {
        if (mode === "year" || mode === "month") {
            setLastCalendarMode(mode);
        }
        if (prevModeRef.current !== mode) {
            prevModeRef.current = mode;
            if (mode === "breaks") {
                setActiveTab("breaks");
            } else if (mode === "countries") {
                setActiveTab("countries");
            } else if (mode === "year" || mode === "month") {
                setActiveTab("calendar");
            }
        }
    }, [mode]);

    useEffect(() => {
        if (activeTab !== "calendar") {
            setCalendarTransition(null);
            prevCalendarModeRef.current = effectiveCalendarMode;
            return;
        }
        const prev = prevCalendarModeRef.current;
        if (prev !== effectiveCalendarMode) {
            prevCalendarModeRef.current = effectiveCalendarMode;
            if (prev === "year" && effectiveCalendarMode === "month") {
                setCalendarTransition("zoomIn");
            } else if (prev === "month" && effectiveCalendarMode === "year") {
                setCalendarTransition("zoomOut");
            }
        }
    }, [activeTab, effectiveCalendarMode]);

    useEffect(() => {
        if (!calendarTransition) return;
        const timer = setTimeout(() => setCalendarTransition(null), 300);
        return () => clearTimeout(timer);
    }, [calendarTransition]);

    useEffect(() => {
        if (!searchOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                setSearchOpen(false);
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [searchOpen]);

    useEffect(() => {
        if (searchOpen) {
            searchInputRef.current?.focus();
        } else {
            setSearchQuery("");
        }
    }, [searchOpen]);

    const effectiveBreaksCountry: CountryCode =
        breaksCountryFilter !== "ALL" && isAllowedCountry(breaksCountryFilter)
            ? breaksCountryFilter
            : settings.primaryCountry || selectedCountries[0] || "LV";

    const year = currentDate.getFullYear();

    const yearBreakPlan = useMemo(
        () =>
            computeBreaksForYear(
                year,
                holidaysData,
                selectedCountries,
                settings.primaryCountry,
                settings.countrySubregions,
                {
                    includeBridges: settings.layers.bridgeDays,
                },
            ),
        [
            year,
            holidaysData,
            selectedCountries,
            settings.primaryCountry,
            settings.countrySubregions,
            settings.layers.bridgeDays,
        ],
    );

    const searchResults = useMemo<SearchResultItem[]>(() => {
        if (!searchOpen) return [];
        const q = searchQuery.trim().toLowerCase();
        const filtered = filterHolidaysBySubregion(
            holidaysData,
            selectedCountries,
            settings.countrySubregions,
        );
        const yearPrefix = `${year}-`;
        const seen = new Set<string>();
        const items: SearchResultItem[] = [];

        for (const ev of filtered) {
            if (!ev.date.startsWith(yearPrefix)) continue;

            if (ev.kind === "publicHoliday") {
                if (isSchoolHolidayEvent(ev)) {
                    const rStart = ev.rangeStart ?? ev.date;
                    const rEnd = ev.endDate ?? ev.date;
                    const key = `sch::${ev.countryCode}::${ev.subregion ?? ""}::${ev.name}::${rStart}`;
                    if (seen.has(key)) continue;

                    const localized = getLocalizedHolidayName(ev.name, ev.countryCode, language);
                    const matches = !q ||
                        localized.toLowerCase().includes(q) ||
                        ev.name.toLowerCase().includes(q) ||
                        getCountryName(ev.countryCode).toLowerCase().includes(q);
                    if (!matches) continue;
                    seen.add(key);

                    items.push({
                        id: key,
                        date: rStart,
                        dateLabel: formatCompactDateRange(rStart, rEnd, intlLocale),
                        title: localized,
                        subtitle: getCountryName(ev.countryCode),
                        countries: [ev.countryCode],
                        kindLabel: t.breakaway.schoolKind,
                    });
                } else {
                    const localized = getLocalizedHolidayName(ev.name, ev.countryCode, language);
                    const matches = !q ||
                        localized.toLowerCase().includes(q) ||
                        ev.name.toLowerCase().includes(q) ||
                        ev.localName.toLowerCase().includes(q) ||
                        getCountryName(ev.countryCode).toLowerCase().includes(q);
                    if (!matches) continue;

                    const key = `pub::${ev.date}::${ev.name}::${ev.countryCode}`;
                    if (seen.has(key)) continue;
                    seen.add(key);

                    items.push({
                        id: key,
                        date: ev.date,
                        dateLabel: formatShortDate(ev.date, intlLocale),
                        title: localized,
                        subtitle: ev.localName && ev.localName !== localized
                            ? `${getCountryName(ev.countryCode)} · ${ev.localName}`
                            : getCountryName(ev.countryCode),
                        countries: [ev.countryCode],
                        kindLabel: t.breakaway.publicKind,
                    });
                }
            } else {
                const matches = !q ||
                    ev.name.toLowerCase().includes(q) ||
                    ev.localName.toLowerCase().includes(q);
                if (!matches) continue;
                const key = `cust::${ev.date}::${ev.name}`;
                if (seen.has(key)) continue;
                seen.add(key);

                items.push({
                    id: key,
                    date: ev.date,
                    dateLabel: formatShortDate(ev.date, intlLocale),
                    title: ev.icon ? `${ev.icon} ${ev.name}` : ev.name,
                    subtitle: ev.localName || t.breakaway.customEventFallback,
                    countries: [],
                    kindLabel: t.breakaway.custom,
                });
            }
        }

        items.sort((a, b) => a.date.localeCompare(b.date));
        return items.slice(0, 80);
    }, [searchOpen, searchQuery, holidaysData, selectedCountries, settings.countrySubregions, year, language, getCountryName, intlLocale, t.breakaway]);

    const handleOpenCountryBreaks = (cc: CountryCode) => {
        if (onOpenCountryBreaks) {
            onOpenCountryBreaks(cc);
            setActiveTab("breaks");
        } else {
            setBreaksCountryFilter(cc);
            setActiveTab("breaks");
            onModeChange("breaks", currentDate.getMonth());
        }
    };

    const handleTabSelect = (tab: MobileTab) => {
        if (tab === "about" && onOpenAbout) {
            onOpenAbout();
            return;
        }
        setActiveTab(tab);
        if (tab === "calendar") {
            if (mode !== "year" && mode !== "month") {
                onModeChange(lastCalendarMode, currentDate.getMonth());
            }
        } else if (tab === "breaks") {
            if (mode !== "breaks") {
                onModeChange("breaks", currentDate.getMonth());
            }
        }
    };

    const handleYearChange = (nextYear: number) => {
        const nextDate = new UTCDate(currentDate);
        nextDate.setFullYear(nextYear);
        onDateChange(nextDate);
    };

    const handleToday = () => {
        onDateChange(new UTCDate());
    };

    const handleExportPng = async () => {
        if (!ALLOW_PNG_EXPORT) return;
        if (!calendarCaptureRef.current) return;
        const fileName =
            effectiveCalendarMode === "month"
                ? `breakaway-calendar-${year}-${String(currentDate.getMonth() + 1).padStart(2, "0")}.png`
                : `breakaway-calendar-${year}.png`;
        try {
            await captureElementAsPng(calendarCaptureRef.current, fileName);
        } catch {
            window.alert(t.actionButtons.saveImageFailedAlert);
        }
    };

    const handleSelectDate = (date: DateString, explicitBreak?: BreakOpportunity | null) => {
        let resolvedBreak = explicitBreak ?? null;
        if (!resolvedBreak) {
            const meta = yearBreakPlan.longWeekendDateMap.get(date);
            if (meta) {
                resolvedBreak = yearBreakPlan.breaks.find((b) => b.id === meta.breakId) ?? null;
            }
        }
        setDetailState({ date, breakOpp: resolvedBreak });
    };

    const handleSelectSearchResult = (item: SearchResultItem) => {
        const target = new UTCDate(item.date);
        onDateChange(target);
        setSearchOpen(false);
        setActiveTab("calendar");
        onModeChange("month", target.getMonth());
        handleSelectDate(item.date, null);
    };

    const handleBackFromAbout = () => {
        if (sessionStorage.getItem("enableLongHolidays") === "1") {
            sessionStorage.removeItem("enableLongHolidays");
            settings.setLayer("longWeekends", true);
        }
        setActiveTab("calendar");
        if (mode !== "year" && mode !== "month") {
            onModeChange(lastCalendarMode, currentDate.getMonth());
        }
        if (typeof window !== "undefined" && typeof window.scrollTo === "function") {
            window.scrollTo({ top: 0, behavior: "smooth" });
        }
    };

    const monthIndex = currentDate.getMonth();
    const gridCol = monthIndex % 3;
    const gridRow = Math.floor(monthIndex / 3);
    const originX = ((gridCol + 0.5) / 3) * 100;
    const originY = ((gridRow + 0.5) / 4) * 100;
    const transitionOrigin = calendarTransition ? `${originX}% ${originY}%` : undefined;
    const activeTabIndex = Math.max(0, MOBILE_TABS.indexOf(activeTab));

    return (
        <div className={styles.shell} data-theme={settings.resolvedTheme}>
            <div className={styles.screenBody}>
                {activeTab === "calendar" && (
                    <div
                        ref={calendarCaptureRef}
                        id="mobile-calendar-export-container"
                        className={styles.calendarTransitionWrap}
                        data-calendar-transition={calendarTransition ?? undefined}
                    >
                        {effectiveCalendarMode === "year" ? (
                            <MobileYearView
                                currentDate={currentDate}
                                holidaysData={holidaysData}
                                selectedCountries={selectedCountries}
                                primaryCountry={settings.primaryCountry}
                                countrySubregions={settings.countrySubregions}
                                weekStart={settings.weekStart}
                                layers={settings.layers}
                                calendarTransition={calendarTransition}
                                transitionOrigin={transitionOrigin}
                                onTransitionEnd={() => setCalendarTransition(null)}
                                onYearChange={handleYearChange}
                                onSelectMonth={(month) => onModeChange("month", month)}
                                onSwitchToMonth={() => onModeChange("month", currentDate.getMonth())}
                                onToday={handleToday}
                                onOpenSearch={() => setSearchOpen(true)}
                                onOpenLayers={() => setLayersOpen(true)}
                                onOpenCountries={() => setActiveTab("countries")}
                                onExportPng={ALLOW_PNG_EXPORT ? handleExportPng : undefined}
                            />
                        ) : (
                            <MobileMonthView
                                currentDate={currentDate}
                                holidaysData={holidaysData}
                                selectedCountries={selectedCountries}
                                primaryCountry={settings.primaryCountry}
                                countrySubregions={settings.countrySubregions}
                                weekStart={settings.weekStart}
                                layers={settings.layers}
                                calendarTransition={calendarTransition}
                                transitionOrigin={transitionOrigin}
                                onTransitionEnd={() => setCalendarTransition(null)}
                                onBackToYear={() => onModeChange("year", currentDate.getMonth())}
                                onNavigateMonth={onNavigateMonth}
                                onToday={handleToday}
                                onOpenSearch={() => setSearchOpen(true)}
                                onOpenLayers={() => setLayersOpen(true)}
                                onOpenCountries={() => setActiveTab("countries")}
                                onSelectDate={handleSelectDate}
                                onExportPng={ALLOW_PNG_EXPORT ? handleExportPng : undefined}
                            />
                        )}
                    </div>
                )}

                {activeTab === "breaks" && (
                    <MobileBreaksView
                        currentDate={currentDate}
                        holidaysData={holidaysData}
                        selectedCountries={selectedCountries}
                        primaryCountry={settings.primaryCountry}
                        countrySubregions={settings.countrySubregions}
                        layers={settings.layers}
                        countryFilter={effectiveBreaksCountry}
                        onCountryFilterChange={setBreaksCountryFilter}
                        onYearChange={handleYearChange}
                        onOpenLayers={() => setLayersOpen(true)}
                        onSelectBreak={(date, breakOpp) => handleSelectDate(date, breakOpp)}
                    />
                )}

                {activeTab === "countries" && (
                    <MobileCountriesView
                        holidaysData={holidaysData}
                        selectedCountries={selectedCountries}
                        primaryCountry={settings.primaryCountry}
                        countrySubregions={settings.countrySubregions}
                        year={year}
                        onToggleCountry={onToggleCountry}
                        onSetPrimaryCountry={settings.setPrimaryCountry}
                        onSetCountrySubregion={settings.setCountrySubregion}
                        onClearCountrySubregion={settings.clearCountrySubregion}
                        onOpenCountryBreaks={handleOpenCountryBreaks}
                        onDone={() => handleTabSelect("calendar")}
                    />
                )}

                {activeTab === "settings" && (
                    <MobileSettingsView
                        themeMode={settings.themeMode}
                        weekStart={settings.weekStart}
                        defaultView={settings.defaultView}
                        onSetThemeMode={settings.setThemeMode}
                        onSetWeekStart={settings.setWeekStart}
                        onSetDefaultView={settings.setDefaultView}
                        onOpenCustomEvents={onOpenCustomEvents}
                    />
                )}

                {activeTab === "about" && (
                    <SeoInfoPage onBack={handleBackFromAbout} />
                )}
            </div>

            <nav
                className={styles.tabBar}
                aria-label={t.app.navAriaLabel}
                style={{ "--active-tab-index": activeTabIndex } as React.CSSProperties}
            >
                <span className={styles.tabIndicator} aria-hidden="true" />
                <button
                    type="button"
                    className={`${styles.tabItem} ${activeTab === "calendar" ? styles.active : ""}`}
                    aria-current={activeTab === "calendar" ? "page" : undefined}
                    onClick={() => handleTabSelect("calendar")}
                >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={activeTab === "calendar" ? "2" : "1.8"} aria-hidden="true">
                        <rect x="3" y="4" width="18" height="17" rx="3" />
                        <path d="M8 2v4M16 2v4M3 10h18" />
                    </svg>
                    <span>{t.breakaway.calendar}</span>
                </button>

                <button
                    type="button"
                    className={`${styles.tabItem} ${activeTab === "breaks" ? styles.active : ""}`}
                    aria-current={activeTab === "breaks" ? "page" : undefined}
                    onClick={() => handleTabSelect("breaks")}
                >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={activeTab === "breaks" ? "2" : "1.8"} aria-hidden="true">
                        <path d="M12 3l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6L7.1 18.2l.9-5.5-4-3.9 5.5-.8z" />
                    </svg>
                    <span>{t.breakaway.breaks}</span>
                </button>

                <button
                    type="button"
                    className={`${styles.tabItem} ${activeTab === "countries" ? styles.active : ""}`}
                    aria-current={activeTab === "countries" ? "page" : undefined}
                    onClick={() => handleTabSelect("countries")}
                >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={activeTab === "countries" ? "2" : "1.8"} aria-hidden="true">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M3.6 9h16.8M3.6 15h16.8M12 3a13 13 0 0 0 0 18M12 3a13 13 0 0 1 0 18" />
                    </svg>
                    <span>{t.breakaway.countries}</span>
                </button>

                <button
                    type="button"
                    className={`${styles.tabItem} ${activeTab === "settings" ? styles.active : ""}`}
                    aria-current={activeTab === "settings" ? "page" : undefined}
                    onClick={() => handleTabSelect("settings")}
                >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={activeTab === "settings" ? "2" : "1.8"} aria-hidden="true">
                        <circle cx="12" cy="12" r="3" />
                        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                    </svg>
                    <span>{t.breakaway.settings}</span>
                </button>

                <button
                    type="button"
                    className={`${styles.tabItem} ${activeTab === "about" ? styles.active : ""}`}
                    aria-current={activeTab === "about" ? "page" : undefined}
                    onClick={() => handleTabSelect("about")}
                >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={activeTab === "about" ? "2" : "1.8"} aria-hidden="true">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 16v-4M12 8h.01" strokeLinecap="round" />
                    </svg>
                    <span>{t.breakaway.info}</span>
                </button>
            </nav>

            <HolidayDetailSheet
                date={detailState?.date ?? null}
                breakOpportunity={detailState?.breakOpp ?? null}
                holidaysData={holidaysData}
                selectedCountries={selectedCountries}
                countrySubregions={settings.countrySubregions}
                showSchoolHolidays={settings.layers.schoolHolidays}
                showLongWeekends={settings.layers.longWeekends}
                showOtherCountries={settings.layers.otherCountries}
                isMonthView={activeTab === "calendar" && mode === "month"}
                primaryCountry={settings.primaryCountry}
                onToggleCountry={onToggleCountry}
                loadedContinents={loadedContinents}
                loadingContinents={loadingContinents}
                onLoadContinent={onLoadContinent}
                onClose={() => setDetailState(null)}
            />

            <LayersFilterSheet
                isOpen={layersOpen}
                layers={settings.layers}
                selectedCountries={selectedCountries}
                primaryCountry={settings.primaryCountry}
                countrySubregions={settings.countrySubregions}
                onToggleLayer={settings.toggleLayer}
                onResetLayers={() => settings.setLayers({ ...DEFAULT_CALENDAR_LAYERS })}
                onToggleCountry={onToggleCountry}
                onClose={() => setLayersOpen(false)}
            />

            {searchOpen && (
                <>
                    <div
                        className={styles.scrimOverlay}
                        onClick={() => setSearchOpen(false)}
                        aria-hidden="true"
                    />
                    <div
                        className={styles.searchSheet}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby={searchTitleId}
                    >
                        <div className={styles.sheetHandle} aria-hidden="true" />
                        <div className={styles.searchHead}>
                            <h3 id={searchTitleId}>{format(t.breakaway.searchYearTitle, { year })}</h3>
                            <button
                                type="button"
                                className={styles.closeBtn}
                                onClick={() => setSearchOpen(false)}
                                aria-label={t.breakaway.closeSearchMobileAria}
                            >
                                ✕
                            </button>
                        </div>

                        <label className={styles.searchBox}>
                            <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                <circle cx="9" cy="9" r="6.5" />
                                <path d="M14 14l4 4" strokeLinecap="round" />
                            </svg>
                            <input
                                ref={searchInputRef}
                                type="search"
                                className={styles.searchInput}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder={t.breakaway.searchYearPlaceholder}
                                aria-label={t.breakaway.searchHolidaysAria}
                            />
                        </label>

                        <div className={styles.searchResults}>
                            {searchResults.length === 0 ? (
                                <div className={styles.srEmpty}>
                                    {format(t.breakaway.noSearchResultsMobile, {
                                        query: searchQuery,
                                        year,
                                    })}
                                </div>
                            ) : (
                                searchResults.map((item) => (
                                    <button
                                        key={item.id}
                                        type="button"
                                        className={styles.searchResultRow}
                                        onClick={() => handleSelectSearchResult(item)}
                                    >
                                        <span className={styles.srLeft}>
                                            <span className={styles.srDate}>{item.dateLabel}</span>
                                            <span className={styles.srText}>
                                                <span className={styles.srTitle} style={{ display: "block" }}>
                                                    {item.title}
                                                </span>
                                                <span className={styles.srSub}>
                                                    {item.countries.length > 0 && (
                                                        <FlagStack
                                                            countries={item.countries}
                                                            max={2}
                                                            size={12}
                                                            density="compact"
                                                        />
                                                    )}
                                                    <span className={styles.srSubText}>{item.subtitle}</span>
                                                </span>
                                            </span>
                                        </span>
                                        <span className={styles.srTag}>{item.kindLabel}</span>
                                    </button>
                                ))
                            )}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default MobileShell;
