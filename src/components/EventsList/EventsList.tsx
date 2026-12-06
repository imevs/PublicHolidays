import { CalendarDay as CalendarDayType, CalendarEvent, CalendarMode, HolidayWithCountry } from "../../types/index.ts";
import { formatDateToReadable } from "../../utils/dateUtils.ts";

import styles from "./EventsList.module.css";
import { getFlagEmoji } from "../../utils/countryFlags.ts";
import type { UTCDate } from "../../utils/UTCDate.ts";
import { getLink } from "../../data/holidays_descriptions/getLink.ts";
import type { Description } from "../../data/holidays_descriptions/all.ts";
import { useTranslation } from "../../i18n/useTranslation.ts";
import { getLocalizedHolidayName } from "../../i18n/holidayNames.ts";
import { getSubregionName } from "../../data/subregionNames.ts";

export type EventsListProps = {
    selectedYearDays: CalendarDayType[];
    currentDate: UTCDate;
    mode: CalendarMode;
    countryData: Record<string, Description>;
    selectedCountriesCount?: number;
}

type GroupedCalendarEvent = {
    event: CalendarEvent;
    subregions: string[];
};

export function EventsList({
    selectedYearDays,
    currentDate,
    mode,
    countryData,
    selectedCountriesCount,
}: EventsListProps) {
    const { intlLocale, getCountryName, language } = useTranslation();
    if (mode === "compactYear") {
        return null;
    }
    const groupedByKey = new Map<string, GroupedCalendarEvent>();

    const countrySubregions = new Map<string, Set<string>>();
    for (const day of selectedYearDays) {
        for (const event of day.events) {
            if (event.kind === "publicHoliday" && event.subregion) {
                let set = countrySubregions.get(event.countryCode);
                if (!set) {
                    set = new Set<string>();
                    countrySubregions.set(event.countryCode, set);
                }
                set.add(event.subregion);
            }
        }
    }

    const filteredDays = selectedYearDays
        .filter(day => mode === "month" ? day.date.getMonth() === currentDate.getMonth() : true)
        .map(day => {
            const groupedEvents: GroupedCalendarEvent[] = [];
            for (const event of day.events) {
                if (event.kind === "publicHoliday") {
                    const hasSubregion = Boolean(event.subregion);
                    const rangePart = event.isRange && event.rangeStart && event.endDate
                        ? `${event.rangeStart}|${event.endDate}`
                        : `${event.date}|`;
                    const key = `publicHoliday|${event.countryCode}|${hasSubregion ? "sub" : "nat"}|${event.name}|${rangePart}`;
                    const existing = groupedByKey.get(key);
                    if (existing) {
                        if (event.subregion && !existing.subregions.includes(event.subregion)) {
                            existing.subregions.push(event.subregion);
                        }
                        continue;
                    }
                    const entry: GroupedCalendarEvent = {
                        event,
                        subregions: event.subregion ? [event.subregion] : [],
                    };
                    groupedByKey.set(key, entry);
                    groupedEvents.push(entry);
                } else if (event.isRange && event.rangeStart && event.endDate) {
                    const key = `other||${event.name}|${event.rangeStart}|${event.endDate}`;
                    if (groupedByKey.has(key)) {
                        continue;
                    }
                    const entry: GroupedCalendarEvent = { event, subregions: [] };
                    groupedByKey.set(key, entry);
                    groupedEvents.push(entry);
                } else {
                    groupedEvents.push({ event, subregions: [] });
                }
            }
            return { ...day, events: groupedEvents };
        })
        .filter(day => day.events.length > 0);

    for (const grouped of groupedByKey.values()) {
        grouped.subregions.sort((a, b) => getSubregionName(a).localeCompare(getSubregionName(b)));
    }

    const publicHolidays = filteredDays.flatMap(d =>
        d.events
            .map(g => g.event)
            .filter((e): e is HolidayWithCountry => e.kind === "publicHoliday")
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
                        {date.events.map(({ event, subregions }) => {
                            if (event.kind === "publicHoliday") {
                                const totalCountrySubregions = countrySubregions.get(event.countryCode)?.size ?? 0;
                                const showSubregions =
                                    subregions.length > 0 &&
                                    !(totalCountrySubregions > 1 && subregions.length >= totalCountrySubregions);

                                return <div
                                    className={eventClassName}
                                    key={`${event.name}|${event.countryCode}|${event.rangeStart ?? event.date}|${event.endDate ?? ""}|${subregions.join(",")}`}
                                >
                                    {!isSingleCountry && (
                                        <>
                                            <span>{getFlagEmoji(event.countryCode)}&nbsp;</span>
                                            <strong>{getCountryName(event.countryCode, event.country)}&nbsp;</strong>
                                        </>
                                    )}
                                    <a target="_blank" href={getLink(event.date, event.country, event.name, countryData)}>{getLocalizedHolidayName(event.name, event.countryCode, language)}</a>
                                    {showSubregions && (
                                        <span className={styles.subregions}> ({subregions.map(getSubregionName).join(", ")})</span>
                                    )}
                                    {event.isRange && event.rangeStart && event.endDate && (
                                        <span> ({event.rangeStart} → {event.endDate})</span>
                                    )}
                                </div>;
                            }

                            return <div className={eventClassName} key={event.name + (event.rangeStart ?? event.date)}>
                                {event.icon} {event.name}
                                {event.isRange && event.rangeStart && event.endDate && (
                                    <span> ({event.rangeStart} → {event.endDate})</span>
                                )}
                            </div>;
                        })}
                    </div>
                ))
            }
        </div>
    </div>;
}
