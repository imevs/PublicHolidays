import React, { Fragment, useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router";
import { CalendarDay as CalendarDayType, CalendarMode, HolidayWithCountry, OtherEvent } from "../../types/index.ts";
import { buildCountryBreaksHref } from "../Breakaway/buildCountryBreaksHref.ts";
import { type DateString, UTCDate } from "../../utils/UTCDate.ts";
import { convertDayToEUFormat, formatDateString, getDaysInMonth } from "../../utils/dateUtils.ts";
import { Description } from "../../data/holidays_descriptions/all.ts";
import { useTranslation } from "../../i18n/useTranslation.ts";
import { getFlagEmoji } from "../../utils/countryFlags.ts";
import { getLocalizedHolidayName } from "../../i18n/holidayNames.ts";
import { countryNames, CountryCode } from "../../data/countryNames.ts";
import { getSubregionName } from "../../data/subregionNames.ts";
import { LONG_HOLIDAY_PALETTE } from "../../utils/longHolidayColors.ts";
import { useIsBookTheme } from "./useIsBookTheme.ts";
import styles from "./MonthCountriesView.module.css";

interface MonthCountriesViewProps {
    shouldAnimate?: boolean;
    selectedDays: CalendarDayType[];
    selectedCountries?: CountryCode[];
    currentDate: UTCDate;
    dateForPopup: UTCDate | null;
    setDateForPopup: (date: UTCDate) => void;
    setSelectedDay?: (date: UTCDate | null, filter?: { countryCode: CountryCode; subregion?: string }) => void;
    onSelectEvent?: (date: UTCDate, event: OtherEvent) => void;
    isEditable: boolean;
    countryData: Record<string, Description>;
    onModeChange: (mode: CalendarMode, month: number) => void;
    highlightLongHolidays?: boolean;
    showSchoolHolidays?: boolean;
}

function getPublicHolidaySpanKey(h: HolidayWithCountry): string {
    const category = h.type?.includes("School Holiday") ? "school" : "public";
    return `${h.countryCode}|${h.subregion ?? ""}|${category}|${h.rangeStart ?? ""}|${h.endDate ?? ""}|${h.name}|${h.localName ?? ""}`;
}

function getCustomEventSpanKey(ev: OtherEvent): string {
    return `other|${ev.rangeStart ?? ""}|${ev.name}`;
}

function computeSpans<T>(
    eventsPerDay: T[][],
    getKey: (item: T) => string,
): { item: T; spanDays: number }[][] {
    const keySets = eventsPerDay.map(dayEvents => new Set(dayEvents.map(getKey)));
    return eventsPerDay.map((dayEvents, dayIdx) => {
        const result: { item: T; spanDays: number }[] = [];
        const seenInDay = new Set<string>();
        for (const item of dayEvents) {
            const key = getKey(item);
            if (seenInDay.has(key)) continue;
            seenInDay.add(key);
            if (dayIdx > 0 && keySets[dayIdx - 1].has(key)) {
                continue; // continuation of a span that started on an earlier day
            }
            let spanDays = 1;
            while (dayIdx + spanDays < eventsPerDay.length && keySets[dayIdx + spanDays].has(key)) {
                spanDays++;
            }
            result.push({ item, spanDays });
        }
        return result;
    });
}

export const MonthCountriesView: React.FC<MonthCountriesViewProps> = ({
    shouldAnimate = false,
    selectedDays,
    selectedCountries = [],
    currentDate,
    setDateForPopup,
    setSelectedDay,
    onSelectEvent,
    isEditable,
    onModeChange,
    highlightLongHolidays = false,
    showSchoolHolidays = false,
}) => {
    const { t, getCountryName, getMonthName, language, format } = useTranslation();
    const navigate = useNavigate();
    const isBookTheme = useIsBookTheme();
    const [isFlipped, setIsFlipped] = useState(false);
    const [showSingleDayDescriptions, setShowSingleDayDescriptions] = useState(false);
    const prevDateRef = useRef(currentDate);

    useEffect(() => {
        if (shouldAnimate && isBookTheme && prevDateRef.current.getFullYear() !== currentDate.getFullYear()) {
            setIsFlipped(true);
            const timer = setTimeout(() => setIsFlipped(false), 400);
            prevDateRef.current = currentDate;
            return () => clearTimeout(timer);
        }
        prevDateRef.current = currentDate;
    }, [currentDate, shouldAnimate, isBookTheme]);

    const year = currentDate.getFullYear();

    // Build map from selectedDays
    const daysMap = new Map<string, CalendarDayType>();
    for (const d of selectedDays) {
        daysMap.set(formatDateString(d.date), d);
    }

    // Generate all 12 months and all days (365/366) for the year
    const yearMonths: { month: number; daysInMonth: number }[] = [];
    const yearDays: (CalendarDayType & { monthIndex: number })[] = [];
    const today = new UTCDate();

    for (let m = 0; m < 12; m++) {
        const daysInMonth = getDaysInMonth(year, m);
        yearMonths.push({ month: m, daysInMonth });
        for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
            const dateStr = `${year}-${String(m + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}` as DateString;
            const existing = daysMap.get(dateStr);
            if (existing) {
                yearDays.push({ ...existing, monthIndex: m });
            } else {
                const date = new UTCDate(dateStr);
                yearDays.push({
                    date,
                    isCurrentYear: date.getFullYear() === today.getFullYear(),
                    isCurrentMonth: date.getMonth() === today.getMonth(),
                    isSideMonth: false,
                    isToday:
                        date.getFullYear() === today.getFullYear() &&
                        date.getMonth() === today.getMonth() &&
                        date.getDate() === today.getDate(),
                    isWeekend: date.getDay() === 0 || date.getDay() === 6,
                    events: [],
                    dayNumber: dayNum,
                    monthIndex: m,
                });
            }
        }
    }

    // Effective countries list
    let effectiveCountries = selectedCountries;
    if (!effectiveCountries || effectiveCountries.length === 0) {
        const setOfCodes = new Set<CountryCode>();
        for (const d of selectedDays) {
            for (const e of d.events) {
                if (e.kind === "publicHoliday" && e.countryCode) {
                    setOfCodes.add(e.countryCode);
                }
            }
        }
        effectiveCountries = Array.from(setOfCodes);
    }
    effectiveCountries = [...effectiveCountries].sort((a, b) =>
        getCountryName(a, countryNames[a]).localeCompare(getCountryName(b, countryNames[b]))
    );

    const hasCustomEvents = isEditable || yearDays.some(d => d.events.some(e => e.kind === "other"));
    const customEventsPerDay = yearDays.map(day => day.events.filter((e): e is OtherEvent => e.kind === "other"));
    const spannedCustomPerDay = computeSpans(customEventsPerDay, getCustomEventSpanKey);

    const getSchoolHolidaySummary = (holidaysPerDay: HolidayWithCountry[][]): { summary: string; detail: string } => {
        interface SchoolOccurrence {
            name: string;
            note: string;
            days: Set<number>;
            minDayIdx: number;
            maxDayIdx: number;
        }
        const occurrences = new Map<string, SchoolOccurrence>();
        for (let dayIdx = 0; dayIdx < holidaysPerDay.length; dayIdx++) {
            for (const h of holidaysPerDay[dayIdx]) {
                if (!h.type?.includes("School Holiday")) continue;
                const key = `${h.name}|${h.rangeStart ?? h.date}|${h.endDate ?? h.date}|${h.localName ?? ""}`;
                let occ = occurrences.get(key);
                if (!occ) {
                    occ = {
                        name: h.name,
                        note: h.localName && h.localName !== h.name ? h.localName.trim() : "",
                        days: new Set<number>(),
                        minDayIdx: dayIdx,
                        maxDayIdx: dayIdx,
                    };
                    occurrences.set(key, occ);
                }
                occ.days.add(dayIdx);
                if (dayIdx < occ.minDayIdx) occ.minDayIdx = dayIdx;
                if (dayIdx > occ.maxDayIdx) occ.maxDayIdx = dayIdx;
            }
        }

        if (occurrences.size === 0) {
            return { summary: "", detail: "" };
        }

        const byName = new Map<string, SchoolOccurrence[]>();
        for (const occ of occurrences.values()) {
            let list = byName.get(occ.name);
            if (!list) {
                list = [];
                byName.set(occ.name, list);
            }
            list.push(occ);
        }

        const baseDays = new Set<number>();
        const variantClusters: { label: string; days: Set<number> }[][] = [];

        for (const group of byName.values()) {
            group.sort((a, b) => a.minDayIdx - b.minDayIdx);
            const clusters: { items: SchoolOccurrence[]; maxDayIdx: number }[] = [];
            for (const occ of group) {
                const lastCluster = clusters[clusters.length - 1];
                if (!lastCluster || occ.minDayIdx - lastCluster.maxDayIdx > 60) {
                    clusters.push({ items: [occ], maxDayIdx: occ.maxDayIdx });
                } else {
                    lastCluster.items.push(occ);
                    if (occ.maxDayIdx > lastCluster.maxDayIdx) {
                        lastCluster.maxDayIdx = occ.maxDayIdx;
                    }
                }
            }

            for (const cluster of clusters) {
                if (cluster.items.length > 1 && new Set(cluster.items.map(i => i.note)).size > 1) {
                    const mergedByLabel = new Map<string, Set<number>>();
                    for (const item of cluster.items) {
                        const label = item.note || item.name;
                        let set = mergedByLabel.get(label);
                        if (!set) {
                            set = new Set<number>();
                            mergedByLabel.set(label, set);
                        }
                        for (const d of item.days) set.add(d);
                    }
                    variantClusters.push(
                        Array.from(mergedByLabel.entries()).map(([label, days]) => ({ label, days }))
                    );
                } else {
                    for (const item of cluster.items) {
                        for (const d of item.days) baseDays.add(d);
                    }
                }
            }
        }

        const countExtraDays = (days: Set<number>): number => {
            let c = 0;
            for (const d of days) if (!baseDays.has(d)) c++;
            return c;
        };

        let minDays = baseDays.size;
        let maxDays = baseDays.size;
        if (variantClusters.length > 0) {
            let minExtra = 0;
            let maxExtra = 0;
            for (const variants of variantClusters) {
                const extras = variants.map(v => countExtraDays(v.days));
                minExtra += Math.min(...extras);
                maxExtra += Math.max(...extras);
            }
            minDays = baseDays.size + minExtra;
            maxDays = baseDays.size + maxExtra;
        }

        const daysParam = minDays === maxDays ? minDays : `${minDays}–${maxDays}`;
        const summary = maxDays > 0 ? format(t.calendarGrid.schoolHolidaysCount, { days: daysParam }) : "";

        let detail = "";
        if (
            variantClusters.length === 1 &&
            variantClusters[0].length <= 6 &&
            variantClusters[0].every(v => !v.label.startsWith("Regions:"))
        ) {
            detail = variantClusters[0]
                .map(v => {
                    const vTotal = baseDays.size + countExtraDays(v.days);
                    const daysUnit = format(t.calendarGrid.schoolHolidaysCount, { days: vTotal }).replace(/^.*:\s*/, "");
                    return `${v.label}: ${daysUnit}`;
                })
                .join("; ");
        }

        return { summary, detail };
    };

    const countryRows = effectiveCountries.map((countryCode, countryIndex) => {
        const paletteIdx = selectedCountries.indexOf(countryCode);
        const countryColor = LONG_HOLIDAY_PALETTE[(paletteIdx >= 0 ? paletteIdx : countryIndex) % LONG_HOLIDAY_PALETTE.length];
        const countryHolidaysPerDay = yearDays.map(day =>
            day.events.filter((e): e is HolidayWithCountry => e.kind === "publicHoliday" && e.countryCode === countryCode && !e.subregion)
        );
        const spannedPerDay = computeSpans(countryHolidaysPerDay, getPublicHolidaySpanKey);
        let rowSummary = "";
        let rowSummaryDetail = "";
        if (showSchoolHolidays) {
            const schoolSummary = getSchoolHolidaySummary(countryHolidaysPerDay);
            rowSummary = schoolSummary.summary;
            rowSummaryDetail = schoolSummary.detail;
        } else {
            const extraDaysOff = countryHolidaysPerDay.filter((dayHolidays, idx) =>
                !yearDays[idx].isWeekend && dayHolidays.some(h => !h.type?.includes("School Holiday"))
            ).length;
            rowSummary = extraDaysOff > 0 ? format(t.calendarGrid.extraDaysOffCount, { days: extraDaysOff }) : "";
        }

        const subregions: string[] = [];
        if (showSchoolHolidays) {
            const subregionSet = new Set<string>();
            for (const day of yearDays) {
                for (const e of day.events) {
                    if (e.kind === "publicHoliday" && e.countryCode === countryCode && e.subregion) {
                        subregionSet.add(e.subregion);
                    }
                }
            }
            subregions.push(...Array.from(subregionSet).sort((a, b) => getSubregionName(a).localeCompare(getSubregionName(b))));
        }

        const subregionRows = subregions.map(subregion => {
            const subregionHolidaysPerDay = yearDays.map(day =>
                day.events.filter((e): e is HolidayWithCountry =>
                    e.kind === "publicHoliday" && e.countryCode === countryCode && e.subregion === subregion
                )
            );
            const subSchoolSummary = getSchoolHolidaySummary(subregionHolidaysPerDay);
            return {
                subregion,
                holidaysPerDay: subregionHolidaysPerDay,
                spannedPerDay: computeSpans(subregionHolidaysPerDay, getPublicHolidaySpanKey),
                rowSummary: subSchoolSummary.summary,
                rowSummaryDetail: subSchoolSummary.detail,
            };
        });

        return {
            countryCode,
            countryColor,
            countryHolidaysPerDay,
            spannedPerDay,
            rowSummary,
            rowSummaryDetail,
            subregionRows,
        };
    });
    const hasAnyRowSummary = countryRows.some(
        row => row.rowSummary !== "" || row.subregionRows.some(sub => sub.rowSummary !== "")
    );

    const renderHolidayCells = (
        countryCode: CountryCode,
        countryColor: string,
        holidaysPerDay: HolidayWithCountry[][],
        spannedPerDay: { item: HolidayWithCountry; spanDays: number }[][],
        subregion?: string,
    ) => yearDays.map((day, dayIdx) => {
        const dateStr = formatDateString(day.date);
        const isMonthStart = day.dayNumber === 1 && day.monthIndex > 0;
        const dayHolidays = holidaysPerDay[dayIdx];
        const visibleSpans = spannedPerDay[dayIdx];
        const isOnlySchoolHoliday = dayHolidays.length > 0 && dayHolidays.every(h => h.type?.includes("School Holiday"));
        const isCountryLongHoliday = !subregion && Boolean(highlightLongHolidays && day.longHolidayCountries?.includes(countryCode));

        const holidayNamesList = dayHolidays.map(h => getLocalizedHolidayName(h.name, h.countryCode, language)).join(", ");
        const longHolidayText = isCountryLongHoliday ? format(t.calendarGrid.longHolidayTooltip, { country: getCountryName(countryCode, countryNames[countryCode]), days: day.longHolidayDays ?? 3 }) : "";
        const tooltipTitle = [holidayNamesList, longHolidayText].filter(Boolean).join(" • ");

        const cellClassName = [
            styles.dayCell,
            isMonthStart ? styles.monthStartCell : "",
            day.isWeekend ? styles.weekendCell : "",
            day.isToday ? styles.todayCell : "",
            dayHolidays.length > 0 ? (isOnlySchoolHoliday ? styles.schoolHolidayCell : styles.holidayCell) : "",
            isCountryLongHoliday ? styles.longHolidayCell : "",
        ].filter(Boolean).join(" ");

        return (
            <td
                key={dateStr}
                data-date={dateStr}
                data-country={countryCode}
                {...(subregion ? { "data-subregion": subregion } : {})}
                className={cellClassName}
                style={isCountryLongHoliday ? ({ "--long-holiday-color": countryColor } as React.CSSProperties) : undefined}
                title={tooltipTitle || undefined}
                onClick={dayHolidays.length > 0 && setSelectedDay ? () => setSelectedDay(day.date, { countryCode, subregion }) : undefined}
            >
                {visibleSpans.map(({ item: holiday, spanDays }, hIdx) => {
                    const isSchool = holiday.type?.includes("School Holiday") === true;
                    const isMultiDay = spanDays > 1;
                    const localizedName = getLocalizedHolidayName(holiday.name, holiday.countryCode, language);
                    const badgeTitle =
                        isSchool && holiday.localName && holiday.localName !== holiday.name && !holiday.localName.startsWith("Regions:")
                            ? `${localizedName} (${holiday.localName})`
                            : localizedName;
                    if (spanDays === 1 && !showSingleDayDescriptions) {
                        return (
                            <div
                                key={hIdx}
                                data-span-days={1}
                                className={`${styles.singleDayMarker} ${isSchool ? styles.schoolHolidayBadge : ""}`}
                                title={badgeTitle}
                                aria-label={badgeTitle}
                            />
                        );
                    }
                    return (
                        <div
                            key={hIdx}
                            data-span-days={spanDays}
                            className={[
                                styles.holidayBadge,
                                isMultiDay ? styles.holidayBadgeSpan : "",
                                isSchool ? styles.schoolHolidayBadge : "",
                                isSchool && isMultiDay ? styles.schoolHolidaySpan : "",
                            ].filter(Boolean).join(" ")}
                            style={isMultiDay ? ({ "--span-days": spanDays } as React.CSSProperties) : undefined}
                            title={badgeTitle}
                        >
                            {localizedName}
                        </div>
                    );
                })}
            </td>
        );
    });

    return (
        <div className={`${styles.monthCountriesContainer} ${isFlipped ? styles.pageFlipAnim : ""}`}>
            <div className={styles.viewTopBar}>
                <h2 className={styles.yearHeading}>{year}</h2>
                <label className={styles.singleDayToggle}>
                    <input
                        type="checkbox"
                        checked={showSingleDayDescriptions}
                        onChange={(e) => setShowSingleDayDescriptions(e.target.checked)}
                    />
                    <span>{t.calendarGrid.showSingleDayHolidayNames}</span>
                </label>
            </div>
            <div
                tabIndex={0}
                role="region"
                aria-label={`${year} ${t.actionButtons.monthCountriesView}`}
                className={styles.tableWrapper}
            >
                <table
                    className={[
                        styles.matrixTable,
                        hasAnyRowSummary ? styles.withRowSummary : "",
                        showSingleDayDescriptions ? styles.showDescriptions : "",
                    ].filter(Boolean).join(" ")}
                >
                    <thead>
                        <tr>
                            <th scope="col" rowSpan={2} className={styles.stickyCornerCell}>
                                {t.countryFilter.selectCountries}
                            </th>
                            {yearMonths.map(({ month: m, daysInMonth: span }) => (
                                <th
                                    key={m}
                                    scope="colgroup"
                                    colSpan={span}
                                    data-month={m + 1}
                                    className={`${styles.monthGroupHeader} ${m > 0 ? styles.monthStartCell : ""}`}
                                >
                                    <button
                                        type="button"
                                        className={styles.monthGroupBtn}
                                        title={t.calendarGrid.clickToSwitchMonthView}
                                        onClick={() => onModeChange("month", m)}
                                    >
                                        {getMonthName(m)}
                                    </button>
                                </th>
                            ))}
                        </tr>
                        <tr>
                            {yearDays.map(day => {
                                const dateStr = formatDateString(day.date);
                                const weekdayShort = t.dates.weekdaysShort[convertDayToEUFormat(day.date.getDay()) - 1];
                                const isMonthStart = day.dayNumber === 1 && day.monthIndex > 0;
                                return (
                                    <th
                                        key={dateStr}
                                        scope="col"
                                        className={`${styles.dayColumnHeader} ${day.isWeekend ? styles.weekendHeader : ""} ${day.isToday ? styles.todayHeader : ""} ${isMonthStart ? styles.monthStartCell : ""}`}
                                        data-day={day.dayNumber}
                                        data-date={dateStr}
                                    >
                                        <div className={styles.weekdayLabel}>{weekdayShort}</div>
                                        <div className={styles.dayNumberLabel}>{day.dayNumber}</div>
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody>
                        {countryRows.map(({ countryCode, countryColor, countryHolidaysPerDay, spannedPerDay, rowSummary, rowSummaryDetail, subregionRows }) => {
                            const countryDisplayName = getCountryName(countryCode, countryNames[countryCode]);
                            const summaryWithDetail = rowSummaryDetail ? `${rowSummary} (${rowSummaryDetail})` : rowSummary;
                            const rowHeaderTitle = rowSummary
                                ? `${countryDisplayName} — ${summaryWithDetail}`
                                : countryDisplayName;
                            const countryHref = buildCountryBreaksHref(countryCode, year, window.location.hash);
                            const countryLinkLabel = format(t.calendarGrid.viewCountryHolidays, { country: countryDisplayName });

                            return (
                                <Fragment key={countryCode}>
                                    <tr data-country={countryCode} className={styles.countryRow}>
                                        <th scope="row" className={styles.countryRowHeader} title={rowHeaderTitle}>
                                            <a
                                                href={countryHref}
                                                className={styles.countryHeaderLink}
                                                aria-label={countryLinkLabel}
                                                title={countryLinkLabel}
                                                onClick={(e) => {
                                                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                                                        return;
                                                    }
                                                    e.preventDefault();
                                                    sessionStorage.setItem("skipMonthScroll", "1");
                                                    const nextHref = buildCountryBreaksHref(countryCode, year, window.location.hash);
                                                    const hashIdx = nextHref.indexOf("#");
                                                    if (hashIdx >= 0) {
                                                        window.location.hash = nextHref.slice(hashIdx);
                                                    }
                                                    navigate(nextHref);
                                                }}
                                            >
                                                <span className={styles.countryFlag}>{getFlagEmoji(countryCode)}</span>{" "}
                                                <span className={styles.countryName}>{countryDisplayName}</span>
                                            </a>
                                            {rowSummary && (
                                                <div className={styles.countrySummaryHint}>{rowSummary}</div>
                                            )}
                                        </th>
                                        {renderHolidayCells(countryCode, countryColor, countryHolidaysPerDay, spannedPerDay)}
                                    </tr>
                                    {subregionRows.map(({ subregion, holidaysPerDay: subHolidaysPerDay, spannedPerDay: subSpannedPerDay, rowSummary: subRowSummary, rowSummaryDetail: subRowSummaryDetail }) => {
                                        const subregionDisplayName = getSubregionName(subregion);
                                        const subSummaryWithDetail = subRowSummaryDetail
                                            ? `${subRowSummary} (${subRowSummaryDetail})`
                                            : subRowSummary;
                                        const subRowHeaderTitle = subRowSummary
                                            ? `${countryDisplayName} (${subregionDisplayName}) — ${subSummaryWithDetail}`
                                            : `${countryDisplayName} (${subregionDisplayName})`;
                                        return (
                                            <tr
                                                key={`${countryCode}-${subregion}`}
                                                data-country={countryCode}
                                                data-subregion={subregion}
                                                className={`${styles.countryRow} ${styles.subregionRow}`}
                                            >
                                                <th
                                                    scope="row"
                                                    className={`${styles.countryRowHeader} ${styles.subregionRowHeader}`}
                                                    title={subRowHeaderTitle}
                                                >
                                                    <div className={styles.countryHeaderMain}>
                                                        <span className={styles.subregionName}>{subregionDisplayName}</span>
                                                    </div>
                                                    {subRowSummary && (
                                                        <div className={styles.countrySummaryHint}>{subRowSummary}</div>
                                                    )}
                                                </th>
                                                {renderHolidayCells(countryCode, countryColor, subHolidaysPerDay, subSpannedPerDay, subregion)}
                                            </tr>
                                        );
                                    })}
                                </Fragment>
                            );
                        })}
                        {hasCustomEvents && (
                            <tr key="custom-events" data-country="custom" className={styles.countryRow}>
                                <th scope="row" className={styles.countryRowHeader}>
                                    <div className={styles.countryHeaderMain}>
                                        <span className={styles.countryFlag}>✏️</span>{" "}
                                        <span className={styles.countryName}>{t.app.navCustomEvents}</span>
                                    </div>
                                </th>
                                {yearDays.map((day, dayIdx) => {
                                    const dateStr = formatDateString(day.date);
                                    const isMonthStart = day.dayNumber === 1 && day.monthIndex > 0;
                                    const visibleSpans = spannedCustomPerDay[dayIdx];
                                    return (
                                        <td
                                            key={dateStr}
                                            data-date={dateStr}
                                            data-country="custom"
                                            className={`${styles.dayCell} ${isMonthStart ? styles.monthStartCell : ""} ${day.isWeekend ? styles.weekendCell : ""} ${day.isToday ? styles.todayCell : ""}`}
                                            onClick={isEditable ? () => setDateForPopup(day.date) : undefined}
                                        >
                                            {visibleSpans.map(({ item: ev, spanDays }, evIdx) => {
                                                const isMultiDay = spanDays > 1;
                                                if (spanDays === 1 && !showSingleDayDescriptions) {
                                                    return (
                                                        <div
                                                            key={evIdx}
                                                            data-span-days={1}
                                                            className={styles.singleDayMarker}
                                                            style={ev.color ? ({ background: ev.color } as React.CSSProperties) : undefined}
                                                            title={ev.name}
                                                            aria-label={ev.name}
                                                            onClick={(e) => {
                                                                if (onSelectEvent) {
                                                                    e.stopPropagation();
                                                                    onSelectEvent(day.date, ev);
                                                                }
                                                            }}
                                                        >
                                                            {ev.icon || "•"}
                                                        </div>
                                                    );
                                                }
                                                return (
                                                    <div
                                                        key={evIdx}
                                                        data-span-days={spanDays}
                                                        className={`${styles.holidayBadge} ${isMultiDay ? styles.holidayBadgeSpan : ""}`}
                                                        style={{
                                                            ...(isMultiDay ? { "--span-days": spanDays } : {}),
                                                            ...(ev.color ? { background: ev.color } : {}),
                                                        } as React.CSSProperties}
                                                        title={ev.name}
                                                        onClick={(e) => {
                                                            if (onSelectEvent) {
                                                                e.stopPropagation();
                                                                onSelectEvent(day.date, ev);
                                                            }
                                                        }}
                                                    >
                                                        {ev.icon} {ev.name}
                                                    </div>
                                                );
                                            })}
                                        </td>
                                    );
                                })}
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};
