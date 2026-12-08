import type { CountryCode } from "../../../data/countryNames.ts";
import { getLocalizedHolidayName } from "../../../i18n/holidayNames.ts";
import type { LanguageCode } from "../../../i18n/types.ts";
import type { CalendarEvent, HolidayWithCountry, OtherEvent } from "../../../types/index.ts";
import { getCountryAccent, type CountryAccent } from "../../../utils/countryAccents.ts";
import {
    type BreakOpportunity,
    type BreakPlanResult,
    filterHolidaysBySubregion,
} from "../../../utils/breakPlanner.ts";
import { formatDateString } from "../../../utils/dateUtils.ts";
import { type DateString, UTCDate } from "../../../utils/UTCDate.ts";
import type { DayEventsSummary, GroupedDayHoliday } from "./types.ts";

export function formatCountryCodeLabel(code: CountryCode | string): string {
    const upper = code.toUpperCase();
    return upper === "GB" ? "UK" : upper;
}

export function getSelectedCountryAccent(
    countryCode: CountryCode | string,
    selectedCountries: readonly CountryCode[],
): CountryAccent {
    const upper = countryCode.toUpperCase() as CountryCode;
    const idx = selectedCountries.indexOf(upper);
    return getCountryAccent(upper, idx >= 0 ? idx : undefined);
}

export function isSchoolHolidayEvent(event: CalendarEvent): boolean {
    return event.kind === "publicHoliday" && event.type?.includes("School Holiday") === true;
}

export function isPublicHolidayEvent(event: CalendarEvent): boolean {
    return event.kind === "publicHoliday" && event.type?.includes("School Holiday") !== true;
}

export function pickLocalizedHolidayName(
    name: string,
    countryCodes: readonly CountryCode[],
    primaryCountry: CountryCode,
    language: LanguageCode,
): string {
    const preferred = countryCodes.includes(primaryCountry)
        ? primaryCountry
        : (countryCodes[0] ?? primaryCountry);
    return getLocalizedHolidayName(name, preferred, language);
}

/**
 * Groups public holidays on a single date by English holiday name so multi-country
 * shared holidays (e.g. Labour Day, Ascension Day) render as one pill with a FlagStack.
 */
export function groupPublicHolidays(
    events: readonly HolidayWithCountry[],
    selectedCountries: readonly CountryCode[],
    primaryCountry: CountryCode,
    language: LanguageCode,
): GroupedDayHoliday[] {
    const byName = new Map<string, HolidayWithCountry[]>();

    for (const ev of events) {
        const key = ev.name.trim();
        let list = byName.get(key);
        if (!list) {
            list = [];
            byName.set(key, list);
        }
        list.push(ev);
    }

    const orderMap = new Map<CountryCode, number>();
    selectedCountries.forEach((cc, idx) => orderMap.set(cc, idx));

    const groups: GroupedDayHoliday[] = [];
    for (const [key, groupEvents] of byName.entries()) {
        const uniqueCountries: CountryCode[] = [];
        const localNames: string[] = [];

        for (const ev of groupEvents) {
            if (!uniqueCountries.includes(ev.countryCode)) {
                uniqueCountries.push(ev.countryCode);
            }
            if (ev.localName && !localNames.includes(ev.localName)) {
                localNames.push(ev.localName);
            }
        }

        uniqueCountries.sort(
            (a, b) => (orderMap.get(a) ?? 999) - (orderMap.get(b) ?? 999),
        );

        const isSharedByAll =
            selectedCountries.length >= 2 &&
            selectedCountries.every((cc) => uniqueCountries.includes(cc));

        groups.push({
            key,
            name: key,
            displayName: pickLocalizedHolidayName(key, uniqueCountries, primaryCountry, language),
            localNames,
            countryCodes: uniqueCountries,
            events: groupEvents,
            isSharedByAll,
        });
    }

    return groups;
}

export function buildFilteredEventsIndex(
    holidaysData: readonly CalendarEvent[],
    selectedCountries: readonly CountryCode[],
    countrySubregions: Readonly<Record<string, string>>,
): Map<DateString, CalendarEvent[]> {
    const filtered = filterHolidaysBySubregion(holidaysData, selectedCountries, countrySubregions);
    const map = new Map<DateString, CalendarEvent[]>();
    for (const ev of filtered) {
        let list = map.get(ev.date);
        if (!list) {
            list = [];
            map.set(ev.date, list);
        }
        list.push(ev);
    }
    return map;
}

export function getDayEventsSummary(
    dateStr: DateString,
    eventsByDate: ReadonlyMap<DateString, readonly CalendarEvent[]>,
    breakPlan: BreakPlanResult,
    selectedCountries: readonly CountryCode[],
    primaryCountry: CountryCode,
    language: LanguageCode,
): DayEventsSummary {
    const raw = eventsByDate.get(dateStr) ?? [];
    const rawPublicHolidays: HolidayWithCountry[] = [];
    const schoolHolidays: HolidayWithCountry[] = [];
    const otherEvents: OtherEvent[] = [];

    for (const ev of raw) {
        if (ev.kind === "other") {
            otherEvents.push(ev);
        } else if (ev.type?.includes("School Holiday") === true) {
            schoolHolidays.push(ev);
        } else {
            rawPublicHolidays.push(ev);
        }
    }

    const publicHolidays = groupPublicHolidays(
        rawPublicHolidays,
        selectedCountries,
        primaryCountry,
        language,
    );

    const lwMeta = breakPlan.longWeekendDateMap.get(dateStr);
    const activeBreak = lwMeta
        ? (breakPlan.breaks.find((b) => b.id === lwMeta.breakId) ?? null)
        : null;

    return {
        dateStr,
        publicHolidays,
        rawPublicHolidays,
        schoolHolidays,
        otherEvents,
        activeBreak,
    };
}

export function findDefaultSelectedDate(
    year: number,
    month: number | null,
    eventsByDate: ReadonlyMap<DateString, readonly CalendarEvent[]>,
): DateString {
    const today = new UTCDate();
    const todayStr = formatDateString(today);

    const monthPrefix =
        month !== null
            ? `${year}-${String(month + 1).padStart(2, "0")}-`
            : `${year}-`;

    const matchingDates: DateString[] = [];
    for (const [dateStr, list] of eventsByDate.entries()) {
        if (!dateStr.startsWith(monthPrefix)) continue;
        if (list.some((ev) => ev.kind === "other" || isPublicHolidayEvent(ev))) {
            matchingDates.push(dateStr);
        }
    }
    matchingDates.sort();

    if (matchingDates.length > 0) {
        if (month === null || (today.getFullYear() === year && today.getMonth() === month)) {
            const upcoming = matchingDates.find((d) => d >= todayStr);
            if (upcoming) return upcoming;
        }
        return matchingDates[0];
    }

    if (today.getFullYear() === year && (month === null || today.getMonth() === month)) {
        return todayStr;
    }

    const fallbackMonth = month !== null ? month + 1 : 1;
    return `${year}-${String(fallbackMonth).padStart(2, "0")}-01` as DateString;
}

export function formatShortMonthDay(dateStr: DateString, intlLocale: string): string {
    const d = new UTCDate(dateStr);
    return new Intl.DateTimeFormat(intlLocale, {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
    }).format(d.valueOf());
}

export function formatDateRangeLabel(
    startDate: DateString,
    endDate: DateString,
    intlLocale: string,
): string {
    const start = formatShortMonthDay(startDate, intlLocale);
    if (startDate === endDate) return start;
    const end = formatShortMonthDay(endDate, intlLocale);
    return `${start} – ${end}`;
}

export function formatFullDateLabel(dateStr: DateString, intlLocale: string): string {
    const d = new UTCDate(dateStr);
    return new Intl.DateTimeFormat(intlLocale, {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
    }).format(d.valueOf());
}

export function formatWeekdayShort(dateStr: DateString, intlLocale: string): string {
    const d = new UTCDate(dateStr);
    return new Intl.DateTimeFormat(intlLocale, {
        weekday: "short",
        timeZone: "UTC",
    }).format(d.valueOf());
}

export function getWeekdayHeaders(
    weekStart: "mon" | "sun",
    shortDayNames: readonly string[],
): string[] {
    if (shortDayNames.length === 7) {
        if (weekStart === "sun") {
            return [shortDayNames[6], ...shortDayNames.slice(0, 6)];
        }
        return [...shortDayNames];
    }
    return weekStart === "sun"
        ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
        : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
}

export function getDaysInMonthUtc(year: number, month: number): number {
    return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

export function buildBreakICSEvents(
    brk: BreakOpportunity,
    holidaysData: readonly CalendarEvent[],
    selectedCountries: readonly CountryCode[],
    countrySubregions: Readonly<Record<string, string>>,
): CalendarEvent[] {
    const filtered = filterHolidaysBySubregion(holidaysData, selectedCountries, countrySubregions);
    const matching: CalendarEvent[] = [];
    const seen = new Set<string>();

    for (const ev of filtered) {
        if (ev.date < brk.startDate || ev.date > brk.endDate) continue;
        if (isSchoolHolidayEvent(ev)) continue;
        const suffix = ev.kind === "publicHoliday" ? ev.countryCode : "other";
        const key = `${ev.date}::${ev.name}::${suffix}`;
        if (!seen.has(key)) {
            seen.add(key);
            matching.push(ev);
        }
    }

    for (const bridgeDate of brk.bridgeDates) {
        matching.push({
            date: bridgeDate,
            name: `Bridge PTO (${brk.title})`,
            localName: `${brk.totalDays}-day break (${brk.startDate} – ${brk.endDate})`,
            kind: "other",
            icon: "🌉",
        });
    }

    return matching.sort((a, b) => a.date.localeCompare(b.date));
}
