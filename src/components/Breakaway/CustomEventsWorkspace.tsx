import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useInRouterContext, useNavigate } from "react-router";
import { APP_BASE_NAME } from "../../consts.ts";
import type { BreakawaySettingsResult } from "../../hooks/useBreakawaySettings.ts";
import { useHorizontalSwipe, useSwipeTrackState } from "../../hooks/useHorizontalSwipe.ts";
import type { ColorKey } from "../../i18n/types.ts";
import { useTranslation } from "../../i18n/useTranslation.ts";
import type { CalendarEvent, CalendarMode, OtherEvent } from "../../types/index.ts";
import type { BreakPlanResult } from "../../utils/breakPlanner.ts";
import { exportCalendarToFile } from "../../utils/generateICS.ts";
import { captureElementAsPng } from "../../utils/saveCalendarImage.ts";
import { formatDateString } from "../../utils/dateUtils.ts";
import { type DateString, type DateTwoParts, UTCDate } from "../../utils/UTCDate.ts";
import { EventListInput } from "../EventListInput/EventListInput.tsx";
import { EventListInputButtons } from "../EventListInput/EventListInputButtons.tsx";
import { DesktopMonthView } from "./desktop/DesktopMonthView.tsx";
import { DesktopYearPlannerView } from "./desktop/DesktopYearPlannerView.tsx";
import { DesktopYearView } from "./desktop/DesktopYearView.tsx";
import { SettingsModal } from "./desktop/SettingsModal.tsx";
import { buildFilteredEventsIndex, findDefaultSelectedDate, formatFullDateLabel } from "./desktop/utils.ts";
import { MobileMonthView } from "./mobile/MobileMonthView.tsx";
import { MobileYearView } from "./mobile/MobileYearView.tsx";
import { TopBarLanguageSelector } from "./TopBarLanguageSelector.tsx";
import styles from "./CustomEventsWorkspace.module.css";

export type CustomEventsViewMode = "year" | "month" | "planner";

export interface CustomEventsWorkspaceProps {
    currentDate: UTCDate;
    mode: CalendarMode;
    isMobile: boolean;
    holidaysData: CalendarEvent[];
    dataText: string;
    setDataText: (text: string) => void;
    setHolidaysData: (data: CalendarEvent[]) => void;
    settings: BreakawaySettingsResult;
    onDateChange: (date: UTCDate) => void;
    onNavigateMonth: (delta: number) => void;
    onModeChange: (mode: CustomEventsViewMode, monthIndex?: number) => void;
    onNewEvent: (newEvent: OtherEvent) => void;
    onEditEvent: (originalEvent: OtherEvent, updatedEvent: OtherEvent) => void;
    onDeleteEvent: (eventToDelete: OtherEvent) => void;
}

const QUICK_ICONS = [
    "🎂", "🎉", "🏖️", "✈️", "💍", "🎈",
    "🎁", "🏔️", "🏕️", "🔥", "🥳", "📅",
];

const RANGE_COLORS: readonly { key: ColorKey; value: string }[] = [
    { key: "teal", value: "#0d9488" },
    { key: "blue", value: "#2563eb" },
    { key: "purple", value: "#7c3aed" },
    { key: "amber", value: "#d97706" },
    { key: "rose", value: "#db2777" },
    { key: "green", value: "#059669" },
    { key: "red", value: "#dc2626" },
];

const EMPTY_BREAK_PLAN: BreakPlanResult = {
    breaks: [],
    longWeekendDateMap: new Map(),
    monthlyDaysOff: Array.from({ length: 12 }, () => 0),
    kpis: {
        totalBreakDays: 0,
        totalBridgePtoDays: 0,
        peakMonthIndex: 0,
        peakMonthDays: 0,
        longestBreak: null,
        totalBreaksCount: 0,
    },
};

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
                <circle cx="12" cy="12" r="9" />
                <path d="M12 16v-4M12 8h.01" strokeLinecap="round" />
            </svg>
            <span>{label}</span>
        </a>
    );
};

const AboutFooterLink: React.FC<{ className: string; label: string }> = ({
    className,
    label,
}) => {
    const inRouter = typeof useInRouterContext === "function" ? useInRouterContext() : false;
    if (inRouter) {
        return <RouterAboutLink className={className} label={label} />;
    }
    const targetPath = `/${APP_BASE_NAME}/About${typeof window !== "undefined" ? window.location.hash : ""}`;
    return (
        <a href={targetPath} className={className} title={label}>
            <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
            >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 16v-4M12 8h.01" strokeLinecap="round" />
            </svg>
            <span>{label}</span>
        </a>
    );
};

const RouterHolidaysLink: React.FC<{ className: string; label: string }> = ({
    className,
    label,
}) => {
    const navigate = useNavigate();
    const targetPath = `/${APP_BASE_NAME}/Holidays`;
    return (
        <a
            href={`${targetPath}${window.location.hash}`}
            className={className}
            title={label}
            onClick={(e) => {
                e.preventDefault();
                sessionStorage.setItem("skipMonthScroll", "1");
                navigate(`${targetPath}${window.location.hash}`);
            }}
        >
            <span className={styles.brandMark} aria-hidden="true">
                <i style={{ background: "var(--de)" }} />
                <i style={{ background: "var(--fr)" }} />
                <i style={{ background: "var(--es)" }} />
                <i style={{ background: "var(--uk)" }} />
            </span>
            <span className={styles.backArrow} aria-hidden="true">←</span>
            <span>{label}</span>
        </a>
    );
};

const BackToHolidaysLink: React.FC<{ className: string; label: string }> = ({
    className,
    label,
}) => {
    const inRouter = typeof useInRouterContext === "function" ? useInRouterContext() : false;
    if (inRouter) {
        return <RouterHolidaysLink className={className} label={label} />;
    }
    const targetPath = `/${APP_BASE_NAME}/Holidays${typeof window !== "undefined" ? window.location.hash : ""}`;
    return (
        <a href={targetPath} className={className} title={label}>
            <span className={styles.brandMark} aria-hidden="true">
                <i style={{ background: "var(--de)" }} />
                <i style={{ background: "var(--fr)" }} />
                <i style={{ background: "var(--es)" }} />
                <i style={{ background: "var(--uk)" }} />
            </span>
            <span className={styles.backArrow} aria-hidden="true">←</span>
            <span>{label}</span>
        </a>
    );
};

function normalizeCustomViewMode(mode: CalendarMode, isMobile: boolean): CustomEventsViewMode {
    if (mode === "month" || mode === "monthCountries") return "month";
    if (!isMobile && mode === "planner") return "planner";
    return "year";
}

function stepCustomDate(date: UTCDate, viewMode: CustomEventsViewMode, delta: number): UTCDate {
    const next = new UTCDate(date);
    if (viewMode === "month") {
        next.setDate(1);
        next.setMonth(date.getMonth() + delta);
    } else {
        next.setFullYear(date.getFullYear() + delta);
    }
    return next;
}

function resolveFullDateForYear(dateToken: string, fallbackYear: number): DateString {
    if (dateToken.split("-").length === 3) {
        return dateToken as DateString;
    }
    return `${fallbackYear}-${dateToken}` as DateString;
}

export const CustomEventsWorkspace: React.FC<CustomEventsWorkspaceProps> = ({
    currentDate,
    mode,
    isMobile,
    holidaysData,
    dataText,
    setDataText,
    setHolidaysData,
    settings,
    onDateChange,
    onNavigateMonth,
    onModeChange,
    onNewEvent,
    onEditEvent,
    onDeleteEvent,
}) => {
    const { t, format, intlLocale, getMonthName } = useTranslation();
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const viewMode = normalizeCustomViewMode(mode, isMobile);

    const calendarContainerRef = useRef<HTMLDivElement | null>(null);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [userSelectedDateStr, setUserSelectedDateStr] = useState<DateString | null>(null);

    const [editingEvent, setEditingEvent] = useState<OtherEvent | null>(null);
    const [formDate, setFormDate] = useState<DateString>(() => formatDateString(currentDate));
    const [formIsRange, setFormIsRange] = useState(false);
    const [formEndDate, setFormEndDate] = useState<DateString>(() => formatDateString(currentDate));
    const [formOneTime, setFormOneTime] = useState(true);
    const [formIcon, setFormIcon] = useState("🎂");
    const [formName, setFormName] = useState("");
    const [formColor, setFormColor] = useState("#0d9488");

    const customSettings = useMemo<BreakawaySettingsResult>(
        () => ({
            ...settings,
            layers: {
                publicHolidays: true,
                schoolHolidays: false,
                longWeekends: false,
                bridgeDays: false,
                otherCountries: false,
            },
        }),
        [settings],
    );

    const eventsByDate = useMemo(
        () => buildFilteredEventsIndex(holidaysData, [], {}),
        [holidaysData],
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

    useEffect(() => {
        if (!editingEvent) {
            setFormDate(effectiveSelectedDateStr);
            setFormEndDate(effectiveSelectedDateStr);
        }
    }, [effectiveSelectedDateStr, editingEvent]);

    const selectedDateEvents = useMemo(
        () =>
            (eventsByDate.get(effectiveSelectedDateStr) ?? []).filter(
                (ev): ev is OtherEvent => ev.kind === "other",
            ),
        [eventsByDate, effectiveSelectedDateStr],
    );

    const handleSelectDate = useCallback(
        (dateStr: DateString) => {
            setUserSelectedDateStr(dateStr);
            setEditingEvent(null);
            setFormDate(dateStr);
            setFormEndDate(dateStr);
            setFormIsRange(false);
            setFormName("");
        },
        [],
    );

    const handleStepDate = useCallback(
        (delta: number) => {
            if (viewMode === "month") {
                onNavigateMonth(delta);
            } else {
                const next = new UTCDate(currentDate);
                next.setFullYear(year + delta);
                onDateChange(next);
            }
        },
        [viewMode, onNavigateMonth, currentDate, year, onDateChange],
    );

    const handleTodayClick = () => {
        const now = new UTCDate();
        onDateChange(now);
        handleSelectDate(formatDateString(now));
    };

    const handleOpenMonth = (monthIndex: number) => {
        const next = new UTCDate(`${year}-${String(monthIndex + 1).padStart(2, "0")}-01`);
        onDateChange(next);
        onModeChange("month", monthIndex);
    };

    const handleStartEdit = (ev: OtherEvent) => {
        const startFull = resolveFullDateForYear(ev.rangeStart ?? ev.date, year);
        const endFull = ev.endDate
            ? resolveFullDateForYear(ev.endDate, year)
            : startFull;
        const isRecurring = (ev.rangeStart ?? ev.date).split("-").length === 2;
        setEditingEvent(ev);
        setFormDate(startFull);
        setFormIsRange(Boolean(ev.isRange && ev.endDate));
        setFormEndDate(endFull);
        setFormOneTime(!isRecurring);
        setFormIcon(ev.icon || "🎂");
        setFormName(ev.name);
        setFormColor(ev.color || "#0d9488");
    };

    const handleCancelEdit = () => {
        setEditingEvent(null);
        setFormDate(effectiveSelectedDateStr);
        setFormEndDate(effectiveSelectedDateStr);
        setFormIsRange(false);
        setFormOneTime(true);
        setFormName("");
    };

    const handleSubmitEvent = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedName = formName.trim();
        if (!trimmedName) return;

        const startToken = formOneTime ? formDate : (formDate.substring(5) as DateTwoParts);
        const hasValidRange = formIsRange && formEndDate > formDate;
        const nextEvent: OtherEvent = hasValidRange
            ? {
                date: startToken,
                rangeStart: startToken,
                endDate: formOneTime ? formEndDate : (formEndDate.substring(5) as DateTwoParts),
                isRange: true,
                color: formColor,
                icon: formIcon.trim(),
                name: trimmedName,
                localName: "",
                kind: "other",
            }
            : {
                date: startToken,
                icon: formIcon.trim(),
                name: trimmedName,
                localName: "",
                kind: "other",
            };

        if (editingEvent) {
            onEditEvent(editingEvent, nextEvent);
            setEditingEvent(null);
        } else {
            onNewEvent(nextEvent);
        }

        setUserSelectedDateStr(formDate);
        setFormName("");
        setFormIsRange(false);
        setFormEndDate(formDate);
    };

    const handleExportIcs = () => {
        if (holidaysData.length === 0) return;
        exportCalendarToFile(holidaysData, `custom-events-${year}`);
    };

    const handleSavePng = async () => {
        if (!calendarContainerRef.current) return;
        try {
            await captureElementAsPng(
                calendarContainerRef.current,
                `custom-calendar-${year}.png`,
            );
        } catch {
            window.alert(t.actionButtons.saveImageFailedAlert);
        }
    };

    const swipeHandlers = useHorizontalSwipe({
        onSwipeLeft: () => handleStepDate(1),
        onSwipeRight: () => handleStepDate(-1),
        disabled: isMobile,
        enableWheel: !isMobile,
        enableMouseDrag: !isMobile,
        animateTransition: true,
    });
    const { showPrev, showNext, trackTransform, trackTransition } = useSwipeTrackState(swipeHandlers);

    const prevDate = useMemo(
        () => (!isMobile && showPrev ? stepCustomDate(currentDate, viewMode, -1) : null),
        [isMobile, showPrev, currentDate, viewMode],
    );
    const nextDate = useMemo(
        () => (!isMobile && showNext ? stepCustomDate(currentDate, viewMode, 1) : null),
        [isMobile, showNext, currentDate, viewMode],
    );

    const renderDesktopView = (targetDate: UTCDate, isAdjacent: boolean) => {
        const selectedStr = isAdjacent ? ("" as DateString) : effectiveSelectedDateStr;
        const onSelect = isAdjacent ? () => {} : handleSelectDate;
        const onOpen = isAdjacent ? () => {} : handleOpenMonth;

        if (viewMode === "year") {
            return (
                <DesktopYearView
                    currentDate={targetDate}
                    holidaysData={holidaysData}
                    selectedCountries={[]}
                    settings={customSettings}
                    breakPlan={EMPTY_BREAK_PLAN}
                    selectedDateStr={selectedStr}
                    onSelectDate={onSelect}
                    onOpenMonth={onOpen}
                />
            );
        }
        if (viewMode === "month") {
            return (
                <DesktopMonthView
                    currentDate={targetDate}
                    holidaysData={holidaysData}
                    selectedCountries={[]}
                    settings={customSettings}
                    breakPlan={EMPTY_BREAK_PLAN}
                    selectedDateStr={selectedStr}
                    onSelectDate={onSelect}
                />
            );
        }
        return (
            <DesktopYearPlannerView
                currentDate={targetDate}
                holidaysData={holidaysData}
                selectedCountries={[]}
                settings={customSettings}
                breakPlan={EMPTY_BREAK_PLAN}
                selectedDateStr={selectedStr}
                onSelectDate={onSelect}
                onOpenMonth={onOpen}
            />
        );
    };

    const isDark = settings.resolvedTheme === "dark" || settings.resolvedTheme === "ios-dark";
    const isIOSTheme = settings.resolvedTheme === "ios" || settings.resolvedTheme === "ios-dark";
    const dateSwitcherLabel =
        viewMode === "month" ? `${getMonthName(month)} ${year}` : `${year}`;

    return (
        <div className={styles.workspaceShell}>
            <header className={styles.topbar}>
                <div className={styles.tbLeft}>
                    <BackToHolidaysLink
                        className={styles.brandBackLink}
                        label={t.app.navPublicHolidays}
                    />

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
                        <span>{dateSwitcherLabel}</span>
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
                        onClick={() => onModeChange("year", month)}
                    >
                        {t.breakaway.year}
                    </button>
                    <button
                        type="button"
                        className={`${styles.segItem} ${viewMode === "month" ? styles.active : ""}`}
                        aria-current={viewMode === "month" ? "page" : undefined}
                        onClick={() => onModeChange("month", month)}
                    >
                        {t.breakaway.month}
                    </button>
                    {!isMobile && (
                        <button
                            type="button"
                            className={`${styles.segItem} ${viewMode === "planner" ? styles.active : ""}`}
                            aria-current={viewMode === "planner" ? "page" : undefined}
                            onClick={() => onModeChange("planner", month)}
                        >
                            {t.breakaway.planner}
                        </button>
                    )}
                </nav>

                <div className={styles.tbRight}>
                    <TopBarLanguageSelector variant={isMobile ? "mobile" : "desktop"} />

                    <button
                        type="button"
                        className={`${styles.tbIconBtn} ${isDark ? styles.active : ""}`}
                        title={isDark ? t.breakaway.switchToLightTheme : t.breakaway.switchToDarkTheme}
                        aria-label={t.breakaway.toggleTheme}
                        onClick={() =>
                            settings.setThemeMode(
                                isIOSTheme
                                    ? isDark
                                        ? "ios-light"
                                        : "ios-dark"
                                    : isDark
                                        ? "light"
                                        : "dark",
                            )
                        }
                    >
                        {isDark ? (
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                            </svg>
                        ) : (
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                <circle cx="12" cy="12" r="4" />
                                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                            </svg>
                        )}
                    </button>

                    <button
                        type="button"
                        className={styles.tbIconBtn}
                        title={t.breakaway.settings}
                        aria-label={t.breakaway.openSettings}
                        onClick={() => setIsSettingsOpen(true)}
                    >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                            <circle cx="12" cy="12" r="3" />
                            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                        </svg>
                    </button>

                    <button
                        type="button"
                        className={styles.printTopBtn}
                        aria-label={t.breakaway.print}
                        onClick={() => window.print()}
                    >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <path d="M6 9V2h12v7" />
                            <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                            <rect x="6" y="14" width="12" height="8" />
                        </svg>
                        <span>{t.breakaway.print}</span>
                    </button>
                </div>
            </header>

            <div className={styles.workspaceBody}>
                <main
                    ref={calendarContainerRef}
                    id="calendar-grid-print-container"
                    className={styles.calendarPane}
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
                            {!isMobile && showPrev && prevDate && (
                                <div className={`${styles.adjacentPane} ${styles.prevPane}`}>
                                    {renderDesktopView(prevDate, true)}
                                </div>
                            )}
                            <div className={styles.swipePane}>
                                {!isMobile && renderDesktopView(currentDate, false)}
                                {isMobile && viewMode === "year" && (
                                    <MobileYearView
                                        currentDate={currentDate}
                                        holidaysData={holidaysData}
                                        selectedCountries={[]}
                                        primaryCountry="LV"
                                        countrySubregions={{}}
                                        weekStart={settings.weekStart}
                                        layers={customSettings.layers}
                                        onYearChange={(nextYear) => {
                                            const next = new UTCDate(currentDate);
                                            next.setFullYear(nextYear);
                                            onDateChange(next);
                                        }}
                                        onSelectMonth={(m) => onModeChange("month", m)}
                                        onSwitchToMonth={() => onModeChange("month", month)}
                                        onToday={handleTodayClick}
                                        onOpenSearch={() => {}}
                                        onOpenLayers={() => {}}
                                        onOpenCountries={() => {}}
                                    />
                                )}
                                {isMobile && viewMode === "month" && (
                                    <MobileMonthView
                                        currentDate={currentDate}
                                        holidaysData={holidaysData}
                                        selectedCountries={[]}
                                        primaryCountry="LV"
                                        countrySubregions={{}}
                                        weekStart={settings.weekStart}
                                        layers={customSettings.layers}
                                        onBackToYear={() => onModeChange("year", month)}
                                        onNavigateMonth={onNavigateMonth}
                                        onToday={handleTodayClick}
                                        onOpenSearch={() => {}}
                                        onOpenLayers={() => {}}
                                        onOpenCountries={() => {}}
                                        onSelectDate={(d) => handleSelectDate(d)}
                                    />
                                )}
                            </div>
                            {!isMobile && showNext && nextDate && (
                                <div className={`${styles.adjacentPane} ${styles.nextPane}`}>
                                    {renderDesktopView(nextDate, true)}
                                </div>
                            )}
                        </div>
                    </div>
                </main>

                <aside className={styles.editorPanel} aria-label={t.breakaway.customEventsEditor}>
                    <div className={styles.editorHeader}>
                        <div>
                            <h1 className={styles.editorTitle}>{t.breakaway.customEventsEditor}</h1>
                            <p className={styles.editorSubtitle}>{t.app.eventsSubtitle}</p>
                        </div>
                        <span className={styles.selectedDateBadge}>{effectiveSelectedDateStr}</span>
                    </div>

                    <section className={styles.cardSection}>
                        <div className={styles.sectionHeaderRow}>
                            <h2 className={styles.sectionTitle}>
                                {format(t.calendarGrid.eventsOnDate, { date: effectiveSelectedDateStr })}
                            </h2>
                            <span className={styles.dateReadable}>
                                {formatFullDateLabel(effectiveSelectedDateStr, intlLocale)}
                            </span>
                        </div>

                        {selectedDateEvents.length === 0 ? (
                            <p className={styles.emptyDateHint}>
                                {format(t.breakaway.noCustomEventsOnDate, { date: effectiveSelectedDateStr })}
                            </p>
                        ) : (
                            <ul className={styles.dayEventsList}>
                                {selectedDateEvents.map((ev, idx) => (
                                    <li
                                        key={`${ev.date}-${ev.name}-${idx}`}
                                        className={styles.dayEventItem}
                                        style={
                                            ev.color
                                                ? { borderLeft: `3px solid ${ev.color}` }
                                                : undefined
                                        }
                                    >
                                        <div className={styles.dayEventInfo}>
                                            {ev.icon && (
                                                <span className={styles.dayEventIcon}>{ev.icon}</span>
                                            )}
                                            <div className={styles.dayEventText}>
                                                <span className={styles.dayEventName}>{ev.name}</span>
                                                {ev.isRange && ev.endDate && (
                                                    <span className={styles.dayEventRange}>
                                                        {ev.rangeStart ?? ev.date} → {ev.endDate}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <div className={styles.dayEventBtns}>
                                            <button
                                                type="button"
                                                className={styles.miniActionBtn}
                                                aria-label={format(t.calendarGrid.editEventAria, { name: ev.name })}
                                                onClick={() => handleStartEdit(ev)}
                                            >
                                                {t.calendarGrid.edit}
                                            </button>
                                            <button
                                                type="button"
                                                className={`${styles.miniActionBtn} ${styles.dangerBtn}`}
                                                aria-label={format(t.calendarGrid.deleteEventAria, { name: ev.name })}
                                                onClick={() => onDeleteEvent(ev)}
                                            >
                                                {t.calendarGrid.delete}
                                            </button>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    <form className={styles.cardSection} onSubmit={handleSubmitEvent}>
                        <div className={styles.sectionHeaderRow}>
                            <h2 className={styles.sectionTitle}>
                                {editingEvent
                                    ? format(t.eventPopup.editEventForDate, { date: formDate })
                                    : format(t.eventPopup.addEventForDate, { date: formDate })}
                            </h2>
                        </div>

                        <div className={styles.formGrid}>
                            <label className={styles.fieldLabel}>
                                <span>{t.breakaway.dateLabel}</span>
                                <input
                                    type="date"
                                    className={styles.textInput}
                                    value={formDate}
                                    onChange={(e) => {
                                        const val = e.target.value as DateString;
                                        setFormDate(val);
                                        if (formEndDate < val) {
                                            setFormEndDate(val);
                                        }
                                    }}
                                />
                            </label>

                            <label className={styles.fieldLabel}>
                                <span>{t.eventPopup.nameLabel}</span>
                                <input
                                    type="text"
                                    className={styles.textInput}
                                    value={formName}
                                    placeholder="Birthday, Vacation, Conference…"
                                    onChange={(e) => setFormName(e.target.value)}
                                />
                            </label>
                        </div>

                        <div className={styles.iconRow}>
                            <span className={styles.fieldSubLabel}>{t.breakaway.iconLabel}</span>
                            <div className={styles.emojiPills}>
                                {QUICK_ICONS.map((emoji) => (
                                    <button
                                        key={emoji}
                                        type="button"
                                        className={`${styles.emojiBtn} ${formIcon === emoji ? styles.emojiBtnActive : ""}`}
                                        onClick={() => setFormIcon(emoji)}
                                    >
                                        {emoji}
                                    </button>
                                ))}
                                <input
                                    type="text"
                                    className={styles.emojiInput}
                                    value={formIcon}
                                    aria-label={t.breakaway.iconLabel}
                                    onChange={(e) => setFormIcon(e.target.value)}
                                    maxLength={4}
                                />
                            </div>
                        </div>

                        <div className={styles.checkboxRow}>
                            <label className={styles.checkLabel}>
                                <input
                                    type="checkbox"
                                    checked={formOneTime}
                                    onChange={(e) => setFormOneTime(e.target.checked)}
                                />
                                <span>{t.eventPopup.oneTimeLabel}</span>
                            </label>
                            <label className={styles.checkLabel}>
                                <input
                                    type="checkbox"
                                    checked={formIsRange}
                                    onChange={(e) => setFormIsRange(e.target.checked)}
                                />
                                <span>{t.eventPopup.dateRangeLabel}</span>
                            </label>
                        </div>

                        {formIsRange && (
                            <div className={styles.rangeExtras}>
                                <label className={styles.fieldLabel}>
                                    <span>{t.eventPopup.endDateLabel}</span>
                                    <input
                                        type="date"
                                        className={styles.textInput}
                                        min={formDate}
                                        value={formEndDate}
                                        onChange={(e) => setFormEndDate(e.target.value as DateString)}
                                    />
                                </label>

                                <div className={styles.colorRow}>
                                    <span className={styles.fieldSubLabel}>{t.eventPopup.highlightColorLabel}</span>
                                    <div className={styles.colorSwatches}>
                                        {RANGE_COLORS.map((c) => (
                                            <button
                                                key={c.value}
                                                type="button"
                                                aria-label={t.eventPopup.colors[c.key]}
                                                aria-pressed={formColor.toLowerCase() === c.value}
                                                className={`${styles.colorSwatch} ${
                                                    formColor.toLowerCase() === c.value ? styles.colorSwatchActive : ""
                                                }`}
                                                style={{ backgroundColor: c.value }}
                                                onClick={() => setFormColor(c.value)}
                                            />
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className={styles.formActions}>
                            <button
                                type="submit"
                                className={styles.primaryBtn}
                                disabled={!formName.trim()}
                            >
                                {editingEvent ? t.breakaway.updateEventBtn : t.breakaway.addEventBtn}
                            </button>
                            {editingEvent && (
                                <button
                                    type="button"
                                    className={styles.secondaryBtn}
                                    onClick={handleCancelEdit}
                                >
                                    {t.eventListInputButtons.cancelButton}
                                </button>
                            )}
                        </div>
                    </form>

                    <div className={styles.exportRow}>
                        <button
                            type="button"
                            className={styles.secondaryBtn}
                            disabled={holidaysData.length === 0}
                            onClick={handleExportIcs}
                        >
                            {t.breakaway.exportIcs}
                        </button>
                        <button
                            type="button"
                            className={styles.secondaryBtn}
                            onClick={handleSavePng}
                        >
                            {t.breakaway.savePng}
                        </button>
                        <button
                            type="button"
                            className={styles.secondaryBtn}
                            onClick={() => window.print()}
                        >
                            {t.breakaway.print}
                        </button>
                    </div>

                    <section className={styles.cardSection}>
                        <div className={styles.sectionHeaderRow}>
                            <h2 className={styles.sectionTitle}>{t.breakaway.bulkDslHeading}</h2>
                            <EventListInputButtons
                                setDataText={setDataText}
                                setHolidaysData={setHolidaysData}
                                buttonClassName={styles.importDslBtn}
                            />
                        </div>
                        <EventListInput
                            dataText={dataText}
                            setDataText={setDataText}
                            setHolidaysData={setHolidaysData}
                            referenceYear={year}
                        />
                    </section>
                </aside>
            </div>

            <footer className={styles.bottomBar}>
                <span className={styles.bottomMeta}>{t.breakaway.brandVersion}</span>
                <AboutFooterLink
                    className={styles.aboutLinkBtn}
                    label={t.breakaway.aboutFaq}
                />
            </footer>

            <SettingsModal
                isOpen={isSettingsOpen}
                year={year}
                holidaysData={[]}
                selectedCountries={[]}
                onToggleCountry={() => {}}
                settings={settings}
                onClose={() => setIsSettingsOpen(false)}
            />
        </div>
    );
};

export default CustomEventsWorkspace;
