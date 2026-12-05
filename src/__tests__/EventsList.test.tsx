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
});
