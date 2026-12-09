import React, { Fragment, useMemo, useState } from "react";
import type { CountryCode } from "../../../data/countryNames.ts";
import type { BreakawaySettingsResult } from "../../../hooks/useBreakawaySettings.ts";
import { getLocalizedHolidayName } from "../../../i18n/holidayNames.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent, HolidayWithCountry } from "../../../types/index.ts";
import type { BreakPlanResult } from "../../../utils/breakPlanner.ts";
import { getFlagEmoji } from "../../../utils/countryFlags.ts";
import {
    convertDayToEUFormat,
    DayIndexes,
    getDaysInMonth,
    getISOWeekNumber,
    isWeekend,
} from "../../../utils/dateUtils.ts";
import { type DateString, UTCDate } from "../../../utils/UTCDate.ts";
import styles from "./DesktopYearPlannerView.module.css";
import {
    buildFilteredEventsIndex,
    getDayEventsSummary,
    getSelectedCountryAccent,
    getWeekdayHeaders,
} from "./utils.ts";

export interface DesktopYearPlannerViewProps {
    currentDate: UTCDate;
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    settings: BreakawaySettingsResult;
    breakPlan: BreakPlanResult;
    selectedDateStr?: DateString;
    onSelectDate: (dateStr: DateString) => void;
    onOpenMonth?: (monthIndex: number) => void;
}

export const DesktopYearPlannerView: React.FC<DesktopYearPlannerViewProps> = ({
    currentDate,
    holidaysData,
    selectedCountries,
    settings,
    breakPlan,
    selectedDateStr,
    onSelectDate,
    onOpenMonth,
}) => {
    const { t, format, language, getMonthName } = useTranslation();
    const [alignByTop, setAlignByTop] = useState(false);
    const year = currentDate.getFullYear();

    const eventsByDate = useMemo(
        () =>
            buildFilteredEventsIndex(
                holidaysData,
                selectedCountries,
                settings.countrySubregions,
            ),
        [holidaysData, selectedCountries, settings.countrySubregions],
    );

    const weekdayHeaders = useMemo(
        () => getWeekdayHeaders(settings.weekStart, t.dates.weekdaysShort),
        [settings.weekStart, t.dates.weekdaysShort],
    );

    const { hasMultipleCountries, hasAnySchoolHolidays, hasAnyCustomEvents } = useMemo(() => {
        const countries = new Set<CountryCode>();
        let school = false;
        let custom = false;
        const yearPrefix = `${year}-`;
        for (const [dateStr, list] of eventsByDate.entries()) {
            if (!dateStr.startsWith(yearPrefix)) continue;
            for (const ev of list) {
                if (ev.kind === "other") {
                    custom = true;
                } else if (ev.type?.includes("School Holiday")) {
                    school = true;
                } else {
                    countries.add(ev.countryCode);
                }
            }
        }
        return {
            hasMultipleCountries: countries.size > 1 || selectedCountries.length > 1,
            hasAnySchoolHolidays: school,
            hasAnyCustomEvents: custom,
        };
    }, [eventsByDate, year, selectedCountries.length]);

    const monthMeta = useMemo(
        () =>
            Array.from({ length: 12 }, (_, month) => {
                const daysInMonth = getDaysInMonth(year, month);
                const firstDay = new UTCDate(`${year}-${String(month + 1).padStart(2, "0")}-01`);
                const offset = alignByTop
                    ? 0
                    : settings.weekStart === "sun"
                        ? firstDay.getDay()
                        : convertDayToEUFormat(firstDay.getDay()) - 1;
                return { month, daysInMonth, offset };
            }),
        [year, alignByTop, settings.weekStart],
    );

    const totalRows = Math.max(...monthMeta.map((m) => m.offset + m.daysInMonth));

    const getShortWeekday = (date: UTCDate): string => {
        const idx =
            settings.weekStart === "sun"
                ? date.getDay()
                : convertDayToEUFormat(date.getDay()) - 1;
        return Array.from(weekdayHeaders[idx] ?? "").slice(0, 2).join("");
    };

    const renderCell = (
        { month, daysInMonth, offset }: { month: number; daysInMonth: number; offset: number },
        rowIdx: number,
    ) => {
        const dayNum = rowIdx - offset + 1;
        if (dayNum < 1 || dayNum > daysInMonth) {
            return <td key={month} className={styles.plannerEmptyCell} aria-hidden="true" />;
        }

        const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}` as DateString;
        const date = new UTCDate(dateStr);
        const isMonday = date.getDay() === DayIndexes.Monday;
        const weekNumber = isMonday ? getISOWeekNumber(date) : null;
        const weekdayShort = alignByTop ? getShortWeekday(date) : "";

        const summary = getDayEventsSummary(
            dateStr,
            eventsByDate,
            breakPlan,
            selectedCountries,
            settings.primaryCountry,
            language,
        );

        const prevDateStr =
            dayNum > 1
                ? (`${year}-${String(month + 1).padStart(2, "0")}-${String(dayNum - 1).padStart(2, "0")}` as DateString)
                : null;
        const prevEvents = prevDateStr ? eventsByDate.get(prevDateStr) ?? [] : [];

        const shouldShowContinuation = (ev: CalendarEvent) => {
            if (dayNum === 1) return true;
            return !prevEvents.some(
                (p) =>
                    p.kind === ev.kind &&
                    p.name === ev.name &&
                    ("countryCode" in p && "countryCode" in ev
                        ? p.countryCode === ev.countryCode
                        : true),
            );
        };

        const publicHolidays = settings.layers.publicHolidays ? summary.publicHolidays : [];
        const rawPublicHolidays = settings.layers.publicHolidays ? summary.rawPublicHolidays : [];
        const schoolHolidays = settings.layers.schoolHolidays ? summary.schoolHolidays : [];
        const customEvents = summary.otherEvents;

        const visibleSchoolHolidays: HolidayWithCountry[] = [];
        const seenSchoolNames = new Set<string>();
        for (const sh of schoolHolidays) {
            if (!shouldShowContinuation(sh)) continue;
            const key = `${sh.countryCode}::${sh.name}`;
            if (!seenSchoolNames.has(key)) {
                seenSchoolNames.add(key);
                visibleSchoolHolidays.push(sh);
            }
        }

        const visibleCustomEvents = customEvents.filter((ev) => !ev.isRange || shouldShowContinuation(ev));
        const firstRangeEvent = customEvents.find((ev) => Boolean(ev.isRange));

        let cellLabel = "";
        if (publicHolidays.length > 0) {
            cellLabel = publicHolidays
                .map((group) => {
                    const flags = hasMultipleCountries
                        ? group.countryCodes.map((cc) => getFlagEmoji(cc)).join("") + " "
                        : "";
                    return `${flags}${group.displayName}`;
                })
                .join(", ");
        } else if (visibleCustomEvents.length > 0) {
            cellLabel = visibleCustomEvents
                .map((ev) => `${ev.icon ? ev.icon + " " : ""}${ev.name}`)
                .join(", ");
        } else if (visibleSchoolHolidays.length > 0) {
            cellLabel = visibleSchoolHolidays
                .map((sh) => {
                    const prefix = hasMultipleCountries ? `${getFlagEmoji(sh.countryCode)} ` : "";
                    return `${prefix}${getLocalizedHolidayName(sh.name, sh.countryCode, language)}`;
                })
                .join(", ");
        }

        const lwMeta = settings.layers.longWeekends
            ? breakPlan.longWeekendDateMap.get(dateStr)
            : undefined;
        const isBridge = Boolean(settings.layers.bridgeDays && lwMeta?.isBridge);
        const isWknd = isWeekend(date.getDay());
        const isToday = date.isToday();
        const isSelected = selectedDateStr === dateStr;

        const bgClass =
            rawPublicHolidays.length > 0
                ? styles.plannerHoliday
                : firstRangeEvent
                    ? styles.plannerRangeDay
                    : customEvents.length > 0
                        ? styles.plannerCustomEvent
                        : schoolHolidays.length > 0
                            ? styles.plannerSchoolHoliday
                            : lwMeta && !isWknd
                                ? styles.plannerLongWeekendBg
                                : isWknd
                                    ? styles.plannerWeekend
                                    : "";

        const schoolColorStyle =
            rawPublicHolidays.length === 0 &&
            customEvents.length === 0 &&
            schoolHolidays.length > 0
                ? ({
                    "--planner-school-accent": getSelectedCountryAccent(
                        schoolHolidays[0].countryCode,
                        selectedCountries,
                    ).schoolBg,
                } as React.CSSProperties)
                : undefined;

        const rangeColorStyle = firstRangeEvent?.color
            ? ({ "--planner-range-color": firstRangeEvent.color } as React.CSSProperties)
            : undefined;

        const cellStyle =
            schoolColorStyle || rangeColorStyle
                ? { ...schoolColorStyle, ...rangeColorStyle }
                : undefined;

        const cellClassName = [
            styles.plannerCell,
            bgClass,
            dayNum === 1 && offset > 0 ? styles.plannerMonthStartCell : "",
            lwMeta ? styles.plannerLongWeekend : "",
            isBridge ? styles.plannerBridge : "",
            isToday ? styles.plannerToday : "",
            isSelected ? styles.plannerSelected : "",
        ]
            .filter(Boolean)
            .join(" ");

        const tooltipParts: string[] = [];
        for (const group of publicHolidays) {
            tooltipParts.push(group.displayName);
        }
        for (const ev of customEvents) {
            tooltipParts.push(ev.icon ? `${ev.icon} ${ev.name}` : ev.name);
        }
        for (const sh of schoolHolidays) {
            tooltipParts.push(getLocalizedHolidayName(sh.name, sh.countryCode, language));
        }
        if (lwMeta) {
            tooltipParts.push(format(t.breakaway.daysCount, { count: lwMeta.totalDays }));
        }

        return (
            <td
                key={month}
                data-date={dateStr}
                data-month={month + 1}
                className={cellClassName}
                style={cellStyle}
                title={tooltipParts.join(" · ") || undefined}
                role="button"
                tabIndex={0}
                aria-label={dateStr}
                aria-selected={isSelected}
                onClick={() => onSelectDate(dateStr)}
                onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectDate(dateStr);
                    }
                }}
            >
                {cellLabel ? (
                    <div className={styles.plannerCellCenter}>
                        <div className={styles.plannerCellWithLabel}>
                            <span className={styles.plannerDayNum}>{dayNum}</span>
                            {alignByTop && <span className={styles.plannerWeekday}>{weekdayShort}</span>}
                            <span className={styles.plannerEventLabel}>{cellLabel}</span>
                        </div>
                    </div>
                ) : (
                    <div className={styles.plannerCellInner}>
                        <span className={styles.plannerDayNum}>{dayNum}</span>
                        {alignByTop && <span className={styles.plannerWeekday}>{weekdayShort}</span>}
                        {weekNumber !== null && (
                            <span className={styles.plannerWeekNum}>{weekNumber}</span>
                        )}
                    </div>
                )}
            </td>
        );
    };

    return (
        <section className={styles.plannerSection} aria-label={format(t.calendarGrid.plannerRegionAria, { year })}>
            <style media="print">{"@page { size: A4 landscape; margin: 6mm; }"}</style>

            <div className={styles.plannerHeader}>
                <div className={styles.plannerTitleGroup}>
                    <h2 className={styles.plannerYearHeading}>{year}</h2>
                    <div className={styles.plannerLegend}>
                        {settings.layers.publicHolidays && (
                            <span className={styles.plannerLegendItem}>
                                <span className={`${styles.plannerLegendSwatch} ${styles.plannerHoliday}`} aria-hidden="true" />
                                <span>{t.calendarGrid.legendHoliday}</span>
                            </span>
                        )}
                        {settings.layers.schoolHolidays && hasAnySchoolHolidays && (
                            <span className={styles.plannerLegendItem}>
                                <span className={`${styles.plannerLegendSwatch} ${styles.plannerSchoolHoliday}`} aria-hidden="true" />
                                <span>{t.calendarGrid.legendSchoolHoliday}</span>
                            </span>
                        )}
                        {settings.layers.longWeekends && (
                            <span className={styles.plannerLegendItem}>
                                <span className={`${styles.plannerLegendSwatch} ${styles.plannerLongWeekendSwatch}`} aria-hidden="true" />
                                <span>{t.breakaway.longWeekend}</span>
                            </span>
                        )}
                        {hasAnyCustomEvents && (
                            <span className={styles.plannerLegendItem}>
                                <span className={`${styles.plannerLegendSwatch} ${styles.plannerCustomEvent}`} aria-hidden="true" />
                                <span>{t.breakaway.custom}</span>
                            </span>
                        )}
                        <span className={styles.plannerLegendItem}>
                            <span className={`${styles.plannerLegendSwatch} ${styles.plannerWeekend}`} aria-hidden="true" />
                            <span>{t.calendarGrid.legendWeekend}</span>
                        </span>
                    </div>
                </div>

                <div className={styles.plannerActions}>
                    <label className={styles.plannerAlignToggle}>
                        <input
                            type="checkbox"
                            checked={alignByTop}
                            onChange={(e) => setAlignByTop(e.target.checked)}
                        />
                        <span>{t.calendarGrid.alignByTop}</span>
                    </label>

                    <button
                        type="button"
                        className={styles.printBtn}
                        onClick={() => window.print()}
                    >
                        <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            aria-hidden="true"
                        >
                            <path d="M6 9V2h12v7" />
                            <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                            <rect x="6" y="14" width="12" height="8" />
                        </svg>
                        <span>{t.breakaway.print}</span>
                    </button>
                </div>
            </div>

            <div className={styles.plannerWrapper}>
                <table
                    className={styles.plannerTable}
                    data-align-by-top={alignByTop ? "true" : undefined}
                >
                    <thead>
                        <tr>
                            {Array.from({ length: 12 }, (_, month) => (
                                <th key={month} scope="col" className={styles.plannerMonthHeader}>
                                    {onOpenMonth ? (
                                        <button
                                            type="button"
                                            className={styles.plannerMonthBtn}
                                            title={t.calendarGrid.clickToSwitchMonthView}
                                            onClick={() => onOpenMonth(month)}
                                        >
                                            {getMonthName(month)}
                                        </button>
                                    ) : (
                                        <span className={styles.plannerMonthLabel}>{getMonthName(month)}</span>
                                    )}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {Array.from({ length: totalRows }, (_, rowIdx) => (
                            <Fragment key={rowIdx}>
                                <tr>
                                    {monthMeta.map((meta) => renderCell(meta, rowIdx))}
                                </tr>
                                {!alignByTop && rowIdx % 7 === 6 && rowIdx < totalRows - 1 && (
                                    <tr className={styles.plannerWeekGapRow} aria-hidden="true">
                                        <td colSpan={12} className={styles.plannerWeekGapCell} />
                                    </tr>
                                )}
                            </Fragment>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
};

export default DesktopYearPlannerView;
