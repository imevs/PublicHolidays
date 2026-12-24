import React, { useMemo, useRef, useState } from "react";
import type { CountryCode } from "../../../data/countryNames.ts";
import type { BreakawaySettingsResult } from "../../../hooks/useBreakawaySettings.ts";
import { getLocalizedHolidayName } from "../../../i18n/holidayNames.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent } from "../../../types/index.ts";
import {
    type BreakPlanResult,
    buildYearMonthDates,
} from "../../../utils/breakPlanner.ts";
import { formatDateString, isWeekend } from "../../../utils/dateUtils.ts";
import { type DateString, UTCDate } from "../../../utils/UTCDate.ts";
import { FlagStack } from "../CountryFlag.tsx";
import styles from "./DesktopYearView.module.css";
import {
    buildFilteredEventsIndex,
    formatDateRangeLabel,
    formatShortMonthDay,
    formatWeekdayShort,
    getDayEventsSummary,
    getSelectedCountryAccent,
    getWeekdayHeaders,
} from "./utils.ts";

export interface DesktopYearViewProps {
    currentDate: UTCDate;
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    settings: BreakawaySettingsResult;
    breakPlan: BreakPlanResult;
    selectedDateStr: DateString;
    onSelectDate: (dateStr: DateString) => void;
    onOpenMonth: (monthIndex: number) => void;
    onExportPng?: () => void;
    onPrint?: () => void;
}

interface TooltipState {
    dateStr: DateString;
    left: number;
    top: number;
}

export const DesktopYearView: React.FC<DesktopYearViewProps> = ({
    currentDate,
    holidaysData,
    selectedCountries,
    settings,
    breakPlan,
    selectedDateStr,
    onSelectDate,
    onOpenMonth,
    onExportPng,
    onPrint,
}) => {
    const { t, format, language, intlLocale, getCountryName, getMonthName } = useTranslation();
    const year = currentDate.getFullYear();
    const activeMonth = currentDate.getMonth();
    const containerRef = useRef<HTMLElement | null>(null);
    const [tooltip, setTooltip] = useState<TooltipState | null>(null);

    const weekdayHeaders = useMemo(
        () => getWeekdayHeaders(settings.weekStart, t.dates.weekdaysShort),
        [settings.weekStart, t.dates.weekdaysShort],
    );

    const eventsByDate = useMemo(
        () =>
            buildFilteredEventsIndex(
                holidaysData,
                selectedCountries,
                settings.countrySubregions,
            ),
        [holidaysData, selectedCountries, settings.countrySubregions],
    );

    const legendCountries = selectedCountries.slice(0, 2);
    const legendOverflow = Math.max(0, selectedCountries.length - legendCountries.length);

    const showTooltipForCell = (dateStr: DateString, targetEl: HTMLElement) => {
        const container = containerRef.current;
        if (!container) return;
        const summary = getDayEventsSummary(
            dateStr,
            eventsByDate,
            breakPlan,
            selectedCountries,
            settings.primaryCountry,
            language,
        );
        const hasInfo =
            (settings.layers.publicHolidays && summary.publicHolidays.length > 0) ||
            summary.otherEvents.length > 0 ||
            (settings.layers.longWeekends && summary.activeBreak !== null) ||
            (settings.layers.schoolHolidays && summary.schoolHolidays.length > 0);
        if (!hasInfo) {
            setTooltip(null);
            return;
        }

        const cRect = container.getBoundingClientRect();
        const tRect = targetEl.getBoundingClientRect();
        const tooltipWidth = 320;
        const rawLeft = tRect.left - cRect.left + tRect.width / 2 - 24;
        const clampedLeft = Math.max(8, Math.min(rawLeft, Math.max(8, cRect.width - tooltipWidth - 10)));
        const rawTop = tRect.bottom - cRect.top + 8;
        const clampedTop =
            rawTop + 90 > cRect.height ? Math.max(8, tRect.top - cRect.top - 78) : rawTop;

        setTooltip({ dateStr, left: clampedLeft, top: clampedTop });
    };

    const tooltipSummary = useMemo(() => {
        if (!tooltip) return null;
        return getDayEventsSummary(
            tooltip.dateStr,
            eventsByDate,
            breakPlan,
            selectedCountries,
            settings.primaryCountry,
            language,
        );
    }, [tooltip, eventsByDate, breakPlan, selectedCountries, settings.primaryCountry, language]);

    return (
        <section
            ref={containerRef}
            className={styles.yearMain}
            aria-label={format(t.breakaway.yearOverviewAria, { year })}
        >
            <h1 className={styles.printTitle}>{year}</h1>
            <div className={styles.yearTopMeta}>
                <div className={styles.legendRow}>
                    {settings.layers.publicHolidays && (
                        <span className={styles.legendChip}>
                            {legendCountries.length > 0 && (
                                <FlagStack
                                    countries={legendCountries}
                                    size={12}
                                    max={2}
                                    density="year"
                                />
                            )}
                            {legendOverflow > 0 && (
                                <span style={{ fontSize: 10, fontWeight: 800 }}>+{legendOverflow}</span>
                            )}
                            {t.breakaway.sharedHoliday}
                        </span>
                    )}
                    {settings.layers.schoolHolidays && (
                        <span className={styles.legendChip}>
                            <span className={styles.legendSchBar} aria-hidden="true" />
                            {t.breakaway.schoolBreak}
                        </span>
                    )}
                    {settings.layers.longWeekends && (
                        <span className={`${styles.legendChip} ${styles.legendChipMint}`}>
                            {t.breakaway.longWeekend}
                        </span>
                    )}
                    {settings.layers.bridgeDays && (
                        <span className={`${styles.legendChip} ${styles.legendChipBridge}`}>
                            {t.breakaway.bridgeDayLabel}
                        </span>
                    )}
                </div>
                <div className={styles.yearMetaRight}>
                    <span className={styles.yearHintPill} data-html2canvas-ignore="true">
                        <svg
                            width="13"
                            height="13"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            aria-hidden="true"
                        >
                            <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                        </svg>
                        {t.breakaway.clickMonthToOpen}
                    </span>
                    {(onExportPng || onPrint) && (
                        <div className={styles.viewActions} data-html2canvas-ignore="true">
                            {onExportPng && (
                                <button
                                    type="button"
                                    className={styles.actionBtn}
                                    onClick={onExportPng}
                                >
                                    <svg
                                        width="14"
                                        height="14"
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
                                    <span>{t.breakaway.savePng}</span>
                                </button>
                            )}
                            {onPrint && (
                                <button
                                    type="button"
                                    className={styles.actionBtn}
                                    onClick={onPrint}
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
                            )}
                        </div>
                    )}
                </div>
            </div>

            <div className={styles.yearGrid} role="grid" aria-label={format(t.breakaway.yearGridAria, { year })}>
                {Array.from({ length: 12 }, (_, monthIdx) => {
                    const monthDates = buildYearMonthDates(year, monthIdx, settings.weekStart);
                    const totalSlots = 42;
                    const firstRealIdx = monthDates.findIndex(Boolean);
                    let lastRealIdx = monthDates.length - 1;
                    while (lastRealIdx > 0 && !monthDates[lastRealIdx]) {
                        lastRealIdx--;
                    }
                    const firstDate = firstRealIdx >= 0 ? monthDates[firstRealIdx] : null;
                    const lastDate = lastRealIdx >= 0 ? monthDates[lastRealIdx] : null;

                    const paddedSlots: ({ date: UTCDate; isOtherMonth: boolean } | null)[] = [];
                    if (firstDate && lastDate) {
                        const firstMeta = settings.layers.longWeekends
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
                            const d = monthDates[slotIdx];
                            paddedSlots.push(d ? { date: d, isOtherMonth: false } : null);
                        }
                        const lastMeta = settings.layers.longWeekends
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
                    while (paddedSlots.length < totalSlots) {
                        paddedSlots.push(null);
                    }

                    let monthPublicCount = 0;
                    for (const d of monthDates) {
                        if (!d) continue;
                        const dStr = formatDateString(d);
                        const summary = getDayEventsSummary(
                            dStr,
                            eventsByDate,
                            breakPlan,
                            selectedCountries,
                            settings.primaryCountry,
                            language,
                        );
                        if (settings.layers.publicHolidays) {
                            monthPublicCount += summary.publicHolidays.length;
                        }
                        monthPublicCount += summary.otherEvents.length;
                    }

                    const isCurrentActiveMonth = monthIdx === activeMonth;
                    const monthName = getMonthName(monthIdx);

                    return (
                        <article
                            key={monthIdx}
                            className={`${styles.ymCard} ${isCurrentActiveMonth ? styles.activeMonth : ""}`}
                        >
                            <button
                                type="button"
                                className={styles.ymHead}
                                onClick={() => onOpenMonth(monthIdx)}
                                aria-label={format(t.breakaway.openMonthAria, { month: monthName, year })}
                            >
                                <span className={styles.ymTitle}>{monthName}</span>
                                <span className={styles.ymCnt}>{monthPublicCount}</span>
                            </button>

                            <div className={styles.ymDow} aria-hidden="true">
                                {weekdayHeaders.map((dayName, idx) => (
                                    <span key={idx}>{dayName.slice(0, 1).toUpperCase()}</span>
                                ))}
                            </div>

                            <div className={styles.ymDays}>
                                {paddedSlots.map((slot, slotIdx) => {
                                    if (!slot) {
                                        return <span key={`empty-${slotIdx}`} className={styles.ydEmpty} />;
                                    }

                                    const { date: d, isOtherMonth } = slot;
                                    const dateStr = formatDateString(d);
                                    const isWk = isWeekend(d.getDay());
                                    const isToday = d.isToday();
                                    const isSelected = dateStr === selectedDateStr;

                                    const lwMeta = settings.layers.longWeekends
                                        ? breakPlan.longWeekendDateMap.get(dateStr)
                                        : undefined;

                                    let lwClass: string | undefined;
                                    if (lwMeta) {
                                        const colIdx = slotIdx % 7;
                                        const prevSlot = colIdx > 0 ? paddedSlots[slotIdx - 1] : null;
                                        const nextSlot = colIdx < 6 ? paddedSlots[slotIdx + 1] : null;
                                        const prevMeta = prevSlot
                                            ? breakPlan.longWeekendDateMap.get(formatDateString(prevSlot.date))
                                            : undefined;
                                        const nextMeta = nextSlot
                                            ? breakPlan.longWeekendDateMap.get(formatDateString(nextSlot.date))
                                            : undefined;

                                        const hasPrev = Boolean(prevMeta && prevMeta.breakId === lwMeta.breakId);
                                        const hasNext = Boolean(nextMeta && nextMeta.breakId === lwMeta.breakId);

                                        if (hasPrev && hasNext) lwClass = styles.lwM;
                                        else if (hasPrev) lwClass = styles.lwE;
                                        else if (hasNext) lwClass = styles.lwS;
                                        else lwClass = styles.lw1;
                                    }

                                    const isBridge =
                                        settings.layers.bridgeDays &&
                                        Boolean(breakPlan.longWeekendDateMap.get(dateStr)?.isBridge);

                                    const summary = getDayEventsSummary(
                                        dateStr,
                                        eventsByDate,
                                        breakPlan,
                                        selectedCountries,
                                        settings.primaryCountry,
                                        language,
                                    );

                                    const holidayCountries: CountryCode[] = [];
                                    if (settings.layers.publicHolidays) {
                                        for (const h of summary.rawPublicHolidays) {
                                            if (!holidayCountries.includes(h.countryCode)) {
                                                holidayCountries.push(h.countryCode);
                                            }
                                        }
                                        holidayCountries.sort(
                                            (a, b) =>
                                                selectedCountries.indexOf(a) - selectedCountries.indexOf(b),
                                        );
                                    }

                                    const schoolCountries: CountryCode[] = [];
                                    if (settings.layers.schoolHolidays) {
                                        for (const sh of summary.schoolHolidays) {
                                            if (!schoolCountries.includes(sh.countryCode)) {
                                                schoolCountries.push(sh.countryCode);
                                            }
                                        }
                                        schoolCountries.sort(
                                            (a, b) =>
                                                selectedCountries.indexOf(a) - selectedCountries.indexOf(b),
                                        );
                                    }

                                    const className = [
                                        styles.yd,
                                        isWk && styles.wk,
                                        isOtherMonth && styles.otherMonth,
                                        lwClass,
                                        isBridge && styles.br,
                                        isToday && styles.today,
                                        isSelected && styles.selected,
                                    ]
                                        .filter(Boolean)
                                        .join(" ");

                                    const firstCustomRangeColor = summary.otherEvents.find(
                                        (ev) => Boolean(ev.isRange && ev.color),
                                    )?.color;

                                    return (
                                        <button
                                            key={dateStr}
                                            type="button"
                                            className={className}
                                            data-other-month={isOtherMonth ? "true" : undefined}
                                            style={
                                                holidayCountries.length === 0 && firstCustomRangeColor
                                                    ? {
                                                        background: `color-mix(in srgb, ${firstCustomRangeColor} 18%, transparent)`,
                                                    }
                                                    : undefined
                                            }
                                            aria-label={dateStr}
                                            aria-selected={isSelected}
                                            onClick={() => onSelectDate(dateStr)}
                                            onDoubleClick={() => {
                                                onSelectDate(dateStr);
                                                onOpenMonth(monthIdx);
                                            }}
                                            onMouseEnter={(e) => showTooltipForCell(dateStr, e.currentTarget)}
                                            onMouseLeave={() => setTooltip(null)}
                                            onFocus={(e) => showTooltipForCell(dateStr, e.currentTarget)}
                                            onBlur={() => setTooltip(null)}
                                        >
                                            <span className={styles.ydNum}>{d.getDate()}</span>

                                            <span className={styles.ydFlags}>
                                                {holidayCountries.length > 0 ? (
                                                    <FlagStack
                                                        countries={holidayCountries}
                                                        size={12}
                                                        max={2}
                                                        density="year"
                                                    />
                                                ) : summary.otherEvents.length > 0 ? (
                                                    summary.otherEvents[0].icon ? (
                                                        <span className={styles.ydCustomIcon} aria-hidden="true">
                                                            {summary.otherEvents[0].icon}
                                                        </span>
                                                    ) : (
                                                        <span
                                                            className={styles.ydCustomDot}
                                                            style={
                                                                summary.otherEvents[0].color
                                                                    ? { background: summary.otherEvents[0].color }
                                                                    : undefined
                                                            }
                                                            aria-hidden="true"
                                                        />
                                                    )
                                                ) : null}
                                            </span>

                                            {schoolCountries[0] && (
                                                <span
                                                    className={styles.ydSch}
                                                    style={{
                                                        background: getSelectedCountryAccent(
                                                            schoolCountries[0],
                                                            selectedCountries,
                                                        ).schoolBg,
                                                    }}
                                                    aria-hidden="true"
                                                />
                                            )}
                                            {schoolCountries[1] && (
                                                <span
                                                    className={styles.ydSch2}
                                                    style={{
                                                        background: getSelectedCountryAccent(
                                                            schoolCountries[1],
                                                            selectedCountries,
                                                        ).schoolBg,
                                                    }}
                                                    aria-hidden="true"
                                                />
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </article>
                    );
                })}
            </div>

            {tooltip && tooltipSummary && (
                <div
                    className={styles.yearTooltip}
                    role="tooltip"
                    style={{ left: tooltip.left, top: tooltip.top }}
                >
                    {(() => {
                        const visiblePublicHolidays = settings.layers.publicHolidays
                            ? tooltipSummary.publicHolidays.slice(0, 3)
                            : [];
                        const extraHolidayCount = settings.layers.publicHolidays
                            ? Math.max(0, tooltipSummary.publicHolidays.length - 3)
                            : 0;
                        const visibleOtherEvents = tooltipSummary.otherEvents.slice(0, 2);

                        if (visiblePublicHolidays.length > 0 || visibleOtherEvents.length > 0) {
                            return (
                                <div className={styles.ytList}>
                                    {visiblePublicHolidays.map((group) => (
                                        <div key={group.key} className={styles.ytHead}>
                                            <span className={styles.ytTitle}>
                                                {`${group.displayName} · ${group.countryCodes.map((cc) => getCountryName(cc)).join(", ")}`}
                                            </span>
                                            <FlagStack
                                                countries={group.countryCodes}
                                                size={14}
                                                max={3}
                                                density="compact"
                                            />
                                        </div>
                                    ))}
                                    {extraHolidayCount > 0 && (
                                        <div className={styles.ytMore}>
                                            {format(t.breakaway.moreCount, { count: extraHolidayCount })}
                                        </div>
                                    )}
                                    {visibleOtherEvents.map((ev, idx) => (
                                        <div key={`other-${idx}-${ev.name}`} className={styles.ytHead}>
                                            <span className={styles.ytTitle}>
                                                {ev.icon ? `${ev.icon} ${ev.name}` : ev.name}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            );
                        }

                        return (
                            <div className={styles.ytHead}>
                                <span className={styles.ytTitle}>
                                    {settings.layers.longWeekends && tooltipSummary.activeBreak
                                        ? tooltipSummary.activeBreak.title
                                        : settings.layers.schoolHolidays && tooltipSummary.schoolHolidays.length > 0
                                            ? getLocalizedHolidayName(
                                                tooltipSummary.schoolHolidays[0]?.name ?? "",
                                                tooltipSummary.schoolHolidays[0]?.countryCode ?? settings.primaryCountry,
                                                language,
                                            )
                                            : ""}
                                </span>
                            </div>
                        );
                    })()}
                    <div className={styles.ytSub}>
                        {formatWeekdayShort(tooltip.dateStr, intlLocale)}{" "}
                        {formatShortMonthDay(tooltip.dateStr, intlLocale)}
                        {settings.layers.longWeekends && tooltipSummary.activeBreak
                            ? ` · ${format(t.breakaway.dayBreakRange, {
                                days: tooltipSummary.activeBreak.totalDays,
                                range: formatDateRangeLabel(
                                    tooltipSummary.activeBreak.startDate,
                                    tooltipSummary.activeBreak.endDate,
                                    intlLocale,
                                ),
                            })}`
                            : ""}
                    </div>
                    {settings.layers.schoolHolidays && tooltipSummary.schoolHolidays.length > 0 && (
                        <div className={styles.ytSchool}>
                            {t.breakaway.schoolPrefix}{" "}
                            {Array.from(
                                new Set(
                                    tooltipSummary.schoolHolidays.map(
                                        (s) =>
                                            `${getCountryName(s.countryCode)} (${getLocalizedHolidayName(
                                                s.name,
                                                s.countryCode,
                                                language,
                                            )})`,
                                    ),
                                ),
                            )
                                .slice(0, 2)
                                .join(", ")}
                        </div>
                    )}
                </div>
            )}
        </section>
    );
};
