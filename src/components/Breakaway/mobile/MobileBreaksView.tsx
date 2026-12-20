import React, { useEffect, useMemo, useRef, useState } from "react";
import { ALLOW_ICS_DOWNLOAD } from "../../../config/edition.ts";
import { countryNames, type CountryCode } from "../../../data/countryNames.ts";
import { getSubregionName } from "../../../data/subregionNames.ts";
import type { CalendarLayers } from "../../../hooks/useBreakawaySettings.ts";
import { useHorizontalSwipe } from "../../../hooks/useHorizontalSwipe.ts";
import { getLocalizedHolidayName } from "../../../i18n/holidayNames.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent } from "../../../types/index.ts";
import {
    computeBreaksForYear,
    computeIndividualHolidaysForYear,
    computeSchoolHolidayBreaksForYear,
    filterHolidaysBySubregion,
    type BreakOpportunity,
    type IndividualHolidayItem,
    type SchoolHolidayBreakItem,
} from "../../../utils/breakPlanner.ts";
import { formatDateString } from "../../../utils/dateUtils.ts";
import { exportCalendarToFile } from "../../../utils/generateICS.ts";
import { type DateString, UTCDate } from "../../../utils/UTCDate.ts";
import {
    formatRelativeCountdown,
    getDateTileParts,
    getDistinctLocalName,
    getTodayUtcContext,
    groupItemsByMonth,
    loadBreaksFilters,
    saveBreaksFilters,
    scrollToNextUpcomingBreak,
} from "../breaksListUtils.ts";
import { BreakDateTile } from "../BreakDateTile.tsx";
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
    countryFilter?: "ALL" | CountryCode;
    onCountryFilterChange?: (next: "ALL" | CountryCode) => void;
    onYearChange: (year: number) => void;
    onOpenLayers: () => void;
    onSelectBreak: (date: DateString, breakOpp: BreakOpportunity | null) => void;
}

type LengthFilter = "all" | "nonWorking" | "gte3" | "gte4" | "bridge";

type CombinedMobileBreakItem =
    | { kind: "public"; startDate: DateString; endDate: DateString; item: BreakOpportunity }
    | { kind: "individual"; startDate: DateString; endDate: DateString; item: IndividualHolidayItem }
    | { kind: "school"; startDate: DateString; endDate: DateString; item: SchoolHolidayBreakItem };

interface MobileBreaksPaneProps {
    year: number;
    holidaysData: readonly CalendarEvent[];
    filteredEvents: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    filterCountries: readonly CountryCode[];
    countrySubregions: Readonly<Record<string, string>>;
    layers: CalendarLayers;
    lengthFilter: LengthFilter;
    showPublicHolidays: boolean;
    showSchoolHolidays: boolean;
    activeCountryFilter: CountryCode;
    onLengthFilterChange: (next: LengthFilter) => void;
    onShowPublicHolidaysChange: (next: boolean) => void;
    onShowSchoolHolidaysChange: (next: boolean) => void;
    onCountryFilterChange: (next: "ALL" | CountryCode) => void;
    onSelectBreak: (date: DateString, breakOpp: BreakOpportunity | null) => void;
    onDownloadBreakIcs: (e: React.MouseEvent, b: BreakOpportunity) => void;
    onDownloadIndividualHolidayIcs: (
        e: React.MouseEvent,
        item: IndividualHolidayItem,
        localizedTitle: string,
    ) => void;
    onDownloadSchoolBreakIcs: (
        e: React.MouseEvent,
        item: SchoolHolidayBreakItem,
        localizedTitle: string,
    ) => void;
    paneClassName: string;
}

const MobileBreaksPane: React.FC<MobileBreaksPaneProps> = ({
    year,
    holidaysData,
    selectedCountries,
    filterCountries,
    countrySubregions,
    layers,
    lengthFilter,
    showPublicHolidays,
    showSchoolHolidays,
    activeCountryFilter,
    onLengthFilterChange,
    onShowPublicHolidaysChange,
    onShowSchoolHolidaysChange,
    onCountryFilterChange,
    onSelectBreak,
    onDownloadBreakIcs,
    onDownloadIndividualHolidayIcs,
    onDownloadSchoolBreakIcs,
    paneClassName,
}) => {
    const { t, format, language, intlLocale, getCountryName, getMonthName } = useTranslation();

    const breakPlan = useMemo(
        () =>
            computeBreaksForYear(
                year,
                holidaysData,
                [activeCountryFilter],
                activeCountryFilter,
                countrySubregions,
                {
                    includeBridges:
                        lengthFilter === "bridge"
                            ? true
                            : lengthFilter === "gte3" || lengthFilter === "gte4"
                                ? false
                                : layers.bridgeDays,
                },
            ),
        [
            activeCountryFilter,
            year,
            holidaysData,
            countrySubregions,
            layers.bridgeDays,
            lengthFilter,
        ],
    );

    const allBreaks = breakPlan.breaks;

    const schoolHolidayItems = useMemo(
        () =>
            computeSchoolHolidayBreaksForYear(
                year,
                holidaysData,
                activeCountryFilter,
                countrySubregions,
            ),
        [year, holidaysData, activeCountryFilter, countrySubregions],
    );

    const isIndividualFilter = lengthFilter === "all" || lengthFilter === "nonWorking";

    const individualHolidays = useMemo(() => {
        if (!showPublicHolidays || !isIndividualFilter) return [];
        return computeIndividualHolidaysForYear(
            year,
            holidaysData,
            activeCountryFilter,
            countrySubregions,
            { nonWorkingOnly: lengthFilter === "nonWorking" },
        );
    }, [
        showPublicHolidays,
        isIndividualFilter,
        year,
        holidaysData,
        activeCountryFilter,
        countrySubregions,
        lengthFilter,
    ]);

    const visiblePublicBreaks = useMemo(() => {
        if (!showPublicHolidays || isIndividualFilter) return [];
        return allBreaks.filter((b) => {
            if (lengthFilter === "gte3" && (b.isBridge || b.totalDays < 3)) return false;
            if (lengthFilter === "gte4" && (b.isBridge || b.totalDays < 4)) return false;
            if (lengthFilter === "bridge" && !b.isBridge) return false;
            return true;
        });
    }, [showPublicHolidays, isIndividualFilter, allBreaks, lengthFilter]);

    const visibleSchoolItems = useMemo(() => {
        if (!showSchoolHolidays) return [];
        if (lengthFilter === "bridge") return [];
        if (lengthFilter === "gte3") {
            return schoolHolidayItems.filter((item) => item.totalDays >= 3);
        }
        if (lengthFilter === "gte4") {
            return schoolHolidayItems.filter((item) => item.totalDays >= 4);
        }
        return schoolHolidayItems;
    }, [showSchoolHolidays, schoolHolidayItems, lengthFilter]);

    const combinedItems = useMemo<CombinedMobileBreakItem[]>(() => {
        const items: CombinedMobileBreakItem[] = [
            ...(isIndividualFilter
                ? individualHolidays.map((ind) => ({
                    kind: "individual" as const,
                    startDate: ind.startDate,
                    endDate: ind.endDate,
                    item: ind,
                }))
                : visiblePublicBreaks.map((b) => ({
                    kind: "public" as const,
                    startDate: b.startDate,
                    endDate: b.endDate,
                    item: b,
                }))),
            ...visibleSchoolItems.map((sch) => ({
                kind: "school" as const,
                startDate: sch.startDate,
                endDate: sch.endDate,
                item: sch,
            })),
        ];
        items.sort((a, b) => {
            const cmpStart = a.startDate.localeCompare(b.startDate);
            if (cmpStart !== 0) return cmpStart;
            const cmpEnd = a.endDate.localeCompare(b.endDate);
            if (cmpEnd !== 0) return cmpEnd;
            if (a.kind !== b.kind) {
                if (a.kind === "school") return 1;
                if (b.kind === "school") return -1;
            }
            return 0;
        });
        return items;
    }, [isIndividualFilter, individualHolidays, visiblePublicBreaks, visibleSchoolItems]);

    const summaryBreakSource = showPublicHolidays
        ? isIndividualFilter
            ? allBreaks
            : visiblePublicBreaks
        : [];
    const naturalCount = summaryBreakSource.filter((b) => !b.isBridge).length;
    const bridgeCount = summaryBreakSource.filter((b) => b.isBridge).length;
    const bannerHeading = format(
        combinedItems.length === 1
            ? t.breakaway.longWeekendForCountry
            : t.breakaway.longWeekendsForCountry,
        { count: combinedItems.length, country: getCountryName(activeCountryFilter), year },
    );
    const hasModifiedFilters = lengthFilter !== "all" || !showPublicHolidays || showSchoolHolidays;

    const { todayStr, currentYear } = getTodayUtcContext();
    const isCurrentYear = year === currentYear;

    const nextUpcomingEntry = useMemo(() => {
        if (!isCurrentYear || !isIndividualFilter) return null;
        return combinedItems.find((entry) => entry.endDate >= todayStr) ?? null;
    }, [isCurrentYear, isIndividualFilter, combinedItems, todayStr]);

    const monthGroups = useMemo(() => {
        if (!isIndividualFilter) return [];
        return groupItemsByMonth(combinedItems, year);
    }, [isIndividualFilter, combinedItems, year]);

    const nextUpcomingLabel = useMemo(() => {
        if (!nextUpcomingEntry) return null;
        const rawTitle =
            nextUpcomingEntry.kind === "individual"
                ? nextUpcomingEntry.item.name
                : nextUpcomingEntry.item.title;
        const countryCode =
            nextUpcomingEntry.kind === "public"
                ? (nextUpcomingEntry.item.countryCodes[0] ?? activeCountryFilter)
                : nextUpcomingEntry.item.countryCode;
        const nextTitle = getLocalizedHolidayName(rawTitle, countryCode, language);
        const nextShortDate = formatShortDate(nextUpcomingEntry.startDate, intlLocale);
        return `${t.controls.next}: ${nextTitle} · ${nextShortDate}`;
    }, [nextUpcomingEntry, activeCountryFilter, language, intlLocale, t.controls.next]);

    const renderEntryCard = (entry: CombinedMobileBreakItem) => {
        const isPast = isCurrentYear && isIndividualFilter && entry.endDate < todayStr;
        const isUpcoming = isCurrentYear && isIndividualFilter && entry === nextUpcomingEntry;
        const statusAttr = isPast ? "past" : isUpcoming ? "upcoming" : undefined;

        if (entry.kind === "individual") {
            const item = entry.item;
            const localizedTitle = getLocalizedHolidayName(
                item.name,
                item.countryCode,
                language,
            );
            const dateRange = formatCompactDateRange(item.startDate, item.endDate, intlLocale);
            const tile = getDateTileParts(item.startDate, item.endDate, intlLocale);
            const distinctLocalName = getDistinctLocalName(
                item.localName,
                localizedTitle,
                item.name,
            );
            const accent = getSelectedCountryAccent(item.countryCode, selectedCountries);
            const subLabel = item.subregion ? getSubregionName(item.subregion) : "";
            const countdownLabel = isUpcoming
                ? formatRelativeCountdown(
                    item.startDate,
                    item.endDate,
                    todayStr,
                    intlLocale,
                    t.breakaway.today,
                )
                : null;
            const hasMetaPills =
                Boolean(countdownLabel) ||
                Boolean(subLabel) ||
                item.totalDays > 1 ||
                (!item.isNonWorking && Boolean(item.types[0]));

            return (
                <article
                    key={item.id}
                    id={isUpcoming ? "next-upcoming-break" : undefined}
                    data-status={statusAttr}
                    className={[
                        styles.breakCard,
                        styles.breakCardTile,
                        item.isNonWorking ? styles.breakCardPublic : styles.breakCardOther,
                        isPast && styles.pastCard,
                        isUpcoming && styles.upcomingCard,
                    ]
                        .filter(Boolean)
                        .join(" ")}
                >
                    <BreakDateTile
                        tile={tile}
                        variantClass={item.isNonWorking ? styles.dateTilePublic : styles.dateTileOther}
                        styles={styles}
                    />

                    <div className={styles.cardBody}>
                        <button
                            type="button"
                            className={styles.holidayTitleBtn}
                            onClick={() => onSelectBreak(item.startDate, null)}
                        >
                            <div className={styles.holidayName}>{localizedTitle}</div>
                            <div className={styles.holidaySub}>
                                <span>{tile.weekdayLong}</span>
                                <span aria-hidden="true">{" · "}</span>
                                <span>{dateRange}</span>
                                {distinctLocalName && (
                                    <>
                                        <span aria-hidden="true">{" · "}</span>
                                        <span className={styles.holidayLocalName}>{distinctLocalName}</span>
                                    </>
                                )}
                            </div>
                        </button>

                        {(hasMetaPills || ALLOW_ICS_DOWNLOAD) && (
                            <div className={styles.cardMetaRow}>
                                <div className={styles.cardPills}>
                                    {countdownLabel && (
                                        <span className={styles.countdownPill}>{countdownLabel}</span>
                                    )}
                                    {subLabel && (
                                        <span
                                            className={styles.miniCPill}
                                            style={{ background: accent.soft, color: accent.ink }}
                                        >
                                            <span className={styles.miniCPillText}>{subLabel}</span>
                                        </span>
                                    )}
                                    {item.totalDays > 1 && (
                                        <span className={styles.lenBadge}>
                                            {format(t.breakaway.daysCount, { count: item.totalDays })}
                                        </span>
                                    )}
                                    {!item.isNonWorking && item.types[0] && (
                                        <span className={styles.typePill}>{item.types[0]}</span>
                                    )}
                                </div>
                                {ALLOW_ICS_DOWNLOAD && (
                                    <button
                                        type="button"
                                        className={styles.addCalBtn}
                                        aria-label={format(t.breakaway.addBreakToCalAria, {
                                            title: localizedTitle,
                                        })}
                                        onClick={(e) =>
                                            onDownloadIndividualHolidayIcs(e, item, localizedTitle)
                                        }
                                    >
                                        {t.breakaway.addCalShort}
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </article>
            );
        }

        if (entry.kind === "school") {
            const item = entry.item;
            const localizedTitle = getLocalizedHolidayName(
                item.title,
                item.countryCode,
                language,
            );
            const subregionSummary = item.coversAllRegions
                ? t.breakaway.allRegions
                : item.subregions.length > 0
                    ? item.subregions.map(getSubregionName).join(", ")
                    : "";

            if (isIndividualFilter) {
                const dateRange = formatCompactDateRange(item.startDate, item.endDate, intlLocale);
                const tile = getDateTileParts(item.startDate, item.endDate, intlLocale);
                const countdownLabel = isUpcoming
                    ? formatRelativeCountdown(
                        item.startDate,
                        item.endDate,
                        todayStr,
                        intlLocale,
                        t.breakaway.today,
                    )
                    : null;

                return (
                    <article
                        key={item.id}
                        id={isUpcoming ? "next-upcoming-break" : undefined}
                        data-status={statusAttr}
                        className={[
                            styles.breakCard,
                            styles.breakCardTile,
                            styles.breakCardSchool,
                            isPast && styles.pastCard,
                            isUpcoming && styles.upcomingCard,
                        ]
                            .filter(Boolean)
                            .join(" ")}
                    >
                        <BreakDateTile
                            tile={tile}
                            variantClass={styles.dateTileSchool}
                            styles={styles}
                        />

                        <div className={styles.cardBody}>
                            <button
                                type="button"
                                className={styles.holidayTitleBtn}
                                onClick={() => onSelectBreak(item.startDate, null)}
                            >
                                <div className={styles.holidayName}>{localizedTitle}</div>
                                <div className={styles.holidaySub}>
                                    <span>{tile.weekdayLong}</span>
                                    <span aria-hidden="true">{" · "}</span>
                                    <span>{dateRange}</span>
                                </div>
                            </button>

                            <div className={styles.cardMetaRow}>
                                <div className={styles.cardPills}>
                                    {countdownLabel && (
                                        <span className={styles.countdownPill}>{countdownLabel}</span>
                                    )}
                                    {subregionSummary && (
                                        <span
                                            className={`${styles.miniCPill} ${styles.miniCPillSchool}`}
                                            title={subregionSummary}
                                        >
                                            <span className={styles.miniCPillText}>{subregionSummary}</span>
                                        </span>
                                    )}
                                    <span className={`${styles.lenBadge} ${styles.lenBadgeSchool}`}>
                                        {format(t.breakaway.daysCount, { count: item.totalDays })}
                                    </span>
                                </div>
                                {ALLOW_ICS_DOWNLOAD && (
                                    <button
                                        type="button"
                                        className={styles.addCalBtn}
                                        aria-label={format(t.breakaway.addBreakToCalAria, {
                                            title: localizedTitle,
                                        })}
                                        onClick={(e) => onDownloadSchoolBreakIcs(e, item, localizedTitle)}
                                    >
                                        {t.breakaway.addCalShort}
                                    </button>
                                )}
                            </div>
                        </div>
                    </article>
                );
            }

            const stripCount = Math.min(7, item.totalDays);
            const stripDays: DateString[] = [];
            const startUtc = new UTCDate(item.startDate);
            for (let i = 0; i < stripCount; i++) {
                const d = new UTCDate(startUtc);
                d.setDate(d.getDate() + i);
                stripDays.push(formatDateString(d));
            }

            return (
                <article
                    key={item.id}
                    className={`${styles.breakCard} ${styles.breakCardSchool}`}
                >
                    <button
                        type="button"
                        className={styles.cardMainBtn}
                        onClick={() => onSelectBreak(item.startDate, null)}
                    >
                        <div className={styles.bcTop}>
                            <div>
                                <div className={styles.bcDates}>
                                    {formatCompactDateRange(item.startDate, item.endDate, intlLocale)}
                                </div>
                                <div className={styles.bcName}>{localizedTitle}</div>
                            </div>
                            <span className={`${styles.lenBadge} ${styles.lenBadgeSchool}`}>
                                {format(t.breakaway.daysCount, { count: item.totalDays })}
                            </span>
                        </div>

                        <div className={styles.bcMid}>
                            {subregionSummary && (
                                <div className={styles.bcCountries}>
                                    <span
                                        className={`${styles.miniCPill} ${styles.miniCPillSchool}`}
                                        title={subregionSummary}
                                    >
                                        <span className={styles.miniCPillText}>{subregionSummary}</span>
                                    </span>
                                </div>
                            )}

                            <div className={styles.dayStrip} aria-hidden="true">
                                {stripDays.map((dStr) => (
                                    <span
                                        key={dStr}
                                        className={`${styles.dsBox} ${styles.school}`}
                                    >
                                        <span className={styles.dsDow}>
                                            {formatSingleLetterWeekday(dStr, intlLocale)}
                                        </span>
                                        <span className={styles.dsNum}>
                                            {new UTCDate(dStr).getDate()}
                                        </span>
                                    </span>
                                ))}
                                {item.totalDays > 7 && (
                                    <span className={`${styles.dsBox} ${styles.schoolOverflow}`}>
                                        <span className={styles.dsNum}>
                                            +{item.totalDays - 7}
                                        </span>
                                    </span>
                                )}
                            </div>
                        </div>
                    </button>

                    <div className={styles.bcFoot}>
                        <span className={styles.bcNote}>
                            {format(t.breakaway.naturalBreakDays, { days: item.totalDays })}
                        </span>
                        {ALLOW_ICS_DOWNLOAD && (
                            <button
                                type="button"
                                className={styles.addCalBtn}
                                aria-label={format(t.breakaway.addBreakToCalAria, {
                                    title: localizedTitle,
                                })}
                                onClick={(e) => onDownloadSchoolBreakIcs(e, item, localizedTitle)}
                            >
                                {t.breakaway.addCalShort}
                            </button>
                        )}
                    </div>
                </article>
            );
        }

        const b = entry.item;
        const footerNote =
            b.totalDays === 1
                ? ""
                : b.bridgeDates.length > 0
                    ? format(t.breakaway.takeDatesOff, {
                        dates: b.bridgeDates.map((d) => formatShortDate(d, intlLocale)).join(", "),
                    })
                    : format(t.breakaway.naturalBreakDays, { days: b.totalDays });

        const targetDate = b.days.find((d) => d.kind === "holiday")?.date ?? b.startDate;
        const visibleDays = b.days.slice(0, 7);
        const subregionPills = b.countryCodes
            .map((cc) => {
                const sub = countrySubregions[cc] ?? countrySubregions[cc.toUpperCase()];
                if (!sub || sub === "ALL") return null;
                return { cc, label: getSubregionName(sub) };
            })
            .filter((x): x is { cc: CountryCode; label: string } => x !== null);

        return (
            <article
                key={b.id}
                className={`${styles.breakCard} ${styles.breakCardPublic} ${b.isBridge ? styles.highlighted : ""}`}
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
                        {b.totalDays > 1 && (
                            <span className={styles.lenBadge}>
                                {format(t.breakaway.daysCount, { count: b.totalDays })}
                                {b.bridgeDaysCount > 0
                                    ? ` · ${format(t.breakaway.bridgeCount, { count: b.bridgeDaysCount })}`
                                    : ""}
                            </span>
                        )}
                    </div>

                    <div className={styles.bcMid}>
                        {subregionPills.length > 0 && (
                            <div className={styles.bcCountries}>
                                {subregionPills.map(({ cc, label }) => {
                                    const accent = getSelectedCountryAccent(cc, selectedCountries);
                                    return (
                                        <span
                                            key={cc}
                                            className={styles.miniCPill}
                                            style={{ background: accent.soft, color: accent.ink }}
                                        >
                                            <span>{label}</span>
                                        </span>
                                    );
                                })}
                            </div>
                        )}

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
    };

    return (
        <div className={paneClassName}>
            <div className={styles.breaksBanner}>
                <div className={styles.bannerContent}>
                    <h3>{bannerHeading}</h3>
                    <p>
                        {format(t.breakaway.breaksMobileSummary, {
                            natural: naturalCount,
                            bridge: bridgeCount,
                        })}
                    </p>
                    {nextUpcomingEntry && nextUpcomingLabel && (
                        <button
                            type="button"
                            className={styles.jumpNextBtn}
                            onClick={scrollToNextUpcomingBreak}
                        >
                            {nextUpcomingLabel}
                        </button>
                    )}
                </div>
                <div className={styles.breaksNum} aria-hidden="true">
                    {combinedItems.length}
                </div>
            </div>

            <div className={styles.filterPills} role="group" aria-label={t.breakaway.breakLengthFiltersAria}>
                <button
                    type="button"
                    className={`${styles.fPill} ${lengthFilter === "all" ? styles.active : ""}`}
                    aria-pressed={lengthFilter === "all"}
                    onClick={() => onLengthFilterChange("all")}
                >
                    {t.breakaway.allHolidays}
                </button>
                <button
                    type="button"
                    className={`${styles.fPill} ${lengthFilter === "nonWorking" ? styles.active : ""}`}
                    aria-pressed={lengthFilter === "nonWorking"}
                    onClick={() => onLengthFilterChange("nonWorking")}
                >
                    {t.breakaway.allNonWorking}
                </button>
                <button
                    type="button"
                    className={`${styles.fPill} ${lengthFilter === "gte3" ? styles.active : ""}`}
                    aria-pressed={lengthFilter === "gte3"}
                    onClick={() => onLengthFilterChange("gte3")}
                >
                    {t.breakaway.threePlusDays}
                </button>
                <button
                    type="button"
                    className={`${styles.fPill} ${lengthFilter === "gte4" ? styles.active : ""}`}
                    aria-pressed={lengthFilter === "gte4"}
                    onClick={() => onLengthFilterChange("gte4")}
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

            <div className={styles.filterToggles} role="group" aria-label={t.breakaway.calendarLayers}>
                <label className={`${styles.togglePill} ${showPublicHolidays ? styles.publicActive : ""}`}>
                    <input
                        type="checkbox"
                        className={styles.toggleInput}
                        checked={showPublicHolidays}
                        onChange={(e) => onShowPublicHolidaysChange(e.target.checked)}
                    />
                    <span className={styles.toggleTrack} aria-hidden="true">
                        <span className={styles.toggleKnob} />
                    </span>
                    <span>{t.breakaway.publicHolidays}</span>
                </label>

                <label className={`${styles.togglePill} ${styles.toggleSchool} ${showSchoolHolidays ? styles.schoolActive : ""}`}>
                    <input
                        type="checkbox"
                        className={styles.toggleInput}
                        checked={showSchoolHolidays}
                        onChange={(e) => onShowSchoolHolidaysChange(e.target.checked)}
                    />
                    <span className={styles.toggleTrack} aria-hidden="true">
                        <span className={styles.toggleKnob} />
                    </span>
                    <span>{t.breakaway.schoolHolidays}</span>
                </label>
            </div>

            {filterCountries.length > 1 && (
                <div className={styles.filterPills} role="group" aria-label={t.breakaway.countryFiltersAria}>
                    {filterCountries.map((cc) => (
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

            {combinedItems.length === 0 ? (
                <div className={styles.breaksList}>
                    <div className={styles.emptyState}>
                        <span>{format(t.breakaway.noMatchingBreaksYear, { year })}</span>
                        {hasModifiedFilters && (
                            <button
                                type="button"
                                className={styles.fPill}
                                onClick={() => {
                                    onLengthFilterChange("all");
                                    onShowPublicHolidaysChange(true);
                                    onShowSchoolHolidaysChange(false);
                                }}
                            >
                                {t.breakaway.resetFilters}
                            </button>
                        )}
                    </div>
                </div>
            ) : isIndividualFilter ? (
                <div className={styles.breaksScroll}>
                    {monthGroups.map(({ monthIndex, items }) => (
                        <section key={monthIndex} className={styles.monthSection}>
                            <div className={styles.monthHeader}>
                                <h4 className={styles.monthHeading}>{getMonthName(monthIndex)}</h4>
                                <span className={styles.monthDivider} aria-hidden="true" />
                                <span className={styles.monthCountPill}>{items.length}</span>
                            </div>
                            <div className={styles.breaksList}>
                                {items.map((entry) => renderEntryCard(entry))}
                            </div>
                        </section>
                    ))}
                </div>
            ) : (
                <div className={styles.breaksList}>
                    {combinedItems.map((entry) => renderEntryCard(entry))}
                </div>
            )}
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
    countryFilter: controlledCountryFilter,
    onCountryFilterChange,
    onYearChange,
    onOpenLayers,
    onSelectBreak,
}) => {
    const { t } = useTranslation();
    const year = currentDate.getFullYear();
    const yearOptions = useMemo(() => getYearOptions(year), [year]);
    const lastDragSideRef = useRef<"prev" | "next" | null>(null);

    const [lengthFilter, setLengthFilter] = useState<LengthFilter>(
        () => loadBreaksFilters().lengthFilter,
    );
    const [showPublicHolidays, setShowPublicHolidays] = useState<boolean>(
        () => loadBreaksFilters().showPublicHolidays,
    );
    const [showSchoolHolidays, setShowSchoolHolidays] = useState<boolean>(
        () => loadBreaksFilters().showSchoolHolidays,
    );

    useEffect(() => {
        saveBreaksFilters({
            lengthFilter,
            showPublicHolidays,
            showSchoolHolidays,
        });
    }, [lengthFilter, showPublicHolidays, showSchoolHolidays]);
    const [internalCountryFilter, setInternalCountryFilter] = useState<"ALL" | CountryCode>("ALL");
    const countryFilter = controlledCountryFilter ?? internalCountryFilter;
    const setCountryFilter = onCountryFilterChange ?? setInternalCountryFilter;

    const activeCountryFilter: CountryCode =
        countryFilter && countryFilter !== "ALL"
            ? countryFilter
            : primaryCountry || selectedCountries[0] || "LV";

    const [extraCountries, setExtraCountries] = useState<CountryCode[]>(() =>
        !selectedCountries.includes(activeCountryFilter) ? [activeCountryFilter] : [],
    );

    useEffect(() => {
        if (!selectedCountries.includes(activeCountryFilter)) {
            setExtraCountries((prev) =>
                prev.includes(activeCountryFilter) ? prev : [...prev, activeCountryFilter],
            );
        }
    }, [activeCountryFilter, selectedCountries]);

    const filterCountries = useMemo(() => {
        const extras = extraCountries.filter((cc) => !selectedCountries.includes(cc));
        if (
            !selectedCountries.includes(activeCountryFilter) &&
            !extras.includes(activeCountryFilter)
        ) {
            extras.push(activeCountryFilter);
        }
        return [...selectedCountries, ...extras];
    }, [selectedCountries, extraCountries, activeCountryFilter]);

    const filteredEvents = useMemo(
        () => filterHolidaysBySubregion(holidaysData, [activeCountryFilter], countrySubregions),
        [holidaysData, activeCountryFilter, countrySubregions],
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

    const handleDownloadIndividualHolidayIcs = (
        e: React.MouseEvent,
        item: IndividualHolidayItem,
        localizedTitle: string,
    ) => {
        e.stopPropagation();
        exportCalendarToFile(
            [
                {
                    date: item.startDate,
                    endDate: item.endDate,
                    rangeStart: item.startDate,
                    isRange: item.endDate > item.startDate,
                    name: localizedTitle,
                    localName: item.localName || item.name,
                    kind: "publicHoliday",
                    country: countryNames[item.countryCode],
                    countryCode: item.countryCode,
                    ...(item.subregion ? { subregion: item.subregion } : {}),
                    ...(item.types.length > 0 ? { type: item.types } : {}),
                },
            ],
            `breakaway-holiday-${item.countryCode}-${item.startDate}${item.endDate !== item.startDate ? `-${item.endDate}` : ""}`,
        );
    };

    const handleDownloadSchoolBreakIcs = (
        e: React.MouseEvent,
        item: SchoolHolidayBreakItem,
        localizedTitle: string,
    ) => {
        e.stopPropagation();
        exportCalendarToFile(
            [
                {
                    date: item.startDate,
                    endDate: item.endDate,
                    rangeStart: item.startDate,
                    isRange: item.endDate > item.startDate,
                    name: localizedTitle,
                    localName: item.title,
                    kind: "publicHoliday",
                    country: countryNames[item.countryCode],
                    countryCode: item.countryCode,
                    type: ["School Holiday"],
                },
            ],
            `breakaway-school-${item.countryCode}-${item.startDate}-${item.endDate}`,
        );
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
                            filterCountries={filterCountries}
                            countrySubregions={countrySubregions}
                            layers={layers}
                            lengthFilter={lengthFilter}
                            showPublicHolidays={showPublicHolidays}
                            showSchoolHolidays={showSchoolHolidays}
                            activeCountryFilter={activeCountryFilter}
                            onLengthFilterChange={setLengthFilter}
                            onShowPublicHolidaysChange={setShowPublicHolidays}
                            onShowSchoolHolidaysChange={setShowSchoolHolidays}
                            onCountryFilterChange={setCountryFilter}
                            onSelectBreak={onSelectBreak}
                            onDownloadBreakIcs={handleDownloadBreakIcs}
                            onDownloadIndividualHolidayIcs={handleDownloadIndividualHolidayIcs}
                            onDownloadSchoolBreakIcs={handleDownloadSchoolBreakIcs}
                            paneClassName={`${styles.adjacentPane} ${styles.prevPane}`}
                        />
                    )}
                    <MobileBreaksPane
                        year={year}
                        holidaysData={holidaysData}
                        filteredEvents={filteredEvents}
                        selectedCountries={selectedCountries}
                        filterCountries={filterCountries}
                        countrySubregions={countrySubregions}
                        layers={layers}
                        lengthFilter={lengthFilter}
                        showPublicHolidays={showPublicHolidays}
                        showSchoolHolidays={showSchoolHolidays}
                        activeCountryFilter={activeCountryFilter}
                        onLengthFilterChange={setLengthFilter}
                        onShowPublicHolidaysChange={setShowPublicHolidays}
                        onShowSchoolHolidaysChange={setShowSchoolHolidays}
                        onCountryFilterChange={setCountryFilter}
                        onSelectBreak={onSelectBreak}
                        onDownloadBreakIcs={handleDownloadBreakIcs}
                        onDownloadIndividualHolidayIcs={handleDownloadIndividualHolidayIcs}
                        onDownloadSchoolBreakIcs={handleDownloadSchoolBreakIcs}
                        paneClassName={styles.swipePane}
                    />
                    {showNextYear && (
                        <MobileBreaksPane
                            year={year + 1}
                            holidaysData={holidaysData}
                            filteredEvents={filteredEvents}
                            selectedCountries={selectedCountries}
                            filterCountries={filterCountries}
                            countrySubregions={countrySubregions}
                            layers={layers}
                            lengthFilter={lengthFilter}
                            showPublicHolidays={showPublicHolidays}
                            showSchoolHolidays={showSchoolHolidays}
                            activeCountryFilter={activeCountryFilter}
                            onLengthFilterChange={setLengthFilter}
                            onShowPublicHolidaysChange={setShowPublicHolidays}
                            onShowSchoolHolidaysChange={setShowSchoolHolidays}
                            onCountryFilterChange={setCountryFilter}
                            onSelectBreak={onSelectBreak}
                            onDownloadBreakIcs={handleDownloadBreakIcs}
                            onDownloadIndividualHolidayIcs={handleDownloadIndividualHolidayIcs}
                            onDownloadSchoolBreakIcs={handleDownloadSchoolBreakIcs}
                            paneClassName={`${styles.adjacentPane} ${styles.nextPane}`}
                        />
                    )}
                </div>
            </div>
        </div>
    );
};

export default MobileBreaksView;
