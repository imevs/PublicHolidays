const mockNavigate = jest.fn();

jest.mock("react-router", () => ({
    useNavigate: () => mockNavigate,
}));

import { fireEvent, render, screen, within } from "@testing-library/react";
import CalendarGrid from "../components/CalendarGrid/CalendarGrid.tsx";
import { MonthCountriesView } from "../components/CalendarGrid/MonthCountriesView.tsx";
import { UTCDate, DateString } from "../utils/UTCDate.ts";
import { CalendarDay as CalendarDayType, HolidayWithCountry } from "../types/index.ts";
import type { CountryName, CountryCode } from "../data/countryNames.ts";
import { expandDateRange } from "../utils/convertEvents.ts";

describe("MonthCountriesView component", () => {
    it("renders full-year horizontally scrollable matrix with 12 month headers and 365 day columns", () => {
        const currentDate = new UTCDate("2025-05-15");
        const onModeChange = jest.fn();
        const selectedDays: CalendarDayType[] = [
            {
                date: new UTCDate("2025-05-01"),
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                dayNumber: 1,
                events: [
                    {
                        date: "2025-05-01" as DateString,
                        name: "Labor Day",
                        localName: "Labor Day",
                        kind: "publicHoliday",
                        country: "Latvia" as CountryName,
                        countryCode: "LV" as CountryCode,
                    },
                ],
            },
        ];

        const { container, getByRole } = render(
            <MonthCountriesView
                selectedDays={selectedDays}
                selectedCountries={["LV", "DE"]}
                currentDate={currentDate}
                dateForPopup={null}
                setDateForPopup={() => {}}
                isEditable={false}
                countryData={{}}
                onModeChange={onModeChange}
            />
        );

        const region = container.querySelector("[role=\"region\"][tabindex=\"0\"]");
        expect(region).not.toBeNull();

        const monthHeaders = container.querySelectorAll("th[data-month]");
        expect(monthHeaders.length).toBe(12);

        const dayHeaders = container.querySelectorAll("th[data-day]");
        expect(dayHeaders.length).toBe(365);

        expect(container.querySelector("tr[data-country='LV']")).not.toBeNull();
        expect(container.querySelector("tr[data-country='DE']")).not.toBeNull();

        const lvMay1Cell = container.querySelector("td[data-date='2025-05-01'][data-country='LV']");
        expect(lvMay1Cell).not.toBeNull();
        const marker = lvMay1Cell?.querySelector("[data-span-days='1']");
        expect(marker).not.toBeNull();
        expect(marker?.getAttribute("title")).toBe("Labor Day");
        expect(lvMay1Cell?.textContent).not.toContain("Labor Day");
        expect(lvMay1Cell?.querySelector("a")).toBeNull();

        const toggleCheckbox = getByRole("checkbox");
        fireEvent.click(toggleCheckbox);
        expect(lvMay1Cell?.textContent).toContain("Labor Day");

        const mayButton = container.querySelector("th[data-month='5'] button");
        expect(mayButton).not.toBeNull();
        fireEvent.click(mayButton!);
        expect(onModeChange).toHaveBeenCalledWith("month", 4);
    });

    it("spans multi-day holidays across consecutive cells without duplicating badges", () => {
        const currentDate = new UTCDate("2025-04-15");
        const selectedDays: CalendarDayType[] = [
            {
                date: new UTCDate("2025-04-14"),
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                dayNumber: 14,
                events: [
                    {
                        date: "2025-04-14" as DateString,
                        endDate: "2025-04-16" as DateString,
                        rangeStart: "2025-04-14" as DateString,
                        isRange: true,
                        name: "Spring Break",
                        localName: "Spring Break",
                        kind: "publicHoliday",
                        type: ["School Holiday"],
                        country: "Latvia" as CountryName,
                        countryCode: "LV" as CountryCode,
                    },
                ],
            },
            {
                date: new UTCDate("2025-04-15"),
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                dayNumber: 15,
                events: [
                    {
                        date: "2025-04-14" as DateString,
                        endDate: "2025-04-16" as DateString,
                        rangeStart: "2025-04-14" as DateString,
                        isRange: true,
                        name: "Spring Break",
                        localName: "Spring Break",
                        kind: "publicHoliday",
                        type: ["School Holiday"],
                        country: "Latvia" as CountryName,
                        countryCode: "LV" as CountryCode,
                    },
                    {
                        date: "2025-04-15" as DateString,
                        name: "Mid Break Day",
                        localName: "Mid Break Day",
                        kind: "publicHoliday",
                        type: ["National holiday"],
                        country: "Latvia" as CountryName,
                        countryCode: "LV" as CountryCode,
                    },
                ],
            },
            {
                date: new UTCDate("2025-04-16"),
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                dayNumber: 16,
                events: [
                    {
                        date: "2025-04-14" as DateString,
                        endDate: "2025-04-16" as DateString,
                        rangeStart: "2025-04-14" as DateString,
                        isRange: true,
                        name: "Spring Break",
                        localName: "Spring Break",
                        kind: "publicHoliday",
                        type: ["School Holiday"],
                        country: "Latvia" as CountryName,
                        countryCode: "LV" as CountryCode,
                    },
                ],
            },
        ];

        const { container, getByRole } = render(
            <MonthCountriesView
                selectedDays={selectedDays}
                selectedCountries={["LV"]}
                currentDate={currentDate}
                dateForPopup={null}
                setDateForPopup={() => {}}
                isEditable={false}
                countryData={{}}
                onModeChange={() => {}}
            />
        );

        const cell14 = container.querySelector("td[data-date='2025-04-14'][data-country='LV']");
        const cell15 = container.querySelector("td[data-date='2025-04-15'][data-country='LV']");
        const cell16 = container.querySelector("td[data-date='2025-04-16'][data-country='LV']");

        expect(cell14?.textContent).toContain("Spring Break");
        const springBreakBadge = cell14?.querySelector("[data-span-days='3']");
        expect(springBreakBadge).not.toBeNull();

        expect(cell15?.textContent).not.toContain("Mid Break Day");
        expect(cell15?.textContent).not.toContain("Spring Break");
        const midBreakBadge = cell15?.querySelector("[data-span-days='1']");
        expect(midBreakBadge).not.toBeNull();
        expect(midBreakBadge?.getAttribute("title")).toBe("Mid Break Day");

        fireEvent.click(getByRole("checkbox"));
        expect(cell15?.textContent).toContain("Mid Break Day");

        expect(cell16?.textContent?.trim()).toBe("");
    });

    it("displays current-year school holidays count in the 1st column when showSchoolHolidays is true (deduplicating overlapping days and ignoring national holidays)", () => {
        const currentDate = new UTCDate("2025-05-15");
        const selectedDays: CalendarDayType[] = [
            {
                date: new UTCDate("2025-04-14"), // Monday
                isCurrentYear: true,
                isCurrentMonth: false,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                dayNumber: 14,
                events: [
                    {
                        date: "2025-04-14" as DateString,
                        name: "Spring Break A",
                        localName: "Spring Break A",
                        kind: "publicHoliday",
                        type: ["School Holiday"],
                        country: "Latvia" as CountryName,
                        countryCode: "LV" as CountryCode,
                    },
                    {
                        date: "2025-04-14" as DateString,
                        name: "Spring Break B (overlapping)",
                        localName: "Spring Break B",
                        kind: "publicHoliday",
                        type: ["School Holiday"],
                        country: "Latvia" as CountryName,
                        countryCode: "LV" as CountryCode,
                    },
                ],
            },
            {
                date: new UTCDate("2025-04-19"), // Saturday
                isCurrentYear: true,
                isCurrentMonth: false,
                isSideMonth: false,
                isToday: false,
                isWeekend: true,
                dayNumber: 19,
                events: [
                    {
                        date: "2025-04-19" as DateString,
                        name: "Weekend School Break",
                        localName: "Weekend School Break",
                        kind: "publicHoliday",
                        type: ["School Holiday"],
                        country: "Latvia" as CountryName,
                        countryCode: "LV" as CountryCode,
                    },
                ],
            },
            {
                date: new UTCDate("2025-05-01"), // Thursday
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                dayNumber: 1,
                events: [
                    {
                        date: "2025-05-01" as DateString,
                        name: "Labor Day",
                        localName: "Labor Day",
                        kind: "publicHoliday",
                        type: ["National holiday"],
                        country: "Latvia" as CountryName,
                        countryCode: "LV" as CountryCode,
                    },
                ],
            },
            {
                date: new UTCDate("2024-12-30"), // Previous year - outside yearDays
                isCurrentYear: false,
                isCurrentMonth: false,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                dayNumber: 30,
                events: [
                    {
                        date: "2024-12-30" as DateString,
                        name: "Winter Break 2024",
                        localName: "Winter Break 2024",
                        kind: "publicHoliday",
                        type: ["School Holiday"],
                        country: "Latvia" as CountryName,
                        countryCode: "LV" as CountryCode,
                    },
                ],
            },
        ];

        const { container } = render(
            <MonthCountriesView
                selectedDays={selectedDays}
                selectedCountries={["LV", "DE"]}
                currentDate={currentDate}
                dateForPopup={null}
                setDateForPopup={() => {}}
                isEditable={false}
                countryData={{}}
                onModeChange={() => {}}
                showSchoolHolidays={true}
            />
        );

        const lvRowHeader = container.querySelector("tr[data-country='LV'] th[scope='row']");
        expect(lvRowHeader).not.toBeNull();
        expect(lvRowHeader?.textContent).toContain("School holidays: 2d");
        expect(lvRowHeader?.getAttribute("title")).toBe("Latvia — School holidays: 2d");

        const deRowHeader = container.querySelector("tr[data-country='DE'] th[scope='row']");
        expect(deRowHeader?.textContent).not.toContain("School holidays:");
        expect(deRowHeader?.getAttribute("title")).toBe("Germany");
    });

    it("displays current-year extra days off count in the 1st column when showSchoolHolidays is false or omitted (excluding weekend and school holidays)", () => {
        const currentDate = new UTCDate("2025-05-15");
        const selectedDays: CalendarDayType[] = [
            {
                date: new UTCDate("2025-05-01"), // Thursday (weekday)
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                dayNumber: 1,
                events: [
                    {
                        date: "2025-05-01" as DateString,
                        name: "Labor Day",
                        localName: "Labor Day",
                        kind: "publicHoliday",
                        type: ["National holiday"],
                        country: "Latvia" as CountryName,
                        countryCode: "LV" as CountryCode,
                    },
                ],
            },
            {
                date: new UTCDate("2025-05-04"), // Sunday (weekend)
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                isToday: false,
                isWeekend: true,
                dayNumber: 4,
                events: [
                    {
                        date: "2025-05-04" as DateString,
                        name: "Restoration of Independence",
                        localName: "Restoration of Independence",
                        kind: "publicHoliday",
                        type: ["National holiday"],
                        country: "Latvia" as CountryName,
                        countryCode: "LV" as CountryCode,
                    },
                ],
            },
            {
                date: new UTCDate("2025-06-23"), // Monday (weekday)
                isCurrentYear: true,
                isCurrentMonth: false,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                dayNumber: 23,
                events: [
                    {
                        date: "2025-06-23" as DateString,
                        name: "Līgo Day",
                        localName: "Līgo diena",
                        kind: "publicHoliday",
                        type: ["National holiday"],
                        country: "Latvia" as CountryName,
                        countryCode: "LV" as CountryCode,
                    },
                ],
            },
            {
                date: new UTCDate("2025-10-20"), // Monday (school holiday - ignored when showSchoolHolidays is false)
                isCurrentYear: true,
                isCurrentMonth: false,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                dayNumber: 20,
                events: [
                    {
                        date: "2025-10-20" as DateString,
                        name: "Autumn Break",
                        localName: "Autumn Break",
                        kind: "publicHoliday",
                        type: ["School Holiday"],
                        country: "Latvia" as CountryName,
                        countryCode: "LV" as CountryCode,
                    },
                ],
            },
        ];

        const { container, rerender } = render(
            <MonthCountriesView
                selectedDays={selectedDays}
                selectedCountries={["LV", "DE"]}
                currentDate={currentDate}
                dateForPopup={null}
                setDateForPopup={() => {}}
                isEditable={false}
                countryData={{}}
                onModeChange={() => {}}
                showSchoolHolidays={false}
            />
        );

        const lvRowHeader = container.querySelector("tr[data-country='LV'] th[scope='row']");
        expect(lvRowHeader?.textContent).toContain("Extra days off: 2d");
        expect(lvRowHeader?.getAttribute("title")).toBe("Latvia — Extra days off: 2d");

        const deRowHeader = container.querySelector("tr[data-country='DE'] th[scope='row']");
        expect(deRowHeader?.textContent).not.toContain("Extra days off:");
        expect(deRowHeader?.getAttribute("title")).toBe("Germany");

        // When showSchoolHolidays is omitted
        rerender(
            <MonthCountriesView
                selectedDays={selectedDays}
                selectedCountries={["LV", "DE"]}
                currentDate={currentDate}
                dateForPopup={null}
                setDateForPopup={() => {}}
                isEditable={false}
                countryData={{}}
                onModeChange={() => {}}
            />
        );

        const lvRowHeaderOmitted = container.querySelector("tr[data-country='LV'] th[scope='row']");
        expect(lvRowHeaderOmitted?.textContent).toContain("Extra days off: 2d");
        expect(lvRowHeaderOmitted?.getAttribute("title")).toBe("Latvia — Extra days off: 2d");
    });

    it("renders subregion rows below parent country when showSchoolHolidays is true without merging overlapping names across subregions", () => {
        const currentDate = new UTCDate("2025-07-15");
        const selectedDays: CalendarDayType[] = [
            {
                date: new UTCDate("2025-05-01"),
                isCurrentYear: true,
                isCurrentMonth: false,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                dayNumber: 1,
                events: [
                    {
                        date: "2025-05-01" as DateString,
                        name: "Labor Day",
                        localName: "Tag der Arbeit",
                        kind: "publicHoliday",
                        type: ["National holiday"],
                        country: "Germany" as CountryName,
                        countryCode: "DE" as CountryCode,
                    },
                    {
                        date: "2025-05-01" as DateString,
                        name: "Labor Day",
                        localName: "Labor Day",
                        kind: "publicHoliday",
                        type: ["National holiday"],
                        country: "Latvia" as CountryName,
                        countryCode: "LV" as CountryCode,
                    },
                ],
            },
            {
                date: new UTCDate("2025-07-28"),
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                dayNumber: 28,
                events: [
                    {
                        date: "2025-07-28" as DateString,
                        endDate: "2025-07-29" as DateString,
                        rangeStart: "2025-07-28" as DateString,
                        isRange: true,
                        name: "Summer Break",
                        localName: "Sommerferien",
                        kind: "publicHoliday",
                        type: ["School Holiday"],
                        subregion: "DE-BE",
                        country: "Germany" as CountryName,
                        countryCode: "DE" as CountryCode,
                    },
                    {
                        date: "2025-07-28" as DateString,
                        endDate: "2025-07-30" as DateString,
                        rangeStart: "2025-07-28" as DateString,
                        isRange: true,
                        name: "Summer Break",
                        localName: "Sommerferien",
                        kind: "publicHoliday",
                        type: ["School Holiday"],
                        subregion: "DE-BY",
                        country: "Germany" as CountryName,
                        countryCode: "DE" as CountryCode,
                    },
                ],
            },
            {
                date: new UTCDate("2025-07-29"),
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                dayNumber: 29,
                events: [
                    {
                        date: "2025-07-28" as DateString,
                        endDate: "2025-07-29" as DateString,
                        rangeStart: "2025-07-28" as DateString,
                        isRange: true,
                        name: "Summer Break",
                        localName: "Sommerferien",
                        kind: "publicHoliday",
                        type: ["School Holiday"],
                        subregion: "DE-BE",
                        country: "Germany" as CountryName,
                        countryCode: "DE" as CountryCode,
                    },
                    {
                        date: "2025-07-28" as DateString,
                        endDate: "2025-07-30" as DateString,
                        rangeStart: "2025-07-28" as DateString,
                        isRange: true,
                        name: "Summer Break",
                        localName: "Sommerferien",
                        kind: "publicHoliday",
                        type: ["School Holiday"],
                        subregion: "DE-BY",
                        country: "Germany" as CountryName,
                        countryCode: "DE" as CountryCode,
                    },
                ],
            },
            {
                date: new UTCDate("2025-07-30"),
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                dayNumber: 30,
                events: [
                    {
                        date: "2025-07-28" as DateString,
                        endDate: "2025-07-30" as DateString,
                        rangeStart: "2025-07-28" as DateString,
                        isRange: true,
                        name: "Summer Break",
                        localName: "Sommerferien",
                        kind: "publicHoliday",
                        type: ["School Holiday"],
                        subregion: "DE-BY",
                        country: "Germany" as CountryName,
                        countryCode: "DE" as CountryCode,
                    },
                ],
            },
        ];

        const { container } = render(
            <MonthCountriesView
                selectedDays={selectedDays}
                selectedCountries={["DE", "LV"]}
                currentDate={currentDate}
                dateForPopup={null}
                setDateForPopup={() => {}}
                isEditable={false}
                countryData={{}}
                onModeChange={() => {}}
                showSchoolHolidays={true}
            />
        );

        const bodyRows = Array.from(container.querySelectorAll("tbody tr"));
        expect(bodyRows.map(r => `${r.getAttribute("data-country")}:${r.getAttribute("data-subregion") ?? ""}`)).toEqual([
            "DE:",
            "DE:DE-BY",
            "DE:DE-BE",
            "LV:",
        ]);

        // Parent DE row renders national holiday, not subregion holidays
        const deParentMay1 = container.querySelector("tr[data-country='DE']:not([data-subregion]) td[data-date='2025-05-01']");
        expect(deParentMay1?.querySelector("[data-span-days='1']")).not.toBeNull();
        const deParentJul28 = container.querySelector("tr[data-country='DE']:not([data-subregion]) td[data-date='2025-07-28']");
        expect(deParentJul28?.textContent?.trim()).toBe("");

        // Subregion rows render sorted alphabetically by name with their own labels, counts, and independent spans
        const beHeader = container.querySelector("tr[data-country='DE'][data-subregion='DE-BE'] th[scope='row']");
        expect(beHeader?.textContent).toContain("Berlin");
        expect(beHeader?.textContent).toContain("School holidays: 2d");
        expect(beHeader?.getAttribute("title")).toBe("Germany (Berlin) — School holidays: 2d");

        const byHeader = container.querySelector("tr[data-country='DE'][data-subregion='DE-BY'] th[scope='row']");
        expect(byHeader?.textContent).toContain("Bavaria");
        expect(byHeader?.textContent).toContain("School holidays: 3d");
        expect(byHeader?.getAttribute("title")).toBe("Germany (Bavaria) — School holidays: 3d");

        const beJul28Cell = container.querySelector("td[data-date='2025-07-28'][data-country='DE'][data-subregion='DE-BE']");
        const byJul28Cell = container.querySelector("td[data-date='2025-07-28'][data-country='DE'][data-subregion='DE-BY']");
        expect(beJul28Cell?.querySelector("[data-span-days='2']")?.textContent).toContain("Summer Break");
        expect(byJul28Cell?.querySelector("[data-span-days='3']")?.textContent).toContain("Summer Break");

        // Countries without subregions render as a single row
        expect(container.querySelectorAll("tr[data-country='LV']")).toHaveLength(1);
        expect(container.querySelector("tr[data-country='LV'][data-subregion]")).toBeNull();
    });

    it("hides subregion rows when showSchoolHolidays is false", () => {
        const currentDate = new UTCDate("2025-07-15");
        const selectedDays: CalendarDayType[] = [
            {
                date: new UTCDate("2025-07-28"),
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                dayNumber: 28,
                events: [
                    {
                        date: "2025-07-28" as DateString,
                        name: "Summer Break",
                        localName: "Sommerferien",
                        kind: "publicHoliday",
                        type: ["School Holiday"],
                        subregion: "DE-BY",
                        country: "Germany" as CountryName,
                        countryCode: "DE" as CountryCode,
                    },
                ],
            },
        ];

        const { container } = render(
            <MonthCountriesView
                selectedDays={selectedDays}
                selectedCountries={["DE"]}
                currentDate={currentDate}
                dateForPopup={null}
                setDateForPopup={() => {}}
                isEditable={false}
                countryData={{}}
                onModeChange={() => {}}
                showSchoolHolidays={false}
            />
        );

        expect(container.querySelector("tr[data-country='DE']")).not.toBeNull();
        expect(container.querySelector("tr[data-subregion]")).toBeNull();
    });

    it("includes subregion in CalendarGrid day popup next to country name", () => {
        const currentDate = new UTCDate("2025-07-28");
        const selectedDays: CalendarDayType[] = [
            {
                date: currentDate,
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                dayNumber: 28,
                events: [
                    {
                        date: "2025-07-28" as DateString,
                        name: "Summer Break",
                        localName: "Sommerferien",
                        kind: "publicHoliday",
                        type: ["School Holiday"],
                        subregion: "DE-BY",
                        country: "Germany" as CountryName,
                        countryCode: "DE" as CountryCode,
                    },
                ],
            },
        ];

        const { container } = render(
            <CalendarGrid
                selectedYearDays={selectedDays}
                selectedMonthDays={selectedDays}
                selectedCountries={["DE"]}
                currentDate={currentDate}
                mode="monthCountries"
                countryData={{}}
                onModeChange={() => {}}
                showSchoolHolidays={true}
            />
        );

        const cell = container.querySelector("td[data-date='2025-07-28'][data-country='DE'][data-subregion='DE-BY']");
        expect(cell).not.toBeNull();
        fireEvent.click(cell!);

        expect(screen.getByText("Events on 2025-07-28")).toBeInTheDocument();
        const eventItem = screen.getByText("Summer Break").closest("li");
        expect(eventItem?.textContent).toContain("Germany (Bavaria):");
    });

    it("scopes CalendarGrid day popup in monthCountries mode to only the clicked country or country-subregion", () => {
        const currentDate = new UTCDate("2025-07-28");
        const selectedDays: CalendarDayType[] = [
            {
                date: currentDate,
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                dayNumber: 28,
                events: [
                    {
                        date: "2025-07-28" as DateString,
                        name: "German National Holiday",
                        localName: "Deutscher Feiertag",
                        kind: "publicHoliday",
                        type: ["National holiday"],
                        country: "Germany" as CountryName,
                        countryCode: "DE" as CountryCode,
                    },
                    {
                        date: "2025-07-28" as DateString,
                        name: "Bavaria Summer Break",
                        localName: "Sommerferien Bayern",
                        kind: "publicHoliday",
                        type: ["School Holiday"],
                        subregion: "DE-BY",
                        country: "Germany" as CountryName,
                        countryCode: "DE" as CountryCode,
                    },
                    {
                        date: "2025-07-28" as DateString,
                        name: "Berlin Summer Break",
                        localName: "Sommerferien Berlin",
                        kind: "publicHoliday",
                        type: ["School Holiday"],
                        subregion: "DE-BE",
                        country: "Germany" as CountryName,
                        countryCode: "DE" as CountryCode,
                    },
                    {
                        date: "2025-07-28" as DateString,
                        name: "Latvia National Holiday",
                        localName: "Latvijas svētki",
                        kind: "publicHoliday",
                        type: ["National holiday"],
                        country: "Latvia" as CountryName,
                        countryCode: "LV" as CountryCode,
                    },
                ],
            },
        ];

        const { container } = render(
            <CalendarGrid
                selectedYearDays={selectedDays}
                selectedMonthDays={selectedDays}
                selectedCountries={["DE", "LV"]}
                currentDate={currentDate}
                mode="monthCountries"
                countryData={{}}
                onModeChange={() => {}}
                showSchoolHolidays={true}
            />
        );

        const dialog = container.querySelector("dialog");
        expect(dialog).not.toBeNull();

        // 1. Clicking DE-BY cell shows only Bavaria (DE-BY) holiday
        const deByCell = container.querySelector("td[data-date='2025-07-28'][data-country='DE'][data-subregion='DE-BY']");
        expect(deByCell).not.toBeNull();
        fireEvent.click(deByCell!);

        expect(within(dialog!).getByText("Events on 2025-07-28")).toBeInTheDocument();
        expect(within(dialog!).getByText("Bavaria Summer Break")).toBeInTheDocument();
        expect(within(dialog!).queryByText("Berlin Summer Break")).toBeNull();
        expect(within(dialog!).queryByText("German National Holiday")).toBeNull();
        expect(within(dialog!).queryByText("Latvia National Holiday")).toBeNull();
        expect(dialog!.querySelectorAll("li")).toHaveLength(1);

        // Close and verify popup is closed
        fireEvent.click(within(dialog!).getByText("Close"));
        expect(within(dialog!).queryByText("Events on 2025-07-28")).toBeNull();

        // 2. Clicking DE country row cell shows only Germany's national holiday
        const deCell = container.querySelector("tr[data-country='DE']:not([data-subregion]) td[data-date='2025-07-28']");
        expect(deCell).not.toBeNull();
        fireEvent.click(deCell!);

        expect(within(dialog!).getByText("Events on 2025-07-28")).toBeInTheDocument();
        expect(within(dialog!).getByText("German National Holiday")).toBeInTheDocument();
        expect(within(dialog!).queryByText("Bavaria Summer Break")).toBeNull();
        expect(within(dialog!).queryByText("Berlin Summer Break")).toBeNull();
        expect(within(dialog!).queryByText("Latvia National Holiday")).toBeNull();
        expect(dialog!.querySelectorAll("li")).toHaveLength(1);

        // Close popup
        fireEvent.click(within(dialog!).getByText("Close"));
        expect(within(dialog!).queryByText("Events on 2025-07-28")).toBeNull();

        // 3. Clicking LV country row cell shows only Latvia's holiday
        const lvCell = container.querySelector("tr[data-country='LV']:not([data-subregion]) td[data-date='2025-07-28']");
        expect(lvCell).not.toBeNull();
        fireEvent.click(lvCell!);

        expect(within(dialog!).getByText("Events on 2025-07-28")).toBeInTheDocument();
        expect(within(dialog!).getByText("Latvia National Holiday")).toBeInTheDocument();
        expect(within(dialog!).queryByText("German National Holiday")).toBeNull();
        expect(within(dialog!).queryByText("Bavaria Summer Break")).toBeNull();
        expect(within(dialog!).queryByText("Berlin Summer Break")).toBeNull();
        expect(dialog!.querySelectorAll("li")).toHaveLength(1);
    });

    it("renders parent country rows sorted alphabetically by country name", () => {
        const currentDate = new UTCDate("2025-05-15");
        const { container } = render(
            <MonthCountriesView
                selectedDays={[]}
                selectedCountries={["LV", "AT", "DE", "BE"]}
                currentDate={currentDate}
                dateForPopup={null}
                setDateForPopup={() => {}}
                isEditable={false}
                countryData={{}}
                onModeChange={() => {}}
            />
        );

        const countryRows = Array.from(
            container.querySelectorAll("tr[data-country]:not([data-subregion]):not([data-country='custom'])")
        );
        const renderedCountries = countryRows.map(row => row.getAttribute("data-country"));
        expect(renderedCountries).toEqual(["AT", "BE", "DE", "LV"]);
    });

    function buildDaysFromSchoolRanges(
        countryCode: CountryCode,
        countryName: CountryName,
        ranges: { start: DateString; end: DateString; name: string; localName: string }[],
    ): CalendarDayType[] {
        const eventsByDate = new Map<DateString, HolidayWithCountry[]>();
        for (const r of ranges) {
            const dates = expandDateRange(r.start, r.end);
            for (const d of dates) {
                const list = eventsByDate.get(d) ?? [];
                list.push({
                    date: d,
                    endDate: r.end,
                    rangeStart: r.start,
                    isRange: dates.length > 1,
                    name: r.name,
                    localName: r.localName,
                    kind: "publicHoliday",
                    type: ["School Holiday"],
                    country: countryName,
                    countryCode,
                });
                eventsByDate.set(d, list);
            }
        }
        return Array.from(eventsByDate.entries()).map(([dateStr, events]) => {
            const date = new UTCDate(dateStr);
            const dow = date.getDay();
            return {
                date,
                isCurrentYear: true,
                isCurrentMonth: false,
                isSideMonth: false,
                isToday: false,
                isWeekend: dow === 0 || dow === 6,
                dayNumber: date.getDate(),
                events,
            };
        });
    }

    it("deduplicates equal-length school holiday programme variants and shows breakdown tooltip (Lithuania case)", () => {
        const selectedDays = buildDaysFromSchoolRanges("LT" as CountryCode, "Lithuania" as CountryName, [
            { start: "2025-01-02", end: "2025-01-03", name: "Christmas Holidays", localName: "Christmas Holidays" },
            { start: "2025-02-17", end: "2025-02-19", name: "Winter Holidays", localName: "Winter Holidays" },
            { start: "2025-04-14", end: "2025-04-20", name: "Spring Holidays", localName: "Primary and secondary education" },
            { start: "2025-04-21", end: "2025-04-27", name: "Spring Holidays", localName: "secondary school programme" },
            { start: "2025-12-29", end: "2025-12-31", name: "Christmas Holidays", localName: "Christmas Holidays" },
        ]);

        const { container } = render(
            <MonthCountriesView
                selectedDays={selectedDays}
                selectedCountries={["LT"]}
                currentDate={new UTCDate("2025-04-15")}
                dateForPopup={null}
                setDateForPopup={() => {}}
                isEditable={false}
                countryData={{}}
                onModeChange={() => {}}
                showSchoolHolidays={true}
            />
        );

        const ltRowHeader = container.querySelector("tr[data-country='LT'] th[scope='row']");
        expect(ltRowHeader).not.toBeNull();
        expect(ltRowHeader?.textContent).toContain("School holidays: 15d");
        expect(ltRowHeader?.getAttribute("title")).toBe(
            "Lithuania — School holidays: 15d (Primary and secondary education: 15d; secondary school programme: 15d)"
        );

        const springPrimaryBadge = container.querySelector(
            "td[data-date='2025-04-14'][data-country='LT'] [data-span-days='7']"
        );
        expect(springPrimaryBadge?.getAttribute("title")).toBe(
            "Spring Holidays (Primary and secondary education)"
        );

        const springSecondaryBadge = container.querySelector(
            "td[data-date='2025-04-21'][data-country='LT'] [data-span-days='7']"
        );
        expect(springSecondaryBadge?.getAttribute("title")).toBe(
            "Spring Holidays (secondary school programme)"
        );
    });

    it("displays a min–max day range and per-programme tooltip for different-length programme variants", () => {
        const selectedDays = buildDaysFromSchoolRanges("LT" as CountryCode, "Lithuania" as CountryName, [
            { start: "2025-02-17", end: "2025-02-21", name: "Winter Holidays", localName: "Winter Holidays" },
            { start: "2025-07-01", end: "2025-07-10", name: "Summer holidays", localName: "primary schools" },
            { start: "2025-07-01", end: "2025-07-06", name: "Summer holidays", localName: "post-primary schools" },
        ]);

        const { container } = render(
            <MonthCountriesView
                selectedDays={selectedDays}
                selectedCountries={["LT"]}
                currentDate={new UTCDate("2025-07-05")}
                dateForPopup={null}
                setDateForPopup={() => {}}
                isEditable={false}
                countryData={{}}
                onModeChange={() => {}}
                showSchoolHolidays={true}
            />
        );

        const ltRowHeader = container.querySelector("tr[data-country='LT'] th[scope='row']");
        expect(ltRowHeader).not.toBeNull();
        expect(ltRowHeader?.textContent).toContain("School holidays: 11–15d");
        expect(ltRowHeader?.getAttribute("title")).toContain(
            "(primary schools: 15d; post-primary schools: 11d)"
        );

        // Both same-day-start variants remain separate spans because span key includes endDate & localName
        const jul1Cell = container.querySelector("td[data-date='2025-07-01'][data-country='LT']");
        expect(jul1Cell?.querySelector("[data-span-days='10']")?.getAttribute("title")).toBe(
            "Summer holidays (primary schools)"
        );
        expect(jul1Cell?.querySelector("[data-span-days='6']")?.getAttribute("title")).toBe(
            "Summer holidays (post-primary schools)"
        );
    });
});
