import { CalendarDay as CalendarDayType, CalendarMode, HolidayWithCountry } from "../../types/index.ts";
import { formatDateToReadable } from "../../utils/dateUtils.ts";

import styles from "./EventsList.module.css";
import { getFlagEmoji } from "../../utils/countryFlags.ts";
import type { UTCDate } from "../../utils/UTCDate.ts";
import { getLink } from "../../data/holidays_descriptions/getLink.ts";
import type { Description } from "../../data/holidays_descriptions/all.ts";
import { useTranslation } from "../../i18n/useTranslation.ts";
import { getLocalizedHolidayName } from "../../i18n/holidayNames.ts";

export type EventsListProps = {
    selectedYearDays: CalendarDayType[];
    currentDate: UTCDate;
    mode: CalendarMode;
    countryData: Record<string, Description>;
    selectedCountriesCount?: number;
}

export function EventsList({
    selectedYearDays,
    currentDate,
    mode,
    countryData,
    selectedCountriesCount,
}: EventsListProps) {
    const { intlLocale, getCountryName, language } = useTranslation();
    const seenRanges = new Set<string>();

    const filteredDays = selectedYearDays
        .filter(day => mode === "month" ? day.date.getMonth() === currentDate.getMonth() : true)
        .map(day => {
            const filteredEvents = day.events.filter(event => {
                if (event.isRange && event.rangeStart && event.endDate) {
                    const key = `${event.kind}-${event.kind === "publicHoliday" ? event.countryCode : ""}-${event.name}-${event.rangeStart}-${event.endDate}`;
                    if (seenRanges.has(key)) {
                        return false;
                    }
                    seenRanges.add(key);
                }
                return true;
            });
            return { ...day, events: filteredEvents };
        })
        .filter(day => day.events.length > 0);

    const publicHolidays = filteredDays.flatMap(d =>
        d.events.filter((e): e is HolidayWithCountry => e.kind === "publicHoliday")
    );
    const uniqueCountryCodes = new Set(publicHolidays.map(h => h.countryCode));
    const isSingleCountry =
        (selectedCountriesCount !== undefined ? selectedCountriesCount === 1 : uniqueCountryCodes.size === 1)
        && uniqueCountryCodes.size === 1;
    const singleCountrySample = isSingleCountry ? publicHolidays[0] : null;
    const eventClassName = isSingleCountry ? styles.eventsCompact : styles.events;
    const totalEventsCount = filteredDays.reduce((sum, d) => sum + d.events.length, 0);
    const density = totalEventsCount > 28 ? "ultra" : totalEventsCount > 16 ? "dense" : "normal";

    return <div className={styles.eventsList} data-density={density}>
        {singleCountrySample && (
            <div className={styles.singleCountryHeader} data-single-country-header="true">
                <span>{getFlagEmoji(singleCountrySample.countryCode)}&nbsp;</span>
                <strong>{getCountryName(singleCountrySample.countryCode, singleCountrySample.country)}</strong>
            </div>
        )}
        <div className={[styles.eventsWrapper, isSingleCountry ? styles.eventsWrapperCompact : ""].filter(Boolean).join(" ")}>
            {filteredDays
                .map(date => (
                    <div
                        className={[
                            styles.dateEvents,
                            isSingleCountry ? styles.dateEventsCompact : "",
                            isSingleCountry && date.events.length === 1 ? styles.dateEventsInline : "",
                        ].filter(Boolean).join(" ")}
                        key={date.date.valueOf()}
                    >
                        <div className={[styles.eventsDate, isSingleCountry ? styles.eventsDateCompact : ""].filter(Boolean).join(" ")}>
                            <b>{formatDateToReadable(date.date, intlLocale)}</b>
                        </div>
                        {date.events.map(event => (
                            event.kind === "publicHoliday"
                                ? <div className={eventClassName} key={event.name + event.countryCode + (event.rangeStart ?? event.date)}>
                                    {!isSingleCountry && (
                                        <>
                                            <span>{getFlagEmoji(event.countryCode)}&nbsp;</span>
                                            <strong>{getCountryName(event.countryCode, event.country)}&nbsp;</strong>
                                        </>
                                    )}
                                    <a target="_blank" href={getLink(event.date, event.country, event.name, countryData)}>{getLocalizedHolidayName(event.name, event.countryCode, language)}</a>
                                    {event.isRange && event.rangeStart && event.endDate && (
                                        <span> ({event.rangeStart} → {event.endDate})</span>
                                    )}
                                </div>
                                : <div className={eventClassName} key={event.name + (event.rangeStart ?? event.date)}>
                                    {event.icon} {event.name}
                                    {event.isRange && event.rangeStart && event.endDate && (
                                        <span> ({event.rangeStart} → {event.endDate})</span>
                                    )}
                                </div>
                        ))}
                    </div>
                ))
            }
        </div>
    </div>;
}
