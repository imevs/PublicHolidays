import { render, screen, renderHook, act } from "@testing-library/react";
import { CountryFlag, FlagStack } from "../components/Breakaway/CountryFlag.tsx";
import { getCountryAccent, getCountryAccentHex } from "../utils/countryAccents.ts";
import {
    useBreakawaySettings,
    getAvailableSubregions,
    BREAKAWAY_THEME_KEY,
    LEGACY_THEME_KEY,
} from "../hooks/useBreakawaySettings.ts";
import {
    buildMonthGridDates,
    buildYearMonthDates,
    computeAggregatedBreaksForYear,
    computeAnalyticsFromBreaks,
    computeBreaksForYear,
    computeIndividualHolidaysForYear,
    computeSchoolHolidayBarsForWeek,
    filterHolidaysBySubregion,
} from "../utils/breakPlanner.ts";
import type { CalendarEvent } from "../types/index.ts";
import { formatDateString } from "../utils/dateUtils.ts";
import { UTCDate } from "../utils/UTCDate.ts";

describe("Breakaway Phase 1 foundations", () => {
    beforeEach(() => {
        window.localStorage.clear();
        document.documentElement.removeAttribute("data-theme");
    });

    describe("countryAccents", () => {
        it("returns CSS variable tokens for primary and extended slots", () => {
            const de = getCountryAccent("DE", 0);
            expect(de.main).toContain("--accent-0-main");
            expect(de.main).toContain("#5B5BD6");

            const fifth = getCountryAccent("NL", 4);
            expect(fifth.main).toContain("--accent-4-main");

            const darkFr = getCountryAccentHex("FR", 1, true);
            expect(darkFr.main).toBe("#FF6B70");
            expect(darkFr.schoolInk).toBe("#FFFFFF");
        });
    });

    describe("CountryFlag & FlagStack", () => {
        it("renders circular SVG flags for known countries and circular badge fallback for others", () => {
            const { container } = render(
                <div>
                    <CountryFlag countryCode="DE" size={20} />
                    <CountryFlag countryCode="AD" size={18} />
                </div>,
            );
            const svg = container.querySelector("svg[data-country=\"DE\"]");
            expect(svg).not.toBeNull();
            expect(svg?.getAttribute("width")).toBe("20");

            const fallback = container.querySelector("span[data-country=\"AD\"]");
            expect(fallback).not.toBeNull();
            expect(screen.getByRole("img", { name: "Andorra" })).toBeInTheDocument();
        });

        it("renders FlagStack with max limit and +N overflow pill", () => {
            const { container } = render(
                <FlagStack countries={["DE", "FR", "ES", "GB"]} max={2} size={14} density="compact" />,
            );
            expect(container.querySelectorAll("svg")).toHaveLength(2);
            expect(screen.getByText("+2")).toBeInTheDocument();
        });
    });

    describe("useBreakawaySettings", () => {
        it("persists theme, weekStart, defaultView, subregions and falls back to legacy dark theme", () => {
            window.localStorage.setItem(LEGACY_THEME_KEY, "dark");
            const { result } = renderHook(() => useBreakawaySettings(["DE", "FR"]));

            expect(result.current.themeMode).toBe("dark");
            expect(result.current.resolvedTheme).toBe("dark");
            expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
            expect(result.current.primaryCountry).toBe("DE");
            expect(result.current.weekStart).toBe("mon");
            expect(result.current.defaultView).toBe("year");
            expect(result.current.layers.publicHolidays).toBe(true);

            act(() => {
                result.current.setThemeMode("light");
                result.current.setWeekStart("sun");
                result.current.setDefaultView("breaks");
                result.current.setCountrySubregion("DE", "DE-BY");
                result.current.setPrimaryCountry("FR");
            });

            expect(window.localStorage.getItem(BREAKAWAY_THEME_KEY)).toBe("light");
            expect(document.documentElement.getAttribute("data-theme")).toBe("light");
            expect(result.current.weekStart).toBe("sun");
            expect(result.current.defaultView).toBe("breaks");
            expect(result.current.countrySubregions).toEqual({ DE: "DE-BY" });
            expect(result.current.primaryCountry).toBe("FR");
        });

        it("extracts sorted available subregions from holiday data", () => {
            const events: CalendarEvent[] = [
                {
                    date: "2027-07-01",
                    name: "Summer",
                    localName: "Summer",
                    kind: "publicHoliday",
                    type: ["School Holiday"],
                    subregion: "DE-HH",
                    country: "Germany",
                    countryCode: "DE",
                },
                {
                    date: "2027-08-01",
                    name: "Summer",
                    localName: "Summer",
                    kind: "publicHoliday",
                    type: ["School Holiday"],
                    subregion: "DE-BY",
                    country: "Germany",
                    countryCode: "DE",
                },
            ];
            expect(getAvailableSubregions("DE", events)).toEqual([
                { code: "DE-BY", name: "Bavaria" },
                { code: "DE-HH", name: "Hamburg" },
            ]);
        });
    });

    describe("breakPlanner", () => {
        const sampleEvents: CalendarEvent[] = [
            // 2027-01-01 is Friday -> natural 3-day weekend (Fri-Sun) for DE & FR
            {
                date: "2027-01-01",
                name: "New Year's Day",
                localName: "New Year's Day",
                kind: "publicHoliday",
                type: ["National holiday"],
                country: "Germany",
                countryCode: "DE",
            },
            {
                date: "2027-01-01",
                name: "New Year's Day",
                localName: "New Year's Day",
                kind: "publicHoliday",
                type: ["National holiday"],
                country: "France",
                countryCode: "FR",
            },
            // 2027-05-06 is Thursday (Ascension Day) -> Fri 2027-05-07 bridge -> Thu-Sun (4 days, 1 bridge)
            {
                date: "2027-05-06",
                name: "Ascension Day",
                localName: "Ascension Day",
                kind: "publicHoliday",
                type: ["National holiday"],
                country: "Germany",
                countryCode: "DE",
            },
            // School holidays for DE-BY vs DE-BE
            {
                date: "2027-05-17",
                name: "Pentecost Holidays",
                localName: "Regions: BY",
                kind: "publicHoliday",
                type: ["School Holiday"],
                subregion: "DE-BY",
                country: "Germany",
                countryCode: "DE",
            },
            {
                date: "2027-05-18",
                name: "Pentecost Holidays",
                localName: "Regions: BY",
                kind: "publicHoliday",
                type: ["School Holiday"],
                subregion: "DE-BY",
                country: "Germany",
                countryCode: "DE",
            },
            {
                date: "2027-05-17",
                name: "Pentecost Holidays",
                localName: "Regions: BE",
                kind: "publicHoliday",
                type: ["School Holiday"],
                subregion: "DE-BE",
                country: "Germany",
                countryCode: "DE",
            },
            {
                date: "2027-05-17",
                name: "Ascension School Break",
                localName: "Zone C",
                kind: "publicHoliday",
                type: ["School Holiday"],
                subregion: "FR-ZC",
                country: "France",
                countryCode: "FR",
            },
            {
                date: "2027-05-18",
                name: "Ascension School Break",
                localName: "Zone C",
                kind: "publicHoliday",
                type: ["School Holiday"],
                subregion: "FR-ZC",
                country: "France",
                countryCode: "FR",
            },
        ];

        it("filters school holidays by selected subregion while preserving national holidays", () => {
            const filtered = filterHolidaysBySubregion(sampleEvents, ["DE", "FR"], { DE: "DE-BY", FR: "FR-ZC" });
            const schoolSubs = filtered
                .filter((e) => e.kind === "publicHoliday" && e.type?.includes("School Holiday"))
                .map((e) => (e.kind === "publicHoliday" ? e.subregion : undefined));

            expect(schoolSubs).toContain("DE-BY");
            expect(schoolSubs).not.toContain("DE-BE");
            expect(filtered.some((e) => e.kind === "publicHoliday" && e.name === "Ascension Day")).toBe(true);
        });

        it("computes natural long weekends and +1 bridge PTO opportunities", () => {
            const plan = computeBreaksForYear(2027, sampleEvents, ["DE", "FR"], "DE", {}, {
                includeBridges: true,
            });

            expect(plan.breaks.length).toBe(2);
            expect(plan.breaks[0].startDate).toBe("2027-01-01");
            expect(plan.breaks[0].totalDays).toBe(3);
            expect(plan.breaks[0].isBridge).toBe(false);

            expect(plan.breaks[1].startDate).toBe("2027-05-06");
            expect(plan.breaks[1].endDate).toBe("2027-05-09");
            expect(plan.breaks[1].totalDays).toBe(4);
            expect(plan.breaks[1].bridgeDaysCount).toBe(1);
            expect(plan.breaks[1].bridgeDates).toEqual(["2027-05-07"]);
            expect(plan.longWeekendDateMap.get("2027-05-07")?.isBridge).toBe(true);
            expect(plan.kpis.totalBreakDays).toBe(7);
            expect(plan.kpis.totalBridgePtoDays).toBe(1);
            expect(plan.kpis.peakMonthIndex).toBe(4); // May
        });

        it("aggregates multi-country breaks, deduplicates overlapping ranges, and computes combined KPIs", () => {
            const multiEvents: CalendarEvent[] = [
                ...sampleEvents,
                // 2027-05-07 (Friday) in FR overlaps DE's May 6-9 bridge window -> should merge into 2027-05-06..2027-05-09
                {
                    date: "2027-05-07",
                    name: "Victory Day",
                    localName: "Victoire 1945",
                    kind: "publicHoliday",
                    type: ["National holiday"],
                    country: "France",
                    countryCode: "FR",
                },
                // 2027-11-01 (Monday) only in FR -> Sat Oct 30 - Mon Nov 1 (3 days)
                {
                    date: "2027-11-01",
                    name: "All Saints' Day",
                    localName: "Toussaint",
                    kind: "publicHoliday",
                    type: ["National holiday"],
                    country: "France",
                    countryCode: "FR",
                },
            ];

            const aggregated = computeAggregatedBreaksForYear(2027, multiEvents, ["DE", "FR"], "DE", {}, {
                includeBridges: true,
            });

            // Jan 1-3 (DE, FR), May 6-9 (DE, FR merged), Oct 30-Nov 1 (FR)
            expect(aggregated.breaks).toHaveLength(3);
            expect(aggregated.breaks[0].id).toBe("2027-01-01_2027-01-03");
            expect(aggregated.breaks[0].countryCodes).toEqual(["DE", "FR"]);
            expect(aggregated.breaks[0].title).toBe("New Year's Day");

            expect(aggregated.breaks[1].id).toBe("2027-05-06_2027-05-09");
            expect(aggregated.breaks[1].countryCodes).toEqual(["DE", "FR"]);
            expect(aggregated.breaks[1].title).toBe("Ascension Day & Victory Day");
            // May 7 is a public holiday in FR, so merged break treats it as holiday rather than bridge
            expect(aggregated.breaks[1].days.find((d) => d.date === "2027-05-07")?.kind).toBe("holiday");

            expect(aggregated.breaks[2].id).toBe("2027-10-30_2027-11-01");
            expect(aggregated.breaks[2].countryCodes).toEqual(["FR"]);
            expect(aggregated.breaks[2].title).toBe("All Saints' Day");

            // Unique days off: Jan=3, May=4, Oct=2 (Oct 30-31), Nov=1 (Nov 1) => total 10
            expect(aggregated.monthlyDaysOff[0]).toBe(3);
            expect(aggregated.monthlyDaysOff[4]).toBe(4);
            expect(aggregated.monthlyDaysOff[9]).toBe(2);
            expect(aggregated.monthlyDaysOff[10]).toBe(1);
            expect(aggregated.kpis.totalBreakDays).toBe(10);
            expect(aggregated.kpis.totalBreaksCount).toBe(3);
            expect(aggregated.kpis.peakMonthIndex).toBe(4);
            expect(aggregated.kpis.peakMonthDays).toBe(4);
            expect(aggregated.kpis.longestBreak?.id).toBe("2027-05-06_2027-05-09");
        });

        it("computeAnalyticsFromBreaks computes unique year days off and KPIs for a filtered subset", () => {
            const dePlan = computeBreaksForYear(2027, sampleEvents, ["DE"], "DE", {}, {
                includeBridges: true,
            });
            const bridgeOnly = dePlan.breaks.filter((b) => b.isBridge);
            const analytics = computeAnalyticsFromBreaks(2027, bridgeOnly);

            expect(analytics.monthlyDaysOff[0]).toBe(0);
            expect(analytics.monthlyDaysOff[4]).toBe(4);
            expect(analytics.kpis).toEqual({
                totalBreakDays: 4,
                totalBridgePtoDays: 1,
                peakMonthIndex: 4,
                peakMonthDays: 4,
                longestBreak: bridgeOnly[0],
                totalBreaksCount: 1,
            });
        });

        it("assigns collision-free school holiday tracks for a week", () => {
            const weekDates = Array.from({ length: 7 }, (_, i) => new UTCDate(`2027-05-${17 + i}`));
            const bars = computeSchoolHolidayBarsForWeek(
                weekDates,
                sampleEvents,
                ["DE", "FR"],
                { DE: "DE-BY", FR: "FR-ZC" },
            );

            expect(bars).toHaveLength(2);
            expect(bars[0].startCol).toBe(1);
            expect(bars[0].endCol).toBe(2);
            expect(bars[0].trackIndex).toBe(0);
            expect(bars[1].trackIndex).toBe(1);
        });

        it("builds month and year grids respecting Monday and Sunday week starts", () => {
            // Feb 2027 starts on Monday (28 days)
            const monWeeks = buildMonthGridDates(2027, 1, "mon");
            expect(monWeeks.length).toBe(5);
            expect(monWeeks[0]).toHaveLength(7);
            expect(formatDateString(monWeeks[0][0])).toBe("2027-02-01");

            const sunWeeks = buildMonthGridDates(2027, 1, "sun");
            expect(sunWeeks.length).toBe(5);
            expect(formatDateString(sunWeeks[0][0])).toBe("2027-01-31");

            // May 2027 starts on Saturday
            const mayYearMon = buildYearMonthDates(2027, 4, "mon");
            expect(mayYearMon.slice(0, 5)).toEqual([null, null, null, null, null]);
            expect(formatDateString(mayYearMon[5]!)).toBe("2027-05-01");

            const mayYearSun = buildYearMonthDates(2027, 4, "sun");
            expect(mayYearSun.slice(0, 6)).toEqual([null, null, null, null, null, null]);
            expect(formatDateString(mayYearSun[6]!)).toBe("2027-05-01");
        });

        it("computeIndividualHolidaysForYear separates all holidays vs non-working, filters subregions, excludes school holidays, and deduplicates ranges", () => {
            const events: CalendarEvent[] = [
                {
                    date: "2026-03-20",
                    name: "March Equinox",
                    localName: "Frühlingsanfang",
                    kind: "publicHoliday",
                    type: ["Season"],
                    country: "Germany",
                    countryCode: "DE",
                },
                {
                    date: "2026-05-01",
                    name: "Labour Day",
                    localName: "Tag der Arbeit",
                    kind: "publicHoliday",
                    type: ["National holiday"],
                    country: "Germany",
                    countryCode: "DE",
                },
                // Expanded daily range event appearing twice for the same span
                {
                    date: "2026-06-01",
                    rangeStart: "2026-06-01",
                    endDate: "2026-06-03",
                    isRange: true,
                    name: "Festival Days",
                    localName: "Festtage",
                    kind: "publicHoliday",
                    type: ["Common local holiday"],
                    country: "Germany",
                    countryCode: "DE",
                },
                {
                    date: "2026-06-02",
                    rangeStart: "2026-06-01",
                    endDate: "2026-06-03",
                    isRange: true,
                    name: "Festival Days",
                    localName: "Festtage",
                    kind: "publicHoliday",
                    type: ["Common local holiday"],
                    country: "Germany",
                    countryCode: "DE",
                },
                {
                    date: "2026-08-15",
                    name: "Assumption Day",
                    localName: "Mariä Himmelfahrt",
                    kind: "publicHoliday",
                    type: ["Regional holiday"],
                    subregion: "DE-BY",
                    country: "Germany",
                    countryCode: "DE",
                },
                {
                    date: "2026-10-31",
                    name: "Reformation Day",
                    localName: "Reformationstag",
                    kind: "publicHoliday",
                    type: ["Local holiday"],
                    subregion: "DE-BE",
                    country: "Germany",
                    countryCode: "DE",
                },
                {
                    date: "2026-07-10",
                    name: "Summer Break",
                    localName: "Sommerferien",
                    kind: "publicHoliday",
                    type: ["School Holiday"],
                    country: "Germany",
                    countryCode: "DE",
                },
                {
                    date: "2026-05-01",
                    name: "French Labour Day",
                    localName: "Fête du Travail",
                    kind: "publicHoliday",
                    type: ["National holiday"],
                    country: "France",
                    countryCode: "FR",
                },
            ];

            const allItems = computeIndividualHolidaysForYear(2026, events, "DE", {}, { nonWorkingOnly: false });
            expect(allItems.map((i) => i.name)).toEqual([
                "March Equinox",
                "Labour Day",
                "Festival Days",
                "Assumption Day",
                "Reformation Day",
            ]);
            expect(allItems[0].isNonWorking).toBe(false);
            expect(allItems[2]).toMatchObject({
                startDate: "2026-06-01",
                endDate: "2026-06-03",
                totalDays: 3,
                isNonWorking: true,
            });

            const nonWorkingBy = computeIndividualHolidaysForYear(
                2026,
                events,
                "DE",
                { DE: "DE-BY" },
                { nonWorkingOnly: true },
            );
            // Assumption Day (2026-08-15) is a Saturday, so nonWorkingOnly excludes it
            expect(nonWorkingBy.map((i) => i.name)).toEqual([
                "Labour Day",
                "Festival Days",
            ]);
        });

        it("computeIndividualHolidaysForYear excludes Saturday/Sunday-only holidays when nonWorkingOnly is true while keeping them when false", () => {
            const events: CalendarEvent[] = [
                // 2026-01-01 (Thursday) - Mon-Fri non-working
                {
                    date: "2026-01-01",
                    name: "New Year's Day",
                    localName: "Neujahr",
                    kind: "publicHoliday",
                    type: ["National holiday"],
                    country: "Germany",
                    countryCode: "DE",
                },
                // 2026-08-15 (Saturday) - Saturday non-working
                {
                    date: "2026-08-15",
                    name: "Saturday Holiday",
                    localName: "Samstagsfest",
                    kind: "publicHoliday",
                    type: ["National holiday"],
                    country: "Germany",
                    countryCode: "DE",
                },
                // 2026-08-16 (Sunday) - Sunday non-working
                {
                    date: "2026-08-16",
                    name: "Sunday Holiday",
                    localName: "Sonntagsfest",
                    kind: "publicHoliday",
                    type: ["Regional holiday"],
                    country: "Germany",
                    countryCode: "DE",
                },
                // 2026-08-22..2026-08-23 (Sat-Sun) - weekend-only range
                {
                    date: "2026-08-22",
                    rangeStart: "2026-08-22",
                    endDate: "2026-08-23",
                    isRange: true,
                    name: "Weekend Range",
                    localName: "Wochenendspanne",
                    kind: "publicHoliday",
                    type: ["National holiday"],
                    country: "Germany",
                    countryCode: "DE",
                },
                // 2026-09-05..2026-09-07 (Sat-Mon) - includes a weekday (Monday)
                {
                    date: "2026-09-05",
                    rangeStart: "2026-09-05",
                    endDate: "2026-09-07",
                    isRange: true,
                    name: "Long Festival",
                    localName: "Langes Fest",
                    kind: "publicHoliday",
                    type: ["National holiday"],
                    country: "Germany",
                    countryCode: "DE",
                },
            ];

            const allItems = computeIndividualHolidaysForYear(2026, events, "DE", {}, { nonWorkingOnly: false });
            expect(allItems.map((i) => i.name)).toEqual([
                "New Year's Day",
                "Saturday Holiday",
                "Sunday Holiday",
                "Weekend Range",
                "Long Festival",
            ]);

            const nonWorkingItems = computeIndividualHolidaysForYear(2026, events, "DE", {}, { nonWorkingOnly: true });
            expect(nonWorkingItems.map((i) => i.name)).toEqual([
                "New Year's Day",
                "Long Festival",
            ]);
        });
    });
});
