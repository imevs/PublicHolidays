import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { EventsList } from "../components/EventsList/EventsList.tsx";
import { LanguageProvider } from "../i18n/LanguageContext.tsx";
import { CalendarDay } from "../types/index.ts";
import { UTCDate } from "../utils/UTCDate.ts";

const makeDay = (
    dateStr: `${number}-${number}-${number}`,
    events: CalendarDay["events"],
): CalendarDay => {
    const date = new UTCDate(dateStr);
    return {
        date,
        dayNumber: date.getDate(),
        isCurrentYear: true,
        isCurrentMonth: true,
        isSideMonth: false,
        isToday: false,
        isWeekend: false,
        events,
    };
};

describe("EventsList", () => {
    it("renders compact layout with a single country header when selectedCountriesCount is 1", () => {
        const days: CalendarDay[] = [
            makeDay("2026-01-01", [
                {
                    kind: "publicHoliday",
                    date: "2026-01-01",
                    name: "New Year's Day",
                    localName: "Jaungada diena",
                    country: "Latvia",
                    countryCode: "LV",
                },
            ]),
            makeDay("2026-12-25", [
                {
                    kind: "publicHoliday",
                    date: "2026-12-25",
                    name: "Christmas Day",
                    localName: "Pirmie Ziemassvētki",
                    country: "Latvia",
                    countryCode: "LV",
                },
            ]),
        ];

        const { container } = render(
            <LanguageProvider>
                <EventsList
                    selectedYearDays={days}
                    currentDate={new UTCDate("2026-01-01")}
                    mode="year"
                    countryData={{}}
                    selectedCountriesCount={1}
                />
            </LanguageProvider>,
        );

        const header = container.querySelector("[data-single-country-header=\"true\"]");
        expect(header).toBeInTheDocument();
        expect(header).toHaveTextContent("Latvia");
        expect(screen.getAllByText(/Latvia/)).toHaveLength(1);
        expect(screen.getByText("New Year's Day")).toBeInTheDocument();
        expect(screen.getByText("Christmas Day")).toBeInTheDocument();
    });

    it("renders country names per event without single country header when selectedCountriesCount is 2", () => {
        const days: CalendarDay[] = [
            makeDay("2026-01-01", [
                {
                    kind: "publicHoliday",
                    date: "2026-01-01",
                    name: "New Year's Day",
                    localName: "Jaungada diena",
                    country: "Latvia",
                    countryCode: "LV",
                },
            ]),
            makeDay("2026-10-03", [
                {
                    kind: "publicHoliday",
                    date: "2026-10-03",
                    name: "German Unity Day",
                    localName: "Tag der Deutschen Einheit",
                    country: "Germany",
                    countryCode: "DE",
                },
            ]),
        ];

        const { container } = render(
            <LanguageProvider>
                <EventsList
                    selectedYearDays={days}
                    currentDate={new UTCDate("2026-01-01")}
                    mode="year"
                    countryData={{}}
                    selectedCountriesCount={2}
                />
            </LanguageProvider>,
        );

        expect(container.querySelector("[data-single-country-header=\"true\"]")).not.toBeInTheDocument();
        expect(screen.getByText(/Latvia/)).toBeInTheDocument();
        expect(screen.getByText(/Germany/)).toBeInTheDocument();
        expect(screen.getByText("New Year's Day")).toBeInTheDocument();
        expect(screen.getByText("German Unity Day")).toBeInTheDocument();
    });

    it("sets data-density based on total event count (normal <= 16, dense 17..28, ultra > 28)", () => {
        const makeHolidayDays = (count: number): CalendarDay[] =>
            Array.from({ length: count }, (_, idx) => {
                const month = String(Math.floor(idx / 28) + 1).padStart(2, "0");
                const day = String((idx % 28) + 1).padStart(2, "0");
                const dateStr = `2026-${month}-${day}` as `${number}-${number}-${number}`;
                return makeDay(dateStr, [
                    {
                        kind: "publicHoliday",
                        date: dateStr,
                        name: `Holiday ${idx + 1}`,
                        localName: `Holiday ${idx + 1}`,
                        country: "Latvia",
                        countryCode: "LV",
                    },
                ]);
            });

        const { container, rerender } = render(
            <LanguageProvider>
                <EventsList
                    selectedYearDays={makeHolidayDays(16)}
                    currentDate={new UTCDate("2026-01-01")}
                    mode="year"
                    countryData={{}}
                    selectedCountriesCount={1}
                />
            </LanguageProvider>,
        );
        expect(container.querySelector("[data-density]")?.getAttribute("data-density")).toBe("normal");

        rerender(
            <LanguageProvider>
                <EventsList
                    selectedYearDays={makeHolidayDays(20)}
                    currentDate={new UTCDate("2026-01-01")}
                    mode="year"
                    countryData={{}}
                    selectedCountriesCount={1}
                />
            </LanguageProvider>,
        );
        expect(container.querySelector("[data-density]")?.getAttribute("data-density")).toBe("dense");

        rerender(
            <LanguageProvider>
                <EventsList
                    selectedYearDays={makeHolidayDays(30)}
                    currentDate={new UTCDate("2026-01-01")}
                    mode="year"
                    countryData={{}}
                    selectedCountriesCount={1}
                />
            </LanguageProvider>,
        );
        expect(container.querySelector("[data-density]")?.getAttribute("data-density")).toBe("ultra");
    });

    it("displays a single subregion alongside a school holiday name and date range", () => {
        const days: CalendarDay[] = [
            makeDay("2026-08-03", [
                {
                    kind: "publicHoliday",
                    date: "2026-08-03",
                    rangeStart: "2026-08-03",
                    endDate: "2026-09-14",
                    isRange: true,
                    rangePosition: "start",
                    name: "Summer Break",
                    localName: "Sommerferien",
                    country: "Germany",
                    countryCode: "DE",
                    subregion: "DE-BY",
                    type: ["School"],
                },
            ]),
        ];

        const { container } = render(
            <LanguageProvider>
                <EventsList
                    selectedYearDays={days}
                    currentDate={new UTCDate("2026-01-01")}
                    mode="year"
                    countryData={{}}
                    selectedCountriesCount={1}
                />
            </LanguageProvider>,
        );

        expect(screen.getByText("Summer Break")).toBeInTheDocument();
        expect(screen.getByText("(Bavaria)")).toBeInTheDocument();
        expect(screen.getByText("(2026-08-03 → 2026-09-14)")).toBeInTheDocument();
        expect(container.querySelectorAll("a")).toHaveLength(1);
    });

    it("merges multiple subregions sharing the same holiday name and exact same date range into one sorted entry", () => {
        const makeRangeEvents = (date: `${number}-${number}-${number}`, rangePosition: "start" | "end") => ([
            {
                kind: "publicHoliday" as const,
                date,
                rangeStart: "2026-07-09" as const,
                endDate: "2026-08-22" as const,
                isRange: true,
                rangePosition,
                name: "Summer Break",
                localName: "Sommerferien",
                country: "Germany" as const,
                countryCode: "DE" as const,
                subregion: "DE-BE",
                type: ["School"],
            },
            {
                kind: "publicHoliday" as const,
                date,
                rangeStart: "2026-07-09" as const,
                endDate: "2026-08-22" as const,
                isRange: true,
                rangePosition,
                name: "Summer Break",
                localName: "Sommerferien",
                country: "Germany" as const,
                countryCode: "DE" as const,
                subregion: "DE-BB",
                type: ["School"],
            },
        ]);

        const days: CalendarDay[] = [
            makeDay("2026-07-09", makeRangeEvents("2026-07-09", "start")),
            makeDay("2026-08-22", makeRangeEvents("2026-08-22", "end")),
            makeDay("2026-11-02", [
                {
                    kind: "publicHoliday",
                    date: "2026-11-02",
                    name: "Autumn Break",
                    localName: "Herbstferien",
                    country: "Germany",
                    countryCode: "DE",
                    subregion: "DE-BY",
                    type: ["School"],
                },
            ]),
        ];

        const { container } = render(
            <LanguageProvider>
                <EventsList
                    selectedYearDays={days}
                    currentDate={new UTCDate("2026-01-01")}
                    mode="year"
                    countryData={{}}
                    selectedCountriesCount={1}
                />
            </LanguageProvider>,
        );

        expect(screen.getAllByText("Summer Break")).toHaveLength(1);
        expect(screen.getByText("(Berlin, Brandenburg)")).toBeInTheDocument();
        expect(screen.getAllByText("(2026-07-09 → 2026-08-22)")).toHaveLength(1);
        expect(container.querySelectorAll("a")).toHaveLength(2);
    });

    it("keeps subregions with the same holiday name on different date ranges (including same start date) as separate entries", () => {
        const days: CalendarDay[] = [
            makeDay("2026-10-12", [
                {
                    kind: "publicHoliday",
                    date: "2026-10-12",
                    rangeStart: "2026-10-12",
                    endDate: "2026-10-23",
                    isRange: true,
                    rangePosition: "start",
                    name: "Autumn Break",
                    localName: "Herbstferien",
                    country: "Germany",
                    countryCode: "DE",
                    subregion: "DE-BE",
                    type: ["School"],
                },
                {
                    kind: "publicHoliday",
                    date: "2026-10-12",
                    rangeStart: "2026-10-12",
                    endDate: "2026-10-24",
                    isRange: true,
                    rangePosition: "start",
                    name: "Autumn Break",
                    localName: "Herbstferien",
                    country: "Germany",
                    countryCode: "DE",
                    subregion: "DE-HH",
                    type: ["School"],
                },
            ]),
            makeDay("2026-11-02", [
                {
                    kind: "publicHoliday",
                    date: "2026-11-02",
                    rangeStart: "2026-11-02",
                    endDate: "2026-11-06",
                    isRange: true,
                    rangePosition: "start",
                    name: "Autumn Break",
                    localName: "Herbstferien",
                    country: "Germany",
                    countryCode: "DE",
                    subregion: "DE-BY",
                    type: ["School"],
                },
            ]),
        ];

        const { container } = render(
            <LanguageProvider>
                <EventsList
                    selectedYearDays={days}
                    currentDate={new UTCDate("2026-01-01")}
                    mode="year"
                    countryData={{}}
                    selectedCountriesCount={1}
                />
            </LanguageProvider>,
        );

        expect(screen.getAllByText("Autumn Break")).toHaveLength(3);
        expect(screen.getByText("(Berlin)")).toBeInTheDocument();
        expect(screen.getByText("(2026-10-12 → 2026-10-23)")).toBeInTheDocument();
        expect(screen.getByText("(Hamburg)")).toBeInTheDocument();
        expect(screen.getByText("(2026-10-12 → 2026-10-24)")).toBeInTheDocument();
        expect(screen.getByText("(Bavaria)")).toBeInTheDocument();
        expect(screen.getByText("(2026-11-02 → 2026-11-06)")).toBeInTheDocument();
        expect(container.querySelectorAll("a")).toHaveLength(3);
    });

    it("merges single-day school holidays with the same name and date across multiple subregions", () => {
        const days: CalendarDay[] = [
            makeDay("2026-05-15", [
                {
                    kind: "publicHoliday",
                    date: "2026-05-15",
                    name: "Bridge Day",
                    localName: "Brückentag",
                    country: "Germany",
                    countryCode: "DE",
                    subregion: "DE-NW",
                    type: ["School"],
                },
                {
                    kind: "publicHoliday",
                    date: "2026-05-15",
                    name: "Bridge Day",
                    localName: "Brückentag",
                    country: "Germany",
                    countryCode: "DE",
                    subregion: "DE-BW",
                    type: ["School"],
                },
            ]),
            makeDay("2026-06-01", [
                {
                    kind: "publicHoliday",
                    date: "2026-06-01",
                    name: "Regional Holiday",
                    localName: "Regional Holiday",
                    country: "Germany",
                    countryCode: "DE",
                    subregion: "DE-BY",
                    type: ["School"],
                },
            ]),
        ];

        const { container } = render(
            <LanguageProvider>
                <EventsList
                    selectedYearDays={days}
                    currentDate={new UTCDate("2026-01-01")}
                    mode="year"
                    countryData={{}}
                    selectedCountriesCount={1}
                />
            </LanguageProvider>,
        );

        expect(screen.getAllByText("Bridge Day")).toHaveLength(1);
        expect(screen.getByText("(Baden-Württemberg, North Rhine-Westphalia)")).toBeInTheDocument();
        expect(container.querySelectorAll("a")).toHaveLength(2);
    });

    it("renders national holidays without subregion unchanged (no region suffix)", () => {
        const days: CalendarDay[] = [
            makeDay("2026-10-03", [
                {
                    kind: "publicHoliday",
                    date: "2026-10-03",
                    name: "German Unity Day",
                    localName: "Tag der Deutschen Einheit",
                    country: "Germany",
                    countryCode: "DE",
                },
            ]),
        ];

        const { container } = render(
            <LanguageProvider>
                <EventsList
                    selectedYearDays={days}
                    currentDate={new UTCDate("2026-01-01")}
                    mode="year"
                    countryData={{}}
                    selectedCountriesCount={1}
                />
            </LanguageProvider>,
        );

        const link = screen.getByText("German Unity Day");
        expect(link).toBeInTheDocument();
        expect(container.querySelector("[class*=\"subregions\"]")).not.toBeInTheDocument();
        expect(link.parentElement?.textContent).toBe("German Unity Day");
    });

    it("falls back to the raw subregion code when a subregion code is unknown", () => {
        const days: CalendarDay[] = [
            makeDay("2026-08-03", [
                {
                    kind: "publicHoliday",
                    date: "2026-08-03",
                    name: "Regional Break",
                    localName: "Regional Break",
                    country: "Germany",
                    countryCode: "DE",
                    subregion: "XX-UNKNOWN",
                    type: ["School"],
                },
            ]),
        ];

        render(
            <LanguageProvider>
                <EventsList
                    selectedYearDays={days}
                    currentDate={new UTCDate("2026-01-01")}
                    mode="year"
                    countryData={{}}
                    selectedCountriesCount={1}
                />
            </LanguageProvider>,
        );

        expect(screen.getByText("Regional Break")).toBeInTheDocument();
        expect(screen.getByText("(XX-UNKNOWN)")).toBeInTheDocument();
    });

    it("omits region names when all subregions of a country share the same holiday schedule while keeping them for partial subsets", () => {
        const days: CalendarDay[] = [
            makeDay("2026-07-04", [
                {
                    kind: "publicHoliday",
                    date: "2026-07-04",
                    rangeStart: "2026-07-04",
                    endDate: "2026-09-06",
                    isRange: true,
                    rangePosition: "start",
                    name: "Summer Break",
                    localName: "Sommerferien",
                    country: "Austria",
                    countryCode: "AT",
                    subregion: "AT-WI",
                    type: ["School"],
                },
                {
                    kind: "publicHoliday",
                    date: "2026-07-04",
                    rangeStart: "2026-07-04",
                    endDate: "2026-09-06",
                    isRange: true,
                    rangePosition: "start",
                    name: "Summer Break",
                    localName: "Sommerferien",
                    country: "Austria",
                    countryCode: "AT",
                    subregion: "AT-NÖ",
                    type: ["School"],
                },
                {
                    kind: "publicHoliday",
                    date: "2026-07-04",
                    rangeStart: "2026-07-04",
                    endDate: "2026-09-06",
                    isRange: true,
                    rangePosition: "start",
                    name: "Summer Break",
                    localName: "Sommerferien",
                    country: "Austria",
                    countryCode: "AT",
                    subregion: "AT-SB",
                    type: ["School"],
                },
            ]),
            makeDay("2026-10-26", [
                {
                    kind: "publicHoliday",
                    date: "2026-10-26",
                    name: "Autumn Break",
                    localName: "Herbstferien",
                    country: "Austria",
                    countryCode: "AT",
                    subregion: "AT-WI",
                    type: ["School"],
                },
                {
                    kind: "publicHoliday",
                    date: "2026-10-26",
                    name: "Autumn Break",
                    localName: "Herbstferien",
                    country: "Austria",
                    countryCode: "AT",
                    subregion: "AT-NÖ",
                    type: ["School"],
                },
            ]),
        ];

        const { container } = render(
            <LanguageProvider>
                <EventsList
                    selectedYearDays={days}
                    currentDate={new UTCDate("2026-01-01")}
                    mode="year"
                    countryData={{}}
                    selectedCountriesCount={1}
                />
            </LanguageProvider>,
        );

        const summerBreakLink = screen.getByText("Summer Break");
        expect(summerBreakLink).toBeInTheDocument();
        expect(screen.getAllByText("Summer Break")).toHaveLength(1);
        expect(summerBreakLink.parentElement?.textContent).toBe("Summer Break (2026-07-04 → 2026-09-06)");
        expect(screen.queryByText(/Salzburg/)).not.toBeInTheDocument();

        const autumnBreakLink = screen.getByText("Autumn Break");
        expect(autumnBreakLink).toBeInTheDocument();
        expect(screen.getByText("(Lower Austria, Vienna)")).toBeInTheDocument();
        expect(autumnBreakLink.parentElement?.textContent).toBe("Autumn Break (Lower Austria, Vienna)");
        expect(container.querySelectorAll("a")).toHaveLength(2);
    });
});
