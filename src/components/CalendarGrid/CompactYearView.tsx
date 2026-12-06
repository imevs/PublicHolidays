import React, { useEffect, useMemo, useRef, useState } from "react";
import type { CalendarDay as CalendarDayType, CalendarMode } from "../../types/index.ts";
import { useTranslation } from "../../i18n/useTranslation.ts";
import { convertDayToEUFormat, formatDateString, getDaysInMonth, isSameDate, isWeekend } from "../../utils/dateUtils.ts";
import { getLongHolidayStyle } from "../../utils/longHolidayColors.ts";
import { type DateString, UTCDate } from "../../utils/UTCDate.ts";
import styles from "./CompactYearView.module.css";

type DaySlot = {
    key: string;
    dayNum: number;
    dateStr: DateString;
    dayDate: UTCDate;
    isOtherMonth: boolean;
} | null;

export interface CompactYearViewProps {
    currentDate: UTCDate;
    selectedDays?: CalendarDayType[];
    onModeChange: (mode: CalendarMode, month: number, options?: { scrollToMonth?: boolean }) => void;
    highlightLongHolidays?: boolean;
}

export const CompactYearView: React.FC<CompactYearViewProps> = ({
    currentDate,
    selectedDays,
    onModeChange,
    highlightLongHolidays,
}) => {
    const { t, getMonthName, format } = useTranslation();
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [pressedMonth, setPressedMonth] = useState<number | null>(null);
    const currentYear = currentDate.getFullYear();
    const today = new UTCDate();
    const weekdayInitials = t.dates.weekdaysShort.map((d) => Array.from(d)[0] ?? d);

    const daysByDate = useMemo(() => {
        const map = new Map<DateString, CalendarDayType>();
        if (!selectedDays) return map;
        for (const d of selectedDays) {
            map.set(formatDateString(d.date), d);
        }
        return map;
    }, [selectedDays]);

    useEffect(() => {
        containerRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }, []);

    return (
        <div ref={containerRef} className={styles.compactYearContainer}>
            <h2 className={styles.compactYearHeading}>{currentYear}</h2>
            <div className={styles.compactYearGrid}>
                {Array.from({ length: 12 }, (_, month) => {
                    const monthName = getMonthName(month);
                    const daysInMonth = getDaysInMonth(currentYear, month);
                    const firstDay = new UTCDate(`${currentYear}-${String(month + 1).padStart(2, "0")}-01`);
                    const dayOfWeek = convertDayToEUFormat(firstDay.getDay()) - 1;
                    const lastDay = new UTCDate(`${currentYear}-${String(month + 1).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`);
                    const maxTrailing = 7 - convertDayToEUFormat(lastDay.getDay());
                    const isPressed = pressedMonth === month;

                    let visibleLeadingCount = 0;
                    if (highlightLongHolidays && dayOfWeek > 0 && daysByDate.get(formatDateString(firstDay))?.isLongHoliday) {
                        for (let offset = 1; offset <= dayOfWeek; offset++) {
                            const prev = new UTCDate(firstDay);
                            prev.setDate(firstDay.getDate() - offset);
                            if (daysByDate.get(formatDateString(prev))?.isLongHoliday) {
                                visibleLeadingCount++;
                            } else {
                                break;
                            }
                        }
                    }
                    const firstVisibleLeadingIdx = dayOfWeek - visibleLeadingCount;

                    let visibleTrailingCount = 0;
                    if (highlightLongHolidays && maxTrailing > 0 && daysByDate.get(formatDateString(lastDay))?.isLongHoliday) {
                        for (let offset = 1; offset <= maxTrailing; offset++) {
                            const next = new UTCDate(lastDay);
                            next.setDate(lastDay.getDate() + offset);
                            if (daysByDate.get(formatDateString(next))?.isLongHoliday) {
                                visibleTrailingCount++;
                            } else {
                                break;
                            }
                        }
                    }

                    const slots: DaySlot[] = [];
                    for (let idx = 0; idx < firstVisibleLeadingIdx; idx++) {
                        slots.push(null);
                    }
                    for (let idx = firstVisibleLeadingIdx; idx < dayOfWeek; idx++) {
                        const prev = new UTCDate(firstDay);
                        prev.setDate(firstDay.getDate() - (dayOfWeek - idx));
                        slots.push({
                            key: `prev-${idx}`,
                            dayNum: prev.getDate(),
                            dateStr: formatDateString(prev),
                            dayDate: prev,
                            isOtherMonth: true,
                        });
                    }
                    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
                        const dateStr: DateString = `${currentYear}-${String(month + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
                        slots.push({
                            key: String(dayNum),
                            dayNum,
                            dateStr,
                            dayDate: new UTCDate(dateStr),
                            isOtherMonth: false,
                        });
                    }
                    for (let idx = 1; idx <= visibleTrailingCount; idx++) {
                        const next = new UTCDate(lastDay);
                        next.setDate(lastDay.getDate() + idx);
                        slots.push({
                            key: `next-${idx}`,
                            dayNum: next.getDate(),
                            dateStr: formatDateString(next),
                            dayDate: next,
                            isOtherMonth: true,
                        });
                    }

                    return (
                        <button
                            key={month}
                            type="button"
                            data-month={month + 1}
                            data-pressed={isPressed ? "true" : undefined}
                            className={[
                                styles.compactMonthCard,
                                isPressed ? styles.compactMonthCardPressed : "",
                            ]
                                .filter(Boolean)
                                .join(" ")}
                            aria-label={format(t.calendarGrid.clickToOpenInMultiCountryView, { month: monthName })}
                            onPointerDown={(e) => {
                                if (e.pointerType === "mouse" && e.button !== 0) return;
                                setPressedMonth(month);
                            }}
                            onPointerCancel={() => setPressedMonth((prev) => (prev === month ? null : prev))}
                            onPointerLeave={() => setPressedMonth((prev) => (prev === month ? null : prev))}
                            onBlur={() => setPressedMonth((prev) => (prev === month ? null : prev))}
                            onClick={() => {
                                setPressedMonth(null);
                                onModeChange("year", month, { scrollToMonth: true });
                            }}
                        >
                            <span className={styles.compactMonthTitle}>{monthName}</span>
                            <div className={styles.compactWeekdayRow} aria-hidden="true">
                                {weekdayInitials.map((initial, idx) => (
                                    <span key={idx} className={styles.compactWeekday}>
                                        {initial}
                                    </span>
                                ))}
                            </div>
                            <div className={styles.compactDaysGrid}>
                                {slots.map((slot, slotIdx) => {
                                    if (!slot) {
                                        return <span key={`empty-${slotIdx}`} aria-hidden="true" />;
                                    }

                                    const colIdx = slotIdx % 7;
                                    const dayData = daysByDate.get(slot.dateStr);
                                    const isTodayCell = isSameDate(slot.dayDate, today);
                                    const isWeekendCell = isWeekend(slot.dayDate.getDay());
                                    const isHolidayCell = Boolean(dayData && dayData.events.length > 0);
                                    const isLongHolidayCell = Boolean(highlightLongHolidays && dayData?.isLongHoliday);

                                    const prevSlot = colIdx > 0 ? slots[slotIdx - 1] : null;
                                    const nextSlot = colIdx < 6 ? (slots[slotIdx + 1] ?? null) : null;
                                    const prevIsLong = Boolean(highlightLongHolidays && prevSlot && daysByDate.get(prevSlot.dateStr)?.isLongHoliday);
                                    const nextIsLong = Boolean(highlightLongHolidays && nextSlot && daysByDate.get(nextSlot.dateStr)?.isLongHoliday);

                                    let longHolidayPos: "start" | "middle" | "end" | "single" | undefined;
                                    if (isLongHolidayCell) {
                                        if (!prevIsLong && nextIsLong) {
                                            longHolidayPos = "start";
                                        } else if (prevIsLong && nextIsLong) {
                                            longHolidayPos = "middle";
                                        } else if (prevIsLong && !nextIsLong) {
                                            longHolidayPos = "end";
                                        } else {
                                            longHolidayPos = "single";
                                        }
                                    }

                                    const posClass = longHolidayPos === "start"
                                        ? styles.compactLongHolidayStart
                                        : longHolidayPos === "middle"
                                            ? styles.compactLongHolidayMiddle
                                            : longHolidayPos === "end"
                                                ? styles.compactLongHolidayEnd
                                                : longHolidayPos === "single"
                                                    ? styles.compactLongHolidaySingle
                                                    : "";

                                    const dayClasses = [
                                        styles.compactDay,
                                        isWeekendCell ? styles.compactWeekend : "",
                                        isHolidayCell ? styles.compactHoliday : "",
                                        isTodayCell ? styles.compactToday : "",
                                        isLongHolidayCell ? styles.compactLongHoliday : "",
                                        isLongHolidayCell ? posClass : "",
                                        slot.isOtherMonth ? styles.compactOtherMonth : "",
                                    ]
                                        .filter(Boolean)
                                        .join(" ");

                                    return (
                                        <span
                                            key={slot.key}
                                            className={dayClasses}
                                            style={isLongHolidayCell ? getLongHolidayStyle(dayData?.longHolidayColors, true) : undefined}
                                            data-holiday={isHolidayCell ? "true" : undefined}
                                            data-long-holiday={isLongHolidayCell ? "true" : undefined}
                                            data-long-holiday-pos={longHolidayPos}
                                            data-other-month={slot.isOtherMonth ? "true" : undefined}
                                        >
                                            {slot.dayNum}
                                        </span>
                                    );
                                })}
                            </div>
                        </button>
                    );
                })}
            </div>
        </div>
    );
};
