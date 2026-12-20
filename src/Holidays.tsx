import React, { useCallback, useEffect, useRef, useState } from "react";
import { useInRouterContext, useNavigate } from "react-router";
import { DesktopShell } from "./components/Breakaway/desktop/DesktopShell.tsx";
import { SettingsModal } from "./components/Breakaway/desktop/SettingsModal.tsx";
import type { DesktopViewMode } from "./components/Breakaway/desktop/types.ts";
import { MobileShell, type MobileShellProps } from "./components/Breakaway/mobile/MobileShell.tsx";
import { ALLOW_CUSTOMIZATION, IS_PREMIUM } from "./config/edition.ts";
import { APP_BASE_NAME } from "./consts.ts";
import {
    type ContinentId,
    getContinentCacheKey,
    getMissingContinents,
    loadContinentHolidays,
} from "./data/holidays_v2/continents";
import {
    readInitialDefaultView,
    useBreakawaySettings,
} from "./hooks/useBreakawaySettings.ts";
import { useCalendar } from "./hooks/useCalendar.ts";
import { useIsMobileViewport } from "./hooks/useIsMobileViewport.ts";
import { useTranslation } from "./i18n/useTranslation.ts";
import { CalendarEvent, CalendarMode } from "./types/index.ts";
import { convertEvents } from "./utils/convertEvents.ts";
import { updatePageMetadata } from "./utils/seo.ts";

function normalizeBreakawayMode(mode: CalendarMode): DesktopViewMode {
    if (mode === "month" || mode === "monthCountries") {
        return "month";
    }
    if (mode === "breaks") {
        return "breaks";
    }
    if (mode === "countries") {
        return "countries";
    }
    if (IS_PREMIUM && mode === "planner") {
        return "planner";
    }
    return "year";
}

const RouterMobileShell: React.FC<Omit<MobileShellProps, "onOpenCustomEvents" | "onOpenAbout">> = (props) => {
    const navigate = useNavigate();
    const handleOpenCustomEvents = useCallback(() => {
        sessionStorage.setItem("skipMonthScroll", "1");
        navigate(`/${APP_BASE_NAME}/EditEvents${window.location.hash}`);
    }, [navigate]);

    const handleOpenAbout = useCallback(() => {
        sessionStorage.setItem("skipMonthScroll", "1");
        navigate(`/${APP_BASE_NAME}/About${window.location.hash}`);
    }, [navigate]);

    return (
        <MobileShell
            {...props}
            onOpenCustomEvents={ALLOW_CUSTOMIZATION ? handleOpenCustomEvents : undefined}
            onOpenAbout={handleOpenAbout}
        />
    );
};

function getHolidayKey(e: CalendarEvent): string {
    return `${"countryCode" in e ? e.countryCode : ""}-${"subregion" in e && e.subregion ? e.subregion : ""}-${"type" in e && e.type ? e.type.join(",") : ""}-${e.date}-${e.name}`;
}

export const Holidays: React.FC = () => {
    const { language, t, format } = useTranslation();
    const isMobile = useIsMobileViewport();
    const inRouter = typeof useInRouterContext === "function" ? useInRouterContext() : false;

    const [holidaysData, setHolidaysData] = useState<CalendarEvent[]>([]);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [initialDefaultView] = useState(readInitialDefaultView);
    const loadedContinentsRef = useRef<Set<string>>(new Set());
    const [loadedContinents, setLoadedContinents] = useState<ReadonlySet<string>>(() => new Set());
    const [loadingContinents, setLoadingContinents] = useState<ReadonlySet<ContinentId>>(() => new Set());

    const {
        currentDate,
        selectedCountries,
        mode,
        breaksCountryFilter,
        navigateMonth,
        toggleCountry,
        handleDateChange,
        handleModeChange,
        handleBreaksCountryFilterChange,
        openCountryBreaks,
    } = useCalendar(holidaysData, initialDefaultView);

    const settings = useBreakawaySettings(selectedCountries);
    const year = currentDate.getFullYear();

    useEffect(() => {
        if (sessionStorage.getItem("enableLongHolidays") === "1") {
            sessionStorage.removeItem("enableLongHolidays");
            settings.setLayer("longWeekends", true);
        }
    }, [settings.setLayer]);

    useEffect(() => {
        document.documentElement.lang = language;
    }, [language]);

    const description = format(t.app.holidaysMetaDescription, { year });
    const keywords = format(t.app.holidaysMetaKeywords, { year });

    useEffect(() => {
        updatePageMetadata({
            title: `Breakaway — Public & School Holidays ${year}`,
            description,
            keywords,
        });
    }, [year, description, keywords]);

    useEffect(() => {
        let isMounted = true;
        const countriesToLoad =
            breaksCountryFilter !== "ALL" && !selectedCountries.includes(breaksCountryFilter)
                ? [...selectedCountries, breaksCountryFilter]
                : selectedCountries;
        const missing = getMissingContinents(countriesToLoad, loadedContinentsRef.current, year);
        if (missing.length > 0) {
            Promise.all(missing.map((c) => loadContinentHolidays(c, year))).then((results) => {
                if (!isMounted) return;
                for (const m of missing) {
                    loadedContinentsRef.current.add(getContinentCacheKey(m, year));
                }
                setLoadedContinents(new Set(loadedContinentsRef.current));
                const newCountryHolidays = results.flat();
                const converted = convertEvents(newCountryHolidays);
                setHolidaysData((prev) => {
                    const existingKeys = new Set(prev.map(getHolidayKey));
                    const uniqueNew = converted.filter((e) => !existingKeys.has(getHolidayKey(e)));
                    return [...prev, ...uniqueNew];
                });
            });
        }
        return () => {
            isMounted = false;
        };
    }, [selectedCountries, breaksCountryFilter, year]);

    const handleLoadContinent = useCallback(async (continentId: ContinentId) => {
        const cacheKey = getContinentCacheKey(continentId, year);
        if (
            loadedContinentsRef.current.has(cacheKey) ||
            (continentId === "europe" && loadedContinentsRef.current.has("europe-all"))
        ) {
            return;
        }
        setLoadingContinents((prev) => {
            const next = new Set(prev);
            next.add(continentId);
            return next;
        });
        try {
            const results = await loadContinentHolidays(continentId, year);
            loadedContinentsRef.current.add(cacheKey);
            setLoadedContinents(new Set(loadedContinentsRef.current));
            const converted = convertEvents(results);
            setHolidaysData((prev) => {
                const existingKeys = new Set(prev.map(getHolidayKey));
                const uniqueNew = converted.filter((e) => !existingKeys.has(getHolidayKey(e)));
                return uniqueNew.length > 0 ? [...prev, ...uniqueNew] : prev;
            });
        } finally {
            setLoadingContinents((prev) => {
                if (!prev.has(continentId)) return prev;
                const next = new Set(prev);
                next.delete(continentId);
                return next;
            });
        }
    }, [year]);

    const normalizedMode = normalizeBreakawayMode(mode);

    const handleNavigateMonthDelta = useCallback(
        (delta: number) => {
            navigateMonth(currentDate.getMonth() + delta);
        },
        [navigateMonth, currentDate],
    );

    const handleViewModeChange = useCallback(
        (nextMode: CalendarMode, monthIndex?: number) => {
            handleModeChange(normalizeBreakawayMode(nextMode), monthIndex ?? currentDate.getMonth());
        },
        [handleModeChange, currentDate],
    );

    if (isMobile) {
        if (inRouter) {
            return (
                <RouterMobileShell
                    currentDate={currentDate}
                    holidaysData={holidaysData}
                    selectedCountries={selectedCountries}
                    mode={normalizedMode}
                    settings={settings}
                    breaksCountryFilter={breaksCountryFilter}
                    onBreaksCountryFilterChange={handleBreaksCountryFilterChange}
                    onOpenCountryBreaks={openCountryBreaks}
                    onDateChange={handleDateChange}
                    onNavigateMonth={handleNavigateMonthDelta}
                    onModeChange={handleViewModeChange}
                    onToggleCountry={toggleCountry}
                    loadedContinents={loadedContinents}
                    loadingContinents={loadingContinents}
                    onLoadContinent={handleLoadContinent}
                />
            );
        }

        return (
            <MobileShell
                currentDate={currentDate}
                holidaysData={holidaysData}
                selectedCountries={selectedCountries}
                mode={normalizedMode}
                settings={settings}
                breaksCountryFilter={breaksCountryFilter}
                onBreaksCountryFilterChange={handleBreaksCountryFilterChange}
                onOpenCountryBreaks={openCountryBreaks}
                onDateChange={handleDateChange}
                onNavigateMonth={handleNavigateMonthDelta}
                onModeChange={handleViewModeChange}
                onToggleCountry={toggleCountry}
                loadedContinents={loadedContinents}
                loadingContinents={loadingContinents}
                onLoadContinent={handleLoadContinent}
            />
        );
    }

    return (
        <>
            <DesktopShell
                currentDate={currentDate}
                viewMode={normalizedMode}
                onViewModeChange={handleViewModeChange}
                onDateChange={handleDateChange}
                onNavigateMonth={handleNavigateMonthDelta}
                holidaysData={holidaysData}
                selectedCountries={selectedCountries}
                onToggleCountry={toggleCountry}
                settings={settings}
                breaksCountryFilter={breaksCountryFilter}
                onBreaksCountryFilterChange={handleBreaksCountryFilterChange}
                onOpenCountryBreaks={openCountryBreaks}
                isSettingsOpen={isSettingsOpen}
                onOpenSettings={() => setIsSettingsOpen(true)}
                loadedContinents={loadedContinents}
                loadingContinents={loadingContinents}
                onLoadContinent={handleLoadContinent}
            />
            <SettingsModal
                isOpen={isSettingsOpen}
                year={year}
                holidaysData={holidaysData}
                selectedCountries={selectedCountries}
                onToggleCountry={toggleCountry}
                settings={settings}
                onClose={() => setIsSettingsOpen(false)}
            />
        </>
    );
};
