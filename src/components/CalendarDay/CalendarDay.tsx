import React from "react";
import { CalendarDay as CalendarDayType, type OtherEvent } from "../../types/index.ts";
import { getFlagEmoji } from "../../utils/countryFlags.ts";
import styles from "./CalendarDay.module.css";
import { getLink } from "../../data/holidays_descriptions/getLink.ts";
import { UTCDate } from "../../utils/UTCDate.ts";
import type { Description } from "../../data/holidays_descriptions/all.ts";
import { handleKeyboardActivation } from "../../utils/a11y.ts";
import { useTranslation } from "../../i18n/useTranslation.ts";
import { getLocalizedHolidayName } from "../../i18n/holidayNames.ts";
import { getLongHolidayStyle, getLongHolidayTooltip } from "../../utils/longHolidayColors.ts";

interface CalendarDayProps {
    day: CalendarDayType;
    isSelected?: boolean;
    isEditable: boolean;
    countryData: Record<string, Description>;
    setDateForPopup(date: UTCDate): void;
    onSelectDay?: (date: UTCDate) => void;
    onSelectEvent?: (date: UTCDate, event: OtherEvent) => void;
    highlightLongHolidays?: boolean;
}

const CalendarDay: React.FC<CalendarDayProps> = ({
    day,
    setDateForPopup,
    onSelectDay,
    onSelectEvent,
    isSelected,
    isEditable,
    countryData,
    highlightLongHolidays,
}) => {
    const { getCountryName, language, t, format } = useTranslation();
    const isSchoolHoliday = (e: CalendarDayType["events"][number]) => e.kind === "publicHoliday" && e.type?.includes("School Holiday") === true;
    const hasSchoolHoliday = day.isCurrentMonth && day.events.some(isSchoolHoliday);
    const hasRangeEvent = day.isCurrentMonth && day.events.some((e) => Boolean(e.isRange) && !isSchoolHoliday(e));
    const canOpenDayDetails = !isEditable && Boolean(onSelectDay) && day.isCurrentMonth && day.events.length > 0;
    const dayClasses = [
        styles.calendarDay,
        !day.isCurrentMonth && styles.otherMonth,
        day.isToday && styles.today,
        isSelected ? styles.selectedDate : "",
        isEditable || canOpenDayDetails ? styles.isClickable : "",
        day.isWeekend ? styles.holiday : "",
        hasRangeEvent && styles.hasRangeEvent,
        hasSchoolHoliday && !hasRangeEvent && styles.hasSchoolHoliday,
        highlightLongHolidays && day.isLongHoliday && styles.longHoliday,
    ].filter(Boolean).join(" ");

    const monthNumber = day.date.getMonth() + 1; // 1-12
    const longHolidayTitle = highlightLongHolidays && day.isLongHoliday ? getLongHolidayTooltip(day.longHolidayDetails, getCountryName, format, t.calendarGrid.longHolidayTooltip, t.calendarGrid.longHolidayTooltipCustom) : undefined;

    return (
        <div
            key={day.date.toDateString()}
            className={dayClasses}
            data-month={monthNumber}
            title={longHolidayTitle}
            style={highlightLongHolidays && day.isLongHoliday ? getLongHolidayStyle(day.longHolidayColors, false) : undefined}
            role={isEditable || canOpenDayDetails ? "button" : undefined}
            tabIndex={isEditable || canOpenDayDetails ? 0 : undefined}
            onClick={isEditable ? () => setDateForPopup(day.date) : canOpenDayDetails ? () => onSelectDay?.(day.date) : undefined}
            onKeyDown={isEditable
                ? (e) => handleKeyboardActivation(e, () => setDateForPopup(day.date), { selfOnly: true })
                : canOpenDayDetails
                    ? (e) => handleKeyboardActivation(e, () => onSelectDay?.(day.date), { selfOnly: true })
                    : undefined}
        >
            <div className={styles.dayNumber}>{day.dayNumber}</div>
            {day.isCurrentMonth && day.events.map((holiday, idx) => {
                const holidayIsSchool = isSchoolHoliday(holiday);
                const rangePosClass = holiday.isRange
                    ? holiday.rangePosition === "start" ? styles.rangeStart
                        : holiday.rangePosition === "end" ? styles.rangeEnd
                            : holiday.rangePosition === "middle" ? styles.rangeMiddle
                                : styles.rangeSingle
                    : "";
                const eventClass = [
                    styles.event,
                    holidayIsSchool ? styles.schoolHolidayEvent : (holiday.isRange ? styles.rangeEvent : ""),
                    rangePosClass,
                ].filter(Boolean).join(" ");

                return holiday.kind === "publicHoliday" ? (
                    <a
                        key={idx}
                        href={getLink(holiday.date, holiday.country, holiday.name, countryData)}
                        onClick={(e) => e.stopPropagation()}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        <div className={eventClass} title={`${holiday.localName}`}>
                            <span className={styles.eventIcon}>{getFlagEmoji(holiday.countryCode)}</span>{" "}
                            <span className={styles.eventText} title={`${holiday.localName}`}>
                                {getCountryName(holiday.countryCode, holiday.country)}: {getLocalizedHolidayName(holiday.name, holiday.countryCode, language)}
                                {holiday.isRange && holiday.rangeStart && holiday.endDate && (
                                    <span className={styles.rangeSpan}> ({holiday.rangeStart} → {holiday.endDate})</span>
                                )}
                            </span>
                        </div>
                    </a>
                ) : (
                    <div
                        key={idx}
                        className={eventClass}
                        title={`${holiday.localName}`}
                        role={isEditable && onSelectEvent ? "button" : undefined}
                        tabIndex={isEditable && onSelectEvent ? 0 : undefined}
                        onClick={(e) => {
                            e.stopPropagation();
                            if (isEditable && onSelectEvent) {
                                onSelectEvent(day.date, holiday);
                            }
                        }}
                        onKeyDown={isEditable && onSelectEvent
                            ? (e) => handleKeyboardActivation(e, () => onSelectEvent(day.date, holiday), { stopPropagation: true })
                            : undefined}
                    >
                        <span className={styles.eventIcon}>{holiday.icon}</span>{" "}
                        <span className={styles.eventText}>
                            {holiday.name}
                            {holiday.isRange && holiday.rangeStart && holiday.endDate && (
                                <span className={styles.rangeSpan}> ({holiday.rangeStart} → {holiday.endDate})</span>
                            )}
                        </span>
                    </div>
                );
            })}
        </div>
    );
};

export default CalendarDay;
