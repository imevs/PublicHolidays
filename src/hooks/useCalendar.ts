import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDay, CalendarEvent, CalendarMode } from "../types/index.ts";
import {
    convertDayToEUFormat,
    DayIndexes,
    formatDateString,
    getNextMonth,
    isSameDate,
    isWeekend
} from "../utils/dateUtils.ts";
import { countryNames, type CountryCode } from "../data/countryNames.ts";
import { type DateString, type DateThreeParts, UTCDate } from "../utils/UTCDate.ts";
import { dateLocale } from "../consts.ts";
import { LONG_HOLIDAY_PALETTE } from "../utils/longHolidayColors.ts";
import { ALLOW_COUNTRY_VIEW, MAX_COUNTRIES } from "../config/edition.ts";
import { isAllowedCountry } from "../data/holidays_v2/continents/index.ts";

const dateFormatter = new Intl.DateTimeFormat(dateLocale);

export interface HolidaysIndex {
    otherByDate: Map<DateString, CalendarEvent[]>;
    publicByDateAndCountry: Map<DateString, Map<CountryCode, CalendarEvent[]>>;
}

export function buildHolidaysIndex(holidaysData: CalendarEvent[], showSchoolHolidays = false): HolidaysIndex {
    const otherByDate = new Map<DateString, CalendarEvent[]>();
    const publicByDateAndCountry = new Map<DateString, Map<CountryCode, CalendarEvent[]>>();

    for (const h of holidaysData) {
        if (h.kind === "other") {
            let list = otherByDate.get(h.date);
            if (!list) {
                list = [];
                otherByDate.set(h.date, list);
            }
            list.push(h);
        } else if (h.kind === "publicHoliday") {
            if (h.type?.includes("National holiday") === true || (showSchoolHolidays && h.type?.includes("School Holiday") === true)) {
                let byCountry = publicByDateAndCountry.get(h.date);
                if (!byCountry) {
                    byCountry = new Map<CountryCode, CalendarEvent[]>();
                    publicByDateAndCountry.set(h.date, byCountry);
                }
                let list = byCountry.get(h.countryCode);
                if (!list) {
                    list = [];
                    byCountry.set(h.countryCode, list);
                }
                list.push(h);
            }
        }
    }

    return { otherByDate, publicByDateAndCountry };
}

function getParams() {
    return new URLSearchParams(window.location.hash.replace("#", ""));
}

function parseValidCountryCode(raw: string | null | undefined): CountryCode | null {
    if (!raw) return null;
    const code = raw.trim().toUpperCase();
    if (!Object.prototype.hasOwnProperty.call(countryNames, code)) {
        return null;
    }
    const typed = code as CountryCode;
    return isAllowedCountry(typed) ? typed : null;
}

function markLongHolidays(days: CalendarDay[], hasTargetEvent: (d: CalendarDay) => boolean): CalendarDay[] {
    const isOff = (d: CalendarDay) => d.isWeekend || hasTargetEvent(d);
    
    const n = days.length;
    const result = days.map(d => ({ ...d }));
    
    let i = 0;
    while (i < n) {
        if (isOff(result[i])) {
            let start = i;
            while (i < n && isOff(result[i])) {
                i++;
            }
            let end = i; // exclusive
            let runLength = end - start;
            let hasEvent = false;
            for (let j = start; j < end; j++) {
                if (hasTargetEvent(result[j])) {
                    hasEvent = true;
                    break;
                }
            }
            if (runLength >= 3 && hasEvent) {
                for (let j = start; j < end; j++) {
                    result[j].isLongHoliday = true;
                    result[j].longHolidayDays = runLength;
                }
            } else {
                for (let j = start; j < end; j++) {
                    result[j].isLongHoliday = false;
                }
            }
        } else {
            result[i].isLongHoliday = false;
            i++;
        }
    }
    return result;
}

function calcSelectedDays(
    currentDate: UTCDate,
    holidaysIndex: HolidaysIndex,
    selectedCountries: CountryCode[],
    month: number,
    onlyMonth = false,
) {
    const year = currentDate.getFullYear();
    const firstDay = new UTCDate(`${year}-${String(month + 1).padStart(2, "0")}-01`);
    const startDate = new UTCDate(firstDay);
    startDate.setDate(startDate.getDate() + 1 - convertDayToEUFormat(firstDay.getDay()));

    const days: CalendarDay[] = [];
    const today = new UTCDate();
    const nextMonth = getNextMonth(month);
    const maxDays = onlyMonth ? 42 : 366 + 7;

    let isSideMonth = true;
    for (let i = 0; i < maxDays; i++) {
        const date = new UTCDate(startDate);
        date.setDate(startDate.getDate() + i);
        if (date.getDay() === DayIndexes.Monday && date.getMonth() === nextMonth) {
            isSideMonth = false;
            if (onlyMonth) {
                break;
            }
        }

        const isToday = isSameDate(date, today);
        const isCurrentYear = date.getFullYear() === year;

        const holidays = getHolidaysForDate(date, holidaysIndex, selectedCountries);
        days.push({
            date,
            isSideMonth: date.getMonth() !== month && isSideMonth,
            isCurrentMonth: date.getMonth() === month && isCurrentYear,
            isCurrentYear: isCurrentYear,
            isToday,
            isWeekend: isWeekend(date.getDay()),
            events: holidays,
            dayNumber: date.getDate()
        });
        if (date.getDay() === DayIndexes.Sunday && date.getMonth() === nextMonth) {
            isSideMonth = false;
            if (onlyMonth) {
                break;
            }
        }
    }

    return days;
}

export function getHolidaysForDate(
    date: UTCDate,
    holidaysIndex: HolidaysIndex,
    selectedCountries: CountryCode[],
): CalendarEvent[] {
    const dateStr = formatDateString(date);
    const otherEvents = holidaysIndex.otherByDate.get(dateStr);
    const publicByCountry = holidaysIndex.publicByDateAndCountry.get(dateStr);

    if (!otherEvents && !publicByCountry) {
        return [];
    }

    const result: CalendarEvent[] = otherEvents ? [...otherEvents] : [];
    if (publicByCountry) {
        for (const countryCode of selectedCountries) {
            const countryEvents = publicByCountry.get(countryCode);
            if (countryEvents) {
                result.push(...countryEvents);
            }
        }
    }
    return result;
}

function markLongHolidaysWithPadding(
    days: CalendarDay[],
    holidaysIndex: HolidaysIndex,
    selectedCountries: CountryCode[],
): CalendarDay[] {
    if (days.length === 0) return days;
    const firstDate = new UTCDate(days[0].date);
    firstDate.setDate(firstDate.getDate() - 7);
    const lastDate = new UTCDate(days[days.length - 1].date);
    lastDate.setDate(lastDate.getDate() + 7);

    const paddedDays: CalendarDay[] = [];
    const curr = new UTCDate(firstDate);
    while (curr <= lastDate) {
        const date = new UTCDate(curr);
        const holidayEvents = getHolidaysForDate(date, holidaysIndex, selectedCountries);
        const filteredEvents = holidayEvents;
        paddedDays.push({
            date,
            events: filteredEvents,
            isWeekend: isWeekend(date.getDay()),
            isCurrentMonth: false,
            isCurrentYear: false,
            isSideMonth: false,
            isToday: false,
            dayNumber: date.getDate(),
        });
        curr.setDate(curr.getDate() + 1);
    }

    const longHolidayCountriesByDate = new Map<DateString, CountryCode[]>();
    const longHolidayDetailsByDate = new Map<DateString, { countryCode?: string; days: number }[]>();
    for (const countryCode of selectedCountries) {
        const marked = markLongHolidays(paddedDays, d => d.events.some(e => e.kind === "publicHoliday" && e.countryCode === countryCode && e.type?.includes("National holiday") === true));
        for (const d of marked) {
            if (d.isLongHoliday && d.longHolidayDays) {
                const dateStr = formatDateString(d.date);
                let list = longHolidayCountriesByDate.get(dateStr);
                if (!list) {
                    list = [];
                    longHolidayCountriesByDate.set(dateStr, list);
                }
                if (!list.includes(countryCode)) {
                    list.push(countryCode);
                }

                let details = longHolidayDetailsByDate.get(dateStr);
                if (!details) {
                    details = [];
                    longHolidayDetailsByDate.set(dateStr, details);
                }
                if (!details.some(item => item.countryCode === countryCode)) {
                    details.push({ countryCode, days: d.longHolidayDays });
                }
            }
        }
    }

    const customMarked = markLongHolidays(paddedDays, d => d.events.some(e => e.kind === "other"));
    const customLongHolidayDates = new Set<DateString>();
    const customLongHolidayDaysByDate = new Map<DateString, number>();
    for (const d of customMarked) {
        if (d.isLongHoliday && d.longHolidayDays) {
            const dateStr = formatDateString(d.date);
            customLongHolidayDates.add(dateStr);
            customLongHolidayDaysByDate.set(dateStr, d.longHolidayDays);
        }
    }

    return days.map(d => {
        const dateStr = formatDateString(d.date);
        const countries = longHolidayCountriesByDate.get(dateStr);
        const isLong = Boolean(countries?.length) || customLongHolidayDates.has(dateStr);
        const colors = countries?.map(code => LONG_HOLIDAY_PALETTE[selectedCountries.indexOf(code) % LONG_HOLIDAY_PALETTE.length]) ?? (isLong ? [LONG_HOLIDAY_PALETTE[0]] : undefined);
        let details = longHolidayDetailsByDate.get(dateStr);
        if (!details && customLongHolidayDaysByDate.has(dateStr) && !countries?.length) {
            details = [{ days: customLongHolidayDaysByDate.get(dateStr)! }];
        }
        return {
            ...d,
            isLongHoliday: isLong,
            ...(countries?.length ? { longHolidayCountries: countries } : {}),
            ...(colors?.length ? { longHolidayColors: colors } : {}),
            ...(details?.length ? { longHolidayDetails: details } : {}),
        };
    });
}

export const useCalendar = (holidaysData: CalendarEvent[], defaultMode: CalendarMode = "year") => {
    const [currentDate, setCurrentDateWithoutCheck] = useState(new UTCDate());
    const setCurrentDate = (date: UTCDate) => {
        if (date.valueOf() !== currentDate.valueOf()) {
            setCurrentDateWithoutCheck(date)
        }
    };
    const [selectedCountries, setSelectedCountries] = useState<CountryCode[]>(["LV"]);
    const [mode, setMode] = useState<CalendarMode>(defaultMode);
    const [breaksCountryFilter, setBreaksCountryFilter] = useState<CountryCode | "ALL">("ALL");
    const [showAllCountries, setShowAllCountries] = useState(false);
    const [showSchoolHolidays, setShowSchoolHolidays] = useState(false);

    const isInitialMountRef = useRef(true);
    const [hasInteractedRef] = useState(() => ({ current: false }));
    const [shouldScrollToMonth, setShouldScrollToMonth] = useState(false);
    const clearShouldScrollToMonth = useCallback(() => setShouldScrollToMonth(false), []);

    const loadStateFromSearchParams = useCallback((isInitialLoad = false) => {
        const urlSearchParams = getParams();
        const countries = urlSearchParams.get("countries") ?? "";
        if (countries) {
            const rawCodes = countries.split(",").map(c => c.trim()).filter(Boolean) as CountryCode[];
            const uniqueAllowed = Array.from(new Set(rawCodes)).filter(isAllowedCountry);
            const limited = MAX_COUNTRIES !== null ? uniqueAllowed.slice(0, MAX_COUNTRIES) : uniqueAllowed;
            setSelectedCountries(limited.length > 0 ? limited : ["LV"]);
        }
        const date = urlSearchParams.get("date") ?? "";
        if (date) {
            const skipScroll = sessionStorage.getItem("skipMonthScroll") === "1";
            if (skipScroll) {
                sessionStorage.removeItem("skipMonthScroll");
            }
            const loadedDate = new UTCDate(date as DateThreeParts);
            setCurrentDate(loadedDate);
            if (isInitialLoad && !hasInteractedRef.current && !skipScroll && !loadedDate.isToday()) {
                setShouldScrollToMonth(true);
            }
        }
        const urlMode = urlSearchParams.get("mode") as CalendarMode;
        if (
            urlMode === "month" ||
            urlMode === "year" ||
            urlMode === "breaks" ||
            urlMode === "planner" ||
            urlMode === "countries" ||
            urlMode === "compactYear" ||
            (ALLOW_COUNTRY_VIEW && urlMode === "monthCountries")
        ) {
            setMode(urlMode);
        }
        const showAll = urlSearchParams.get("all") as "1" | "0";
        setShowAllCountries(showAll === "1");
        const schoolHolidays = urlSearchParams.get("school");
        setShowSchoolHolidays(schoolHolidays === "1");
        const countryParam = parseValidCountryCode(urlSearchParams.get("country"));
        setBreaksCountryFilter(countryParam ?? "ALL");
    }, []);

    useEffect(() => {
        loadStateFromSearchParams(isInitialMountRef.current);
        isInitialMountRef.current = false;
        const handleHashChange = () => loadStateFromSearchParams(false);
        window.addEventListener("hashchange", handleHashChange);
        return () => {
            window.removeEventListener("hashchange", handleHashChange);
        };
    }, []);

    const effectiveShowSchoolHolidays = mode === "planner" && showSchoolHolidays;
    const holidaysIndex = useMemo(() => buildHolidaysIndex(holidaysData, effectiveShowSchoolHolidays), [holidaysData, effectiveShowSchoolHolidays]);

    const selectedYearDays = useMemo((): CalendarDay[] => {
        const days = calcSelectedDays(currentDate, holidaysIndex, selectedCountries, 0);
        return markLongHolidaysWithPadding(days, holidaysIndex, selectedCountries);
    }, [currentDate, selectedCountries, holidaysIndex]);

    const selectedMonthDays = useMemo((): CalendarDay[] => {
        const days = calcSelectedDays(currentDate, holidaysIndex, selectedCountries, currentDate.getMonth(), true);
        return markLongHolidaysWithPadding(days, holidaysIndex, selectedCountries);
    }, [currentDate, selectedCountries, holidaysIndex]);

    const navigateMonth = useCallback((nextMonth: number): UTCDate => {
        hasInteractedRef.current = true;
        setShouldScrollToMonth(false);
        const newDate = new UTCDate(currentDate);
        newDate.setDate(1);
        newDate.setMonth(nextMonth);
        const params = getParams();
        params.set("date", dateFormatter.format(newDate.valueOf()));
        window.location.hash = decodeURIComponent(params.toString()); // will trigger hashchange event
        return newDate;
    }, [currentDate]);

    const toggleCountry = useCallback((countryCode: CountryCode): void => {
        hasInteractedRef.current = true;
        setShouldScrollToMonth(false);
        setSelectedCountries(prev => {
            let newCountries: CountryCode[];
            if (mode === "planner") {
                if (!isAllowedCountry(countryCode)) {
                    return prev;
                }
                if (prev.length === 1 && prev[0] === countryCode) {
                    return prev;
                }
                newCountries = [countryCode];
            } else if (prev.includes(countryCode)) {
                newCountries = prev.filter(c => c !== countryCode);
            } else {
                if (!isAllowedCountry(countryCode)) {
                    return prev;
                }
                if (MAX_COUNTRIES !== null && prev.length >= MAX_COUNTRIES) {
                    return prev;
                }
                newCountries = [...prev, countryCode];
            }
            const params = getParams();
            params.set("countries", newCountries.join(","));
            window.location.hash = decodeURIComponent(params.toString());
            return newCountries;
        });
    }, [mode]);

    const resetCountries = useCallback((): void => {
        hasInteractedRef.current = true;
        setShouldScrollToMonth(false);
        setSelectedCountries([]);
        const params = getParams();
        params.delete("countries");
        window.location.hash = decodeURIComponent(params.toString());
    }, []);

    const handleDateChange = useCallback((newDate: UTCDate): void => {
        hasInteractedRef.current = true;
        setShouldScrollToMonth(false);
        const params = getParams();
        params.set("date", dateFormatter.format(newDate.valueOf()));
        window.location.hash = decodeURIComponent(params.toString());
        setCurrentDate(newDate);
    }, []);

    const onShowSchoolHolidays = useCallback((state: boolean) => {
        const params = getParams();
        if (state) {
            params.set("school", "1");
        } else {
            params.delete("school");
        }
        window.location.hash = decodeURIComponent(params.toString());
        setShowSchoolHolidays(state);
    }, []);

    const handleModeChange = useCallback((newMode: CalendarMode, month: number, options?: { scrollToMonth?: boolean }): void => {
        if (!ALLOW_COUNTRY_VIEW && newMode === "monthCountries") {
            return;
        }
        hasInteractedRef.current = true;
        const params = getParams();
        params.set("mode", newMode);
        if (newMode === "month" || options?.scrollToMonth) {
            const newDate = new UTCDate(currentDate);
            newDate.setDate(1);
            newDate.setMonth(month);
            params.set("date", dateFormatter.format(newDate.valueOf()));
            setCurrentDate(newDate);
        }
        if (newMode !== "breaks") {
            params.delete("country");
            setBreaksCountryFilter("ALL");
        }
        setShouldScrollToMonth(Boolean(options?.scrollToMonth));
        window.location.hash = decodeURIComponent(params.toString());
        setMode(newMode);
    }, [currentDate]);

    const handleBreaksCountryFilterChange = useCallback((country: CountryCode | "ALL"): void => {
        hasInteractedRef.current = true;
        setShouldScrollToMonth(false);
        const valid = country === "ALL" ? "ALL" : (parseValidCountryCode(country) ?? "ALL");
        setBreaksCountryFilter(valid);
        const params = getParams();
        if (valid !== "ALL") {
            params.set("country", valid);
        } else {
            params.delete("country");
        }
        window.location.hash = decodeURIComponent(params.toString());
    }, []);

    const openCountryBreaks = useCallback((countryCode: CountryCode, year?: number): void => {
        const valid = parseValidCountryCode(countryCode);
        if (!valid) return;
        hasInteractedRef.current = true;
        setShouldScrollToMonth(false);
        setMode("breaks");
        setBreaksCountryFilter(valid);
        const params = getParams();
        params.set("mode", "breaks");
        params.set("country", valid);
        if (typeof year === "number" && Number.isInteger(year) && year !== currentDate.getFullYear()) {
            const nextDate = new UTCDate(`${year}-01-01`);
            params.set("date", `${year}-01-01`);
            setCurrentDate(nextDate);
        }
        window.location.hash = decodeURIComponent(params.toString());
    }, [currentDate]);

    const onShowAllCountries = useCallback((state: boolean) => {
        hasInteractedRef.current = true;
        setShouldScrollToMonth(false);
        const params = getParams();
        params.set("all", state ? "1" : "0");
        window.location.hash = decodeURIComponent(params.toString());
        setShowAllCountries(state);
    }, []);

    return {
        currentDate,
        selectedCountries,
        selectedMonthDays,
        selectedYearDays,
        mode,
        breaksCountryFilter,
        navigateMonth,
        toggleCountry,
        resetCountries,
        handleDateChange,
        handleModeChange,
        handleBreaksCountryFilterChange,
        openCountryBreaks,
        showAllCountries,
        setShowAllCountries: onShowAllCountries,
        showSchoolHolidays,
        setShowSchoolHolidays: onShowSchoolHolidays,
        shouldScrollToMonth,
        clearShouldScrollToMonth,
    };
};
