import type { CountryCode } from "../data/countryNames.ts";
import type { WeekStart } from "../hooks/useBreakawaySettings.ts";
import type { CalendarEvent, HolidayWithCountry } from "../types/index.ts";
import { formatDateString, isWeekend } from "./dateUtils.ts";
import { type DateString, UTCDate } from "./UTCDate.ts";

export interface BreakDayInfo {
    date: DateString;
    kind: "weekend" | "holiday" | "bridge";
    holidayNames: string[];
    countryCodes: CountryCode[];
}

export interface BreakOpportunity {
    id: string;
    startDate: DateString;
    endDate: DateString;
    days: BreakDayInfo[];
    totalDays: number;
    bridgeDaysCount: number;
    bridgeDates: DateString[];
    title: string;
    countryCodes: CountryCode[];
    isBridge: boolean;
}

export interface LongWeekendDateMeta {
    breakId: string;
    totalDays: number;
    isBridge: boolean;
    isBridgeBreak: boolean;
    isStart: boolean;
    isEnd: boolean;
}

export interface BreaksKPIs {
    totalBreakDays: number;
    totalBridgePtoDays: number;
    peakMonthIndex: number;
    peakMonthDays: number;
    longestBreak: BreakOpportunity | null;
    totalBreaksCount: number;
}

export type BreakKpis = BreaksKPIs;

export interface BreakPlanResult {
    breaks: BreakOpportunity[];
    longWeekendDateMap: Map<DateString, LongWeekendDateMeta>;
    monthlyDaysOff: number[];
    kpis: BreaksKPIs;
}

export interface ComputeBreaksOptions {
    includeBridges: boolean;
    overlapMode: boolean;
}

export interface SchoolHolidayWeekBar {
    countryCode: CountryCode;
    subregion?: string;
    name: string;
    startCol: number; // 1..7
    endCol: number;   // 1..7
    trackIndex: number;
    continuesPrev?: boolean;
    continuesNext?: boolean;
}

function getUtcDaysInMonth(year: number, month: number): number {
    return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

function addDaysUtc(date: UTCDate, offsetDays: number): UTCDate {
    const next = new UTCDate(date);
    next.setDate(next.getDate() + offsetDays);
    return next;
}

function getLeadingDaySlots(year: number, month: number, weekStart: WeekStart): number {
    const firstDay = new UTCDate(`${year}-${String(month + 1).padStart(2, "0")}-01`);
    const dow = firstDay.getDay(); // 0=Sun..6=Sat
    return weekStart === "mon" ? (dow + 6) % 7 : dow;
}

/**
 * Returns 5 or 6 weeks of 7 `UTCDate` objects for a month grid respecting Mon or Sun week start.
 */
export function buildMonthGridDates(year: number, month: number, weekStart: WeekStart): UTCDate[][] {
    const leadingSlots = getLeadingDaySlots(year, month, weekStart);
    const daysInMonth = getUtcDaysInMonth(year, month);
    const totalWeeks = Math.max(5, Math.ceil((leadingSlots + daysInMonth) / 7));
    const firstDay = new UTCDate(`${year}-${String(month + 1).padStart(2, "0")}-01`);
    const gridStart = addDaysUtc(firstDay, -leadingSlots);

    const weeks: UTCDate[][] = [];
    for (let w = 0; w < totalWeeks; w++) {
        const week: UTCDate[] = [];
        for (let d = 0; d < 7; d++) {
            week.push(addDaysUtc(gridStart, w * 7 + d));
        }
        weeks.push(week);
    }
    return weeks;
}

/**
 * Returns leading empty `null` slots followed by the `UTCDate` objects for every day of the month.
 */
export function buildYearMonthDates(year: number, month: number, weekStart: WeekStart): (UTCDate | null)[] {
    const leadingSlots = getLeadingDaySlots(year, month, weekStart);
    const daysInMonth = getUtcDaysInMonth(year, month);
    const result: (UTCDate | null)[] = Array.from({ length: leadingSlots }, () => null);

    for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}` as DateString;
        result.push(new UTCDate(dateStr));
    }
    return result;
}

function resolveSelectedSubregion(
    countryCode: CountryCode,
    countrySubregions: Readonly<Record<string, string>>,
): string | undefined {
    return countrySubregions[countryCode] ?? countrySubregions[countryCode.toUpperCase()];
}

function isRegionalHolidayType(types?: readonly string[]): boolean {
    if (!types) return false;
    return types.some(
        (t) => t === "Regional holiday" || t === "Local holiday" || t === "Common local holiday",
    );
}

/**
 * Filters holiday events to selected countries and their active subregions:
 * - Always keeps `"other"` custom events.
 * - Includes `"National holiday"` events for selected countries.
 * - Includes regional holidays matching the country's selected subregion (or all if unset / `"ALL"`).
 * - Filters `"School Holiday"` events by selected subregion when one is chosen (keeping country-wide entries without `subregion`).
 */
export function filterHolidaysBySubregion(
    holidays: readonly CalendarEvent[],
    selectedCountries: readonly CountryCode[],
    countrySubregions: Readonly<Record<string, string>>,
): CalendarEvent[] {
    if (selectedCountries.length === 0) {
        return holidays.filter((e) => e.kind === "other");
    }

    const selectedSet = new Set<CountryCode>(selectedCountries);

    return holidays.filter((event) => {
        if (event.kind === "other") {
            return true;
        }
        if (!selectedSet.has(event.countryCode)) {
            return false;
        }

        const selectedSub = resolveSelectedSubregion(event.countryCode, countrySubregions);
        const hasSpecificSub = Boolean(selectedSub && selectedSub !== "ALL");
        const isNational = event.type?.includes("National holiday") === true;
        const isSchool = event.type?.includes("School Holiday") === true;

        if (isNational) {
            if (!event.subregion || !hasSpecificSub) {
                return true;
            }
            return event.subregion === selectedSub;
        }

        if (isSchool) {
            if (!event.subregion || !hasSpecificSub) {
                return true;
            }
            return event.subregion === selectedSub;
        }

        if (event.subregion || isRegionalHolidayType(event.type)) {
            if (!hasSpecificSub) {
                return true;
            }
            return event.subregion === selectedSub;
        }

        return false;
    });
}

function buildBreakTitle(holidays: readonly HolidayWithCountry[]): string {
    const uniqueNames: string[] = [];
    for (const h of holidays) {
        if (!uniqueNames.includes(h.name)) {
            uniqueNames.push(h.name);
        }
    }
    if (uniqueNames.length === 0) return "Long Weekend";
    if (uniqueNames.length === 1) return uniqueNames[0];
    if (uniqueNames.length === 2) return `${uniqueNames[0]} & ${uniqueNames[1]}`;
    return `${uniqueNames[0]} + ${uniqueNames.length - 1} more`;
}

interface TimelineDay {
    date: UTCDate;
    dateStr: DateString;
    year: number;
    month: number;
    isWeekend: boolean;
    isHolidayOff: boolean;
    isOff: boolean;
    holidays: HolidayWithCountry[];
}

interface CandidateWindow {
    startIdx: number;
    endIdx: number;
    bridgeIndices: number[];
}

/**
 * Computes monthly unique days off within `year` and summary KPIs for a list of break opportunities.
 */
export function computeAnalyticsFromBreaks(
    year: number,
    breaks: readonly BreakOpportunity[],
): { monthlyDaysOff: number[]; kpis: BreakKpis } {
    const monthlyDaysOff = Array.from({ length: 12 }, () => 0);
    const countedYearDates = new Set<DateString>();
    const yearPrefix = `${year}-`;
    let longestBreak: BreakOpportunity | null = null;

    for (const brk of breaks) {
        for (const d of brk.days) {
            if (d.date.startsWith(yearPrefix) && !countedYearDates.has(d.date)) {
                countedYearDates.add(d.date);
                const monthIdx = Number(d.date.slice(5, 7)) - 1;
                if (monthIdx >= 0 && monthIdx < 12) {
                    monthlyDaysOff[monthIdx]++;
                }
            }
        }
        if (!longestBreak || brk.totalDays > longestBreak.totalDays) {
            longestBreak = brk;
        }
    }

    const totalBreakDays = monthlyDaysOff.reduce((sum, v) => sum + v, 0);
    const totalBridgePtoDays = breaks.reduce((sum, b) => sum + b.bridgeDaysCount, 0);

    let peakMonthIndex = 0;
    let peakMonthDays = 0;
    for (let m = 0; m < 12; m++) {
        if (monthlyDaysOff[m] > peakMonthDays) {
            peakMonthDays = monthlyDaysOff[m];
            peakMonthIndex = m;
        }
    }

    return {
        monthlyDaysOff,
        kpis: {
            totalBreakDays,
            totalBridgePtoDays,
            peakMonthIndex,
            peakMonthDays,
            longestBreak,
            totalBreaksCount: breaks.length,
        },
    };
}

/**
 * Computes natural long weekends and optional `+1 bridge` PTO break opportunities for `year`.
 */
export function computeBreaksForYear(
    year: number,
    holidaysData: readonly CalendarEvent[],
    selectedCountries: readonly CountryCode[],
    primaryCountry: CountryCode,
    countrySubregions: Readonly<Record<string, string>>,
    options: ComputeBreaksOptions,
): BreakPlanResult {
    const emptyMonthly = Array.from({ length: 12 }, () => 0);
    const emptyResult: BreakPlanResult = {
        breaks: [],
        longWeekendDateMap: new Map(),
        monthlyDaysOff: emptyMonthly,
        kpis: {
            totalBreakDays: 0,
            totalBridgePtoDays: 0,
            peakMonthIndex: 0,
            peakMonthDays: 0,
            longestBreak: null,
            totalBreaksCount: 0,
        },
    };

    if (selectedCountries.length === 0) {
        return emptyResult;
    }

    const filteredEvents = filterHolidaysBySubregion(holidaysData, selectedCountries, countrySubregions);
    const effectivePrimary: CountryCode = selectedCountries.includes(primaryCountry)
        ? primaryCountry
        : selectedCountries[0];
    const useOverlap = options.overlapMode && selectedCountries.length >= 2;

    const publicByDate = new Map<DateString, HolidayWithCountry[]>();
    for (const ev of filteredEvents) {
        if (ev.kind !== "publicHoliday") continue;
        if (ev.type?.includes("School Holiday") === true) continue;
        let list = publicByDate.get(ev.date);
        if (!list) {
            list = [];
            publicByDate.set(ev.date, list);
        }
        list.push(ev);
    }

    // Pad 7 days before Jan 1 and 7 days after Dec 31 to handle year-boundary streaks cleanly.
    const startTimeline = new UTCDate(`${year - 1}-12-25`);
    const endTimeline = new UTCDate(`${year + 1}-01-07`);
    const timeline: TimelineDay[] = [];

    for (let curr = new UTCDate(startTimeline); curr <= endTimeline; curr = addDaysUtc(curr, 1)) {
        const dateStr = formatDateString(curr);
        const dayEvents = publicByDate.get(dateStr) ?? [];
        const weekend = isWeekend(curr.getDay());

        let relevantHolidays: HolidayWithCountry[];
        let isHolidayOff: boolean;

        if (useOverlap) {
            const countriesPresent = new Set(dayEvents.map((h) => h.countryCode));
            isHolidayOff = selectedCountries.every((cc) => countriesPresent.has(cc));
            relevantHolidays = isHolidayOff ? dayEvents : [];
        } else {
            relevantHolidays = dayEvents.filter((h) => h.countryCode === effectivePrimary);
            isHolidayOff = relevantHolidays.length > 0;
        }

        timeline.push({
            date: new UTCDate(curr),
            dateStr,
            year: curr.getFullYear(),
            month: curr.getMonth(),
            isWeekend: weekend,
            isHolidayOff,
            isOff: weekend || isHolidayOff,
            holidays: relevantHolidays,
        });
    }

    const n = timeline.length;
    const candidates: CandidateWindow[] = [];

    const hasHolidayInTargetYear = (startIdx: number, endIdx: number): boolean => {
        for (let i = startIdx; i <= endIdx; i++) {
            if (timeline[i].isHolidayOff && timeline[i].year === year) {
                return true;
            }
        }
        return false;
    };

    // Track natural off-runs [runStart, runEnd] (inclusive) for fast bridge expansion.
    const leftRunStart = new Int32Array(n).fill(-1);
    const rightRunEnd = new Int32Array(n).fill(-1);

    let i = 0;
    while (i < n) {
        if (timeline[i].isOff) {
            const runStart = i;
            while (i + 1 < n && timeline[i + 1].isOff) {
                i++;
            }
            const runEnd = i;
            for (let k = runStart; k <= runEnd; k++) {
                leftRunStart[k] = runStart;
                rightRunEnd[k] = runEnd;
            }
            const runLen = runEnd - runStart + 1;
            if (runLen >= 3 && hasHolidayInTargetYear(runStart, runEnd)) {
                candidates.push({ startIdx: runStart, endIdx: runEnd, bridgeIndices: [] });
            }
        }
        i++;
    }

    if (options.includeBridges) {
        for (let b = 1; b < n - 1; b++) {
            if (!timeline[b].isOff && timeline[b - 1].isOff && timeline[b + 1].isOff) {
                const startIdx = leftRunStart[b - 1];
                const endIdx = rightRunEnd[b + 1];
                const totalLen = endIdx - startIdx + 1;
                if (totalLen >= 4 && hasHolidayInTargetYear(startIdx, endIdx)) {
                    candidates.push({ startIdx, endIdx, bridgeIndices: [b] });
                }
            }
        }
    }

    // Merge overlapping candidate windows into the best contiguous non-overlapping breaks.
    candidates.sort((a, b) => a.startIdx - b.startIdx || b.endIdx - a.endIdx);
    const merged: CandidateWindow[] = [];
    for (const win of candidates) {
        const last = merged[merged.length - 1];
        if (last && win.startIdx <= last.endIdx) {
            last.endIdx = Math.max(last.endIdx, win.endIdx);
            for (const bIdx of win.bridgeIndices) {
                if (!last.bridgeIndices.includes(bIdx)) {
                    last.bridgeIndices.push(bIdx);
                }
            }
            last.bridgeIndices.sort((a, b) => a - b);
        } else {
            merged.push({
                startIdx: win.startIdx,
                endIdx: win.endIdx,
                bridgeIndices: [...win.bridgeIndices],
            });
        }
    }

    const breaks: BreakOpportunity[] = [];
    const longWeekendDateMap = new Map<DateString, LongWeekendDateMeta>();

    for (const win of merged) {
        const bridgeSet = new Set(win.bridgeIndices);
        const days: BreakDayInfo[] = [];
        const bridgeDates: DateString[] = [];
        const windowHolidays: HolidayWithCountry[] = [];
        const windowCountryCodes: CountryCode[] = [];

        for (let idx = win.startIdx; idx <= win.endIdx; idx++) {
            const tDay = timeline[idx];
            const isBridgeDay = bridgeSet.has(idx);
            const kind: BreakDayInfo["kind"] = isBridgeDay
                ? "bridge"
                : tDay.isHolidayOff
                    ? "holiday"
                    : "weekend";

            if (isBridgeDay) {
                bridgeDates.push(tDay.dateStr);
            }

            const holidayNames: string[] = [];
            const dayCountryCodes: CountryCode[] = [];
            for (const h of tDay.holidays) {
                windowHolidays.push(h);
                if (!holidayNames.includes(h.name)) {
                    holidayNames.push(h.name);
                }
                if (!dayCountryCodes.includes(h.countryCode)) {
                    dayCountryCodes.push(h.countryCode);
                }
                if (!windowCountryCodes.includes(h.countryCode)) {
                    windowCountryCodes.push(h.countryCode);
                }
            }

            days.push({
                date: tDay.dateStr,
                kind,
                holidayNames,
                countryCodes: dayCountryCodes,
            });
        }

        const startDate = timeline[win.startIdx].dateStr;
        const endDate = timeline[win.endIdx].dateStr;
        const id = `${startDate}_${endDate}`;
        const totalDays = days.length;
        const isBridgeBreak = bridgeDates.length > 0;

        const opportunity: BreakOpportunity = {
            id,
            startDate,
            endDate,
            days,
            totalDays,
            bridgeDaysCount: bridgeDates.length,
            bridgeDates,
            title: buildBreakTitle(windowHolidays),
            countryCodes: windowCountryCodes.length > 0 ? windowCountryCodes : [effectivePrimary],
            isBridge: isBridgeBreak,
        };
        breaks.push(opportunity);

        for (let dIdx = 0; dIdx < days.length; dIdx++) {
            const d = days[dIdx];
            longWeekendDateMap.set(d.date, {
                breakId: id,
                totalDays,
                isBridge: d.kind === "bridge",
                isBridgeBreak,
                isStart: dIdx === 0,
                isEnd: dIdx === days.length - 1,
            });
        }
    }

    const { monthlyDaysOff, kpis } = computeAnalyticsFromBreaks(year, breaks);

    return {
        breaks,
        longWeekendDateMap,
        monthlyDaysOff,
        kpis,
    };
}

/**
 * Computes multi-country aggregated long weekends and `+1 bridge` PTO break opportunities
 * for `year`. When `overlapMode` is `true` or at most one country is selected, delegates directly
 * to `computeBreaksForYear`. Otherwise, computes breaks per country and merges overlapping or
 * identical date windows into a unified plan.
 */
export function computeAggregatedBreaksForYear(
    year: number,
    holidaysData: readonly CalendarEvent[],
    selectedCountries: readonly CountryCode[],
    primaryCountry: CountryCode,
    countrySubregions: Readonly<Record<string, string>>,
    options: ComputeBreaksOptions,
): BreakPlanResult {
    if (options.overlapMode || selectedCountries.length <= 1) {
        return computeBreaksForYear(
            year,
            holidaysData,
            selectedCountries,
            primaryCountry,
            countrySubregions,
            options,
        );
    }

    const effectivePrimary: CountryCode = selectedCountries.includes(primaryCountry)
        ? primaryCountry
        : selectedCountries[0];
    const orderedCountries: CountryCode[] = [
        effectivePrimary,
        ...selectedCountries.filter((cc) => cc !== effectivePrimary),
    ];

    interface IndexedBreak {
        brk: BreakOpportunity;
        countryOrder: number;
    }

    const allCountryBreaks: IndexedBreak[] = [];
    orderedCountries.forEach((cc, countryOrder) => {
        const plan = computeBreaksForYear(
            year,
            holidaysData,
            selectedCountries,
            cc,
            countrySubregions,
            {
                includeBridges: options.includeBridges,
                overlapMode: false,
            },
        );
        for (const brk of plan.breaks) {
            allCountryBreaks.push({ brk, countryOrder });
        }
    });

    allCountryBreaks.sort(
        (a, b) =>
            a.brk.startDate.localeCompare(b.brk.startDate) ||
            b.brk.totalDays - a.brk.totalDays ||
            a.countryOrder - b.countryOrder,
    );

    interface BreakCluster {
        startDate: DateString;
        endDate: DateString;
        items: IndexedBreak[];
    }

    const clusters: BreakCluster[] = [];
    for (const item of allCountryBreaks) {
        const last = clusters[clusters.length - 1];
        if (last && item.brk.startDate <= last.endDate) {
            last.items.push(item);
            if (item.brk.endDate > last.endDate) {
                last.endDate = item.brk.endDate;
            }
        } else {
            clusters.push({
                startDate: item.brk.startDate,
                endDate: item.brk.endDate,
                items: [item],
            });
        }
    }

    const breaks: BreakOpportunity[] = [];
    const longWeekendDateMap = new Map<DateString, LongWeekendDateMeta>();

    for (const cluster of clusters) {
        const dayEntriesByDate = new Map<DateString, BreakDayInfo[]>();
        const clusterCountrySet = new Set<CountryCode>();

        for (const { brk } of cluster.items) {
            for (const cc of brk.countryCodes) {
                clusterCountrySet.add(cc);
            }
            for (const d of brk.days) {
                let list = dayEntriesByDate.get(d.date);
                if (!list) {
                    list = [];
                    dayEntriesByDate.set(d.date, list);
                }
                list.push(d);
            }
        }

        const days: BreakDayInfo[] = [];
        const bridgeDates: DateString[] = [];
        const windowHolidayNames: string[] = [];

        const startUtc = new UTCDate(cluster.startDate);
        const endUtc = new UTCDate(cluster.endDate);

        for (let curr = new UTCDate(startUtc); curr <= endUtc; curr = addDaysUtc(curr, 1)) {
            const dateStr = formatDateString(curr);
            const entries = dayEntriesByDate.get(dateStr) ?? [];

            const holidayNames: string[] = [];
            const dayCountrySet = new Set<CountryCode>();
            let hasHoliday = false;
            let hasWeekend = isWeekend(curr.getDay());

            for (const entry of entries) {
                if (entry.kind === "holiday") hasHoliday = true;
                else if (entry.kind === "weekend") hasWeekend = true;

                for (const name of entry.holidayNames) {
                    if (!holidayNames.includes(name)) {
                        holidayNames.push(name);
                    }
                    if (!windowHolidayNames.includes(name)) {
                        windowHolidayNames.push(name);
                    }
                }
                for (const cc of entry.countryCodes) {
                    dayCountrySet.add(cc);
                    clusterCountrySet.add(cc);
                }
            }

            const kind: BreakDayInfo["kind"] = hasHoliday
                ? "holiday"
                : hasWeekend
                    ? "weekend"
                    : "bridge";

            if (kind === "bridge") {
                bridgeDates.push(dateStr);
            }

            const dayCountryCodes = selectedCountries.filter((cc) => dayCountrySet.has(cc));
            days.push({
                date: dateStr,
                kind,
                holidayNames,
                countryCodes: dayCountryCodes,
            });
        }

        const countryCodes = selectedCountries.filter((cc) => clusterCountrySet.has(cc));
        const id = `${cluster.startDate}_${cluster.endDate}`;
        const totalDays = days.length;
        const isBridgeBreak = bridgeDates.length > 0;

        let title: string;
        if (windowHolidayNames.length === 0) {
            title = cluster.items[0]?.brk.title || "Long Weekend";
        } else if (windowHolidayNames.length === 1) {
            title = windowHolidayNames[0];
        } else if (windowHolidayNames.length === 2) {
            title = `${windowHolidayNames[0]} & ${windowHolidayNames[1]}`;
        } else {
            title = `${windowHolidayNames[0]} + ${windowHolidayNames.length - 1} more`;
        }

        const opportunity: BreakOpportunity = {
            id,
            startDate: cluster.startDate,
            endDate: cluster.endDate,
            days,
            totalDays,
            bridgeDaysCount: bridgeDates.length,
            bridgeDates,
            title,
            countryCodes: countryCodes.length > 0 ? countryCodes : [effectivePrimary],
            isBridge: isBridgeBreak,
        };
        breaks.push(opportunity);

        for (let dIdx = 0; dIdx < days.length; dIdx++) {
            const d = days[dIdx];
            longWeekendDateMap.set(d.date, {
                breakId: id,
                totalDays,
                isBridge: d.kind === "bridge",
                isBridgeBreak,
                isStart: dIdx === 0,
                isEnd: dIdx === days.length - 1,
            });
        }
    }

    const { monthlyDaysOff, kpis } = computeAnalyticsFromBreaks(year, breaks);

    return {
        breaks,
        longWeekendDateMap,
        monthlyDaysOff,
        kpis,
    };
}

/**
 * Groups contiguous school-holiday spans per country within a 7-day week row and assigns
 * collision-free `trackIndex` values using interval scheduling.
 */
export function computeSchoolHolidayBarsForWeek(
    weekDates: readonly UTCDate[],
    holidaysData: readonly CalendarEvent[],
    selectedCountries: readonly CountryCode[],
    countrySubregions: Readonly<Record<string, string>>,
): SchoolHolidayWeekBar[] {
    if (weekDates.length === 0 || selectedCountries.length === 0) {
        return [];
    }

    const filtered = filterHolidaysBySubregion(holidaysData, selectedCountries, countrySubregions);
    const schoolEventsByDate = new Map<DateString, HolidayWithCountry[]>();

    for (const ev of filtered) {
        if (ev.kind !== "publicHoliday" || ev.type?.includes("School Holiday") !== true) {
            continue;
        }
        let list = schoolEventsByDate.get(ev.date);
        if (!list) {
            list = [];
            schoolEventsByDate.set(ev.date, list);
        }
        list.push(ev);
    }

    const weekDateStrs = weekDates.map((d) => formatDateString(d));
    const prevDateStr = formatDateString(addDaysUtc(weekDates[0], -1));
    const nextDateStr = formatDateString(addDaysUtc(weekDates[weekDates.length - 1], 1));

    interface RawSpan {
        countryCode: CountryCode;
        subregion?: string;
        name: string;
        startCol: number;
        endCol: number;
        continuesPrev: boolean;
        continuesNext: boolean;
        countryOrder: number;
    }

    const rawSpans: RawSpan[] = [];

    const hasMatchingSchoolEvent = (
        dateStr: DateString,
        countryCode: CountryCode,
        name: string,
        subregion?: string,
    ): boolean => {
        const list = schoolEventsByDate.get(dateStr);
        if (!list) return false;
        const normalizedName = name.trim().toLowerCase();
        return list.some((ev) => {
            if (ev.countryCode !== countryCode) return false;
            if (subregion) {
                return ev.subregion === subregion && ev.name === name;
            }
            return ev.name.trim().toLowerCase() === normalizedName;
        });
    };

    selectedCountries.forEach((countryCode, countryOrder) => {
        const selectedSub = resolveSelectedSubregion(countryCode, countrySubregions);
        const hasSpecificSub = Boolean(selectedSub && selectedSub !== "ALL");

        // Build per-column entries keyed by (subregion || "", name) when a subregion is active,
        // or collapsed by normalized name when viewing all regions so overlapping states or case variants don't stack duplicate bars.
        const activeRuns = new Map<string, { subregion?: string; name: string; startCol: number; endCol: number }>();

        for (let colIdx = 0; colIdx < weekDateStrs.length; colIdx++) {
            const col = colIdx + 1; // 1-based (1..7)
            const dateStr = weekDateStrs[colIdx];
            const dayEvents = (schoolEventsByDate.get(dateStr) ?? []).filter(
                (ev) => ev.countryCode === countryCode,
            );

            const seenKeysToday = new Set<string>();
            for (const ev of dayEvents) {
                const effectiveSub = hasSpecificSub ? ev.subregion : undefined;
                const key = hasSpecificSub
                    ? `${effectiveSub ?? ""}::${ev.name}`
                    : `::${ev.name.trim().toLowerCase()}`;
                if (seenKeysToday.has(key)) continue;
                seenKeysToday.add(key);

                const existing = activeRuns.get(key);
                if (existing && existing.endCol === col - 1) {
                    existing.endCol = col;
                } else {
                    if (existing) {
                        rawSpans.push({
                            countryCode,
                            subregion: existing.subregion,
                            name: existing.name,
                            startCol: existing.startCol,
                            endCol: existing.endCol,
                            continuesPrev:
                                existing.startCol === 1 &&
                                hasMatchingSchoolEvent(prevDateStr, countryCode, existing.name, existing.subregion),
                            continuesNext: false,
                            countryOrder,
                        });
                    }
                    activeRuns.set(key, {
                        subregion: hasSpecificSub ? ev.subregion : undefined,
                        name: ev.name,
                        startCol: col,
                        endCol: col,
                    });
                }
            }

            // Flush runs that did not continue into `col`
            for (const [key, run] of Array.from(activeRuns.entries())) {
                if (run.endCol < col) {
                    rawSpans.push({
                        countryCode,
                        subregion: run.subregion,
                        name: run.name,
                        startCol: run.startCol,
                        endCol: run.endCol,
                        continuesPrev:
                            run.startCol === 1 &&
                            hasMatchingSchoolEvent(prevDateStr, countryCode, run.name, run.subregion),
                        continuesNext: false,
                        countryOrder,
                    });
                    activeRuns.delete(key);
                }
            }
        }

        const lastCol = weekDates.length;
        for (const run of activeRuns.values()) {
            rawSpans.push({
                countryCode,
                subregion: run.subregion,
                name: run.name,
                startCol: run.startCol,
                endCol: run.endCol,
                continuesPrev:
                    run.startCol === 1 &&
                    hasMatchingSchoolEvent(prevDateStr, countryCode, run.name, run.subregion),
                continuesNext:
                    run.endCol === lastCol &&
                    hasMatchingSchoolEvent(nextDateStr, countryCode, run.name, run.subregion),
                countryOrder,
            });
        }
    });

    // Interval scheduling for collision-free trackIndex assignment.
    rawSpans.sort(
        (a, b) =>
            a.startCol - b.startCol ||
            a.countryOrder - b.countryOrder ||
            b.endCol - a.endCol,
    );

    const trackEnds: number[] = [];
    return rawSpans.map((span) => {
        let trackIndex = trackEnds.findIndex((endCol) => endCol < span.startCol);
        if (trackIndex === -1) {
            trackIndex = trackEnds.length;
            trackEnds.push(span.endCol);
        } else {
            trackEnds[trackIndex] = span.endCol;
        }

        return {
            countryCode: span.countryCode,
            ...(span.subregion ? { subregion: span.subregion } : {}),
            name: span.name,
            startCol: span.startCol,
            endCol: span.endCol,
            trackIndex,
            continuesPrev: span.continuesPrev,
            continuesNext: span.continuesNext,
        };
    });
}
