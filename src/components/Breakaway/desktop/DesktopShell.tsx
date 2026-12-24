import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useInRouterContext, useNavigate } from "react-router";
import { ALLOW_CUSTOMIZATION, ALLOW_PNG_EXPORT, IS_PREMIUM } from "../../../config/edition.ts";
import { APP_BASE_NAME } from "../../../consts.ts";
import type { CountryCode } from "../../../data/countryNames.ts";
import { type ContinentId, isAllowedCountry } from "../../../data/holidays_v2/continents/index.ts";
import type { BreakawaySettingsResult } from "../../../hooks/useBreakawaySettings.ts";
import { useHorizontalSwipe, useSwipeTrackState } from "../../../hooks/useHorizontalSwipe.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent } from "../../../types/index.ts";
import {
    type BreakPlanResult,
    computeAnalyticsFromBreaks,
    computeBreaksForYear,
    computeIndividualHolidaysForYear,
    computeSchoolHolidayBreaksForYear,
} from "../../../utils/breakPlanner.ts";
import { formatDateString } from "../../../utils/dateUtils.ts";
import { captureElementAsPng } from "../../../utils/saveCalendarImage.ts";
import { type DateString, UTCDate } from "../../../utils/UTCDate.ts";
import { TopBarLanguageSelector } from "../TopBarLanguageSelector.tsx";
import { loadBreaksFilters, saveBreaksFilters } from "../breaksListUtils.ts";
import { getMonthYearOptions, getYearOptions } from "../mobile/mobileUtils.ts";
import { AddCountryModal } from "./AddCountryModal.tsx";
import {
    BreaksAnalyticsPanel,
    type BreaksLengthFilter,
    DesktopBreaksView,
} from "./DesktopBreaksView.tsx";
import { DesktopCountriesView } from "./DesktopCountriesView.tsx";
import { DesktopMonthView } from "./DesktopMonthView.tsx";
import styles from "./DesktopShell.module.css";
import { DesktopYearPlannerView } from "./DesktopYearPlannerView.tsx";
import { DesktopYearView } from "./DesktopYearView.tsx";
import { LeftSidebar } from "./LeftSidebar.tsx";
import { RightDetailPanel } from "./RightDetailPanel.tsx";
import { SearchModal } from "./SearchModal.tsx";
import type { DesktopViewMode } from "./types.ts";
import { buildFilteredEventsIndex, findDefaultSelectedDate } from "./utils.ts";

export interface DesktopShellProps {
    currentDate: UTCDate;
    viewMode: DesktopViewMode;
    onViewModeChange: (mode: DesktopViewMode, monthIndex?: number) => void;
    onDateChange: (date: UTCDate) => void;
    onNavigateMonth?: (delta: number) => void;
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    onToggleCountry: (countryCode: CountryCode) => void;
    settings: BreakawaySettingsResult;
    breaksCountryFilter?: CountryCode | "ALL";
    onBreaksCountryFilterChange?: (country: CountryCode | "ALL") => void;
    onOpenCountryBreaks?: (countryCode: CountryCode) => void;
    isSettingsOpen?: boolean;
    onOpenSettings?: () => void;
    loadedContinents?: ReadonlySet<string>;
    loadingContinents?: ReadonlySet<ContinentId>;
    onLoadContinent?: (continentId: ContinentId) => void;
}

const RouterCustomLink: React.FC<{ className: string; label: string }> = ({
    className,
    label,
}) => {
    const navigate = useNavigate();
    const targetPath = `/${APP_BASE_NAME}/EditEvents`;
    return (
        <a
            href={targetPath}
            className={className}
            title={label}
            onClick={(e) => {
                e.preventDefault();
                sessionStorage.setItem("skipMonthScroll", "1");
                navigate(`${targetPath}${window.location.hash}`);
            }}
        >
            <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
            >
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
            <span>{label}</span>
        </a>
    );
};

const AboutIcon: React.FC = () => (
    <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
    >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 16v-4M12 8h.01" strokeLinecap="round" />
    </svg>
);

const RouterAboutLink: React.FC<{ className: string; label: string }> = ({
    className,
    label,
}) => {
    const navigate = useNavigate();
    const targetPath = `/${APP_BASE_NAME}/About`;
    return (
        <a
            href={`${targetPath}${typeof window !== "undefined" ? window.location.hash : ""}`}
            className={className}
            title={label}
            aria-label={label}
            onClick={(e) => {
                e.preventDefault();
                sessionStorage.setItem("skipMonthScroll", "1");
                navigate(`${targetPath}${window.location.hash}`);
            }}
        >
            <AboutIcon />
        </a>
    );
};

const AboutTopBarLink: React.FC<{ className: string; label: string }> = ({
    className,
    label,
}) => {
    const inRouter = typeof useInRouterContext === "function" ? useInRouterContext() : false;
    if (inRouter) {
        return <RouterAboutLink className={className} label={label} />;
    }
    const targetPath = `/${APP_BASE_NAME}/About${typeof window !== "undefined" ? window.location.hash : ""}`;
    return (
        <a href={targetPath} className={className} title={label} aria-label={label}>
            <AboutIcon />
        </a>
    );
};

const EditEventsTopBarLink: React.FC<{ className: string; label: string }> = ({
    className,
    label,
}) => {
    const inRouter = typeof useInRouterContext === "function" ? useInRouterContext() : false;
    if (inRouter) {
        return <RouterCustomLink className={className} label={label} />;
    }
    return (
        <a href={`/${APP_BASE_NAME}/EditEvents`} className={className} title={label}>
            <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
            >
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
            <span>{label}</span>
        </a>
    );
};

function stepDate(date: UTCDate, viewMode: DesktopViewMode, delta: number): UTCDate {
    const next = new UTCDate(date);
    if (viewMode === "month") {
        next.setDate(1);
        next.setMonth(date.getMonth() + delta);
    } else {
        next.setFullYear(date.getFullYear() + delta);
    }
    return next;
}

export const DesktopShell: React.FC<DesktopShellProps> = ({
    currentDate,
    viewMode,
    onViewModeChange,
    onDateChange,
    onNavigateMonth,
    holidaysData,
    selectedCountries,
    onToggleCountry,
    settings,
    breaksCountryFilter: controlledBreaksCountryFilter,
    onBreaksCountryFilterChange,
    onOpenCountryBreaks,
    isSettingsOpen,
    onOpenSettings,
    loadedContinents,
    loadingContinents,
    onLoadContinent,
}) => {
    const { t, getMonthName } = useTranslation();
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const [isLeftDrawerOpen, setIsLeftDrawerOpen] = useState(false);
    const [isRightDrawerOpen, setIsRightDrawerOpen] = useState(false);
    const [isAddCountryOpen, setIsAddCountryOpen] = useState(false);
    const [isSearchOpen, setIsSearchOpen] = useState(false);
    const [sidebarCountries, setSidebarCountries] = useState<CountryCode[]>(() => [
        ...selectedCountries,
    ]);
    const [userSelectedDateStr, setUserSelectedDateStr] = useState<DateString | null>(null);
    const [internalBreaksCountryFilter, setInternalBreaksCountryFilter] = useState<CountryCode | "ALL">("ALL");
    const breaksCountryFilter = controlledBreaksCountryFilter ?? internalBreaksCountryFilter;
    const setBreaksCountryFilter = onBreaksCountryFilterChange ?? setInternalBreaksCountryFilter;
    const [breaksLengthFilter, setBreaksLengthFilter] = useState<BreaksLengthFilter>(
        () => loadBreaksFilters().lengthFilter,
    );
    const [showPublicHolidays, setShowPublicHolidays] = useState<boolean>(
        () => loadBreaksFilters().showPublicHolidays,
    );
    const [showSchoolHolidays, setShowSchoolHolidays] = useState<boolean>(
        () => loadBreaksFilters().showSchoolHolidays,
    );
    const prevViewModeRef = useRef<DesktopViewMode>(viewMode);
    const [calendarTransition, setCalendarTransition] = useState<"zoomIn" | "zoomOut" | null>(null);
    const calendarCaptureRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        saveBreaksFilters({
            lengthFilter: breaksLengthFilter,
            showPublicHolidays,
            showSchoolHolidays,
        });
    }, [breaksLengthFilter, showPublicHolidays, showSchoolHolidays]);

    useEffect(() => {
        const prev = prevViewModeRef.current;
        if (prev !== viewMode) {
            prevViewModeRef.current = viewMode;
            if (prev === "year" && viewMode === "month") {
                setCalendarTransition("zoomIn");
            } else if (prev === "month" && viewMode === "year") {
                setCalendarTransition("zoomOut");
            } else {
                setCalendarTransition(null);
            }
        }
    }, [viewMode]);

    useEffect(() => {
        if (!calendarTransition) return;
        const timer = setTimeout(() => setCalendarTransition(null), 300);
        return () => clearTimeout(timer);
    }, [calendarTransition]);

    useEffect(() => {
        setSidebarCountries((prev) => {
            const missing = selectedCountries.filter((code) => !prev.includes(code));
            if (missing.length === 0) return prev;
            return [...prev, ...missing];
        });
    }, [selectedCountries]);

    const wasSettingsOpenRef = useRef(Boolean(isSettingsOpen));
    useEffect(() => {
        if (wasSettingsOpenRef.current && !isSettingsOpen) {
            setSidebarCountries([...selectedCountries]);
        }
        wasSettingsOpenRef.current = Boolean(isSettingsOpen);
    }, [isSettingsOpen, selectedCountries]);

    const handleCloseAddCountry = useCallback(() => {
        setIsAddCountryOpen(false);
        setSidebarCountries([...selectedCountries]);
    }, [selectedCountries]);

    const breakPlan = useMemo(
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

    const effectiveBreaksCountry: CountryCode =
        breaksCountryFilter !== "ALL" && isAllowedCountry(breaksCountryFilter)
            ? breaksCountryFilter
            : settings.primaryCountry || selectedCountries[0] || "LV";

    const handleOpenCountryBreaks = useCallback(
        (cc: CountryCode) => {
            if (onOpenCountryBreaks) {
                onOpenCountryBreaks(cc);
            } else {
                setBreaksCountryFilter(cc);
                onViewModeChange("breaks", month);
            }
        },
        [onOpenCountryBreaks, setBreaksCountryFilter, onViewModeChange, month],
    );

    const includeBridgesForBreaks =
        breaksLengthFilter === "bridge"
            ? true
            : breaksLengthFilter === "gte3" || breaksLengthFilter === "gte4"
                ? false
                : settings.storedLayers.bridgeDays;

    const breaksBasePlan = useMemo(
        () =>
            computeBreaksForYear(
                year,
                holidaysData,
                [effectiveBreaksCountry],
                effectiveBreaksCountry,
                settings.countrySubregions,
                {
                    includeBridges: includeBridgesForBreaks,
                },
            ),
        [
            effectiveBreaksCountry,
            includeBridgesForBreaks,
            settings.countrySubregions,
            year,
            holidaysData,
        ],
    );

    const analyticsBreakPlan = useMemo(() => {
        const filteredBreaks = showPublicHolidays
            ? breaksBasePlan.breaks.filter((brk) => {
                if (breaksLengthFilter === "gte3" && (brk.isBridge || brk.totalDays < 3)) return false;
                if (breaksLengthFilter === "gte4" && (brk.isBridge || brk.totalDays < 4)) return false;
                if (breaksLengthFilter === "bridge" && !brk.isBridge) return false;
                if (!brk.countryCodes.includes(effectiveBreaksCountry)) return false;
                return true;
            })
            : [];
        const { kpis: baseKpis } = computeAnalyticsFromBreaks(year, filteredBreaks);
        const yearPrefix = `${year}-`;
        const countedDates = new Set<DateString>();

        const addDateRange = (startDate: DateString, endDate: DateString) => {
            const curr = new UTCDate(startDate);
            const end = new UTCDate(endDate);
            while (curr <= end) {
                const dStr = formatDateString(curr);
                if (dStr.startsWith(yearPrefix)) {
                    countedDates.add(dStr);
                }
                curr.setDate(curr.getDate() + 1);
            }
        };

        const isIndividualFilter =
            breaksLengthFilter === "all" || breaksLengthFilter === "nonWorking";

        if (isIndividualFilter) {
            if (showPublicHolidays) {
                const individualItems = computeIndividualHolidaysForYear(
                    year,
                    holidaysData,
                    effectiveBreaksCountry,
                    settings.countrySubregions,
                    { nonWorkingOnly: breaksLengthFilter === "nonWorking" },
                );
                for (const item of individualItems) {
                    addDateRange(item.startDate, item.endDate);
                }
            }
        } else if (showPublicHolidays) {
            for (const brk of filteredBreaks) {
                for (const d of brk.days) {
                    if (d.date.startsWith(yearPrefix)) {
                        countedDates.add(d.date);
                    }
                }
            }
        }

        const monthlyDaysOff = Array.from({ length: 12 }, () => 0);
        for (const dStr of countedDates) {
            const monthIdx = Number(dStr.slice(5, 7)) - 1;
            if (monthIdx >= 0 && monthIdx < 12) {
                monthlyDaysOff[monthIdx]++;
            }
        }

        const totalBreakDays = countedDates.size;
        let peakMonthIndex = 0;
        let peakMonthDays = 0;
        for (let m = 0; m < 12; m++) {
            if (monthlyDaysOff[m] > peakMonthDays) {
                peakMonthDays = monthlyDaysOff[m];
                peakMonthIndex = m;
            }
        }

        return {
            ...breaksBasePlan,
            breaks: filteredBreaks,
            monthlyDaysOff,
            kpis: {
                ...baseKpis,
                totalBreakDays,
                peakMonthIndex,
                peakMonthDays,
            },
        };
    }, [
        holidaysData,
        settings.countrySubregions,
        year,
        effectiveBreaksCountry,
        breaksLengthFilter,
        showPublicHolidays,
        breaksBasePlan,
    ]);

    const analyticsSchoolHoliday = useMemo(() => {
        const monthlyDays = Array.from({ length: 12 }, () => 0);
        if (!showSchoolHolidays || breaksLengthFilter === "bridge") {
            return { totalDays: 0, monthlyDays };
        }
        const yearPrefix = `${year}-`;
        const dates = new Set<DateString>();
        const schoolItems = computeSchoolHolidayBreaksForYear(
            year,
            holidaysData,
            effectiveBreaksCountry,
            settings.countrySubregions,
        ).filter((item) =>
            breaksLengthFilter === "gte3"
                ? item.totalDays >= 3
                : breaksLengthFilter === "gte4"
                    ? item.totalDays >= 4
                    : true,
        );
        for (const item of schoolItems) {
            const curr = new UTCDate(item.startDate);
            const end = new UTCDate(item.endDate);
            while (curr <= end) {
                const dStr = formatDateString(curr);
                if (dStr.startsWith(yearPrefix)) {
                    dates.add(dStr);
                }
                curr.setDate(curr.getDate() + 1);
            }
        }
        for (const dStr of dates) {
            const monthIdx = Number(dStr.slice(5, 7)) - 1;
            if (monthIdx >= 0 && monthIdx < 12) {
                monthlyDays[monthIdx]++;
            }
        }
        return { totalDays: dates.size, monthlyDays };
    }, [
        showSchoolHolidays,
        breaksLengthFilter,
        year,
        holidaysData,
        effectiveBreaksCountry,
        settings.countrySubregions,
    ]);

    const eventsByDate = useMemo(
        () =>
            buildFilteredEventsIndex(
                holidaysData,
                selectedCountries,
                settings.countrySubregions,
            ),
        [holidaysData, selectedCountries, settings.countrySubregions],
    );

    const defaultSelectedDateStr = useMemo(
        () =>
            findDefaultSelectedDate(
                year,
                viewMode === "month" ? month : null,
                eventsByDate,
            ),
        [year, month, viewMode, eventsByDate],
    );

    const effectiveSelectedDateStr = useMemo(() => {
        if (!userSelectedDateStr) return defaultSelectedDateStr;
        const prefix =
            viewMode === "month"
                ? `${year}-${String(month + 1).padStart(2, "0")}-`
                : `${year}-`;
        if (userSelectedDateStr.startsWith(prefix)) {
            return userSelectedDateStr;
        }
        return defaultSelectedDateStr;
    }, [userSelectedDateStr, defaultSelectedDateStr, viewMode, year, month]);

    const handleStepDate = useCallback(
        (delta: number) => {
            if (viewMode === "month" && onNavigateMonth) {
                onNavigateMonth(delta);
                return;
            }
            onDateChange(stepDate(currentDate, viewMode, delta));
        },
        [viewMode, onNavigateMonth, currentDate, onDateChange],
    );

    const handleTodayClick = useCallback(() => {
        const now = new UTCDate();
        onDateChange(now);
        setUserSelectedDateStr(formatDateString(now));
    }, [onDateChange]);

    // Global Cmd+K / Ctrl+K shortcut for SearchModal, Escape for drawers, and ArrowLeft/ArrowRight/T navigation
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                setIsSearchOpen((prev) => !prev);
                return;
            }
            if (e.key === "Escape") {
                setIsLeftDrawerOpen(false);
                setIsRightDrawerOpen(false);
                return;
            }
            if (
                !e.metaKey &&
                !e.ctrlKey &&
                !e.altKey &&
                !e.defaultPrevented &&
                !isSearchOpen &&
                !isAddCountryOpen &&
                !isSettingsOpen
            ) {
                const target = e.target;
                if (
                    target instanceof HTMLElement &&
                    (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
                        target.isContentEditable)
                ) {
                    return;
                }
                if (e.key === "ArrowLeft" && viewMode !== "countries") {
                    e.preventDefault();
                    handleStepDate(-1);
                } else if (e.key === "ArrowRight" && viewMode !== "countries") {
                    e.preventDefault();
                    handleStepDate(1);
                } else if (e.key.toLowerCase() === "t") {
                    e.preventDefault();
                    handleTodayClick();
                }
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [
        handleStepDate,
        handleTodayClick,
        viewMode,
        isSearchOpen,
        isAddCountryOpen,
        isSettingsOpen,
    ]);

    const handleSelectDate = (dateStr: DateString) => {
        setUserSelectedDateStr(dateStr);
        const clickedDate = new UTCDate(dateStr);
        if (
            viewMode === "month" &&
            (clickedDate.getFullYear() !== year || clickedDate.getMonth() !== month)
        ) {
            onDateChange(
                new UTCDate(
                    `${clickedDate.getFullYear()}-${String(clickedDate.getMonth() + 1).padStart(2, "0")}-01`,
                ),
            );
        }
        if (typeof window !== "undefined" && window.innerWidth < 1280) {
            setIsRightDrawerOpen(true);
        }
    };

    const handleOpenMonth = (monthIndex: number) => {
        const next = new UTCDate(`${year}-${String(monthIndex + 1).padStart(2, "0")}-01`);
        onDateChange(next);
        onViewModeChange("month", monthIndex);
    };

    const handleSearchSelect = (dateStr: DateString) => {
        const target = new UTCDate(dateStr);
        onDateChange(target);
        setUserSelectedDateStr(dateStr);
        onViewModeChange("month", target.getMonth());
    };

    const handleSelectBreakDate = (dateStr: DateString) => {
        const target = new UTCDate(dateStr);
        onDateChange(target);
        setUserSelectedDateStr(dateStr);
        onViewModeChange("month", target.getMonth());
    };

    const isDark = settings.resolvedTheme === "dark" || settings.resolvedTheme === "ios-dark";
    const isIOSTheme = settings.resolvedTheme === "ios" || settings.resolvedTheme === "ios-dark";

    const handleCycleTheme = () => {
        settings.setThemeMode(
            isIOSTheme ? (isDark ? "ios-light" : "ios-dark") : isDark ? "light" : "dark",
        );
    };

    const handleExportPng = useCallback(async () => {
        if (!ALLOW_PNG_EXPORT) return;
        if (!calendarCaptureRef.current) return;
        const fileName =
            viewMode === "month"
                ? `breakaway-calendar-${year}-${String(month + 1).padStart(2, "0")}.png`
                : `breakaway-calendar-${year}.png`;
        try {
            await captureElementAsPng(calendarCaptureRef.current, fileName);
        } catch {
            window.alert(t.actionButtons.saveImageFailedAlert);
        }
    }, [viewMode, year, month, t.actionButtons.saveImageFailedAlert]);

    const dateSwitcherLabel =
        viewMode === "month" ? `${getMonthName(month)} ${year}` : `${year}`;
    const yearOptions = useMemo(() => getYearOptions(year), [year]);
    const monthOptions = useMemo(() => getMonthYearOptions(year, month), [year, month]);
    const currentMonthValue = `${year}-${String(month + 1).padStart(2, "0")}`;

    const swipeHandlers = useHorizontalSwipe({
        onSwipeLeft: () => handleStepDate(1),
        onSwipeRight: () => handleStepDate(-1),
        enableWheel: true,
        enableMouseDrag: true,
        animateTransition: true,
    });
    const { showPrev, showNext, trackTransform, trackTransition } = useSwipeTrackState(swipeHandlers);

    const computeAdjacentBreakPlan = useCallback(
        (targetYear: number): BreakPlanResult => {
            if (targetYear === year) {
                return viewMode === "breaks" ? breaksBasePlan : breakPlan;
            }
            if (viewMode === "breaks") {
                return computeBreaksForYear(
                    targetYear,
                    holidaysData,
                    [effectiveBreaksCountry],
                    effectiveBreaksCountry,
                    settings.countrySubregions,
                    { includeBridges: includeBridgesForBreaks },
                );
            }
            return computeBreaksForYear(
                targetYear,
                holidaysData,
                selectedCountries,
                settings.primaryCountry,
                settings.countrySubregions,
                { includeBridges: settings.layers.bridgeDays },
            );
        },
        [
            year,
            viewMode,
            breaksBasePlan,
            breakPlan,
            effectiveBreaksCountry,
            holidaysData,
            settings.countrySubregions,
            includeBridgesForBreaks,
            settings.layers.bridgeDays,
            settings.primaryCountry,
            selectedCountries,
        ],
    );

    const prevDate = useMemo(
        () => (showPrev ? stepDate(currentDate, viewMode, -1) : null),
        [showPrev, currentDate, viewMode],
    );
    const nextDate = useMemo(
        () => (showNext ? stepDate(currentDate, viewMode, 1) : null),
        [showNext, currentDate, viewMode],
    );
    const prevBreakPlan = useMemo(
        () => (prevDate ? computeAdjacentBreakPlan(prevDate.getFullYear()) : null),
        [prevDate, computeAdjacentBreakPlan],
    );
    const nextBreakPlan = useMemo(
        () => (nextDate ? computeAdjacentBreakPlan(nextDate.getFullYear()) : null),
        [nextDate, computeAdjacentBreakPlan],
    );

    const renderMainView = (
        targetDate: UTCDate,
        targetBreakPlan: BreakPlanResult,
        isAdjacent: boolean,
    ) => {
        const selectedStr = isAdjacent ? ("" as DateString) : effectiveSelectedDateStr;
        const onSelect = isAdjacent ? () => {} : handleSelectDate;
        const onOpen = isAdjacent ? () => {} : handleOpenMonth;

        if (viewMode === "month") {
            return (
                <DesktopMonthView
                    currentDate={targetDate}
                    holidaysData={holidaysData}
                    selectedCountries={selectedCountries}
                    settings={settings}
                    breakPlan={targetBreakPlan}
                    selectedDateStr={selectedStr}
                    onSelectDate={onSelect}
                    onExportPng={!ALLOW_PNG_EXPORT || isAdjacent ? undefined : handleExportPng}
                    onPrint={isAdjacent ? undefined : () => window.print()}
                />
            );
        }
        if (viewMode === "year") {
            return (
                <DesktopYearView
                    currentDate={targetDate}
                    holidaysData={holidaysData}
                    selectedCountries={selectedCountries}
                    settings={settings}
                    breakPlan={targetBreakPlan}
                    selectedDateStr={selectedStr}
                    onSelectDate={onSelect}
                    onOpenMonth={onOpen}
                    onExportPng={!ALLOW_PNG_EXPORT || isAdjacent ? undefined : handleExportPng}
                    onPrint={isAdjacent ? undefined : () => window.print()}
                />
            );
        }
        if (viewMode === "breaks") {
            return (
                <DesktopBreaksView
                    year={targetDate.getFullYear()}
                    holidaysData={holidaysData}
                    selectedCountries={selectedCountries}
                    settings={settings}
                    breakPlan={targetBreakPlan}
                    onSelectBreakDate={isAdjacent ? () => {} : handleSelectBreakDate}
                    countryFilter={effectiveBreaksCountry}
                    onCountryFilterChange={isAdjacent ? undefined : setBreaksCountryFilter}
                    lengthFilter={breaksLengthFilter}
                    onLengthFilterChange={isAdjacent ? undefined : setBreaksLengthFilter}
                    showPublicHolidays={showPublicHolidays}
                    onShowPublicHolidaysChange={isAdjacent ? undefined : setShowPublicHolidays}
                    showSchoolHolidays={showSchoolHolidays}
                    onShowSchoolHolidaysChange={isAdjacent ? undefined : setShowSchoolHolidays}
                />
            );
        }
        if (viewMode === "planner" && IS_PREMIUM) {
            return (
                <DesktopYearPlannerView
                    currentDate={targetDate}
                    holidaysData={holidaysData}
                    selectedCountries={selectedCountries}
                    settings={settings}
                    breakPlan={targetBreakPlan}
                    selectedDateStr={selectedStr}
                    onSelectDate={onSelect}
                    onOpenMonth={onOpen}
                />
            );
        }
        if (viewMode === "countries") {
            return (
                <DesktopCountriesView
                    holidaysData={holidaysData}
                    selectedCountries={selectedCountries}
                    primaryCountry={settings.primaryCountry}
                    countrySubregions={settings.countrySubregions}
                    year={targetDate.getFullYear()}
                    onToggleCountry={isAdjacent ? () => {} : onToggleCountry}
                    onSetPrimaryCountry={isAdjacent ? () => {} : settings.setPrimaryCountry}
                    onSetCountrySubregion={isAdjacent ? () => {} : settings.setCountrySubregion}
                    onClearCountrySubregion={isAdjacent ? () => {} : settings.clearCountrySubregion}
                    onOpenCountryBreaks={isAdjacent ? undefined : handleOpenCountryBreaks}
                />
            );
        }
        return null;
    };

    const gridCol = month % 4;
    const gridRow = Math.floor(month / 4);
    const originX = ((gridCol + 0.5) / 4) * 100;
    const originY = ((gridRow + 0.5) / 3) * 100;

    return (
        <div className={styles.appShell}>
            <header className={styles.appTopbar}>
                <div className={styles.tbLeft}>
                    <button
                        type="button"
                        className={styles.drawerToggleBtn}
                        onClick={() => {
                            setIsRightDrawerOpen(false);
                            setIsLeftDrawerOpen((prev) => !prev);
                        }}
                        aria-label={t.breakaway.toggleSidebarAria}
                        aria-expanded={isLeftDrawerOpen}
                    >
                        <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            aria-hidden="true"
                        >
                            <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
                        </svg>
                    </button>

                    <div className={styles.dateSwitcher}>
                        <button
                            type="button"
                            className={styles.navBtn}
                            aria-label={
                                viewMode === "month"
                                    ? t.controls.previousMonthAria
                                    : t.controls.previousYearAria
                            }
                            onClick={() => handleStepDate(-1)}
                        >
                            ‹
                        </button>
                        <div className={styles.datePicker}>
                            <span className={styles.dateSwitcherLabel}>
                                {dateSwitcherLabel} <span className={styles.caret} aria-hidden="true">▾</span>
                            </span>
                            {viewMode === "month" ? (
                                <select
                                    className={styles.dateSelect}
                                    value={currentMonthValue}
                                    aria-label={t.controls.selectMonth}
                                    onChange={(e) => {
                                        const [yStr, mStr] = e.target.value.split("-");
                                        const targetYear = Number(yStr);
                                        const targetMonth = Number(mStr) - 1;
                                        onDateChange(
                                            new UTCDate(`${targetYear}-${String(targetMonth + 1).padStart(2, "0")}-01`),
                                        );
                                    }}
                                >
                                    {monthOptions.map((opt) => (
                                        <option key={opt.value} value={opt.value}>
                                            {`${getMonthName(opt.month)} ${opt.year}`}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <select
                                    className={styles.dateSelect}
                                    value={year}
                                    aria-label={t.controls.selectYear}
                                    onChange={(e) => {
                                        const next = new UTCDate(currentDate);
                                        next.setFullYear(Number(e.target.value));
                                        onDateChange(next);
                                    }}
                                >
                                    {yearOptions.map((y) => (
                                        <option key={y} value={y}>
                                            {y}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </div>
                        <button
                            type="button"
                            className={styles.navBtn}
                            aria-label={
                                viewMode === "month"
                                    ? t.controls.nextMonthAria
                                    : t.controls.nextYearAria
                            }
                            onClick={() => handleStepDate(1)}
                        >
                            ›
                        </button>
                    </div>

                    <button
                        type="button"
                        className={styles.todayBtn}
                        onClick={handleTodayClick}
                    >
                        {t.controls.today}
                    </button>
                </div>

                <nav className={styles.segmented} aria-label={t.breakaway.calendarViewAria}>
                    <button
                        type="button"
                        className={`${styles.segItem} ${viewMode === "year" ? styles.active : ""}`}
                        aria-current={viewMode === "year" ? "page" : undefined}
                        onClick={() => onViewModeChange("year", month)}
                    >
                        {t.breakaway.year}
                    </button>
                    <button
                        type="button"
                        className={`${styles.segItem} ${viewMode === "month" ? styles.active : ""}`}
                        aria-current={viewMode === "month" ? "page" : undefined}
                        onClick={() => onViewModeChange("month", month)}
                    >
                        {t.breakaway.month}
                    </button>
                    <button
                        type="button"
                        className={`${styles.segItem} ${viewMode === "breaks" ? styles.active : ""}`}
                        aria-current={viewMode === "breaks" ? "page" : undefined}
                        onClick={() => onViewModeChange("breaks", month)}
                    >
                        {t.breakaway.breaks}
                    </button>
                    {IS_PREMIUM && (
                        <button
                            type="button"
                            className={`${styles.segItem} ${viewMode === "planner" ? styles.active : ""}`}
                            aria-current={viewMode === "planner" ? "page" : undefined}
                            onClick={() => onViewModeChange("planner", month)}
                        >
                            {t.breakaway.planner}
                        </button>
                    )}
                    <button
                        type="button"
                        className={`${styles.segItem} ${viewMode === "countries" ? styles.active : ""}`}
                        aria-current={viewMode === "countries" ? "page" : undefined}
                        onClick={() => onViewModeChange("countries", month)}
                    >
                        {t.breakaway.countries}
                    </button>
                </nav>

                <div className={styles.tbRight}>
                    <button
                        type="button"
                        className={styles.tbSearch}
                        onClick={() => setIsSearchOpen(true)}
                        aria-label={t.breakaway.searchHolidaysShortcutAria}
                    >
                        <span className={styles.tbSearchLeft}>
                            <svg
                                width="13"
                                height="13"
                                viewBox="0 0 20 20"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                aria-hidden="true"
                            >
                                <circle cx="9" cy="9" r="6.5" />
                                <path d="M14 14l4 4" strokeLinecap="round" />
                            </svg>
                            <span className={styles.tbSearchLabel}>{t.breakaway.searchHolidays}</span>
                        </span>
                        <span className={styles.kbdChip}>⌘K</span>
                    </button>

                    <TopBarLanguageSelector variant="desktop" />

                    <button
                        type="button"
                        className={`${styles.tbIconBtn} ${isDark ? styles.active : ""}`}
                        title={isDark ? t.breakaway.switchToLightTheme : t.breakaway.switchToDarkTheme}
                        aria-label={t.breakaway.toggleTheme}
                        onClick={handleCycleTheme}
                    >
                        {isDark ? (
                            <svg
                                width="15"
                                height="15"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                aria-hidden="true"
                            >
                                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                            </svg>
                        ) : (
                            <svg
                                width="15"
                                height="15"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                aria-hidden="true"
                            >
                                <circle cx="12" cy="12" r="4" />
                                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                            </svg>
                        )}
                    </button>

                    {onOpenSettings && (
                        <button
                            type="button"
                            className={styles.tbIconBtn}
                            title={t.breakaway.settings}
                            aria-label={t.breakaway.openSettings}
                            onClick={onOpenSettings}
                        >
                            <svg
                                width="15"
                                height="15"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.9"
                                aria-hidden="true"
                            >
                                <circle cx="12" cy="12" r="3" />
                                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                            </svg>
                        </button>
                    )}

                    <AboutTopBarLink
                        className={styles.tbIconBtn}
                        label={t.breakaway.aboutFaq}
                    />

                    {ALLOW_CUSTOMIZATION && (
                        <EditEventsTopBarLink
                            className={styles.customLinkBtn}
                            label={t.breakaway.custom}
                        />
                    )}

                    {viewMode !== "planner" && viewMode !== "countries" && (
                        <button
                            type="button"
                            className={`${styles.drawerToggleBtn} ${isRightDrawerOpen ? styles.active : ""}`}
                            onClick={() => {
                                setIsLeftDrawerOpen(false);
                                setIsRightDrawerOpen((prev) => !prev);
                            }}
                            aria-label={
                                viewMode === "breaks"
                                    ? t.breakaway.toggleAnalyticsDrawerAria
                                    : t.breakaway.toggleDetailsDrawerAria
                            }
                            aria-expanded={isRightDrawerOpen}
                            title={viewMode === "breaks" ? t.breakaway.analytics : t.breakaway.details}
                        >
                            <svg
                                width="15"
                                height="15"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                aria-hidden="true"
                            >
                                <rect x="3" y="4" width="18" height="16" rx="2" />
                                <path d="M15 4v16" />
                            </svg>
                        </button>
                    )}
                </div>
            </header>

            <div className={styles.appBody}>
                {(isLeftDrawerOpen || isRightDrawerOpen) && (
                    <div
                        className={styles.drawerScrim}
                        aria-hidden="true"
                        onClick={() => {
                            setIsLeftDrawerOpen(false);
                            setIsRightDrawerOpen(false);
                        }}
                    />
                )}

                <div
                    className={`${styles.leftSlot} ${
                        isLeftDrawerOpen ? styles.drawerOpen : ""
                    }`}
                >
                    <LeftSidebar
                        currentDate={currentDate}
                        viewMode={viewMode}
                        holidaysData={holidaysData}
                        selectedCountries={selectedCountries}
                        sidebarCountries={sidebarCountries}
                        settings={settings}
                        breakPlan={breakPlan}
                        selectedDateStr={effectiveSelectedDateStr}
                        onSelectDate={handleSelectDate}
                        onDateChange={onDateChange}
                        onToggleCountry={onToggleCountry}
                        onOpenAddCountry={() => {
                            setIsLeftDrawerOpen(false);
                            setIsAddCountryOpen(true);
                        }}
                        onOpenCountryBreaks={handleOpenCountryBreaks}
                        onCloseDrawer={() => setIsLeftDrawerOpen(false)}
                    />
                </div>

                <main
                    className={[
                        styles.mainSlot,
                        calendarTransition === "zoomIn" ? styles.calendarZoomIn : "",
                        calendarTransition === "zoomOut" ? styles.calendarZoomOut : "",
                    ]
                        .filter(Boolean)
                        .join(" ")}
                    style={
                        calendarTransition
                            ? { transformOrigin: `${originX}% ${originY}%` }
                            : undefined
                    }
                    onAnimationEnd={(e) => {
                        if (e.target === e.currentTarget) {
                            setCalendarTransition(null);
                        }
                    }}
                    {...swipeHandlers.handlers}
                >
                    <div className={styles.swipeViewport}>
                        <div
                            className={[
                                styles.swipeTrack,
                                swipeHandlers.isDragging ? styles.swipeDragging : "",
                            ]
                                .filter(Boolean)
                                .join(" ")}
                            style={{
                                transform: trackTransform,
                                transition: trackTransition,
                            }}
                        >
                            {showPrev && prevDate && prevBreakPlan && (
                                <div className={`${styles.adjacentPane} ${styles.prevPane}`}>
                                    {renderMainView(prevDate, prevBreakPlan, true)}
                                </div>
                            )}
                            <div
                                ref={calendarCaptureRef}
                                id="desktop-calendar-export-container"
                                className={styles.swipePane}
                            >
                                {renderMainView(
                                    currentDate,
                                    viewMode === "breaks" ? breaksBasePlan : breakPlan,
                                    false,
                                )}
                            </div>
                            {showNext && nextDate && nextBreakPlan && (
                                <div className={`${styles.adjacentPane} ${styles.nextPane}`}>
                                    {renderMainView(nextDate, nextBreakPlan, true)}
                                </div>
                            )}
                        </div>
                    </div>
                </main>

                {viewMode !== "planner" && viewMode !== "countries" && (
                    <div
                        className={`${styles.rightSlot} ${
                            isRightDrawerOpen ? styles.drawerOpen : ""
                        }`}
                    >
                        {viewMode === "breaks" ? (
                            <BreaksAnalyticsPanel
                                year={year}
                                breakPlan={analyticsBreakPlan}
                                showPublicHolidays={showPublicHolidays}
                                schoolHolidayDays={showSchoolHolidays ? analyticsSchoolHoliday.totalDays : undefined}
                                schoolHolidayMonthlyDays={showSchoolHolidays ? analyticsSchoolHoliday.monthlyDays : undefined}
                                onCloseDrawer={() => setIsRightDrawerOpen(false)}
                            />
                        ) : (
                            <RightDetailPanel
                                currentDate={currentDate}
                                selectedDateStr={effectiveSelectedDateStr}
                                holidaysData={holidaysData}
                                selectedCountries={selectedCountries}
                                settings={settings}
                                breakPlan={breakPlan}
                                isMonthView={viewMode === "month"}
                                onSelectDate={handleSelectDate}
                                onToggleCountry={onToggleCountry}
                                loadedContinents={loadedContinents}
                                loadingContinents={loadingContinents}
                                onLoadContinent={onLoadContinent}
                                onCloseDrawer={() => setIsRightDrawerOpen(false)}
                            />
                        )}
                    </div>
                )}
            </div>

            <AddCountryModal
                isOpen={isAddCountryOpen}
                selectedCountries={selectedCountries}
                onToggleCountry={onToggleCountry}
                onClose={handleCloseAddCountry}
            />

            <SearchModal
                isOpen={isSearchOpen}
                year={year}
                holidaysData={holidaysData}
                selectedCountries={selectedCountries}
                settings={settings}
                onSelectResult={handleSearchSelect}
                onClose={() => setIsSearchOpen(false)}
            />
        </div>
    );
};
