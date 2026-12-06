import React, { useEffect, useMemo, useRef, useState } from "react";
import type { CalendarDay as CalendarDayType, CalendarMode } from "../../types/index.ts";
import { useTranslation } from "../../i18n/useTranslation.ts";
import { convertDayToEUFormat, formatDateString, getDaysInMonth, isSameDate, isWeekend } from "../../utils/dateUtils.ts";
import { type DateString, UTCDate } from "../../utils/UTCDate.ts";
import styles from "./CompactYearView.module.css";

export interface CompactYearViewProps {
    currentDate: UTCDate;
    selectedDays?: CalendarDayType[];
    onModeChange: (mode: CalendarMode, month: number, options?: { scrollToMonth?: boolean }) => void;
}

export const CompactYearView: React.FC<CompactYearViewProps> = ({
    currentDate,
    selectedDays,
    onModeChange,
}) => {
    const { t, getMonthName, format } = useTranslation();
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [pressedMonth, setPressedMonth] = useState<number | null>(null);
    const currentYear = currentDate.getFullYear();
    const today = new UTCDate();
    const weekdayInitials = t.dates.weekdaysShort.map((d) => Array.from(d)[0] ?? d);

    const holidayDates = useMemo(() => {
        const set = new Set<DateString>();
        if (!selectedDays) return set;
        for (const d of selectedDays) {
            if (d.events.length > 0) {
                set.add(formatDateString(d.date));
            }
        }
        return set;
    }, [selectedDays]);

    useEffect(() => {
        containerRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }, []);

    return (
        <div ref={containerRef} className={styles.compactYearContainer}>
            <h1 className={styles.compactYearHeading}>{currentYear}</h1>
            <div className={styles.compactYearGrid}>
                {Array.from({ length: 12 }, (_, month) => {
                    const monthName = getMonthName(month);
                    const daysInMonth = getDaysInMonth(currentYear, month);
                    const firstDay = new UTCDate(`${currentYear}-${String(month + 1).padStart(2, "0")}-01`);
                    const dayOfWeek = convertDayToEUFormat(firstDay.getDay()) - 1;
                    const isPressed = pressedMonth === month;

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
                                {Array.from({ length: dayOfWeek }, (_, idx) => (
                                    <span key={`empty-${idx}`} aria-hidden="true" />
                                ))}
                                {Array.from({ length: daysInMonth }, (_, idx) => {
                                    const dayNum = idx + 1;
                                    const dateStr: DateString = `${currentYear}-${String(month + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
                                    const dayDate = new UTCDate(dateStr);
                                    const isTodayCell = isSameDate(dayDate, today);
                                    const isWeekendCell = isWeekend(dayDate.getDay());
                                    const isHolidayCell = holidayDates.has(dateStr);
                                    const dayClasses = [
                                        styles.compactDay,
                                        isWeekendCell ? styles.compactWeekend : "",
                                        isHolidayCell ? styles.compactHoliday : "",
                                        isTodayCell ? styles.compactToday : "",
                                    ]
                                        .filter(Boolean)
                                        .join(" ");

                                    return (
                                        <span key={dayNum} className={dayClasses} data-holiday={isHolidayCell ? "true" : undefined}>
                                            {dayNum}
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
