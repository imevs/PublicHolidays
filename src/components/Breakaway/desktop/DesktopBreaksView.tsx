import React, { useEffect, useMemo, useState } from "react";
import { ALLOW_ICS_DOWNLOAD } from "../../../config/edition.ts";
import { countryNames, type CountryCode } from "../../../data/countryNames.ts";
import { getSubregionName } from "../../../data/subregionNames.ts";
import type { BreakawaySettingsResult } from "../../../hooks/useBreakawaySettings.ts";
import { getLocalizedHolidayName } from "../../../i18n/holidayNames.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent } from "../../../types/index.ts";
import {
    type BreakOpportunity,
    type BreakPlanResult,
    computeIndividualHolidaysForYear,
    computeSchoolHolidayBreaksForYear,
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
    scrollToNextUpcomingBreak,
} from "../breaksListUtils.ts";
import { BreakDateTile } from "../BreakDateTile.tsx";
import { CountryFlag } from "../CountryFlag.tsx";
import styles from "./DesktopBreaksView.module.css";
import {
    buildBreakICSEvents,
    formatDateRangeLabel,
    formatShortMonthDay,
    formatWeekdayShort,
    pickLocalizedHolidayName,
} from "./utils.ts";

export type BreaksLengthFilter = "all" | "nonWorking" | "gte3" | "gte4" | "bridge";

type CombinedBreakItem =
    | { kind: "public"; startDate: DateString; endDate: DateString; item: BreakOpportunity }
    | { kind: "individual"; startDate: DateString; endDate: DateString; item: IndividualHolidayItem }
    | { kind: "school"; startDate: DateString; endDate: DateString; item: SchoolHolidayBreakItem };

export interface DesktopBreaksViewProps {
    year: number;
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    settings: BreakawaySettingsResult;
    breakPlan: BreakPlanResult;
    onSelectBreakDate: (dateStr: DateString) => void;
    countryFilter?: CountryCode | "ALL";
    onCountryFilterChange?: (country: CountryCode | "ALL") => void;
    lengthFilter?: BreaksLengthFilter;
    onLengthFilterChange?: (filter: BreaksLengthFilter) => void;
    showPublicHolidays?: boolean;
    onShowPublicHolidaysChange?: (show: boolean) => void;
    showSchoolHolidays?: boolean;
    onShowSchoolHolidaysChange?: (show: boolean) => void;
}

export const DesktopBreaksView: React.FC<DesktopBreaksViewProps> = ({
    year,
    holidaysData,
    selectedCountries,
    settings,
    breakPlan,
    onSelectBreakDate,
    countryFilter: controlledCountryFilter,
    onCountryFilterChange,
    lengthFilter: controlledLengthFilter,
    onLengthFilterChange,
    showPublicHolidays: controlledShowPublicHolidays,
    onShowPublicHolidaysChange,
    showSchoolHolidays: controlledShowSchoolHolidays,
    onShowSchoolHolidaysChange,
}) => {
    const { t, format, language, intlLocale, getCountryName, getMonthName } = useTranslation();
    const [internalLengthFilter, setInternalLengthFilter] = useState<BreaksLengthFilter>("all");
    const [internalCountryFilter, setInternalCountryFilter] = useState<CountryCode | "ALL">("ALL");
    const [internalShowPublicHolidays, setInternalShowPublicHolidays] = useState(true);
    const [internalShowSchoolHolidays, setInternalShowSchoolHolidays] = useState(false);

    const lengthFilter = controlledLengthFilter ?? internalLengthFilter;
    const setLengthFilter = onLengthFilterChange ?? setInternalLengthFilter;
    const countryFilter = controlledCountryFilter ?? internalCountryFilter;
    const setCountryFilter = onCountryFilterChange ?? setInternalCountryFilter;
    const showPublicHolidays = controlledShowPublicHolidays ?? internalShowPublicHolidays;
    const setShowPublicHolidays = onShowPublicHolidaysChange ?? setInternalShowPublicHolidays;
    const showSchoolHolidays = controlledShowSchoolHolidays ?? internalShowSchoolHolidays;
    const setShowSchoolHolidays = onShowSchoolHolidaysChange ?? setInternalShowSchoolHolidays;

    const effectiveCountryFilter: CountryCode =
        countryFilter && countryFilter !== "ALL"
            ? countryFilter
            : settings.primaryCountry || selectedCountries[0] || "LV";

    const [extraCountries, setExtraCountries] = useState<CountryCode[]>(() =>
        !selectedCountries.includes(effectiveCountryFilter) ? [effectiveCountryFilter] : [],
    );

    useEffect(() => {
        if (!selectedCountries.includes(effectiveCountryFilter)) {
            setExtraCountries((prev) =>
                prev.includes(effectiveCountryFilter) ? prev : [...prev, effectiveCountryFilter],
            );
        }
    }, [effectiveCountryFilter, selectedCountries]);

    const filterCountries = useMemo(() => {
        const extras = extraCountries.filter((cc) => !selectedCountries.includes(cc));
        if (
            !selectedCountries.includes(effectiveCountryFilter) &&
            !extras.includes(effectiveCountryFilter)
        ) {
            extras.push(effectiveCountryFilter);
        }
        return [...selectedCountries, ...extras];
    }, [selectedCountries, extraCountries, effectiveCountryFilter]);

    const schoolHolidayItems = useMemo(
        () =>
            computeSchoolHolidayBreaksForYear(
                year,
                holidaysData,
                effectiveCountryFilter,
                settings.countrySubregions,
            ),
        [year, holidaysData, effectiveCountryFilter, settings.countrySubregions],
    );

    const isIndividualFilter = lengthFilter === "all" || lengthFilter === "nonWorking";

    const allIndividualHolidays = useMemo(
        () =>
            computeIndividualHolidaysForYear(
                year,
                holidaysData,
                effectiveCountryFilter,
                settings.countrySubregions,
                { nonWorkingOnly: false },
            ),
        [year, holidaysData, effectiveCountryFilter, settings.countrySubregions],
    );

    const individualHolidays = useMemo(() => {
        if (!showPublicHolidays || !isIndividualFilter) return [];
        if (lengthFilter === "nonWorking") {
            return computeIndividualHolidaysForYear(
                year,
                holidaysData,
                effectiveCountryFilter,
                settings.countrySubregions,
                { nonWorkingOnly: true },
            );
        }
        return allIndividualHolidays;
    }, [
        showPublicHolidays,
        isIndividualFilter,
        lengthFilter,
        year,
        holidaysData,
        effectiveCountryFilter,
        settings.countrySubregions,
        allIndividualHolidays,
    ]);

    const countryBreaks = useMemo(
        () => breakPlan.breaks.filter((brk) => brk.countryCodes.includes(effectiveCountryFilter)),
        [breakPlan.breaks, effectiveCountryFilter],
    );

    const filteredBreaks = useMemo(() => {
        if (!showPublicHolidays || isIndividualFilter) return [];
        return countryBreaks.filter((brk) => {
            if (lengthFilter === "gte3" && (brk.isBridge || brk.totalDays < 3)) return false;
            if (lengthFilter === "gte4" && (brk.isBridge || brk.totalDays < 4)) return false;
            if (lengthFilter === "bridge" && !brk.isBridge) return false;
            return true;
        });
    }, [showPublicHolidays, isIndividualFilter, countryBreaks, lengthFilter]);

    const filteredSchoolItems = useMemo(() => {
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

    const combinedItems = useMemo<CombinedBreakItem[]>(() => {
        const items: CombinedBreakItem[] = [
            ...(isIndividualFilter
                ? individualHolidays.map((ind) => ({
                    kind: "individual" as const,
                    startDate: ind.startDate,
                    endDate: ind.endDate,
                    item: ind,
                }))
                : filteredBreaks.map((brk) => ({
                    kind: "public" as const,
                    startDate: brk.startDate,
                    endDate: brk.endDate,
                    item: brk,
                }))),
            ...filteredSchoolItems.map((sch) => ({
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
    }, [isIndividualFilter, individualHolidays, filteredBreaks, filteredSchoolItems]);

    const summaryBreakSource = showPublicHolidays
        ? isIndividualFilter
            ? countryBreaks
            : filteredBreaks
        : [];
    const naturalCount = summaryBreakSource.filter((b) => !b.isBridge).length;
    const bridgeCount = summaryBreakSource.filter((b) => b.isBridge).length;
    const maxBreakDays = combinedItems.reduce((max, entry) => Math.max(max, entry.item.totalDays), 0);
    const isFiltered = lengthFilter !== "all";
    const totalCount =
        (showPublicHolidays
            ? isIndividualFilter
                ? allIndividualHolidays.length
                : countryBreaks.length
            : 0) + (showSchoolHolidays ? schoolHolidayItems.length : 0);
    const bannerHeading = format(
        combinedItems.length === 1
            ? t.breakaway.longWeekendForCountry
            : t.breakaway.longWeekendsForCountry,
        { count: combinedItems.length, country: getCountryName(effectiveCountryFilter), year },
    );

    const handleExportBreak = (brk: BreakOpportunity) => {
        const events = buildBreakICSEvents(
            brk,
            holidaysData,
            [effectiveCountryFilter],
            settings.countrySubregions,
        );
        if (events.length === 0) return;
        exportCalendarToFile(events, `breakaway-${brk.startDate}-${brk.endDate}`);
    };

    const handleExportIndividualHoliday = (item: IndividualHolidayItem, localizedTitle: string) => {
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

    const handleExportSchoolBreak = (item: SchoolHolidayBreakItem, localizedTitle: string) => {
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
                : nextUpcomingEntry.kind === "school"
                    ? nextUpcomingEntry.item.title
                    : nextUpcomingEntry.item.title;
        const countryCode =
            nextUpcomingEntry.kind === "public"
                ? (nextUpcomingEntry.item.countryCodes[0] ?? effectiveCountryFilter)
                : nextUpcomingEntry.item.countryCode;
        const nextTitle = getLocalizedHolidayName(rawTitle, countryCode, language);
        const nextShortDate = formatShortMonthDay(nextUpcomingEntry.startDate, intlLocale);
        return `${t.controls.next}: ${nextTitle} · ${nextShortDate}`;
    }, [nextUpcomingEntry, effectiveCountryFilter, language, intlLocale, t.controls.next]);

    const renderEntryCard = (entry: CombinedBreakItem) => {
        const isPast = isCurrentYear && isIndividualFilter && entry.endDate < todayStr;
        const isUpcoming = isCurrentYear && isIndividualFilter && entry === nextUpcomingEntry;
        const statusAttr = isPast ? "past" : isUpcoming ? "upcoming" : undefined;

        if (entry.kind === "individual") {
            const item = entry.item;
            const dateRange = formatDateRangeLabel(
                item.startDate,
                item.endDate,
                intlLocale,
            );
            const localizedTitle = getLocalizedHolidayName(
                item.name,
                item.countryCode,
                language,
            );
            const tile = getDateTileParts(item.startDate, item.endDate, intlLocale);
            const distinctLocalName = getDistinctLocalName(
                item.localName,
                localizedTitle,
                item.name,
            );
            const subregionLabel = item.subregion ? getSubregionName(item.subregion) : "";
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
                Boolean(subregionLabel) ||
                item.totalDays > 1 ||
                (!item.isNonWorking && Boolean(item.types[0]));

            return (
                <article
                    key={item.id}
                    id={isUpcoming ? "next-upcoming-break" : undefined}
                    data-status={statusAttr}
                    className={[
                        styles.bCard,
                        styles.bCardTile,
                        item.isNonWorking ? styles.bCardPublic : styles.bCardOther,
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
                            onClick={() => onSelectBreakDate(item.startDate)}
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
                                    {subregionLabel && (
                                        <span className={styles.metaPill} title={subregionLabel}>
                                            {subregionLabel}
                                        </span>
                                    )}
                                    {item.totalDays > 1 && (
                                        <span className={styles.bLenBadge}>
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
                                        className={styles.addCalMini}
                                        onClick={() => handleExportIndividualHoliday(item, localizedTitle)}
                                    >
                                        {t.breakaway.addToCalendar}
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
            const dateRange = formatDateRangeLabel(
                item.startDate,
                item.endDate,
                intlLocale,
            );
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
                            styles.bCard,
                            styles.bCardTile,
                            styles.bCardSchool,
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
                                onClick={() => onSelectBreakDate(item.startDate)}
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
                                        <span className={styles.metaPillSchool} title={subregionSummary}>
                                            {subregionSummary}
                                        </span>
                                    )}
                                    <span className={`${styles.bLenBadge} ${styles.bLenBadgeSchool}`}>
                                        {format(t.breakaway.daysCount, { count: item.totalDays })}
                                    </span>
                                </div>
                                {ALLOW_ICS_DOWNLOAD && (
                                    <button
                                        type="button"
                                        className={styles.addCalMini}
                                        aria-label={format(t.breakaway.addBreakToCalAria, {
                                            title: localizedTitle,
                                        })}
                                        onClick={() => handleExportSchoolBreak(item, localizedTitle)}
                                    >
                                        {t.breakaway.addToCalendar}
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
                    className={`${styles.bCard} ${styles.bCardSchool}`}
                >
                    <div className={styles.bTop}>
                        <button
                            type="button"
                            className={styles.bDatesBtn}
                            onClick={() => onSelectBreakDate(item.startDate)}
                        >
                            <div className={styles.bDates}>{dateRange}</div>
                            <div className={styles.bTitle}>{localizedTitle}</div>
                        </button>
                        <span className={`${styles.bLenBadge} ${styles.bLenBadgeSchool}`}>
                            {format(t.breakaway.daysCount, { count: item.totalDays })}
                        </span>
                    </div>

                    <div className={styles.bMid}>
                        <div
                            className={styles.dayStrip}
                            aria-label={format(t.breakaway.rangeDaysAria, { range: dateRange })}
                        >
                            {stripDays.map((dStr) => {
                                const utc = new UTCDate(dStr);
                                const dayInitial = formatWeekdayShort(dStr, intlLocale)
                                    .slice(0, 1)
                                    .toUpperCase();
                                return (
                                    <span
                                        key={dStr}
                                        className={`${styles.dsBox} ${styles.school}`}
                                        title={localizedTitle}
                                    >
                                        {dayInitial} {utc.getDate()}
                                    </span>
                                );
                            })}
                            {item.totalDays > 7 && (
                                <span className={`${styles.dsBox} ${styles.schoolOverflow}`}>
                                    +{item.totalDays - 7}
                                </span>
                            )}
                        </div>
                    </div>

                    <div className={styles.bFoot}>
                        <span className={styles.bCountryCodes} title={subregionSummary}>
                            {subregionSummary}
                        </span>
                        {ALLOW_ICS_DOWNLOAD && (
                            <button
                                type="button"
                                className={styles.addCalMini}
                                aria-label={format(t.breakaway.addBreakToCalAria, {
                                    title: localizedTitle,
                                })}
                                onClick={() => handleExportSchoolBreak(item, localizedTitle)}
                            >
                                {t.breakaway.addToCalendar}
                            </button>
                        )}
                    </div>
                </article>
            );
        }

        const brk = entry.item;
        const dateRange = formatDateRangeLabel(
            brk.startDate,
            brk.endDate,
            intlLocale,
        );
        const firstHolidayName = brk.days.find((d) => d.holidayNames.length > 0)
            ?.holidayNames[0];
        const localizedTitle = firstHolidayName
            ? pickLocalizedHolidayName(
                firstHolidayName,
                brk.countryCodes,
                settings.primaryCountry,
                language,
            )
            : brk.title;

        const bridgeHint =
            brk.bridgeDates.length > 0
                ? ` ${format(t.breakaway.ptoHint, {
                    count: brk.bridgeDaysCount,
                    dates: brk.bridgeDates
                        .map((d) => formatShortMonthDay(d, intlLocale))
                        .join(", "),
                })}`
                : "";

        const singleSubregion =
            brk.countryCodes.length === 1
                ? settings.countrySubregions[brk.countryCodes[0]]
                : undefined;

        const footerCodes =
            singleSubregion && singleSubregion !== "ALL"
                ? getSubregionName(singleSubregion)
                : "";

        return (
            <article
                key={brk.id}
                className={`${styles.bCard} ${styles.bCardPublic} ${brk.isBridge ? styles.highlight : ""}`}
            >
                <div className={styles.bTop}>
                    <button
                        type="button"
                        className={styles.bDatesBtn}
                        onClick={() => onSelectBreakDate(brk.startDate)}
                    >
                        <div className={styles.bDates}>{dateRange}</div>
                        <div className={styles.bTitle}>
                            {localizedTitle}
                            {bridgeHint}
                        </div>
                    </button>
                    {brk.totalDays > 1 && (
                        <span className={styles.bLenBadge}>
                            {format(t.breakaway.daysCount, { count: brk.totalDays })}
                            {brk.isBridge
                                ? ` · ${format(t.breakaway.bridgeCount, { count: brk.bridgeDaysCount })}`
                                : ""}
                        </span>
                    )}
                </div>

                <div className={styles.bMid}>
                    <div className={styles.dayStrip} aria-label={format(t.breakaway.rangeDaysAria, { range: dateRange })}>
                        {brk.days.map((d) => {
                            const utc = new UTCDate(d.date);
                            const dayInitial = formatWeekdayShort(d.date, intlLocale)
                                .slice(0, 1)
                                .toUpperCase();
                            const isBridgeDay = d.kind === "bridge";
                            return (
                                <span
                                    key={d.date}
                                    className={`${styles.dsBox} ${isBridgeDay ? styles.bridge : styles.off}`}
                                    title={
                                        isBridgeDay
                                            ? format(t.breakaway.bridgePtoDate, { date: d.date })
                                            : d.holidayNames.join(", ") || t.breakaway.weekend
                                    }
                                >
                                    {dayInitial} {utc.getDate()}
                                </span>
                            );
                        })}
                    </div>
                </div>

                <div className={styles.bFoot}>
                    <span className={styles.bCountryCodes} title={footerCodes}>
                        {footerCodes}
                    </span>
                    {ALLOW_ICS_DOWNLOAD && (
                        <button
                            type="button"
                            className={styles.addCalMini}
                            onClick={() => handleExportBreak(brk)}
                        >
                            {t.breakaway.addToCalendar}
                        </button>
                    )}
                </div>
            </article>
        );
    };

    return (
        <section className={styles.breaksMain} aria-label={format(t.breakaway.breaksRegionAria, { year })}>
            <div className={styles.breaksBanner}>
                <div className={styles.bannerContent}>
                    <h3>{bannerHeading}</h3>
                    <p>
                        {format(t.breakaway.breaksSummaryLine, {
                            natural: naturalCount,
                            maxDays: Math.max(3, maxBreakDays),
                            bridge: bridgeCount,
                        })}
                        {isFiltered && totalCount !== combinedItems.length
                            ? ` · ${format(t.breakaway.breaksSummaryFiltered, {
                                count: combinedItems.length,
                                total: totalCount,
                            })}`
                            : ""}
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
                <div className={styles.breaksBigNum}>{combinedItems.length}</div>
            </div>

            <div className={styles.breaksFilters}>
                <div className={styles.filterGroup} role="group" aria-label={t.breakaway.filterByLengthAria}>
                    <button
                        type="button"
                        className={`${styles.fPill} ${lengthFilter === "all" ? styles.active : ""}`}
                        aria-pressed={lengthFilter === "all"}
                        onClick={() => setLengthFilter("all")}
                    >
                        {t.breakaway.allHolidays}
                    </button>
                    <button
                        type="button"
                        className={`${styles.fPill} ${lengthFilter === "nonWorking" ? styles.active : ""}`}
                        aria-pressed={lengthFilter === "nonWorking"}
                        onClick={() => setLengthFilter("nonWorking")}
                    >
                        {t.breakaway.allNonWorking}
                    </button>
                    <button
                        type="button"
                        className={`${styles.fPill} ${lengthFilter === "gte3" ? styles.active : ""}`}
                        aria-pressed={lengthFilter === "gte3"}
                        onClick={() => setLengthFilter("gte3")}
                    >
                        {t.breakaway.threePlusDays}
                    </button>
                    <button
                        type="button"
                        className={`${styles.fPill} ${lengthFilter === "gte4" ? styles.active : ""}`}
                        aria-pressed={lengthFilter === "gte4"}
                        onClick={() => setLengthFilter("gte4")}
                    >
                        {t.breakaway.fourPlusDays}
                    </button>
                    <button
                        type="button"
                        className={`${styles.fPill} ${lengthFilter === "bridge" ? styles.active : ""}`}
                        aria-pressed={lengthFilter === "bridge"}
                        onClick={() => setLengthFilter("bridge")}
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
                            onChange={(e) => setShowPublicHolidays(e.target.checked)}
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
                            onChange={(e) => setShowSchoolHolidays(e.target.checked)}
                        />
                        <span className={styles.toggleTrack} aria-hidden="true">
                            <span className={styles.toggleKnob} />
                        </span>
                        <span>{t.breakaway.schoolHolidays}</span>
                    </label>
                </div>

                <div className={styles.filterGroup} role="group" aria-label={t.breakaway.filterByCountryAria}>
                    {filterCountries.map((cc) => (
                        <button
                            key={cc}
                            type="button"
                            className={`${styles.fPill} ${effectiveCountryFilter === cc ? styles.active : ""}`}
                            aria-pressed={effectiveCountryFilter === cc}
                            onClick={() => setCountryFilter(cc)}
                        >
                            <CountryFlag countryCode={cc} size={12} decorative />
                            <span>{getCountryName(cc)}</span>
                        </button>
                    ))}
                </div>
            </div>

            {combinedItems.length === 0 ? (
                <div className={styles.emptyState}>
                    <strong>{t.breakaway.noBreaksFound}</strong>
                    <span>{t.breakaway.noBreaksHint}</span>
                    {hasModifiedFilters && (
                        <button
                            type="button"
                            className={styles.fPill}
                            onClick={() => {
                                setLengthFilter("all");
                                setShowPublicHolidays(true);
                                setShowSchoolHolidays(false);
                            }}
                        >
                            {t.breakaway.resetFilters}
                        </button>
                    )}
                </div>
            ) : isIndividualFilter ? (
                <div className={styles.monthSections}>
                    {monthGroups.map(({ monthIndex, items }) => (
                        <section key={monthIndex} className={styles.monthSection}>
                            <div className={styles.monthHeader}>
                                <h4 className={styles.monthHeading}>{getMonthName(monthIndex)}</h4>
                                <span className={styles.monthDivider} aria-hidden="true" />
                                <span className={styles.monthCountPill}>{items.length}</span>
                            </div>
                            <div className={styles.breaksGrid}>
                                {items.map((entry) => renderEntryCard(entry))}
                            </div>
                        </section>
                    ))}
                </div>
            ) : (
                <div className={styles.breaksGrid}>
                    {combinedItems.map((entry) => renderEntryCard(entry))}
                </div>
            )}
        </section>
    );
};

export interface BreaksAnalyticsPanelProps {
    year: number;
    breakPlan: BreakPlanResult;
    showPublicHolidays?: boolean;
    schoolHolidayDays?: number;
    schoolHolidayMonthlyDays?: number[];
    onCloseDrawer?: () => void;
}

export const BreaksAnalyticsPanel: React.FC<BreaksAnalyticsPanelProps> = ({
    year,
    breakPlan,
    showPublicHolidays = true,
    schoolHolidayDays,
    schoolHolidayMonthlyDays,
    onCloseDrawer,
}) => {
    const { t, format, intlLocale } = useTranslation();
    const { monthlyDaysOff, kpis, breaks } = breakPlan;

    const maxMonthDays = Math.max(...monthlyDaysOff, 1);

    const monthShortLabels = useMemo(
        () =>
            Array.from({ length: 12 }, (_, m) => {
                const d = new UTCDate(`${year}-${String(m + 1).padStart(2, "0")}-15`);
                return new Intl.DateTimeFormat(intlLocale, {
                    month: "short",
                    timeZone: "UTC",
                }).format(d.valueOf());
            }),
        [year, intlLocale],
    );

    const yearPrefix = `${year}-`;
    const bridgeBreaks = useMemo(
        () => breaks.filter((b) => b.isBridge && b.bridgeDates.some((d) => d.startsWith(yearPrefix))),
        [breaks, yearPrefix],
    );
    const totalUnlockedByBridges = useMemo(
        () => bridgeBreaks.reduce((sum, b) => sum + b.totalDays, 0),
        [bridgeBreaks],
    );
    const bridgeDateList = useMemo(() => {
        const list: string[] = [];
        for (const b of bridgeBreaks) {
            for (const d of b.bridgeDates) {
                if (d.startsWith(yearPrefix)) {
                    list.push(formatShortMonthDay(d, intlLocale));
                }
            }
        }
        return list.slice(0, 5);
    }, [bridgeBreaks, yearPrefix, intlLocale]);

    const longestRangeLabel = kpis.longestBreak
        ? formatDateRangeLabel(kpis.longestBreak.startDate, kpis.longestBreak.endDate, intlLocale)
        : "—";

    return (
        <aside className={styles.analyticsPanel} aria-label={format(t.breakaway.breakAnalyticsAria, { year })}>
            <div className={styles.analyticsHead}>
                <div>
                    <div className={styles.rpSecLabel}>{format(t.breakaway.yearAnalytics, { year })}</div>
                    {showPublicHolidays && (
                        <>
                            <div className={styles.rpTitle}>{t.breakaway.daysOffByMonth}</div>
                            <div className={styles.rpSub}>
                                {t.breakaway.daysOffByMonthSub}
                            </div>
                        </>
                    )}
                </div>
                {onCloseDrawer && (
                    <button
                        type="button"
                        className={styles.drawerCloseBtn}
                        onClick={onCloseDrawer}
                        aria-label={t.breakaway.closeAnalyticsAria}
                    >
                        ✕
                    </button>
                )}
            </div>

            {showPublicHolidays && (
                <div className={styles.chartCard}>
                    <div className={styles.chartBars}>
                        {monthlyDaysOff.map((count, mIdx) => {
                            const pct = count === 0 ? 4 : Math.max(12, Math.round((count / maxMonthDays) * 96));
                            const isPeak = count > 0 && count === kpis.peakMonthDays;
                            return (
                                <div key={mIdx} className={styles.cbCol} title={`${monthShortLabels[mIdx]}: ${format(t.breakaway.daysCount, { count })}`}>
                                    <span className={styles.cbVal}>{count}</span>
                                    <div
                                        className={[
                                            styles.cbBar,
                                            count === 0 && styles.empty,
                                            isPeak && styles.peak,
                                        ]
                                            .filter(Boolean)
                                            .join(" ")}
                                        style={{ height: `${pct}%` }}
                                    />
                                </div>
                            );
                        })}
                    </div>
                    <div className={styles.cbLabels} aria-hidden="true">
                        {monthShortLabels.map((lbl, mIdx) => {
                            const isPeak =
                                monthlyDaysOff[mIdx] > 0 &&
                                monthlyDaysOff[mIdx] === kpis.peakMonthDays;
                            return (
                                <span
                                    key={mIdx}
                                    className={isPeak ? styles.cbLabelPeak : undefined}
                                >
                                    {lbl.slice(0, 1)}
                                </span>
                            );
                        })}
                    </div>
                </div>
            )}

            {schoolHolidayMonthlyDays && (() => {
                const maxSchoolDays = Math.max(...schoolHolidayMonthlyDays, 1);
                const peakSchoolDays = Math.max(...schoolHolidayMonthlyDays, 0);
                return (
                    <>
                        <div className={styles.rpSecLabel}>{t.breakaway.schoolHolidays}</div>
                        <div className={styles.chartCard}>
                            <div className={styles.chartBars}>
                                {schoolHolidayMonthlyDays.map((count, mIdx) => {
                                    const pct = count === 0 ? 4 : Math.max(12, Math.round((count / maxSchoolDays) * 96));
                                    const isPeak = count > 0 && count === peakSchoolDays;
                                    return (
                                        <div
                                            key={mIdx}
                                            className={styles.cbCol}
                                            title={`${monthShortLabels[mIdx]}: ${format(t.breakaway.daysCount, { count })}`}
                                        >
                                            <span className={styles.cbVal}>{count}</span>
                                            <div
                                                className={[
                                                    styles.cbBar,
                                                    count === 0 && styles.empty,
                                                    isPeak && styles.peak,
                                                ]
                                                    .filter(Boolean)
                                                    .join(" ")}
                                                style={{
                                                    height: `${pct}%`,
                                                    ...(count > 0 ? { background: "var(--accent-4-main, var(--sch-de-bg))" } : {}),
                                                }}
                                            />
                                        </div>
                                    );
                                })}
                            </div>
                            <div className={styles.cbLabels} aria-hidden="true">
                                {monthShortLabels.map((lbl, mIdx) => {
                                    const isPeak =
                                        schoolHolidayMonthlyDays[mIdx] > 0 &&
                                        schoolHolidayMonthlyDays[mIdx] === peakSchoolDays;
                                    return (
                                        <span
                                            key={mIdx}
                                            className={isPeak ? styles.cbLabelPeak : undefined}
                                        >
                                            {lbl.slice(0, 1)}
                                        </span>
                                    );
                                })}
                            </div>
                        </div>
                    </>
                );
            })()}

            {(showPublicHolidays || typeof schoolHolidayDays === "number") && (
                <div className={styles.kpiGrid}>
                    {showPublicHolidays && (
                        <>
                            <div className={styles.kpiBox}>
                                <div className={styles.kpiNum}>{kpis.totalBreakDays}</div>
                                <div className={styles.kpiLabel}>{t.breakaway.totalBreakDays}</div>
                            </div>
                            <div className={styles.kpiBox}>
                                <div className={styles.kpiNum}>{kpis.totalBridgePtoDays}</div>
                                <div className={styles.kpiLabel}>{t.breakaway.bridgePtoDays}</div>
                            </div>
                            <div className={styles.kpiBox}>
                                <div className={styles.kpiNum}>
                                    {kpis.peakMonthDays > 0 ? monthShortLabels[kpis.peakMonthIndex] : "—"}
                                </div>
                                <div className={styles.kpiLabel}>
                                    {t.breakaway.peakMonth} ({format(t.breakaway.daysShort, { count: kpis.peakMonthDays })})
                                </div>
                            </div>
                            <div className={styles.kpiBox}>
                                <div className={styles.kpiNum}>
                                    {kpis.longestBreak ? format(t.breakaway.daysShort, { count: kpis.longestBreak.totalDays }) : "—"}
                                </div>
                                <div className={styles.kpiLabel}>{t.breakaway.longest} ({longestRangeLabel})</div>
                            </div>
                        </>
                    )}
                    {typeof schoolHolidayDays === "number" && (
                        <div className={styles.kpiBox}>
                            <div className={styles.kpiNum}>{schoolHolidayDays}</div>
                            <div className={styles.kpiLabel}>{t.breakaway.schoolHolidays}</div>
                        </div>
                    )}
                </div>
            )}

            {showPublicHolidays && (
                <div className={styles.tipCard}>
                    <div className={styles.tipHead}>{t.breakaway.bridgeEfficiencyTip}</div>
                    {kpis.totalBridgePtoDays > 0 ? (
                        <>
                            <div className={styles.tipTitle}>
                                {format(
                                    kpis.totalBridgePtoDays === 1
                                        ? t.breakaway.bridgeEfficiencyTitleSingle
                                        : t.breakaway.bridgeEfficiencyTitle,
                                    { bridge: kpis.totalBridgePtoDays, total: totalUnlockedByBridges },
                                )}
                            </div>
                            <div className={styles.tipBody}>
                                {format(t.breakaway.bridgeEfficiencyBody, {
                                    dates: `${bridgeDateList.join(", ")}${kpis.totalBridgePtoDays > bridgeDateList.length ? ", …" : ""}`,
                                    count: bridgeBreaks.length,
                                })}
                            </div>
                        </>
                    ) : (
                        <>
                            <div className={styles.tipTitle}>{t.breakaway.noBridgeDaysNeeded}</div>
                            <div className={styles.tipBody}>
                                {t.breakaway.noBridgeDaysBody}
                            </div>
                        </>
                    )}
                </div>
            )}
        </aside>
    );
};
