import type { CountryCode, CountryName } from "../data/countryNames.ts";
import type { CountryHolidays } from "../data/holidays_v2/types.ts";
import type { CalendarEvent } from "../types/index.ts";
import type { DateString } from "./UTCDate.ts";

export function expandDateRange(startStr: string, endStr: string): DateString[] {
    const days: DateString[] = [];
    const [sy, sm, sd] = startStr.split("-").map(Number);
    const [ey, em, ed] = endStr.split("-").map(Number);
    let curr = Date.UTC(sy, sm - 1, sd);
    const end = Date.UTC(ey, em - 1, ed);
    let count = 0;
    while (curr <= end && count < 366) {
        const d = new Date(curr);
        const y = d.getUTCFullYear();
        const m = String(d.getUTCMonth() + 1).padStart(2, "0");
        const day = String(d.getUTCDate()).padStart(2, "0");
        days.push(`${y}-${m}-${day}` as DateString);
        curr += 24 * 60 * 60 * 1000;
        count++;
    }
    return days;
}

function addUtcDays(dateStr: DateString, days: number): DateString {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + days));
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(dt.getUTCDate()).padStart(2, "0");
    return `${yy}-${mm}-${dd}` as DateString;
}

function extendSchoolHolidayEndDate(
    startDate: DateString,
    rawEnd: DateString | undefined,
): DateString | undefined {
    const effectiveEnd = rawEnd && rawEnd >= startDate ? rawEnd : startDate;
    const [y, m, d] = effectiveEnd.split("-").map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (dow === 5) {
        return addUtcDays(effectiveEnd, 2);
    }
    if (dow === 6 && startDate < effectiveEnd) {
        return addUtcDays(effectiveEnd, 1);
    }
    return rawEnd;
}

export function convertEvents(allHolidays: CountryHolidays[]): CalendarEvent[] {
    return allHolidays.flatMap(data => data.holidays.flatMap(h => {
        const startDate = h.date.split("T")[0] as DateString;
        const isSchoolHoliday = h.type?.includes("School Holiday") === true;
        const rawEnd = h.endDate ? (h.endDate.split("T")[0] as DateString) : undefined;
        const effectiveEnd = isSchoolHoliday ? extendSchoolHolidayEndDate(startDate, rawEnd) : rawEnd;
        if (effectiveEnd && effectiveEnd > startDate) {
            const days = expandDateRange(startDate, effectiveEnd);
            return days.map((d, i) => ({
                ...h,
                date: d,
                endDate: effectiveEnd,
                rangeStart: startDate,
                isRange: true,
                rangePosition: days.length === 1 ? "single" : i === 0 ? "start" : i === days.length - 1 ? "end" : "middle",
                kind: "publicHoliday" as const,
                country: data.countryName as CountryName,
                countryCode: data.countryCode as CountryCode,
            }));
        }
        return [{
            ...h,
            date: startDate,
            ...(effectiveEnd ? { endDate: effectiveEnd } : {}),
            kind: "publicHoliday" as const,
            country: data.countryName as CountryName,
            countryCode: data.countryCode as CountryCode,
        }] as CalendarEvent[];
    }));
}
