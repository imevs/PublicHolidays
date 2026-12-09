import React, { useMemo, useRef, useState } from "react";
import { ALLOW_ICS_DOWNLOAD } from "../../../config/edition.ts";
import type { CountryCode } from "../../../data/countryNames.ts";
import { getSubregionName } from "../../../data/subregionNames.ts";
import type { CalendarLayers } from "../../../hooks/useBreakawaySettings.ts";
import { useHorizontalSwipe } from "../../../hooks/useHorizontalSwipe.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent } from "../../../types/index.ts";
import {
    computeAggregatedBreaksForYear,
    filterHolidaysBySubregion,
    type BreakOpportunity,
} from "../../../utils/breakPlanner.ts";
import { exportCalendarToFile } from "../../../utils/generateICS.ts";
import { type DateString, UTCDate } from "../../../utils/UTCDate.ts";
import { CountryFlag } from "../CountryFlag.tsx";
import styles from "./MobileBreaksView.module.css";
import {
    formatCompactDateRange,
    formatShortDate,
    formatSingleLetterWeekday,
    getSelectedCountryAccent,
    getYearOptions,
    isPublicHolidayEvent,
} from "./mobileUtils.ts";

export interface MobileBreaksViewProps {
    currentDate: UTCDate;
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    primaryCountry: CountryCode;
    countrySubregions: Readonly<Record<string, string>>;
    layers: CalendarLayers;
    onYearChange: (year: number) => void;
    onOpenLayers: () => void;
    onSelectBreak: (date: DateString, breakOpp: BreakOpportunity) => void;
}

type LengthFilter = "all" | "4plus" | "bridge";

interface MobileBreaksPaneProps {
    year: number;
    holidaysData: readonly CalendarEvent[];
    filteredEvents: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    primaryCountry: CountryCode;
    countrySubregions: Readonly<Record<string, string>>;
    layers: CalendarLayers;
    lengthFilter: LengthFilter;
    activeCountryFilter: "ALL" | CountryCode;
    onLengthFilterChange: (next: LengthFilter) => void;
    onCountryFilterChange: (next: "ALL" | CountryCode) => void;
    onSelectBreak: (date: DateString, breakOpp: BreakOpportunity) => void;
    onDownloadBreakIcs: (e: React.MouseEvent, b: BreakOpportunity) => void;
    paneClassName: string;
}

const MobileBreaksPane: React.FC<MobileBreaksPaneProps> = ({
    year,
    holidaysData,
    selectedCountries,
    primaryCountry,
    countrySubregions,
    layers,
    lengthFilter,
    activeCountryFilter,
    onLengthFilterChange,
    onCountryFilterChange,
    onSelectBreak,
    onDownloadBreakIcs,
    paneClassName,
}) => {
    const { t, format, intlLocale, getCountryName } = useTranslation();

    const aggregatedPlan = useMemo(
        () =>
            computeAggregatedBreaksForYear(
                year,
                holidaysData,
                selectedCountries,
                primaryCountry,
                countrySubregions,
                {
                    includeBridges: layers.bridgeDays,
                },
            ),
        [
            year,
            holidaysData,
            selectedCountries,
            primaryCountry,
            countrySubregions,
            layers.bridgeDays,
        ],
    );

    const allBreaks = useMemo<BreakOpportunity[]>(() => {
        if (activeCountryFilter === "ALL") {
            return aggregatedPlan.breaks;
        }
        return aggregatedPlan.breaks.filter((b) =>
            b.countryCodes.includes(activeCountryFilter),
        );
    }, [aggregatedPlan.breaks, activeCountryFilter]);

    const visibleBreaks = useMemo(() => {
        return allBreaks.filter((b) => {
            if (lengthFilter === "4plus" && b.totalDays < 4) return false;
            if (lengthFilter === "bridge" && b.bridgeDaysCount === 0) return false;
            return true;
        });
    }, [allBreaks, lengthFilter]);

    const naturalCount = visibleBreaks.filter((b) => !b.isBridge).length;
    const bridgeCount = visibleBreaks.filter((b) => b.isBridge).length;
    const countryCount = activeCountryFilter === "ALL" ? selectedCountries.length : 1;
    const bannerHeading = (() => {
        const count = visibleBreaks.length;
        if (activeCountryFilter !== "ALL") {
            return format(
                count === 1 ? t.breakaway.longWeekendForCountry : t.breakaway.longWeekendsForCountry,
                { count, country: getCountryName(activeCountryFilter), year },
            );
        }
        if (countryCount === 1) {
            return format(
                count === 1 ? t.breakaway.longWeekendAcrossOneCountry : t.breakaway.longWeekendsAcrossOneCountry,
                { count, year },
            );
        }
        return format(
            count === 1 ? t.breakaway.longWeekendAcross : t.breakaway.longWeekendsAcross,
            { count, countries: countryCount, year },
        );
    })();

    return (
        <div className={paneClassName}>
            <div className={styles.breaksBanner}>
                <div>
                    <h3>{bannerHeading}</h3>
                    <p>
                        {format(t.breakaway.breaksMobileSummary, {
                            natural: naturalCount,
                            bridge: bridgeCount,
                        })}
                    </p>
                </div>
                <div className={styles.breaksNum} aria-hidden="true">
                    {visibleBreaks.length}
                </div>
            </div>

            <div className={styles.filterPills} role="group" aria-label={t.breakaway.breakLengthFiltersAria}>
                <button
                    type="button"
                    className={`${styles.fPill} ${lengthFilter === "all" ? styles.active : ""}`}
                    aria-pressed={lengthFilter === "all"}
                    onClick={() => onLengthFilterChange("all")}
                >
                    {t.breakaway.allLengths}
                </button>
                <button
                    type="button"
                    className={`${styles.fPill} ${lengthFilter === "4plus" ? styles.active : ""}`}
                    aria-pressed={lengthFilter === "4plus"}
                    onClick={() => onLengthFilterChange("4plus")}
                >
                    {t.breakaway.fourPlusDays}
                </button>
                <button
                    type="button"
                    className={`${styles.fPill} ${lengthFilter === "bridge" ? styles.active : ""}`}
                    aria-pressed={lengthFilter === "bridge"}
                    onClick={() => onLengthFilterChange("bridge")}
                >
                    {t.breakaway.needsBridgeDay}
                </button>
            </div>

            {selectedCountries.length > 1 && (
                <div className={styles.filterPills} role="group" aria-label={t.breakaway.countryFiltersAria}>
                    <button
                        type="button"
                        className={`${styles.fPill} ${activeCountryFilter === "ALL" ? styles.active : ""}`}
                        aria-pressed={activeCountryFilter === "ALL"}
                        onClick={() => onCountryFilterChange("ALL")}
                    >
                        {t.breakaway.allCountries}
                    </button>
                    {selectedCountries.map((cc) => (
                        <button
                            key={cc}
                            type="button"
                            className={`${styles.fPill} ${activeCountryFilter === cc ? styles.active : ""}`}
                            aria-pressed={activeCountryFilter === cc}
                            onClick={() => onCountryFilterChange(cc)}
                        >
                            <CountryFlag countryCode={cc} size={12} decorative />
                            <span>{getCountryName(cc)}</span>
                        </button>
                    ))}
                </div>
            )}

            <div className={styles.breaksList}>
                {visibleBreaks.length === 0 ? (
                    <div className={styles.emptyState}>
                        {format(t.breakaway.noMatchingBreaksYear, { year })}
                    </div>
                ) : (
                    visibleBreaks.map((b) => {
                        const isSharedAll = selectedCountries.length > 1 && b.countryCodes.length === selectedCountries.length;
                        const footerNote = b.bridgeDates.length > 0
                            ? format(t.breakaway.takeDatesOff, {
                                dates: b.bridgeDates.map((d) => formatShortDate(d, intlLocale)).join(", "),
                            })
                            : isSharedAll
                                ? format(t.breakaway.sharedAcrossAll, { count: selectedCountries.length })
                                : format(t.breakaway.naturalBreakDays, { days: b.totalDays });

                        const targetDate = b.days.find((d) => d.kind === "holiday")?.date ?? b.startDate;
                        const visibleDays = b.days.slice(0, 7);

                        return (
                            <article
                                key={b.id}
                                className={`${styles.breakCard} ${b.isBridge ? styles.highlighted : ""}`}
                            >
                                <button
                                    type="button"
                                    className={styles.cardMainBtn}
                                    onClick={() => onSelectBreak(targetDate, b)}
                                >
                                    <div className={styles.bcTop}>
                                        <div>
                                            <div className={styles.bcDates}>
                                                {formatCompactDateRange(b.startDate, b.endDate, intlLocale)}
                                            </div>
                                            <div className={styles.bcName}>{b.title}</div>
                                        </div>
                                        <span className={styles.lenBadge}>
                                            {format(t.breakaway.daysCount, { count: b.totalDays })}
                                            {b.bridgeDaysCount > 0
                                                ? ` · ${format(t.breakaway.bridgeCount, { count: b.bridgeDaysCount })}`
                                                : ""}
                                        </span>
                                    </div>

                                    <div className={styles.bcMid}>
                                        <div className={styles.bcCountries}>
                                            {b.countryCodes.map((cc) => {
                                                const accent = getSelectedCountryAccent(cc, selectedCountries);
                                                const sub = countrySubregions[cc] ?? countrySubregions[cc.toUpperCase()];
                                                const subLabel = b.countryCodes.length === 1 && sub && sub !== "ALL"
                                                    ? ` · ${getSubregionName(sub)}`
                                                    : "";
                                                return (
                                                    <span
                                                        key={cc}
                                                        className={styles.miniCPill}
                                                        style={{ background: accent.soft, color: accent.ink }}
                                                    >
                                                        <CountryFlag countryCode={cc} size={11} decorative />
                                                        <span>
                                                            {getCountryName(cc)}
                                                            {subLabel}
                                                        </span>
                                                    </span>
                                                );
                                            })}
                                        </div>

                                        <div className={styles.dayStrip} aria-hidden="true">
                                            {visibleDays.map((d) => (
                                                <span
                                                    key={d.date}
                                                    className={`${styles.dsBox} ${d.kind === "bridge" ? styles.bridge : styles.off}`}
                                                >
                                                    <span className={styles.dsDow}>
                                                        {formatSingleLetterWeekday(d.date, intlLocale)}
                                                    </span>
                                                    <span className={styles.dsNum}>
                                                        {new UTCDate(d.date).getDate()}
                                                    </span>
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                </button>

                                <div className={styles.bcFoot}>
                                    <span className={styles.bcNote}>{footerNote}</span>
                                    {ALLOW_ICS_DOWNLOAD && (
                                        <button
                                            type="button"
                                            className={styles.addCalBtn}
                                            aria-label={format(t.breakaway.addBreakToCalAria, { title: b.title })}
                                            onClick={(e) => onDownloadBreakIcs(e, b)}
                                        >
                                            {t.breakaway.addCalShort}
                                        </button>
                                    )}
                                </div>
                            </article>
                        );
                    })
                )}
            </div>
        </div>
    );
};

export const MobileBreaksView: React.FC<MobileBreaksViewProps> = ({
    currentDate,
    holidaysData,
    selectedCountries,
    primaryCountry,
    countrySubregions,
    layers,
    onYearChange,
    onOpenLayers,
    onSelectBreak,
}) => {
    const { t } = useTranslation();
    const year = currentDate.getFullYear();
    const yearOptions = useMemo(() => getYearOptions(year), [year]);
    const lastDragSideRef = useRef<"prev" | "next" | null>(null);

    const [lengthFilter, setLengthFilter] = useState<LengthFilter>("all");
    const [countryFilter, setCountryFilter] = useState<"ALL" | CountryCode>("ALL");

    const activeCountryFilter: "ALL" | CountryCode =
        countryFilter === "ALL" || selectedCountries.includes(countryFilter)
            ? countryFilter
            : "ALL";

    const filteredEvents = useMemo(
        () => filterHolidaysBySubregion(holidaysData, selectedCountries, countrySubregions),
        [holidaysData, selectedCountries, countrySubregions],
    );

    const handleDownloadBreakIcs = (e: React.MouseEvent, b: BreakOpportunity) => {
        e.stopPropagation();
        const breakEvents: CalendarEvent[] = [];
        const dateSet = new Set(b.days.map((d) => d.date));
        for (const ev of filteredEvents) {
            if (isPublicHolidayEvent(ev) && dateSet.has(ev.date)) {
                breakEvents.push(ev);
            }
        }
        if (breakEvents.length === 0) {
            breakEvents.push({
                date: b.startDate,
                endDate: b.endDate,
                rangeStart: b.startDate,
                isRange: true,
                name: b.title,
                localName: b.title,
                kind: "other",
                icon: "",
            });
        }
        const slug = b.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || b.id;
        exportCalendarToFile(breakEvents, `breakaway-${slug}`);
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
        <div className={styles.root} {...swipe.handlers}>
            <div className={styles.topNav}>
                <div className={styles.yearBtn}>
                    <span>{year} ▾</span>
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

                <h2 className={styles.navScreenTitle}>{t.breakaway.breaks}</h2>

                <button
                    type="button"
                    className={styles.iconBtn}
                    aria-label={t.breakaway.filterBreaksAria}
                    onClick={onOpenLayers}
                >
                    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
                        <path d="M3 5h14M6 10h8M8.5 15h3" />
                    </svg>
                </button>
            </div>

            <div className={styles.swipeViewport}>
                <div
                    className={styles.swipeTrack}
                    style={{
                        transform: trackTransform,
                        transition: trackTransition,
                    }}
                >
                    {showPrevYear && (
                        <MobileBreaksPane
                            year={year - 1}
                            holidaysData={holidaysData}
                            filteredEvents={filteredEvents}
                            selectedCountries={selectedCountries}
                            primaryCountry={primaryCountry}
                            countrySubregions={countrySubregions}
                            layers={layers}
                            lengthFilter={lengthFilter}
                            activeCountryFilter={activeCountryFilter}
                            onLengthFilterChange={setLengthFilter}
                            onCountryFilterChange={setCountryFilter}
                            onSelectBreak={onSelectBreak}
                            onDownloadBreakIcs={handleDownloadBreakIcs}
                            paneClassName={`${styles.adjacentPane} ${styles.prevPane}`}
                        />
                    )}
                    <MobileBreaksPane
                        year={year}
                        holidaysData={holidaysData}
                        filteredEvents={filteredEvents}
                        selectedCountries={selectedCountries}
                        primaryCountry={primaryCountry}
                        countrySubregions={countrySubregions}
                        layers={layers}
                        lengthFilter={lengthFilter}
                        activeCountryFilter={activeCountryFilter}
                        onLengthFilterChange={setLengthFilter}
                        onCountryFilterChange={setCountryFilter}
                        onSelectBreak={onSelectBreak}
                        onDownloadBreakIcs={handleDownloadBreakIcs}
                        paneClassName={styles.swipePane}
                    />
                    {showNextYear && (
                        <MobileBreaksPane
                            year={year + 1}
                            holidaysData={holidaysData}
                            filteredEvents={filteredEvents}
                            selectedCountries={selectedCountries}
                            primaryCountry={primaryCountry}
                            countrySubregions={countrySubregions}
                            layers={layers}
                            lengthFilter={lengthFilter}
                            activeCountryFilter={activeCountryFilter}
                            onLengthFilterChange={setLengthFilter}
                            onCountryFilterChange={setCountryFilter}
                            onSelectBreak={onSelectBreak}
                            onDownloadBreakIcs={handleDownloadBreakIcs}
                            paneClassName={`${styles.adjacentPane} ${styles.nextPane}`}
                        />
                    )}
                </div>
            </div>
        </div>
    );
};

export default MobileBreaksView;
