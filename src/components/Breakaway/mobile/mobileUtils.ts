import type { CountryCode } from "../../../data/countryNames.ts";
import { getContinentCacheKey, isAllowedCountry, loadContinentHolidays, type ContinentId, COUNTRY_TO_CONTINENT } from "../../../data/holidays_v2/continents/index.ts";
import type { WeekStart } from "../../../hooks/useBreakawaySettings.ts";
import type { CalendarEvent, HolidayWithCountry, OtherEvent } from "../../../types/index.ts";
import { getCountryAccent, type CountryAccent } from "../../../utils/countryAccents.ts";
import { convertEvents } from "../../../utils/convertEvents.ts";
import { formatDateString } from "../../../utils/dateUtils.ts";
import { type DateString, UTCDate } from "../../../utils/UTCDate.ts";

export function isSchoolHolidayEvent(ev: CalendarEvent): boolean {
    return ev.kind === "publicHoliday" && ev.type?.includes("School Holiday") === true;
}

export function isPublicHolidayEvent(ev: CalendarEvent): ev is HolidayWithCountry {
    return ev.kind === "publicHoliday" && ev.type?.includes("School Holiday") !== true;
}

export function isCustomEvent(ev: CalendarEvent): ev is OtherEvent {
    return ev.kind === "other";
}

export function getSelectedCountryAccent(
    countryCode: CountryCode | string,
    selectedCountries: readonly CountryCode[],
): CountryAccent {
    const idx = selectedCountries.indexOf(countryCode as CountryCode);
    return getCountryAccent(countryCode, idx >= 0 ? idx : undefined);
}

export function getOrderedWeekdays(
    weekdaysShort: readonly string[],
    weekStart: WeekStart,
): string[] {
    if (weekdaysShort.length < 7) {
        return [...weekdaysShort];
    }
    if (weekStart === "sun") {
        return [weekdaysShort[6], ...weekdaysShort.slice(0, 6)];
    }
    return [...weekdaysShort.slice(0, 7)];
}

export function getYearOptions(currentYear: number): number[] {
    const years: number[] = [];
    for (let y = currentYear - 4; y <= currentYear + 5; y++) {
        years.push(y);
    }
    return years;
}

export interface MonthYearOption {
    year: number;
    month: number;
    value: string;
}

export function getMonthYearOptions(year: number, month: number): MonthYearOption[] {
    const options: MonthYearOption[] = [];
    for (let offset = -4; offset <= 5; offset++) {
        const dt = new Date(Date.UTC(year, month + offset, 1, 12));
        const y = dt.getUTCFullYear();
        const m = dt.getUTCMonth();
        options.push({
            year: y,
            month: m,
            value: `${y}-${String(m + 1).padStart(2, "0")}`,
        });
    }
    return options;
}

export function getUtcDaysInMonth(year: number, month: number): number {
    return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

export function formatMonthShort(year: number, month: number, intlLocale: string): string {
    const dt = new Date(Date.UTC(year, month, 1, 12));
    return new Intl.DateTimeFormat(intlLocale, { month: "short", timeZone: "UTC" }).format(dt);
}

export function formatMonthYear(year: number, month: number, intlLocale: string): string {
    const dt = new Date(Date.UTC(year, month, 1, 12));
    return new Intl.DateTimeFormat(intlLocale, { month: "short", year: "numeric", timeZone: "UTC" }).format(dt);
}

export function formatShortDate(dateStr: DateString, intlLocale: string): string {
    const dt = new UTCDate(dateStr);
    return new Intl.DateTimeFormat(intlLocale, {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
    }).format(dt.valueOf());
}

export function formatCompactDateRange(
    startStr: DateString,
    endStr: DateString,
    intlLocale: string,
): string {
    if (startStr === endStr) {
        return formatShortDate(startStr, intlLocale);
    }
    const start = new UTCDate(startStr);
    const end = new UTCDate(endStr);
    if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
        const monthShort = new Intl.DateTimeFormat(intlLocale, { month: "short", timeZone: "UTC" }).format(start.valueOf());
        return `${monthShort} ${start.getDate()}–${end.getDate()}`;
    }
    return `${formatShortDate(startStr, intlLocale)} – ${formatShortDate(endStr, intlLocale)}`;
}

export function formatDetailDate(dateStr: DateString, intlLocale: string): string {
    const dt = new UTCDate(dateStr);
    return new Intl.DateTimeFormat(intlLocale, {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
    }).format(dt.valueOf());
}

export function formatShortWeekdayAndDay(dateStr: DateString, intlLocale: string): string {
    const dt = new UTCDate(dateStr);
    return new Intl.DateTimeFormat(intlLocale, {
        weekday: "short",
        day: "numeric",
        timeZone: "UTC",
    }).format(dt.valueOf());
}

export function formatSingleLetterWeekday(dateStr: DateString, intlLocale: string): string {
    const dt = new UTCDate(dateStr);
    const short = new Intl.DateTimeFormat(intlLocale, {
        weekday: "narrow",
        timeZone: "UTC",
    }).format(dt.valueOf());
    return short.toUpperCase();
}

export function formatDateRangeTitle(
    startStr: DateString,
    endStr: DateString,
    intlLocale: string,
): string {
    const start = new UTCDate(startStr);
    const end = new UTCDate(endStr);
    const startDow = new Intl.DateTimeFormat(intlLocale, { weekday: "short", timeZone: "UTC" }).format(start.valueOf());
    const endDow = new Intl.DateTimeFormat(intlLocale, { weekday: "short", timeZone: "UTC" }).format(end.valueOf());
    return `${startDow}–${endDow}`;
}

export function addDaysToDateString(dateStr: DateString, offsetDays: number): DateString {
    const dt = new UTCDate(dateStr);
    dt.setDate(dt.getDate() + offsetDays);
    return formatDateString(dt);
}

export async function preloadAllAllowedContinentsForYear(
    year: number,
    loadedKeys: Set<string>,
): Promise<CalendarEvent[]> {
    const continents = new Set<ContinentId>();
    for (const [code, continent] of Object.entries(COUNTRY_TO_CONTINENT) as [CountryCode, ContinentId][]) {
        if (isAllowedCountry(code)) {
            const key = getContinentCacheKey(continent, year);
            if (!loadedKeys.has(key) && !(continent === "europe" && loadedKeys.has("europe-all"))) {
                continents.add(continent);
            }
        }
    }
    if (continents.size === 0) {
        return [];
    }
    const results = await Promise.all(
        Array.from(continents).map(async (c) => {
            const data = await loadContinentHolidays(c, year);
            loadedKeys.add(getContinentCacheKey(c, year));
            return data;
        }),
    );
    return convertEvents(results.flat());
}
