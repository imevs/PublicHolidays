import React, { useMemo, useRef, useState } from "react";
import type { CountryCode } from "../../../data/countryNames.ts";
import { getSubregionName } from "../../../data/subregionNames.ts";
import type { BreakawaySettingsResult } from "../../../hooks/useBreakawaySettings.ts";
import { getLocalizedHolidayName } from "../../../i18n/holidayNames.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent } from "../../../types/index.ts";
import {
    type BreakPlanResult,
    buildMonthGridDates,
    computeSchoolHolidayBarsForWeek,
} from "../../../utils/breakPlanner.ts";
import { formatDateString, isWeekend } from "../../../utils/dateUtils.ts";
import { type DateString, UTCDate } from "../../../utils/UTCDate.ts";
import { CountryFlag, FlagStack } from "../CountryFlag.tsx";
import styles from "./DesktopMonthView.module.css";
import {
    buildFilteredEventsIndex,
    formatDateRangeLabel,
    formatShortMonthDay,
    formatWeekdayShort,
    getDayEventsSummary,
    getSelectedCountryAccent,
    getWeekdayHeaders,
} from "./utils.ts";

export interface DesktopMonthViewProps {
    currentDate: UTCDate;
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    settings: BreakawaySettingsResult;
    breakPlan: BreakPlanResult;
    selectedDateStr: DateString;
    onSelectDate: (dateStr: DateString) => void;
    onExportPng?: () => void;
    onPrint?: () => void;
}

interface WeekCapsuleSegment {
    breakId: string;
    startCol: number; // 1..7
    endCol: number; // 1..7
    totalDays: number;
    openLeft: boolean;
    openRight: boolean;
    showBadge: boolean;
}

interface TooltipState {
    dateStr: DateString;
    left: number;
    top: number;
}

export const DesktopMonthView: React.FC<DesktopMonthViewProps> = ({
    currentDate,
    holidaysData,
    selectedCountries,
    settings,
    breakPlan,
    selectedDateStr,
    onSelectDate,
    onExportPng,
    onPrint,
}) => {
    const { t, format, language, intlLocale, getCountryName, getMonthName } = useTranslation();
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const containerRef = useRef<HTMLElement | null>(null);
    const [tooltip, setTooltip] = useState<TooltipState | null>(null);

    const weekdayHeaders = useMemo(
        () => getWeekdayHeaders(settings.weekStart, t.dates.weekdaysShort),
        [settings.weekStart, t.dates.weekdaysShort],
    );

    const weeks = useMemo(
        () => buildMonthGridDates(year, month, settings.weekStart),
        [year, month, settings.weekStart],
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

    const monthEventCount = useMemo(() => {
        const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}-`;
        let publicCount = 0;
        const schoolKeys = new Set<string>();

        for (const [dateStr, list] of eventsByDate.entries()) {
            if (!dateStr.startsWith(monthPrefix)) continue;
            const summary = getDayEventsSummary(
                dateStr,
                eventsByDate,
                breakPlan,
                selectedCountries,
                settings.primaryCountry,
                language,
            );
            if (settings.layers.publicHolidays) {
                publicCount += summary.publicHolidays.length + summary.otherEvents.length;
            }
            if (settings.layers.schoolHolidays) {
                for (const sh of list) {
                    if (sh.kind === "publicHoliday" && sh.type?.includes("School Holiday")) {
                        schoolKeys.add(`${sh.countryCode}::${sh.name}`);
                    }
                }
            }
        }
        return publicCount + schoolKeys.size;
    }, [
        eventsByDate,
        year,
        month,
        breakPlan,
        selectedCountries,
        settings.primaryCountry,
        settings.layers.publicHolidays,
        settings.layers.schoolHolidays,
        language,
    ]);

    const legendCountries = selectedCountries.slice(0, 3);
    const monthLabel = `${getMonthName(month)} ${year}`;

    const showTooltipForCell = (
        dateStr: DateString,
        targetEl: HTMLElement,
        pointer?: { clientX: number; clientY: number },
    ) => {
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
        const tooltipWidth = 320;
        const tooltipHeight = 86;
        let clampedLeft: number;
        let clampedTop: number;

        if (pointer) {
            const relX = pointer.clientX - cRect.left;
            const relY = pointer.clientY - cRect.top;
            const rawLeft =
                relX + 14 + tooltipWidth > cRect.width - 8
                    ? relX - tooltipWidth - 14
                    : relX + 14;
            clampedLeft = Math.max(8, Math.min(rawLeft, Math.max(8, cRect.width - tooltipWidth - 8)));
            const rawTop =
                relY + 16 + tooltipHeight > cRect.height - 8
                    ? relY - tooltipHeight - 12
                    : relY + 16;
            clampedTop = Math.max(8, rawTop);
        } else {
            const tRect = targetEl.getBoundingClientRect();
            const rawLeft = tRect.left - cRect.left + 10;
            clampedLeft = Math.max(8, Math.min(rawLeft, Math.max(8, cRect.width - tooltipWidth - 8)));
            const rawTop = tRect.top - cRect.top + 34;
            clampedTop =
                rawTop + tooltipHeight > cRect.height - 8
                    ? Math.max(8, tRect.top - cRect.top - tooltipHeight - 6)
                    : rawTop;
        }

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
            className={styles.mainCalendarPane}
            aria-label={format(t.breakaway.monthViewAria, { month: monthLabel })}
        >
            <h1 className={styles.printTitle}>{monthLabel}</h1>
            <div className={styles.calToolbarMeta}>
                <div className={styles.legendRow}>
                    {settings.layers.publicHolidays && (
                        <span className={styles.legendChip}>
                            {legendCountries.length > 0 && (
                                <FlagStack
                                    countries={legendCountries}
                                    size={12}
                                    max={3}
                                    density="compact"
                                />
                            )}
                            {t.breakaway.publicHoliday}
                        </span>
                    )}
                    {settings.layers.schoolHolidays && (
                        <span className={styles.legendChip}>
                            <span className={styles.legendSchBar} aria-hidden="true" />
                            {t.breakaway.schoolBreakBar}
                        </span>
                    )}
                    {settings.layers.longWeekends && (
                        <span className={`${styles.legendChip} ${styles.legendChipMint}`}>
                            {t.breakaway.longWeekend}
                        </span>
                    )}
                    {settings.layers.bridgeDays && (
                        <span className={`${styles.legendChip} ${styles.legendChipBridge}`}>
                            {t.breakaway.bridgeDay}
                        </span>
                    )}
                </div>
                <div className={styles.toolbarMetaRight}>
                    <span className={styles.eventCountMeta}>
                        {format(
                            monthEventCount === 1 ? t.breakaway.eventInMonth : t.breakaway.eventsInMonth,
                            { count: monthEventCount, month: monthLabel },
                        )}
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

            <div className={styles.monthGridCard} role="grid" aria-label={format(t.breakaway.monthCalendarAria, { month: monthLabel })}>
                <div className={styles.deskDowRow} role="row">
                    {weekdayHeaders.map((dayName, idx) => (
                        <span key={idx} role="columnheader">
                            {dayName.toUpperCase()}
                        </span>
                    ))}
                </div>

                <div
                    className={styles.deskWeeks}
                    style={{ gridTemplateRows: `repeat(${weeks.length}, 1fr)` }}
                >
                    {weeks.map((weekDates, weekIdx) => {
                        const rawSchoolBars = settings.layers.schoolHolidays
                            ? computeSchoolHolidayBarsForWeek(
                                weekDates,
                                holidaysData,
                                selectedCountries,
                                settings.countrySubregions,
                            )
                            : [];
                        const visibleSchoolBars = rawSchoolBars.filter((b) => b.trackIndex < 3);
                        const trackCount =
                            visibleSchoolBars.length > 0
                                ? Math.max(...visibleSchoolBars.map((b) => b.trackIndex)) + 1
                                : 0;

                        const schLanePad = trackCount > 0 ? 8 + trackCount * 20 : 0;
                        const capsuleBottom = trackCount > 0 ? 8 + trackCount * 20 : 6;
                        const bridgeBottom = trackCount > 0 ? 10 + trackCount * 20 : 6;

                        const capsuleSegments: WeekCapsuleSegment[] = [];
                        if (settings.layers.longWeekends) {
                            let col = 1;
                            while (col <= weekDates.length) {
                                const dStr = formatDateString(weekDates[col - 1]);
                                const meta = breakPlan.longWeekendDateMap.get(dStr);
                                if (!meta) {
                                    col++;
                                    continue;
                                }
                                const startCol = col;
                                let lastMeta = meta;
                                while (col + 1 <= weekDates.length) {
                                    const nextStr = formatDateString(weekDates[col]);
                                    const nextMeta = breakPlan.longWeekendDateMap.get(nextStr);
                                    if (nextMeta && nextMeta.breakId === meta.breakId) {
                                        lastMeta = nextMeta;
                                        col++;
                                    } else {
                                        break;
                                    }
                                }
                                const endCol = col;
                                capsuleSegments.push({
                                    breakId: meta.breakId,
                                    startCol,
                                    endCol,
                                    totalDays: meta.totalDays,
                                    openLeft: startCol === 1 && !meta.isStart,
                                    openRight: endCol === weekDates.length && !lastMeta.isEnd,
                                    showBadge: lastMeta.isEnd,
                                });
                                col++;
                            }
                        }

                        return (
                            <div
                                key={weekIdx}
                                className={styles.deskWeekRow}
                                role="row"
                                style={
                                    {
                                        "--sch-lane-pad": `${schLanePad}px`,
                                        "--capsule-bottom": `${capsuleBottom}px`,
                                        "--bridge-bottom": `${bridgeBottom}px`,
                                    } as React.CSSProperties
                                }
                            >
                                {capsuleSegments.map((seg) => (
                                    <div
                                        key={`${seg.breakId}-${seg.startCol}`}
                                        className={[
                                            styles.dLwCapsule,
                                            seg.openLeft && styles.openLeft,
                                            seg.openRight && styles.openRight,
                                        ]
                                            .filter(Boolean)
                                            .join(" ")}
                                        style={{
                                            left: `calc(${seg.startCol - 1} * 100% / 7 + 4px)`,
                                            right: `calc(${7 - seg.endCol} * 100% / 7 + 4px)`,
                                        }}
                                        aria-hidden="true"
                                    >
                                        {seg.showBadge && (
                                            <span
                                                className={[
                                                    styles.dLwBadge,
                                                    seg.startCol === seg.endCol && styles.compactBadge,
                                                ]
                                                    .filter(Boolean)
                                                    .join(" ")}
                                            >
                                                {format(t.breakaway.daysCount, { count: seg.totalDays })}
                                            </span>
                                        )}
                                    </div>
                                ))}

                                {weekDates.map((d) => {
                                    const dateStr = formatDateString(d);
                                    const isOut = d.getMonth() !== month || d.getFullYear() !== year;
                                    const isWknd = isWeekend(d.getDay());
                                    const lwMeta = breakPlan.longWeekendDateMap.get(dateStr);
                                    const inLw = settings.layers.longWeekends && Boolean(lwMeta);
                                    const isBridge = settings.layers.bridgeDays && Boolean(lwMeta?.isBridge);
                                    const isToday = d.isToday();
                                    const isSelected = dateStr === selectedDateStr;

                                    const daySummary = getDayEventsSummary(
                                        dateStr,
                                        eventsByDate,
                                        breakPlan,
                                        selectedCountries,
                                        settings.primaryCountry,
                                        language,
                                    );

                                    const cellClassName = [
                                        styles.dCell,
                                        isOut && styles.out,
                                        isWknd && styles.wknd,
                                        inLw && styles.inLw,
                                        isBridge && styles.bridgeCell,
                                        isToday && styles.isToday,
                                        isSelected && styles.selected,
                                    ]
                                        .filter(Boolean)
                                        .join(" ");

                                    const visiblePills = settings.layers.publicHolidays
                                        ? daySummary.publicHolidays.slice(0, 3)
                                        : [];
                                    const hiddenCount = settings.layers.publicHolidays
                                        ? Math.max(0, daySummary.publicHolidays.length - visiblePills.length)
                                        : 0;

                                    const cellHeadAndPills = (
                                        <>
                                            <div className={styles.dCellHead}>
                                                <span className={styles.dNum}>{d.getDate()}</span>
                                                {isToday && (
                                                    <span className={styles.todayChip}>{t.controls.today}</span>
                                                )}
                                            </div>

                                            {(visiblePills.length > 0 || daySummary.otherEvents.length > 0) && (
                                                <div className={styles.holidayPills}>
                                                    {visiblePills.map((group) => (
                                                        <div
                                                            key={group.key}
                                                            className={styles.holidayEventPill}
                                                            title={group.displayName}
                                                        >
                                                            <FlagStack
                                                                countries={group.countryCodes}
                                                                size={15}
                                                                max={3}
                                                            />
                                                            <span>{group.displayName}</span>
                                                        </div>
                                                    ))}

                                                    {daySummary.otherEvents.slice(0, 2).map((ev, idx) => (
                                                        <div
                                                            key={`other-${idx}-${ev.name}`}
                                                            className={styles.holidayEventPill}
                                                            style={
                                                                ev.color
                                                                    ? { borderLeft: `3px solid ${ev.color}` }
                                                                    : undefined
                                                            }
                                                            title={ev.name}
                                                        >
                                                            {ev.icon && (
                                                                <span className={styles.customEventIcon} aria-hidden="true">
                                                                    {ev.icon}
                                                                </span>
                                                            )}
                                                            <span>{ev.name}</span>
                                                        </div>
                                                    ))}

                                                    {hiddenCount > 0 && (
                                                        <span className={styles.moreEventsHint}>
                                                            {format(t.breakaway.moreCount, { count: hiddenCount })}
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </>
                                    );

                                    return (
                                        <div
                                            key={dateStr}
                                            className={cellClassName}
                                            role="gridcell"
                                            tabIndex={0}
                                            aria-selected={isSelected}
                                            aria-label={dateStr}
                                            onClick={() => onSelectDate(dateStr)}
                                            onMouseEnter={(e) =>
                                                showTooltipForCell(dateStr, e.currentTarget, {
                                                    clientX: e.clientX,
                                                    clientY: e.clientY,
                                                })
                                            }
                                            onMouseMove={(e) =>
                                                showTooltipForCell(dateStr, e.currentTarget, {
                                                    clientX: e.clientX,
                                                    clientY: e.clientY,
                                                })
                                            }
                                            onMouseLeave={() => setTooltip(null)}
                                            onFocus={(e) => showTooltipForCell(dateStr, e.currentTarget)}
                                            onBlur={() => setTooltip(null)}
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter" || e.key === " ") {
                                                    e.preventDefault();
                                                    onSelectDate(dateStr);
                                                }
                                            }}
                                        >
                                            {isBridge ? (
                                                <div className={styles.dBridgeBox}>
                                                    {cellHeadAndPills}
                                                    <span className={styles.bridgePill}>{t.breakaway.bridgeShort}</span>
                                                </div>
                                            ) : (
                                                cellHeadAndPills
                                            )}
                                        </div>
                                    );
                                })}

                                {visibleSchoolBars.map((bar, barIdx) => {
                                    const accent = getSelectedCountryAccent(bar.countryCode, selectedCountries);
                                    const localizedTitle = getLocalizedHolidayName(
                                        bar.name,
                                        bar.countryCode,
                                        language,
                                    );
                                    const ccLabel = getCountryName(bar.countryCode);
                                    const regionText = bar.subregion
                                        ? ` (${getSubregionName(bar.subregion)})`
                                        : bar.continuesPrev
                                            ? t.breakaway.continuedSuffix
                                            : "";
                                    const label = `${localizedTitle} · ${ccLabel}${regionText}`;
                                    const barStartDateStr = formatDateString(weekDates[bar.startCol - 1]);

                                    return (
                                        <button
                                            key={`${bar.countryCode}-${bar.subregion ?? "all"}-${bar.name}-${barIdx}`}
                                            type="button"
                                            className={[
                                                styles.dSchBar,
                                                bar.continuesPrev && styles.continuesPrev,
                                                bar.continuesNext && styles.continuesNext,
                                            ]
                                                .filter(Boolean)
                                                .join(" ")}
                                            style={{
                                                left: `calc(${bar.startCol - 1} * 100% / 7 + 6px)`,
                                                right: `calc(${7 - bar.endCol} * 100% / 7 + 6px)`,
                                                bottom: `${6 + bar.trackIndex * 20}px`,
                                                background: accent.schoolBg,
                                                color: accent.schoolInk,
                                            }}
                                            title={label}
                                            onClick={() => onSelectDate(barStartDateStr)}
                                        >
                                            <CountryFlag
                                                countryCode={bar.countryCode}
                                                size={12}
                                                decorative
                                            />
                                            <span>{label}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        );
                    })}
                </div>
            </div>

            {tooltip && tooltipSummary && (
                <div
                    className={styles.dayTooltip}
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
                                <div className={styles.dtList}>
                                    {visiblePublicHolidays.map((group) => (
                                        <div key={group.key} className={styles.dtHead}>
                                            <span className={styles.dtTitle}>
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
                                        <div className={styles.dtMore}>
                                            {format(t.breakaway.moreCount, { count: extraHolidayCount })}
                                        </div>
                                    )}
                                    {visibleOtherEvents.map((ev, idx) => (
                                        <div key={`other-${idx}-${ev.name}`} className={styles.dtHead}>
                                            <span className={styles.dtTitle}>
                                                {ev.icon ? `${ev.icon} ${ev.name}` : ev.name}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            );
                        }

                        return (
                            <div className={styles.dtHead}>
                                <span className={styles.dtTitle}>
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
                    <div className={styles.dtSub}>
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
                        <div className={styles.dtSchool}>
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
