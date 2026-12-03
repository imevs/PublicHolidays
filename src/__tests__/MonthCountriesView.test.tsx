import { fireEvent, render } from "@testing-library/react";
import { MonthCountriesView } from "../components/CalendarGrid/MonthCountriesView.tsx";
import { UTCDate, DateString } from "../utils/UTCDate.ts";
import { CalendarDay as CalendarDayType } from "../types/index.ts";
import type { CountryName, CountryCode } from "../data/countryNames.ts";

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
});
