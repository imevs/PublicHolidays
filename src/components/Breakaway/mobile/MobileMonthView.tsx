import React, { useMemo } from "react";
import type { CountryCode } from "../../../data/countryNames.ts";
import { getSubregionName } from "../../../data/subregionNames.ts";
import type { CalendarLayers, WeekStart } from "../../../hooks/useBreakawaySettings.ts";
import { getLocalizedHolidayName } from "../../../i18n/holidayNames.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent, HolidayWithCountry, OtherEvent } from "../../../types/index.ts";
import {
    buildMonthGridDates,
    computeBreaksForYear,
    computeSchoolHolidayBarsForWeek,
    filterHolidaysBySubregion,
    type BreakOpportunity,
} from "../../../utils/breakPlanner.ts";
import { formatDateString, isWeekend } from "../../../utils/dateUtils.ts";
import { type DateString, UTCDate } from "../../../utils/UTCDate.ts";
import { CountryFlag, FlagStack } from "../CountryFlag.tsx";
import styles from "./MobileMonthView.module.css";
import {
    formatCompactDateRange,
    formatDateRangeTitle,
    formatMonthYear,
    formatShortDate,
    getOrderedWeekdays,
    getSelectedCountryAccent,
    isCustomEvent,
    isPublicHolidayEvent,
    isSchoolHolidayEvent,
} from "./mobileUtils.ts";

export interface MobileMonthViewProps {
    currentDate: UTCDate;
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    primaryCountry: CountryCode;
    countrySubregions: Readonly<Record<string, string>>;
    weekStart: WeekStart;
    layers: CalendarLayers;
    onBackToYear: () => void;
    onNavigateMonth: (delta: number) => void;
    onToday: () => void;
    onOpenSearch: () => void;
    onOpenLayers: () => void;
    onOpenCountries: () => void;
    onSelectDate: (date: DateString, breakOpp?: BreakOpportunity | null) => void;
}

interface WeekCapsuleSpan {
    breakId: string;
    startCol: number; // 0..6
    endCol: number;   // 0..6
    openLeft: boolean;
    openRight: boolean;
    totalDays: number;
    showTag: boolean;
}

interface AgendaItem {
    id: string;
    sortDate: DateString;
    dateLabel: string;
    title: string;
    subtitle: string;
    countries: CountryCode[];
    kind: "lw" | "pub" | "sch";
    breakOpp?: BreakOpportunity;
}

export const MobileMonthView: React.FC<MobileMonthViewProps> = ({
    currentDate,
    holidaysData,
    selectedCountries,
    primaryCountry,
    countrySubregions,
    weekStart,
    layers,
    onBackToYear,
    onNavigateMonth,
    onToday,
    onOpenSearch,
    onOpenLayers,
    onOpenCountries,
    onSelectDate,
}) => {
    const { t, format, language, intlLocale, getCountryName } = useTranslation();
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;

    const orderedWeekdays = useMemo(
        () => getOrderedWeekdays(t.dates.weekdaysShort, weekStart),
        [t.dates.weekdaysShort, weekStart],
    );

    const weeks = useMemo(
        () => buildMonthGridDates(year, month, weekStart),
        [year, month, weekStart],
    );

    const filteredEvents = useMemo(
        () => filterHolidaysBySubregion(holidaysData, selectedCountries, countrySubregions),
        [holidaysData, selectedCountries, countrySubregions],
    );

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
                    overlapMode: layers.overlapMode,
                },
            ),
        [year, holidaysData, selectedCountries, primaryCountry, countrySubregions, layers.bridgeDays, layers.overlapMode],
    );

    const breakById = useMemo(() => {
        const map = new Map<string, BreakOpportunity>();
        for (const b of breakPlan.breaks) {
            map.set(b.id, b);
        }
        return map;
    }, [breakPlan.breaks]);

    const { publicCountriesByDate, customEventsByDate } = useMemo(() => {
        const pubMap = new Map<DateString, CountryCode[]>();
        const custMap = new Map<DateString, OtherEvent[]>();

        for (const ev of filteredEvents) {
            if (isPublicHolidayEvent(ev)) {
                const list = pubMap.get(ev.date) ?? [];
                if (!list.includes(ev.countryCode)) {
                    list.push(ev.countryCode);
                    pubMap.set(ev.date, list);
                }
            } else if (isCustomEvent(ev)) {
                const list = custMap.get(ev.date) ?? [];
                list.push(ev);
                custMap.set(ev.date, list);
            }
        }
        return { publicCountriesByDate: pubMap, customEventsByDate: custMap };
    }, [filteredEvents]);

    // Determine which week index displays the `.lwTag` for each visible break
    const tagWeekForBreak = useMemo(() => {
        const bestWeek = new Map<string, { weekIdx: number; score: number }>();
        weeks.forEach((week, weekIdx) => {
            const counts = new Map<string, number>();
            week.forEach((dt) => {
                if (dt.getMonth() !== month) return;
                const meta = breakPlan.longWeekendDateMap.get(formatDateString(dt));
                if (meta) {
                    counts.set(meta.breakId, (counts.get(meta.breakId) ?? 0) + 1);
                }
            });
            for (const [breakId, inMonthCols] of counts.entries()) {
                const prev = bestWeek.get(breakId);
                if (!prev || inMonthCols > prev.score) {
                    bestWeek.set(breakId, { weekIdx, score: inMonthCols });
                }
            }
        });
        const out = new Map<string, number>();
        for (const [breakId, info] of bestWeek.entries()) {
            out.set(breakId, info.weekIdx);
        }
        return out;
    }, [weeks, month, breakPlan.longWeekendDateMap]);

    const agendaItems = useMemo<AgendaItem[]>(() => {
        const items: AgendaItem[] = [];

        if (layers.longWeekends) {
            for (const b of breakPlan.breaks) {
                const touchesMonth = b.days.some((d) => d.date.startsWith(monthPrefix));
                if (!touchesMonth) continue;
                const bridgeNote = b.bridgeDates.length > 0
                    ? ` ${format(t.breakaway.bridgeDateHint, { date: formatShortDate(b.bridgeDates[0], intlLocale) })}`
                    : "";
                items.push({
                    id: `lw-${b.id}`,
                    sortDate: b.startDate,
                    dateLabel: formatCompactDateRange(b.startDate, b.endDate, intlLocale),
                    title: `${b.title}${bridgeNote}`,
                    subtitle: b.bridgeDates.length > 0
                        ? format(t.breakaway.daysOffCount, { count: b.totalDays })
                        : formatDateRangeTitle(b.startDate, b.endDate, intlLocale),
                    countries: b.countryCodes,
                    kind: "lw",
                    breakOpp: b,
                });
            }
        }

        if (layers.publicHolidays) {
            const pubByDateName = new Map<string, { date: DateString; name: string; countries: CountryCode[]; primaryCc: CountryCode }>();
            for (const ev of filteredEvents) {
                if (!isPublicHolidayEvent(ev) || !ev.date.startsWith(monthPrefix)) continue;
                const key = `${ev.date}::${ev.name}`;
                const existing = pubByDateName.get(key);
                if (existing) {
                    if (!existing.countries.includes(ev.countryCode)) {
                        existing.countries.push(ev.countryCode);
                    }
                } else {
                    pubByDateName.set(key, {
                        date: ev.date,
                        name: ev.name,
                        countries: [ev.countryCode],
                        primaryCc: ev.countryCode,
                    });
                }
            }
            for (const [key, entry] of pubByDateName.entries()) {
                const subtitle = entry.countries
                    .map((cc) => {
                        const sub = countrySubregions[cc] ?? countrySubregions[cc.toUpperCase()];
                        const subName = sub && sub !== "ALL" ? ` (${getSubregionName(sub)})` : "";
                        return `${getCountryName(cc)}${subName}`;
                    })
                    .join(", ");
                items.push({
                    id: `pub-${key}`,
                    sortDate: entry.date,
                    dateLabel: formatShortDate(entry.date, intlLocale),
                    title: getLocalizedHolidayName(entry.name, entry.primaryCc, language),
                    subtitle,
                    countries: entry.countries,
                    kind: "pub",
                });
            }

            for (const ev of filteredEvents) {
                if (!isCustomEvent(ev) || !ev.date.startsWith(monthPrefix)) continue;
                items.push({
                    id: `cust-${ev.date}-${ev.name}`,
                    sortDate: ev.date,
                    dateLabel: formatShortDate(ev.date, intlLocale),
                    title: ev.icon ? `${ev.icon} ${ev.name}` : ev.name,
                    subtitle: ev.localName || t.breakaway.customEventFallback,
                    countries: [],
                    kind: "pub",
                });
            }
        }

        if (layers.schoolHolidays) {
            const schoolGroups = new Map<string, {
                countryCode: CountryCode;
                subregion?: string;
                name: string;
                startDate: DateString;
                endDate: DateString;
            }>();
            for (const ev of filteredEvents as HolidayWithCountry[]) {
                if (!isSchoolHolidayEvent(ev)) continue;
                const rStart = ev.rangeStart ?? ev.date;
                const rEnd = ev.endDate ?? ev.date;
                if (!ev.date.startsWith(monthPrefix) && !rStart.startsWith(monthPrefix) && !rEnd.startsWith(monthPrefix)) {
                    continue;
                }
                const key = `${ev.countryCode}::${ev.subregion ?? ""}::${ev.name}::${rStart}`;
                const existing = schoolGroups.get(key);
                if (existing) {
                    if (rStart < existing.startDate) existing.startDate = rStart;
                    if (rEnd > existing.endDate) existing.endDate = rEnd;
                } else {
                    schoolGroups.set(key, {
                        countryCode: ev.countryCode,
                        subregion: ev.subregion,
                        name: ev.name,
                        startDate: rStart,
                        endDate: rEnd,
                    });
                }
            }
            for (const [key, g] of schoolGroups.entries()) {
                const sub = g.subregion
                    ? getSubregionName(g.subregion)
                    : (() => {
                        const s = countrySubregions[g.countryCode] ?? countrySubregions[g.countryCode.toUpperCase()];
                        return s && s !== "ALL" ? getSubregionName(s) : undefined;
                    })();
                items.push({
                    id: `sch-${key}`,
                    sortDate: g.startDate,
                    dateLabel: formatCompactDateRange(g.startDate, g.endDate, intlLocale),
                    title: getLocalizedHolidayName(g.name, g.countryCode, language),
                    subtitle: sub ? `${getCountryName(g.countryCode)} · ${sub}` : getCountryName(g.countryCode),
                    countries: [g.countryCode],
                    kind: "sch",
                });
            }
        }

        items.sort((a, b) => a.sortDate.localeCompare(b.sortDate));
        return items;
    }, [
        layers.longWeekends,
        layers.publicHolidays,
        layers.schoolHolidays,
        breakPlan.breaks,
        filteredEvents,
        monthPrefix,
        intlLocale,
        countrySubregions,
        getCountryName,
        language,
        format,
        t.breakaway.bridgeDateHint,
        t.breakaway.daysOffCount,
        t.breakaway.customEventFallback,
    ]);

    const monthYearLabel = formatMonthYear(year, month, intlLocale);

    return (
        <div className={styles.root}>
            <div className={styles.monthHeader}>
                <div className={styles.monthNavLeft}>
                    <button
                        type="button"
                        className={styles.backYearBtn}
                        aria-label={format(t.breakaway.backToYearAria, { year })}
                        onClick={onBackToYear}
                    >
                        ‹ {year}
                    </button>
                    <div className={styles.monthSwitcher}>
                        <button
                            type="button"
                            className={styles.navArrow}
                            aria-label={t.controls.previousMonthAria}
                            onClick={() => onNavigateMonth(-1)}
                        >
                            ‹
                        </button>
                        <span>{monthYearLabel}</span>
                        <button
                            type="button"
                            className={styles.navArrow}
                            aria-label={t.controls.nextMonthAria}
                            onClick={() => onNavigateMonth(1)}
                        >
                            ›
                        </button>
                    </div>
                </div>

                <div className={styles.topNavGroup}>
                    <button
                        type="button"
                        className={styles.todayPill}
                        aria-label={t.controls.todayAria}
                        onClick={onToday}
                    >
                        {t.controls.today}
                    </button>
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
                </div>
            </div>

            <div className={styles.controlsStrip}>
                <div className={styles.monthSubControls}>
                    <div className={styles.segmented} role="tablist" aria-label={t.breakaway.calendarViewAria}>
                        <button
                            type="button"
                            className={styles.segItem}
                            role="tab"
                            aria-selected="false"
                            onClick={onBackToYear}
                        >
                            {t.breakaway.year}
                        </button>
                        <button
                            type="button"
                            className={`${styles.segItem} ${styles.active}`}
                            role="tab"
                            aria-selected="true"
                        >
                            {t.breakaway.month}
                        </button>
                    </div>
                    {(layers.longWeekends || layers.bridgeDays) && (
                        <div className={styles.miniLegend}>
                            {layers.longWeekends && (
                                <span className={`${styles.legendPill} ${styles.mint}`}>{t.breakaway.longWkndShort}</span>
                            )}
                            {layers.bridgeDays && (
                                <span className={`${styles.legendPill} ${styles.bridge}`}>{t.breakaway.bridgePlusOne}</span>
                            )}
                        </div>
                    )}
                </div>

                <div className={styles.chipsRow} aria-label={t.breakaway.activeCountriesAria}>
                    {selectedCountries.map((cc) => {
                        const accent = getSelectedCountryAccent(cc, selectedCountries);
                        return (
                            <button
                                key={cc}
                                type="button"
                                className={styles.countryChip}
                                style={{
                                    background: accent.soft,
                                    borderColor: accent.main,
                                    color: accent.ink,
                                }}
                                onClick={onOpenCountries}
                            >
                                <CountryFlag countryCode={cc} size={14} decorative />
                                <span>{cc}</span>
                            </button>
                        );
                    })}
                    {layers.schoolHolidays && (
                        <span className={styles.schoolHint}>{t.breakaway.barEqualsSchool}</span>
                    )}
                </div>
            </div>

            <div className={styles.monthBody}>
                <div className={styles.calendarCol}>
                    <div className={styles.calDowRow} aria-hidden="true">
                        {orderedWeekdays.map((w, idx) => (
                            <span key={idx}>{w.toUpperCase()}</span>
                        ))}
                    </div>

                    <div className={styles.calMonthGrid} role="grid" aria-label={format(t.breakaway.monthCalendarAria, { month: monthYearLabel })}>
                        {weeks.map((week, weekIdx) => {
                            // Build contiguous long-weekend capsules for this week
                            const capsules: WeekCapsuleSpan[] = [];
                            if (layers.longWeekends) {
                                let col = 0;
                                while (col < 7) {
                                    const dateStr = formatDateString(week[col]);
                                    const meta = breakPlan.longWeekendDateMap.get(dateStr);
                                    if (meta) {
                                        const startCol = col;
                                        const breakId = meta.breakId;
                                        const totalDays = meta.totalDays;
                                        const firstMeta = meta;
                                        let lastMeta = meta;
                                        while (col + 1 < 7) {
                                            const nextMeta = breakPlan.longWeekendDateMap.get(formatDateString(week[col + 1]));
                                            if (nextMeta && nextMeta.breakId === breakId) {
                                                col++;
                                                lastMeta = nextMeta;
                                            } else {
                                                break;
                                            }
                                        }
                                        const endCol = col;
                                        capsules.push({
                                            breakId,
                                            startCol,
                                            endCol,
                                            openLeft: startCol === 0 && !firstMeta.isStart,
                                            openRight: endCol === 6 && !lastMeta.isEnd,
                                            totalDays,
                                            showTag: tagWeekForBreak.get(breakId) === weekIdx,
                                        });
                                    }
                                    col++;
                                }
                            }

                            const schoolBars = layers.schoolHolidays
                                ? computeSchoolHolidayBarsForWeek(week, holidaysData, selectedCountries, countrySubregions)
                                    .filter((bar) => bar.trackIndex < 2)
                                : [];

                            return (
                                <div key={`week-${weekIdx}`} className={styles.weekRow} role="row">
                                    {capsules.map((cap, cIdx) => {
                                        const spanWidth = cap.endCol - cap.startCol + 1;
                                        const tagText = spanWidth === 1
                                            ? format(t.breakaway.daysShort, { count: cap.totalDays })
                                            : format(t.breakaway.daysCount, { count: cap.totalDays });
                                        const tagOnLeft = spanWidth === 1 && cap.startCol === 0;
                                        return (
                                            <div
                                                key={`${cap.breakId}-${cIdx}`}
                                                className={[
                                                    styles.lwCapsule,
                                                    cap.openLeft ? styles.openLeft : "",
                                                    cap.openRight ? styles.openRight : "",
                                                ]
                                                    .filter(Boolean)
                                                    .join(" ")}
                                                style={{
                                                    left: `calc(${cap.startCol} * 100% / 7 + 1px)`,
                                                    right: `calc(${6 - cap.endCol} * 100% / 7 + 1px)`,
                                                }}
                                                aria-hidden="true"
                                            >
                                                {cap.showTag && (
                                                    <span
                                                        className={`${styles.lwTag} ${tagOnLeft ? styles.lwTagLeft : ""}`}
                                                    >
                                                        {tagText}
                                                    </span>
                                                )}
                                            </div>
                                        );
                                    })}

                                    {week.map((dt) => {
                                        const dateStr = formatDateString(dt);
                                        const isOut = dt.getMonth() !== month;
                                        const isWknd = isWeekend(dt.getDay());
                                        const isTodayCell = dt.isToday();
                                        const lwMeta = layers.longWeekends
                                            ? breakPlan.longWeekendDateMap.get(dateStr)
                                            : undefined;
                                        const isBridge = Boolean(layers.bridgeDays && lwMeta?.isBridge);
                                        const dayPublicCountries = layers.publicHolidays
                                            ? publicCountriesByDate.get(dateStr) ?? []
                                            : [];
                                        const dayCustoms = layers.publicHolidays
                                            ? customEventsByDate.get(dateStr) ?? []
                                            : [];

                                        const breakOpp = lwMeta ? breakById.get(lwMeta.breakId) ?? null : null;

                                        const cellClass = [
                                            styles.dayCell,
                                            isOut ? styles.out : "",
                                            isWknd ? styles.wknd : "",
                                            lwMeta ? styles.inLw : "",
                                            isTodayCell ? styles.isToday : "",
                                            isBridge ? styles.isBridge : "",
                                        ]
                                            .filter(Boolean)
                                            .join(" ");

                                        const ariaParts = [formatShortDate(dateStr, intlLocale)];
                                        if (isTodayCell) ariaParts.push(t.controls.today);
                                        if (isBridge) ariaParts.push(t.breakaway.bridgeDayLabel);
                                        if (dayPublicCountries.length > 0) {
                                            ariaParts.push(dayPublicCountries.map((cc) => getCountryName(cc)).join(", "));
                                        }

                                        return (
                                            <button
                                                key={dateStr}
                                                type="button"
                                                role="gridcell"
                                                className={cellClass}
                                                aria-label={ariaParts.join(": ")}
                                                onClick={() => onSelectDate(dateStr, breakOpp)}
                                            >
                                                <span className={styles.dayNum}>{dt.getDate()}</span>
                                                {isBridge && <span className={styles.bridgeBadge}>+1</span>}
                                                {dayPublicCountries.length > 0 && (
                                                    <span className={styles.cellFlags}>
                                                        <FlagStack
                                                            countries={dayPublicCountries}
                                                            max={2}
                                                            size={11}
                                                            density="compact"
                                                        />
                                                    </span>
                                                )}
                                                {dayPublicCountries.length === 0 && dayCustoms.length > 0 && (
                                                    <span className={styles.cellFlags}>
                                                        <span className={styles.customDot} aria-hidden="true">
                                                            {dayCustoms[0].icon || "•"}
                                                        </span>
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}

                                    {schoolBars.map((bar, bIdx) => {
                                        const accent = getSelectedCountryAccent(bar.countryCode, selectedCountries);
                                        const countryIndex = selectedCountries.indexOf(bar.countryCode);
                                        const patternIdx = ((countryIndex >= 0 ? countryIndex : 0) % 4) as 0 | 1 | 2 | 3;
                                        const patternClass = [
                                            styles.pattern0,
                                            styles.pattern1,
                                            styles.pattern2,
                                            styles.pattern3,
                                        ][patternIdx];
                                        return (
                                            <div
                                                key={`${bar.countryCode}-${bar.trackIndex}-${bIdx}`}
                                                className={`${bar.trackIndex === 0 ? styles.schBar : styles.schBar2} ${patternClass}`}
                                                style={
                                                    {
                                                        left: bar.continuesPrev
                                                            ? "0px"
                                                            : `calc(${bar.startCol - 1} * 100% / 7 + 3px)`,
                                                        right: bar.continuesNext
                                                            ? "0px"
                                                            : `calc(${7 - bar.endCol} * 100% / 7 + 3px)`,
                                                        "--bar-color": accent.main,
                                                        borderStartStartRadius: bar.continuesPrev ? "1px" : undefined,
                                                        borderEndStartRadius: bar.continuesPrev ? "1px" : undefined,
                                                        borderStartEndRadius: bar.continuesNext ? "1px" : undefined,
                                                        borderEndEndRadius: bar.continuesNext ? "1px" : undefined,
                                                    } as React.CSSProperties
                                                }
                                                aria-hidden="true"
                                            >
                                                {bar.trackIndex === 0 && (
                                                    <span
                                                        className={styles.schCode}
                                                        style={{
                                                            background: accent.schoolBg,
                                                            color: accent.schoolInk,
                                                        }}
                                                    >
                                                        {bar.countryCode}
                                                    </span>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            );
                        })}
                    </div>
                </div>

                <div className={styles.agendaWrap}>
                    <div className={styles.agendaTitle}>
                        <span>{format(t.breakaway.agendaTitle, { month: monthYearLabel })}</span>
                        <span>
                            {format(
                                agendaItems.length === 1 ? t.breakaway.eventCount : t.breakaway.eventsCount,
                                { count: agendaItems.length },
                            )}
                        </span>
                    </div>

                    {agendaItems.length === 0 ? (
                        <div className={styles.emptyAgenda}>
                            {format(t.breakaway.noAgendaEvents, { month: monthYearLabel })}
                        </div>
                    ) : (
                        agendaItems.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                className={styles.agendaItem}
                                onClick={() => {
                                    const targetDate = item.breakOpp
                                        ? item.breakOpp.days.find((d) => d.kind === "holiday")?.date ?? item.sortDate
                                        : item.sortDate;
                                    onSelectDate(targetDate, item.breakOpp ?? null);
                                }}
                            >
                                <span className={styles.agLeft}>
                                    <span className={styles.agDate}>{item.dateLabel}</span>
                                    <span className={styles.agTextWrap}>
                                        <span className={styles.agName} style={{ display: "block" }}>
                                            {item.title}
                                        </span>
                                        <span className={styles.agSub}>
                                            {item.countries.length > 0 && (
                                                <FlagStack
                                                    countries={item.countries}
                                                    max={3}
                                                    size={12}
                                                    density="compact"
                                                />
                                            )}
                                            <span>{item.subtitle}</span>
                                        </span>
                                    </span>
                                </span>
                                <span className={`${styles.typeTag} ${styles[item.kind]}`}>
                                    {item.kind === "lw"
                                        ? t.breakaway.longWkndShort
                                        : item.kind === "pub"
                                            ? t.breakaway.publicKind
                                            : t.breakaway.schoolKind}
                                </span>
                            </button>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
};

export default MobileMonthView;
