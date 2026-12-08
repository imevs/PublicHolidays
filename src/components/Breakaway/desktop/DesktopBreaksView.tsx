import React, { useMemo, useState } from "react";
import { ALLOW_ICS_DOWNLOAD } from "../../../config/edition.ts";
import type { CountryCode } from "../../../data/countryNames.ts";
import { getSubregionName } from "../../../data/subregionNames.ts";
import type { BreakawaySettingsResult } from "../../../hooks/useBreakawaySettings.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent } from "../../../types/index.ts";
import type { BreakOpportunity, BreakPlanResult } from "../../../utils/breakPlanner.ts";
import { exportCalendarToFile } from "../../../utils/generateICS.ts";
import { type DateString, UTCDate } from "../../../utils/UTCDate.ts";
import { CountryFlag, FlagStack } from "../CountryFlag.tsx";
import styles from "./DesktopBreaksView.module.css";
import {
    buildBreakICSEvents,
    formatCountryCodeLabel,
    formatDateRangeLabel,
    formatShortMonthDay,
    formatWeekdayShort,
    pickLocalizedHolidayName,
} from "./utils.ts";

export type BreaksLengthFilter = "all" | "gte4" | "bridge";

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
}) => {
    const { t, format, language, intlLocale } = useTranslation();
    const [internalLengthFilter, setInternalLengthFilter] = useState<BreaksLengthFilter>("all");
    const [internalCountryFilter, setInternalCountryFilter] = useState<CountryCode | "ALL">("ALL");

    const lengthFilter = controlledLengthFilter ?? internalLengthFilter;
    const setLengthFilter = onLengthFilterChange ?? setInternalLengthFilter;
    const countryFilter = controlledCountryFilter ?? internalCountryFilter;
    const setCountryFilter = onCountryFilterChange ?? setInternalCountryFilter;

    const effectiveCountryFilter =
        countryFilter !== "ALL" && selectedCountries.includes(countryFilter)
            ? countryFilter
            : "ALL";

    const filteredBreaks = useMemo(() => {
        return breakPlan.breaks.filter((brk) => {
            if (lengthFilter === "gte4" && brk.totalDays < 4) return false;
            if (lengthFilter === "bridge" && !brk.isBridge) return false;
            if (
                effectiveCountryFilter !== "ALL" &&
                !brk.countryCodes.includes(effectiveCountryFilter)
            ) {
                return false;
            }
            return true;
        });
    }, [breakPlan.breaks, lengthFilter, effectiveCountryFilter]);

    const naturalCount = filteredBreaks.filter((b) => !b.isBridge).length;
    const bridgeCount = filteredBreaks.filter((b) => b.isBridge).length;
    const maxBreakDays = filteredBreaks.reduce((max, b) => Math.max(max, b.totalDays), 0);
    const isFiltered = lengthFilter !== "all" || effectiveCountryFilter !== "ALL";
    const totalCount = breakPlan.breaks.length;
    const bannerHeading = (() => {
        const count = filteredBreaks.length;
        if (effectiveCountryFilter !== "ALL") {
            return format(
                count === 1 ? t.breakaway.longWeekendForCountry : t.breakaway.longWeekendsForCountry,
                { count, country: formatCountryCodeLabel(effectiveCountryFilter), year },
            );
        }
        if (selectedCountries.length === 1) {
            return format(
                count === 1 ? t.breakaway.longWeekendAcrossOneCountry : t.breakaway.longWeekendsAcrossOneCountry,
                { count, year },
            );
        }
        return format(
            count === 1 ? t.breakaway.longWeekendAcross : t.breakaway.longWeekendsAcross,
            { count, countries: selectedCountries.length, year },
        );
    })();

    const handleExportBreak = (brk: BreakOpportunity) => {
        const events = buildBreakICSEvents(
            brk,
            holidaysData,
            selectedCountries,
            settings.countrySubregions,
        );
        if (events.length === 0) return;
        exportCalendarToFile(events, `breakaway-${brk.startDate}-${brk.endDate}`);
    };

    return (
        <section className={styles.breaksMain} aria-label={format(t.breakaway.breaksRegionAria, { year })}>
            <div className={styles.breaksBanner}>
                <div>
                    <h3>{bannerHeading}</h3>
                    <p>
                        {format(t.breakaway.breaksSummaryLine, {
                            natural: naturalCount,
                            maxDays: Math.max(3, maxBreakDays),
                            bridge: bridgeCount,
                        })}
                        {isFiltered && totalCount !== filteredBreaks.length
                            ? ` · ${format(t.breakaway.breaksSummaryFiltered, {
                                count: filteredBreaks.length,
                                total: totalCount,
                            })}`
                            : ""}
                    </p>
                </div>
                <div className={styles.breaksBigNum}>{filteredBreaks.length}</div>
            </div>

            <div className={styles.breaksFilters}>
                <div className={styles.filterGroup} role="group" aria-label={t.breakaway.filterByLengthAria}>
                    <button
                        type="button"
                        className={`${styles.fPill} ${lengthFilter === "all" ? styles.active : ""}`}
                        aria-pressed={lengthFilter === "all"}
                        onClick={() => setLengthFilter("all")}
                    >
                        {t.breakaway.allLengths}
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

                <div className={styles.filterGroup} role="group" aria-label={t.breakaway.filterByCountryAria}>
                    <button
                        type="button"
                        className={`${styles.fPill} ${effectiveCountryFilter === "ALL" ? styles.active : ""}`}
                        aria-pressed={effectiveCountryFilter === "ALL"}
                        onClick={() => setCountryFilter("ALL")}
                    >
                        {t.breakaway.allCountries}
                    </button>
                    {selectedCountries.map((cc) => (
                        <button
                            key={cc}
                            type="button"
                            className={`${styles.fPill} ${effectiveCountryFilter === cc ? styles.active : ""}`}
                            aria-pressed={effectiveCountryFilter === cc}
                            onClick={() => setCountryFilter(cc)}
                        >
                            <CountryFlag countryCode={cc} size={12} decorative />
                            <span>{formatCountryCodeLabel(cc)}</span>
                        </button>
                    ))}
                </div>
            </div>

            {filteredBreaks.length === 0 ? (
                <div className={styles.emptyState}>
                    <strong>{t.breakaway.noBreaksFound}</strong>
                    <span>{t.breakaway.noBreaksHint}</span>
                    {(lengthFilter !== "all" || effectiveCountryFilter !== "ALL") && (
                        <button
                            type="button"
                            className={styles.fPill}
                            onClick={() => {
                                setLengthFilter("all");
                                setCountryFilter("ALL");
                            }}
                        >
                            {t.breakaway.resetFilters}
                        </button>
                    )}
                </div>
            ) : (
                <div className={styles.breaksGrid}>
                    {filteredBreaks.map((brk) => {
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
                                ? `${formatCountryCodeLabel(brk.countryCodes[0])} · ${getSubregionName(singleSubregion)}`
                                : brk.countryCodes.map(formatCountryCodeLabel).join(" · ");

                        return (
                            <article
                                key={brk.id}
                                className={`${styles.bCard} ${brk.isBridge ? styles.highlight : ""}`}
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
                                    <span className={styles.bLenBadge}>
                                        {format(t.breakaway.daysCount, { count: brk.totalDays })}
                                        {brk.isBridge
                                            ? ` · ${format(t.breakaway.bridgeCount, { count: brk.bridgeDaysCount })}`
                                            : ""}
                                    </span>
                                </div>

                                <div className={styles.bMid}>
                                    <FlagStack countries={brk.countryCodes} size={16} max={3} />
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
                                    <span className={styles.bCountryCodes}>{footerCodes}</span>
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
                    })}
                </div>
            )}
        </section>
    );
};

export interface BreaksAnalyticsPanelProps {
    year: number;
    breakPlan: BreakPlanResult;
    onCloseDrawer?: () => void;
}

export const BreaksAnalyticsPanel: React.FC<BreaksAnalyticsPanelProps> = ({
    year,
    breakPlan,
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

    const bridgeBreaks = useMemo(() => breaks.filter((b) => b.isBridge), [breaks]);
    const totalUnlockedByBridges = useMemo(
        () => bridgeBreaks.reduce((sum, b) => sum + b.totalDays, 0),
        [bridgeBreaks],
    );
    const bridgeDateList = useMemo(() => {
        const list: string[] = [];
        for (const b of bridgeBreaks) {
            for (const d of b.bridgeDates) {
                list.push(formatShortMonthDay(d, intlLocale));
            }
        }
        return list.slice(0, 5);
    }, [bridgeBreaks, intlLocale]);

    const longestRangeLabel = kpis.longestBreak
        ? formatDateRangeLabel(kpis.longestBreak.startDate, kpis.longestBreak.endDate, intlLocale)
        : "—";

    return (
        <aside className={styles.analyticsPanel} aria-label={format(t.breakaway.breakAnalyticsAria, { year })}>
            <div className={styles.analyticsHead}>
                <div>
                    <div className={styles.rpSecLabel}>{format(t.breakaway.yearAnalytics, { year })}</div>
                    <div className={styles.rpTitle}>{t.breakaway.daysOffByMonth}</div>
                    <div className={styles.rpSub}>
                        {t.breakaway.daysOffByMonthSub}
                    </div>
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

            <div className={styles.kpiGrid}>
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
            </div>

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
        </aside>
    );
};
