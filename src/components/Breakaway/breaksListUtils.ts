import { formatDateString } from "../../utils/dateUtils.ts";
import { type DateString, UTCDate } from "../../utils/UTCDate.ts";

export interface MonthGroup<T> {
    monthIndex: number;
    items: T[];
}

export interface DateTileParts {
    monthShort: string;
    dayLabel: string;
    weekdayShort: string;
    weekdayLong: string;
    isRange: boolean;
    isCrossMonthRange: boolean;
    endMonthShort?: string;
    endDay?: number;
}

/**
 * Groups items chronologically by month index (0..11), clamping items that
 * start in an earlier year to January (0).
 */
export function groupItemsByMonth<T extends { startDate: DateString }>(
    items: readonly T[],
    year: number,
): MonthGroup<T>[] {
    const buckets = new Map<number, T[]>();
    for (const entry of items) {
        const entryYear = Number(entry.startDate.slice(0, 4));
        const rawMonth = Number(entry.startDate.slice(5, 7)) - 1;
        const monthIndex = entryYear < year ? 0 : Math.max(0, Math.min(11, rawMonth));
        let list = buckets.get(monthIndex);
        if (!list) {
            list = [];
            buckets.set(monthIndex, list);
        }
        list.push(entry);
    }
    return Array.from(buckets.entries())
        .sort(([a], [b]) => a - b)
        .map(([monthIndex, monthItems]) => ({ monthIndex, items: monthItems }));
}

/**
 * Computes formatted date-tile and subtitle weekday strings in UTC.
 */
export function getDateTileParts(
    startDate: DateString,
    endDate: DateString,
    intlLocale: string,
): DateTileParts {
    const startUtc = new UTCDate(startDate);
    const endUtc = new UTCDate(endDate);
    const startTs = startUtc.valueOf();
    const endTs = endUtc.valueOf();

    const monthShort = new Intl.DateTimeFormat(intlLocale, {
        month: "short",
        timeZone: "UTC",
    }).format(startTs);
    const startWeekdayShort = new Intl.DateTimeFormat(intlLocale, {
        weekday: "short",
        timeZone: "UTC",
    }).format(startTs);
    const weekdayLong = new Intl.DateTimeFormat(intlLocale, {
        weekday: "long",
        timeZone: "UTC",
    }).format(startTs);

    const isRange = startDate !== endDate;
    const sameMonth =
        isRange &&
        startUtc.getFullYear() === endUtc.getFullYear() &&
        startUtc.getMonth() === endUtc.getMonth();
    const isCrossMonthRange = isRange && !sameMonth;

    if (sameMonth) {
        const endWeekdayShort = new Intl.DateTimeFormat(intlLocale, {
            weekday: "short",
            timeZone: "UTC",
        }).format(endTs);
        return {
            monthShort,
            dayLabel: `${startUtc.getDate()}–${endUtc.getDate()}`,
            weekdayShort:
                endWeekdayShort !== startWeekdayShort
                    ? `${startWeekdayShort}–${endWeekdayShort}`
                    : startWeekdayShort,
            weekdayLong,
            isRange,
            isCrossMonthRange,
        };
    }

    if (isCrossMonthRange) {
        const endMonthShort = new Intl.DateTimeFormat(intlLocale, {
            month: "short",
            timeZone: "UTC",
        }).format(endTs);
        return {
            monthShort,
            dayLabel: String(startUtc.getDate()),
            weekdayShort: startWeekdayShort,
            weekdayLong,
            isRange,
            isCrossMonthRange,
            endMonthShort,
            endDay: endUtc.getDate(),
        };
    }

    return {
        monthShort,
        dayLabel: String(startUtc.getDate()),
        weekdayShort: startWeekdayShort,
        weekdayLong,
        isRange,
        isCrossMonthRange,
    };
}

/**
 * Formats a relative countdown label for the next upcoming break or holiday.
 */
export function formatRelativeCountdown(
    startDate: DateString,
    endDate: DateString,
    todayStr: DateString,
    intlLocale: string,
    todayLabel: string,
): string {
    if (startDate <= todayStr && endDate >= todayStr) {
        return todayLabel;
    }
    const diffDays = Math.round(
        (new UTCDate(startDate).valueOf() - new UTCDate(todayStr).valueOf()) / 86400000,
    );
    try {
        if (typeof Intl !== "undefined" && typeof Intl.RelativeTimeFormat === "function") {
            return new Intl.RelativeTimeFormat(intlLocale, { numeric: "auto" }).format(
                diffDays,
                "day",
            );
        }
    } catch {
        // Fall back to compact +Nd format below if RelativeTimeFormat fails.
    }
    return `+${diffDays}d`;
}

/**
 * Returns a trimmed native localName if distinct from both localizedTitle and
 * canonicalName, and not a "Regions:" annotation or English description blurb.
 */
export function getDistinctLocalName(
    localName: string | undefined,
    localizedTitle: string,
    canonicalName: string,
): string | null {
    const trimmed = localName?.trim();
    if (!trimmed || trimmed.startsWith("Regions:")) return null;
    const lower = trimmed.toLowerCase();
    const canonicalLower = canonicalName.trim().toLowerCase();
    if (lower === localizedTitle.trim().toLowerCase()) return null;
    if (lower === canonicalLower) return null;

    // Exclude English descriptive blurbs from holidays_v2 (e.g. "X is a public holiday in Y.",
    // "March Equinox in France (Paris)", "Daylight Saving Time starts in Germany")
    if (trimmed.length > 50 || trimmed.endsWith(".") || /\.\s/.test(trimmed)) {
        return null;
    }
    if (canonicalLower && lower.startsWith(`${canonicalLower} in `)) {
        return null;
    }
    if (
        /\b(is a|is an|is the|are held|marks the|commemorates|celebrates|starts in|ends in|day after|day before|means)\b/i.test(
            trimmed,
        )
    ) {
        return null;
    }

    return trimmed;
}

export function getTodayUtcContext(): { todayStr: DateString; currentYear: number } {
    const now = new UTCDate();
    return {
        todayStr: formatDateString(now),
        currentYear: now.getFullYear(),
    };
}

export function scrollToNextUpcomingBreak(): void {
    document
        .getElementById("next-upcoming-break")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
}

export const BREAKS_FILTERS_STORAGE_KEY = "breakaway_breaks_filters";

export type PersistedBreaksLengthFilter = "all" | "nonWorking" | "gte3" | "gte4" | "bridge";

export interface PersistedBreaksFilters {
    lengthFilter: PersistedBreaksLengthFilter;
    showPublicHolidays: boolean;
    showSchoolHolidays: boolean;
}

const DEFAULT_BREAKS_FILTERS: PersistedBreaksFilters = {
    lengthFilter: "all",
    showPublicHolidays: true,
    showSchoolHolidays: false,
};

const VALID_LENGTH_FILTERS = new Set<string>(["all", "nonWorking", "gte3", "gte4", "bridge"]);

export function loadBreaksFilters(): PersistedBreaksFilters {
    try {
        if (typeof window === "undefined" || !window.sessionStorage) {
            return { ...DEFAULT_BREAKS_FILTERS };
        }
        const raw = window.sessionStorage.getItem(BREAKS_FILTERS_STORAGE_KEY);
        if (!raw) return { ...DEFAULT_BREAKS_FILTERS };
        const parsed = JSON.parse(raw) as Partial<PersistedBreaksFilters>;
        return {
            lengthFilter:
                typeof parsed.lengthFilter === "string" && VALID_LENGTH_FILTERS.has(parsed.lengthFilter)
                    ? (parsed.lengthFilter as PersistedBreaksLengthFilter)
                    : DEFAULT_BREAKS_FILTERS.lengthFilter,
            showPublicHolidays:
                typeof parsed.showPublicHolidays === "boolean"
                    ? parsed.showPublicHolidays
                    : DEFAULT_BREAKS_FILTERS.showPublicHolidays,
            showSchoolHolidays:
                typeof parsed.showSchoolHolidays === "boolean"
                    ? parsed.showSchoolHolidays
                    : DEFAULT_BREAKS_FILTERS.showSchoolHolidays,
        };
    } catch {
        return { ...DEFAULT_BREAKS_FILTERS };
    }
}

export function saveBreaksFilters(filters: PersistedBreaksFilters): void {
    try {
        if (typeof window === "undefined" || !window.sessionStorage) return;
        window.sessionStorage.setItem(BREAKS_FILTERS_STORAGE_KEY, JSON.stringify(filters));
    } catch {
        // ignore storage errors
    }
}
