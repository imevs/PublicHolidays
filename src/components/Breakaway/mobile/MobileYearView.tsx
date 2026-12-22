import React, { useMemo, useRef, useState } from "react";
import type { CountryCode } from "../../../data/countryNames.ts";
import { getSubregionName } from "../../../data/subregionNames.ts";
import type { CalendarLayers, WeekStart } from "../../../hooks/useBreakawaySettings.ts";
import { useHorizontalSwipe } from "../../../hooks/useHorizontalSwipe.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent } from "../../../types/index.ts";
import {
    buildYearMonthDates,
    computeBreaksForYear,
    filterHolidaysBySubregion,
} from "../../../utils/breakPlanner.ts";
import { formatDateString, isWeekend } from "../../../utils/dateUtils.ts";
import { type DateString, UTCDate } from "../../../utils/UTCDate.ts";
import { CountryFlag } from "../CountryFlag.tsx";
import { TopBarLanguageSelector } from "../TopBarLanguageSelector.tsx";
import styles from "./MobileYearView.module.css";
import {
    formatMonthShort,
    getOrderedWeekdays,
    getSelectedCountryAccent,
    getYearOptions,
    isSchoolHolidayEvent,
} from "./mobileUtils.ts";

export const BREAKAWAY_REGION_BANNER_DISMISSED_KEY = "breakaway_region_banner_dismissed";

export interface MobileYearViewProps {
    currentDate: UTCDate;
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    primaryCountry: CountryCode;
    countrySubregions: Readonly<Record<string, string>>;
    weekStart: WeekStart;
    layers: CalendarLayers;
    calendarTransition?: "zoomIn" | "zoomOut" | null;
    transitionOrigin?: string;
    onTransitionEnd?: () => void;
    onYearChange: (year: number) => void;
    onSelectMonth: (month: number) => void;
    onSwitchToMonth: () => void;
    onToday: () => void;
    onOpenSearch: () => void;
    onOpenLayers: () => void;
    onOpenCountries: () => void;
    onExportPng?: () => void;
}

interface DayVisualMeta {
    publicColors: string[];
    schoolColors: string[];
}

interface MobileYearPaneProps {
    year: number;
    today: UTCDate;
    holidaysData: readonly CalendarEvent[];
    filteredEvents: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    primaryCountry: CountryCode;
    countrySubregions: Readonly<Record<string, string>>;
    weekStart: WeekStart;
    layers: CalendarLayers;
    orderedWeekdays: readonly string[];
    onSelectMonth: (month: number) => void;
    activeMonthRef?: React.Ref<HTMLButtonElement>;
    paneClassName: string;
}

const MobileYearPane: React.FC<MobileYearPaneProps> = ({
    year,
    today,
    holidaysData,
    filteredEvents,
    selectedCountries,
    primaryCountry,
    countrySubregions,
    weekStart,
    layers,
    orderedWeekdays,
    onSelectMonth,
    activeMonthRef,
    paneClassName,
}) => {
    const { t, format, intlLocale } = useTranslation();

    const breakPlan = useMemo(
        () =>
            computeBreaksForYear(
                year,
                holidaysData,
                selectedCountries,
                primaryCountry,
                countrySubregions,
                {
                    includeBridges: layers.bridgeDays,
                },
            ),
        [year, holidaysData, selectedCountries, primaryCountry, countrySubregions, layers.bridgeDays],
    );

    const { dayMetaByDate, monthHolidayCounts } = useMemo(() => {
        const metaMap = new Map<DateString, DayVisualMeta>();
        const monthCounts = Array.from({ length: 12 }, () => 0);

        const ensureMeta = (dateStr: DateString): DayVisualMeta => {
            let entry = metaMap.get(dateStr);
            if (!entry) {
                entry = { publicColors: [], schoolColors: [] };
                metaMap.set(dateStr, entry);
            }
            return entry;
        };

        const publicSeenPerDate = new Map<DateString, Set<string>>();
        const schoolSeenPerDate = new Map<DateString, Set<string>>();

        for (const ev of filteredEvents) {
            if (!ev.date.startsWith(`${year}-`)) continue;
            const monthIdx = Number(ev.date.slice(5, 7)) - 1;

            if (ev.kind === "publicHoliday") {
                if (isSchoolHolidayEvent(ev)) {
                    if (!layers.schoolHolidays) continue;
                    const accent = getSelectedCountryAccent(ev.countryCode, selectedCountries);
                    const seen = schoolSeenPerDate.get(ev.date) ?? new Set<string>();
                    if (!seen.has(ev.countryCode)) {
                        seen.add(ev.countryCode);
                        schoolSeenPerDate.set(ev.date, seen);
                        ensureMeta(ev.date).schoolColors.push(accent.main);
                    }
                } else {
                    if (!layers.publicHolidays) continue;
                    const accent = getSelectedCountryAccent(ev.countryCode, selectedCountries);
                    const seen = publicSeenPerDate.get(ev.date) ?? new Set<string>();
                    if (!seen.has(ev.countryCode)) {
                        seen.add(ev.countryCode);
                        publicSeenPerDate.set(ev.date, seen);
                        ensureMeta(ev.date).publicColors.push(accent.main);
                    }
                    if (monthIdx >= 0 && monthIdx < 12) {
                        monthCounts[monthIdx]++;
                    }
                }
            } else {
                if (!layers.publicHolidays) continue;
                const seen = publicSeenPerDate.get(ev.date) ?? new Set<string>();
                const key = `custom:${ev.color || "default"}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    publicSeenPerDate.set(ev.date, seen);
                    ensureMeta(ev.date).publicColors.push("var(--de)");
                }
                if (monthIdx >= 0 && monthIdx < 12) {
                    monthCounts[monthIdx]++;
                }
            }
        }

        return { dayMetaByDate: metaMap, monthHolidayCounts: monthCounts };
    }, [filteredEvents, year, layers.publicHolidays, layers.schoolHolidays, selectedCountries]);

    return (
        <div className={paneClassName}>
            <div className={styles.yearGrid} role="region" aria-label={format(t.breakaway.yearOverviewMobileAria, { year })}>
                {Array.from({ length: 12 }, (_, month) => {
                    const isCurrentMonth = year === today.getFullYear() && month === today.getMonth();
                    const monthDates = buildYearMonthDates(year, month, weekStart);
                    const count = monthHolidayCounts[month];
                    const shortLabel = formatMonthShort(year, month, intlLocale);

                    const firstRealIdx = monthDates.findIndex(Boolean);
                    let lastRealIdx = monthDates.length - 1;
                    while (lastRealIdx > 0 && !monthDates[lastRealIdx]) {
                        lastRealIdx--;
                    }
                    const firstDate = firstRealIdx >= 0 ? monthDates[firstRealIdx] : null;
                    const lastDate = lastRealIdx >= 0 ? monthDates[lastRealIdx] : null;

                    const paddedSlots: ({ date: UTCDate; isOtherMonth: boolean } | null)[] = [];
                    if (firstDate && lastDate) {
                        const firstMeta = layers.longWeekends
                            ? breakPlan.longWeekendDateMap.get(formatDateString(firstDate))
                            : undefined;
                        let visibleLeadingCount = 0;
                        if (firstMeta && firstRealIdx > 0) {
                            for (let offset = 1; offset <= firstRealIdx; offset++) {
                                const prev = new UTCDate(firstDate);
                                prev.setDate(firstDate.getDate() - offset);
                                if (breakPlan.longWeekendDateMap.get(formatDateString(prev))?.breakId === firstMeta.breakId) {
                                    visibleLeadingCount++;
                                } else {
                                    break;
                                }
                            }
                        }
                        const firstVisibleLeadingIdx = firstRealIdx - visibleLeadingCount;
                        for (let slotIdx = 0; slotIdx < firstVisibleLeadingIdx; slotIdx++) {
                            paddedSlots.push(null);
                        }
                        for (let slotIdx = firstVisibleLeadingIdx; slotIdx < firstRealIdx; slotIdx++) {
                            const prev = new UTCDate(firstDate);
                            prev.setDate(firstDate.getDate() - (firstRealIdx - slotIdx));
                            paddedSlots.push({ date: prev, isOtherMonth: true });
                        }
                        for (let slotIdx = firstRealIdx; slotIdx <= lastRealIdx; slotIdx++) {
                            const dt = monthDates[slotIdx];
                            paddedSlots.push(dt ? { date: dt, isOtherMonth: false } : null);
                        }
                        const lastMeta = layers.longWeekends
                            ? breakPlan.longWeekendDateMap.get(formatDateString(lastDate))
                            : undefined;
                        const maxTrailing = (7 - ((lastRealIdx + 1) % 7)) % 7;
                        if (lastMeta && maxTrailing > 0) {
                            for (let offset = 1; offset <= maxTrailing; offset++) {
                                const next = new UTCDate(lastDate);
                                next.setDate(lastDate.getDate() + offset);
                                if (breakPlan.longWeekendDateMap.get(formatDateString(next))?.breakId === lastMeta.breakId) {
                                    paddedSlots.push({ date: next, isOtherMonth: true });
                                } else {
                                    break;
                                }
                            }
                        }
                    }

                    return (
                        <button
                            key={month}
                            ref={isCurrentMonth && activeMonthRef ? activeMonthRef : undefined}
                            type="button"
                            className={`${styles.mm} ${isCurrentMonth ? styles.mmActive : ""}`}
                            aria-label={`${t.dates.months[month] ?? shortLabel} ${year}`}
                            onClick={() => onSelectMonth(month)}
                        >
                            <span className={styles.mmHead}>
                                <span>{shortLabel}</span>
                                {count > 0 && <span className={styles.mmCnt}>{count}</span>}
                            </span>

                            <span className={styles.mmDow} aria-hidden="true">
                                {orderedWeekdays.map((w, idx) => (
                                    <span key={idx}>{w.slice(0, 1).toUpperCase()}</span>
                                ))}
                            </span>

                            <span className={styles.mmDays}>
                                {paddedSlots.map((slot, slotIdx) => {
                                    if (!slot) {
                                        return <span key={`empty-${slotIdx}`} className={styles.md} />;
                                    }
                                    const { date: dt, isOtherMonth } = slot;
                                    const dateStr = formatDateString(dt);
                                    const dayNum = dt.getDate();
                                    const colIdx = slotIdx % 7;
                                    const isWknd = isWeekend(dt.getDay());
                                    const isTodayCell = dt.isToday();

                                    const lwMeta = layers.longWeekends
                                        ? breakPlan.longWeekendDateMap.get(dateStr)
                                        : undefined;

                                    let lwClass = "";
                                    if (lwMeta) {
                                        const prevSlot = slotIdx > 0 ? paddedSlots[slotIdx - 1] : null;
                                        const nextSlot = slotIdx + 1 < paddedSlots.length ? paddedSlots[slotIdx + 1] : null;
                                        const prevMeta = prevSlot && colIdx > 0
                                            ? breakPlan.longWeekendDateMap.get(formatDateString(prevSlot.date))
                                            : undefined;
                                        const nextMeta = nextSlot && colIdx < 6
                                            ? breakPlan.longWeekendDateMap.get(formatDateString(nextSlot.date))
                                            : undefined;

                                        const prevConn = prevMeta?.breakId === lwMeta.breakId;
                                        const nextConn = nextMeta?.breakId === lwMeta.breakId;

                                        if (!prevConn && !nextConn) lwClass = styles.lw1;
                                        else if (!prevConn && nextConn) lwClass = styles.lwS;
                                        else if (prevConn && nextConn) lwClass = styles.lwM;
                                        else lwClass = styles.lwE;
                                    }

                                    const isBridge = Boolean(layers.bridgeDays && lwMeta?.isBridge);
                                    const dayMeta = dayMetaByDate.get(dateStr);
                                    const dots = dayMeta?.publicColors.slice(0, 4) ?? [];
                                    const schBars = dayMeta?.schoolColors.slice(0, 2) ?? [];

                                    const className = [
                                        styles.md,
                                        isWknd ? styles.wk : "",
                                        isOtherMonth ? styles.otherMonth : "",
                                        lwClass,
                                        isBridge ? styles.br : "",
                                        isTodayCell ? styles.today : "",
                                    ]
                                        .filter(Boolean)
                                        .join(" ");

                                    return (
                                        <span
                                            key={dateStr}
                                            className={className}
                                            data-other-month={isOtherMonth ? "true" : undefined}
                                        >
                                            {dayNum}
                                            {dots.length > 0 && (
                                                <span className={styles.mdDots} aria-hidden="true">
                                                    {dots.map((color, dIdx) => (
                                                        <i key={dIdx} style={{ background: color }} />
                                                    ))}
                                                </span>
                                            )}
                                            {schBars[0] && (
                                                <span
                                                    className={styles.mdSch}
                                                    style={{ background: schBars[0] }}
                                                    aria-hidden="true"
                                                />
                                            )}
                                            {schBars[1] && (
                                                <span
                                                    className={styles.mdSch2}
                                                    style={{ background: schBars[1] }}
                                                    aria-hidden="true"
                                                />
                                            )}
                                        </span>
                                    );
                                })}
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
};

export const MobileYearView: React.FC<MobileYearViewProps> = ({
    currentDate,
    holidaysData,
    selectedCountries,
    primaryCountry,
    countrySubregions,
    weekStart,
    layers,
    calendarTransition,
    transitionOrigin,
    onTransitionEnd,
    onYearChange,
    onSelectMonth,
    onSwitchToMonth,
    onToday,
    onOpenSearch,
    onOpenLayers,
    onOpenCountries,
    onExportPng,
}) => {
    const { t, format, getCountryName } = useTranslation();
    const year = currentDate.getFullYear();
    const today = useMemo(() => new UTCDate(), []);
    const activeMonthRef = useRef<HTMLButtonElement | null>(null);
    const lastDragSideRef = useRef<"prev" | "next" | null>(null);

    const [isRegionBannerDismissed, setIsRegionBannerDismissed] = useState<boolean>(() => {
        try {
            const raw =
                typeof window !== "undefined"
                    ? window.localStorage.getItem(BREAKAWAY_REGION_BANNER_DISMISSED_KEY)
                    : null;
            return raw === "1" || raw === "true";
        } catch {
            return false;
        }
    });

    const effectivePrimary = selectedCountries.includes(primaryCountry)
        ? primaryCountry
        : selectedCountries[0];
    const primarySub = effectivePrimary
        ? (countrySubregions[effectivePrimary] ?? countrySubregions[effectivePrimary.toUpperCase()])
        : undefined;
    const primarySubName = primarySub && primarySub !== "ALL" ? getSubregionName(primarySub) : undefined;
    const addedCountriesCount = Math.max(0, selectedCountries.length - 1);

    const handleDismissRegionBanner = () => {
        setIsRegionBannerDismissed(true);
        try {
            window.localStorage.setItem(BREAKAWAY_REGION_BANNER_DISMISSED_KEY, "1");
        } catch {
            // ignore storage errors
        }
    };

    const yearOptions = useMemo(() => getYearOptions(year), [year]);
    const orderedWeekdays = useMemo(
        () => getOrderedWeekdays(t.dates.weekdaysShort, weekStart),
        [t.dates.weekdaysShort, weekStart],
    );

    const filteredEvents = useMemo(
        () => filterHolidaysBySubregion(holidaysData, selectedCountries, countrySubregions),
        [holidaysData, selectedCountries, countrySubregions],
    );

    const handleTodayClick = () => {
        onToday();
        if (activeMonthRef.current && typeof activeMonthRef.current.scrollIntoView === "function") {
            activeMonthRef.current.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
    };

    const swipe = useHorizontalSwipe({
        onSwipeLeft: () => onYearChange(year + 1),
        onSwipeRight: () => onYearChange(year - 1),
        animateTransition: true,
    });

    if (swipe.settlingDirection === "right" || swipe.dragOffset > 0) {
        lastDragSideRef.current = "prev";
    } else if (swipe.settlingDirection === "left" || swipe.dragOffset < 0) {
        lastDragSideRef.current = "next";
    } else if (!swipe.isDragging && !swipe.isTransitioning) {
        lastDragSideRef.current = null;
    }

    const showAdjacent = swipe.isDragging || swipe.isTransitioning;
    const showPrevYear =
        showAdjacent &&
        (swipe.settlingDirection === "right" ||
            swipe.dragOffset > 0 ||
            (swipe.dragOffset === 0 && lastDragSideRef.current === "prev"));
    const showNextYear =
        showAdjacent &&
        (swipe.settlingDirection === "left" ||
            swipe.dragOffset < 0 ||
            (swipe.dragOffset === 0 && lastDragSideRef.current === "next"));

    const trackTransform = swipe.isDragging
        ? `translateX(${swipe.dragOffset}px)`
        : swipe.settlingDirection === "left"
            ? "translateX(-100%)"
            : swipe.settlingDirection === "right"
                ? "translateX(100%)"
                : "translateX(0)";

    const trackTransition = swipe.isDragging
        ? "none"
        : swipe.settlingDirection !== null
            ? "transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)"
            : swipe.isTransitioning
                ? "transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)"
                : "none";

    return (
        <div
            className={styles.root}
            data-calendar-transition={calendarTransition ?? undefined}
            {...swipe.handlers}
        >
            <div className={styles.stickyTop}>
                <div className={styles.topNav}>
                    <div className={styles.yearSwitcher}>
                        <button
                            type="button"
                            className={styles.navArrow}
                            aria-label={t.controls.previousYearAria}
                            onClick={() => swipe.triggerSlide("right")}
                        >
                            ‹
                        </button>
                        <div className={styles.yearPicker}>
                            <span className={styles.yearLabel}>
                                {year} <span className={styles.caret} aria-hidden="true">▾</span>
                            </span>
                            <select
                                className={styles.yearSelect}
                                value={year}
                                aria-label={t.controls.selectYear}
                                onChange={(e) => onYearChange(Number(e.target.value))}
                            >
                                {yearOptions.map((y) => (
                                    <option key={y} value={y}>
                                        {y}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <button
                            type="button"
                            className={styles.navArrow}
                            aria-label={t.controls.nextYearAria}
                            onClick={() => swipe.triggerSlide("left")}
                        >
                            ›
                        </button>
                    </div>

                    <div className={styles.topNavGroup}>
                        <button
                            type="button"
                            className={styles.todayPill}
                            aria-label={t.controls.todayAria}
                            onClick={handleTodayClick}
                        >
                            {t.controls.today}
                        </button>
                        <TopBarLanguageSelector variant="mobile" />
                        <button
                            type="button"
                            className={styles.iconBtn}
                            aria-label={t.breakaway.searchHolidaysAria}
                            onClick={onOpenSearch}
                        >
                            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                                <circle cx="9" cy="9" r="6" />
                                <path d="M14 14l4 4" strokeLinecap="round" />
                            </svg>
                        </button>
                        <button
                            type="button"
                            className={styles.iconBtn}
                            aria-label={t.breakaway.layersAndFiltersAria}
                            onClick={onOpenLayers}
                        >
                            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
                                <path d="M3 5h14M6 10h8M8.5 15h3" />
                            </svg>
                        </button>
                        {onExportPng && (
                            <button
                                type="button"
                                className={styles.iconBtn}
                                aria-label={t.breakaway.savePng}
                                title={t.breakaway.savePng}
                                data-html2canvas-ignore="true"
                                onClick={onExportPng}
                            >
                                <svg
                                    width="16"
                                    height="16"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                >
                                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                    <polyline points="7 10 12 15 17 10" />
                                    <line x1="12" y1="15" x2="12" y2="3" />
                                </svg>
                            </button>
                        )}
                    </div>
                </div>

                <div className={styles.controlsStrip}>
                    <div className={styles.segmented} role="tablist" aria-label={t.breakaway.calendarViewAria}>
                        <button
                            type="button"
                            className={`${styles.segItem} ${styles.active}`}
                            role="tab"
                            aria-selected="true"
                        >
                            {t.breakaway.year}
                        </button>
                        <button
                            type="button"
                            className={styles.segItem}
                            role="tab"
                            aria-selected="false"
                            onClick={onSwitchToMonth}
                        >
                            {t.breakaway.month}
                        </button>
                    </div>

                    {selectedCountries.length > 0 && (
                        <div className={styles.chipsRow} aria-label={t.breakaway.activeCountriesAria}>
                            {selectedCountries.map((cc) => {
                                const accent = getSelectedCountryAccent(cc, selectedCountries);
                                const sub = countrySubregions[cc] ?? countrySubregions[cc.toUpperCase()];
                                const subName = sub && sub !== "ALL" ? getSubregionName(sub) : undefined;
                                return (
                                    <button
                                        key={cc}
                                        type="button"
                                        className={styles.countryChip}
                                        style={{
                                            backgroundImage: `linear-gradient(${accent.soft}, ${accent.soft})`,
                                            borderColor: `color-mix(in srgb, ${accent.main} 32%, transparent)`,
                                            color: accent.ink,
                                        }}
                                        onClick={onOpenCountries}
                                    >
                                        <CountryFlag countryCode={cc} size={15} decorative />
                                        <span>
                                            {getCountryName(cc)}
                                            {subName ? ` · ${subName}` : ""}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            {!isRegionBannerDismissed && effectivePrimary && (
                <div className={styles.regionBanner}>
                    <span className={styles.regionBannerText}>
                        <CountryFlag countryCode={effectivePrimary} size={14} decorative />
                        <span>
                            {getCountryName(effectivePrimary)}
                            {primarySubName ? ` · ${primarySubName}` : ""} {t.breakaway.detected}
                            {addedCountriesCount > 0
                                ? ` (${format(t.breakaway.addedMore, { count: addedCountriesCount })})`
                                : ""} ·{" "}
                            <button
                                type="button"
                                className={styles.regionBannerLink}
                                onClick={onOpenCountries}
                            >
                                {t.breakaway.manage} ›
                            </button>
                        </span>
                    </span>
                    <button
                        type="button"
                        className={styles.regionBannerClose}
                        aria-label={t.breakaway.dismissRegionBanner}
                        onClick={handleDismissRegionBanner}
                    >
                        ×
                    </button>
                </div>
            )}

            {(layers.publicHolidays || layers.schoolHolidays || layers.longWeekends || layers.bridgeDays) && (
                <div className={styles.yearLegend} aria-label={t.breakaway.yearLegendAria}>
                    {layers.publicHolidays && (
                        <span className={styles.ylItem}>
                            <i className={styles.ylDot} aria-hidden="true" />
                            {t.breakaway.holidayShort}
                        </span>
                    )}
                    {layers.schoolHolidays && (
                        <span className={styles.ylItem}>
                            <i className={styles.ylBar} aria-hidden="true" />
                            {t.breakaway.schoolBarShort}
                        </span>
                    )}
                    {layers.longWeekends && (
                        <span className={styles.ylItem}>
                            <i className={styles.ylLw} aria-hidden="true" />
                            {t.breakaway.longWkndShort}
                        </span>
                    )}
                    {layers.bridgeDays && (
                        <span className={styles.ylItem}>
                            <i className={styles.ylBr} aria-hidden="true" />
                            {t.breakaway.bridgePlusOne}
                        </span>
                    )}
                </div>
            )}

            <div
                className={[
                    styles.swipeViewport,
                    calendarTransition === "zoomIn" ? styles.calendarZoomIn : "",
                    calendarTransition === "zoomOut" ? styles.calendarZoomOut : "",
                ]
                    .filter(Boolean)
                    .join(" ")}
                style={
                    calendarTransition && transitionOrigin
                        ? { transformOrigin: transitionOrigin }
                        : undefined
                }
                onAnimationEnd={(e) => {
                    if (e.target === e.currentTarget) {
                        onTransitionEnd?.();
                    }
                }}
                data-calendar-transition={calendarTransition ?? undefined}
            >
                <div
                    className={styles.swipeTrack}
                    style={{
                        transform: trackTransform,
                        transition: trackTransition,
                    }}
                >
                    {showPrevYear && (
                        <MobileYearPane
                            year={year - 1}
                            today={today}
                            holidaysData={holidaysData}
                            filteredEvents={filteredEvents}
                            selectedCountries={selectedCountries}
                            primaryCountry={primaryCountry}
                            countrySubregions={countrySubregions}
                            weekStart={weekStart}
                            layers={layers}
                            orderedWeekdays={orderedWeekdays}
                            onSelectMonth={onSelectMonth}
                            paneClassName={`${styles.adjacentPane} ${styles.prevPane}`}
                        />
                    )}
                    <MobileYearPane
                        year={year}
                        today={today}
                        holidaysData={holidaysData}
                        filteredEvents={filteredEvents}
                        selectedCountries={selectedCountries}
                        primaryCountry={primaryCountry}
                        countrySubregions={countrySubregions}
                        weekStart={weekStart}
                        layers={layers}
                        orderedWeekdays={orderedWeekdays}
                        onSelectMonth={onSelectMonth}
                        activeMonthRef={activeMonthRef}
                        paneClassName={styles.swipePane}
                    />
                    {showNextYear && (
                        <MobileYearPane
                            year={year + 1}
                            today={today}
                            holidaysData={holidaysData}
                            filteredEvents={filteredEvents}
                            selectedCountries={selectedCountries}
                            primaryCountry={primaryCountry}
                            countrySubregions={countrySubregions}
                            weekStart={weekStart}
                            layers={layers}
                            orderedWeekdays={orderedWeekdays}
                            onSelectMonth={onSelectMonth}
                            paneClassName={`${styles.adjacentPane} ${styles.nextPane}`}
                        />
                    )}
                </div>
            </div>

            <div className={styles.zoomHint}>{t.breakaway.tapMonthToZoom}</div>
        </div>
    );
};

export default MobileYearView;
