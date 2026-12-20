import { TextEncoder, TextDecoder } from "util";
if (typeof global.TextEncoder === "undefined") {
    global.TextEncoder = TextEncoder as unknown as typeof global.TextEncoder;
    global.TextDecoder = TextDecoder as unknown as typeof global.TextDecoder;
}

jest.mock("../components/CalendarGrid/CalendarGrid.module.css", () => ({
    __esModule: true,
    default: new Proxy({}, { get: (_target, prop) => String(prop) }),
}));

jest.mock("../components/EventsList/EventsList.module.css", () => ({
    __esModule: true,
    default: new Proxy({}, { get: (_target, prop) => String(prop) }),
}));

import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { CalendarDay } from "../types/index.ts";
import { CompactYearView } from "../components/CalendarGrid/CompactYearView.tsx";
import CalendarGrid from "../components/CalendarGrid/CalendarGrid.tsx";
import { EventsList } from "../components/EventsList/EventsList.tsx";
import { ActionButtons } from "../components/EventsList/EventsListActionButtons.tsx";
import { useCalendar } from "../hooks/useCalendar.ts";
import { LanguageProvider } from "../i18n/LanguageContext.tsx";
import { type DateString, UTCDate } from "../utils/UTCDate.ts";
import { convertEvents } from "../utils/convertEvents.ts";
import { allHolidays } from "../data/holidays_v2/index.ts";

function mockMatchMedia(matches: boolean) {
    return jest.fn().mockImplementation((query: string) => ({
        matches,
        media: query,
        onchange: null,
        addListener: jest.fn(),
        removeListener: jest.fn(),
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        dispatchEvent: jest.fn(),
    }));
}

describe("CompactYearView", () => {
    const origMatchMedia = window.matchMedia;
    const origScrollIntoView = HTMLElement.prototype.scrollIntoView;

    beforeEach(() => {
        window.location.hash = "";
    });

    afterEach(() => {
        window.matchMedia = origMatchMedia;
        HTMLElement.prototype.scrollIntoView = origScrollIntoView;
        window.location.hash = "";
    });

    it("renders all 12 months, highlights holiday day numbers, and renders no holiday flags, names, or indicators", () => {
        const currentDate = new UTCDate("2025-05-01");
        const selectedDays: CalendarDay[] = [
            {
                date: new UTCDate("2025-01-01"),
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                isToday: false,
                isWeekend: false,
                events: [
                    {
                        date: "2025-01-01",
                        name: "New Year's Day",
                        localName: "Jaungada diena",
                        kind: "publicHoliday",
                        country: "Latvia",
                        countryCode: "LV",
                    },
                ],
                dayNumber: 1,
            },
        ];
        const { container } = render(
            <LanguageProvider>
                <CompactYearView
                    currentDate={currentDate}
                    selectedDays={selectedDays}
                    onModeChange={jest.fn()}
                />
            </LanguageProvider>
        );

        expect(screen.getByRole("heading", { level: 2, name: "2025" })).toBeInTheDocument();

        const monthButtons = screen.getAllByRole("button");
        expect(monthButtons).toHaveLength(12);
        const expectedMonths = [
            "January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December",
        ];
        expectedMonths.forEach((monthName, idx) => {
            const btn = monthButtons[idx];
            expect(btn).toHaveAttribute("data-month", String(idx + 1));
            expect(btn).toHaveTextContent(monthName);
        });

        // Verify day numbers 1..31 appear for January and 1..28 for non-leap Feb 2025
        expect(monthButtons[0]).toHaveTextContent("31");
        expect(monthButtons[1]).toHaveTextContent("28");
        expect(monthButtons[1]).not.toHaveTextContent("29");

        // Holiday date (Jan 1) is highlighted with data-holiday="true" and renders only "1"
        const jan1Cell = within(monthButtons[0]).getByText("1");
        expect(jan1Cell).toHaveAttribute("data-holiday", "true");
        expect(jan1Cell).toHaveTextContent(/^1$/);

        // Non-holiday date (Jan 2) does not have data-holiday
        const jan2Cell = within(monthButtons[0]).getByText("2");
        expect(jan2Cell).not.toHaveAttribute("data-holiday");

        // No holiday flags, names, or holiday indicators
        expect(container.textContent).not.toContain("🇱🇻");
        expect(container.textContent).not.toContain("New Year's Day");
        expect(container.querySelector(".holidayIndicator")).toBeNull();
        expect(container.querySelector(".holidayIndicatorsList")).toBeNull();
    });

    it("calls onModeChange('year', monthIndex, { scrollToMonth: true }) when a month button is clicked", () => {
        const onModeChange = jest.fn();
        render(
            <LanguageProvider>
                <CompactYearView
                    currentDate={new UTCDate("2025-01-01")}
                    onModeChange={onModeChange}
                />
            </LanguageProvider>
        );

        const julyButton = screen.getByRole("button", { name: "Click to open July in Multi-country view" });
        fireEvent.click(julyButton);

        expect(onModeChange).toHaveBeenCalledTimes(1);
        expect(onModeChange).toHaveBeenCalledWith("year", 6, { scrollToMonth: true });
    });

    it("highlights pressed month on pointerDown, clears on pointerLeave/pointerCancel, and navigates on tap release", () => {
        const onModeChange = jest.fn();
        render(
            <LanguageProvider>
                <CompactYearView
                    currentDate={new UTCDate("2025-01-01")}
                    onModeChange={onModeChange}
                />
            </LanguageProvider>
        );

        const julyButton = screen.getByRole("button", { name: "Click to open July in Multi-country view" });
        const augustButton = screen.getByRole("button", { name: "Click to open August in Multi-country view" });

        // 1. pointerDown sets data-pressed="true" without calling onModeChange yet
        fireEvent.pointerDown(julyButton, { pointerType: "touch" });
        expect(julyButton).toHaveAttribute("data-pressed", "true");
        expect(augustButton).not.toHaveAttribute("data-pressed");
        expect(onModeChange).not.toHaveBeenCalled();

        // 2a. pointerLeave clears data-pressed without calling onModeChange
        fireEvent.pointerLeave(julyButton);
        expect(julyButton).not.toHaveAttribute("data-pressed");
        expect(onModeChange).not.toHaveBeenCalled();

        // 2b. pointerCancel clears data-pressed without calling onModeChange
        fireEvent.pointerDown(augustButton, { pointerType: "touch" });
        expect(augustButton).toHaveAttribute("data-pressed", "true");
        fireEvent.pointerCancel(augustButton);
        expect(augustButton).not.toHaveAttribute("data-pressed");
        expect(onModeChange).not.toHaveBeenCalled();

        // 3. pointerDown followed by click (tap release) navigates and clears data-pressed
        fireEvent.pointerDown(julyButton, { pointerType: "touch" });
        expect(julyButton).toHaveAttribute("data-pressed", "true");
        fireEvent.click(julyButton);
        expect(julyButton).not.toHaveAttribute("data-pressed");
        expect(onModeChange).toHaveBeenCalledTimes(1);
        expect(onModeChange).toHaveBeenCalledWith("year", 6, { scrollToMonth: true });
    });

    it("integrates with useCalendar, CalendarGrid, and EventsList to hide events in compactYear and scroll to July on click", () => {
        const scrollSpy = jest.fn();
        HTMLElement.prototype.scrollIntoView = scrollSpy;
        window.location.hash = "date=2025-01-01&countries=LV&mode=compactYear";
        const events = convertEvents([allHolidays["LV"]]);

        const TestHarness = () => {
            const {
                currentDate,
                selectedCountries,
                selectedMonthDays,
                selectedYearDays,
                mode,
                handleModeChange,
                shouldScrollToMonth,
                clearShouldScrollToMonth,
            } = useCalendar(events);

            return (
                <>
                    <div data-testid="current-mode">{mode}</div>
                    <CalendarGrid
                        selectedYearDays={selectedYearDays}
                        selectedMonthDays={selectedMonthDays}
                        currentDate={currentDate}
                        mode={mode}
                        countryData={{}}
                        onModeChange={handleModeChange}
                        shouldScrollToMonth={shouldScrollToMonth}
                        onScrolledToMonth={clearShouldScrollToMonth}
                        selectedCountries={selectedCountries}
                    />
                    <EventsList
                        selectedYearDays={selectedYearDays}
                        currentDate={currentDate}
                        mode={mode}
                        countryData={{}}
                        selectedCountriesCount={selectedCountries.length}
                    />
                </>
            );
        };

        const { container } = render(
            <LanguageProvider>
                <TestHarness />
            </LanguageProvider>
        );

        expect(screen.getByTestId("current-mode")).toHaveTextContent("compactYear");
        // EventsList renders nothing in compactYear mode
        expect(container.querySelector(".eventsList")).toBeNull();
        expect(screen.queryByText("New Year's Day")).not.toBeInTheDocument();
        expect(scrollSpy).toHaveBeenCalledTimes(1);
        scrollSpy.mockClear();

        const julyButton = screen.getByRole("button", { name: "Click to open July in Multi-country view" });
        fireEvent.click(julyButton);

        expect(screen.getByTestId("current-mode")).toHaveTextContent("year");
        expect(window.location.hash).toContain("mode=year");
        expect(window.location.hash).toContain("date=2025-07-01");

        // YearView and EventsList are now rendered
        const monthContainers = container.querySelectorAll(".monthContainer");
        expect(monthContainers).toHaveLength(12);
        expect(scrollSpy).toHaveBeenCalledTimes(1);
        expect(scrollSpy.mock.instances[0]).toBe(monthContainers[6]);
        expect(container.querySelector(".eventsList")).not.toBeNull();
    });

    it("ActionButtons includes 'Compact year view' in the mode menu on mobile and omits it on desktop", () => {
        window.matchMedia = mockMatchMedia(true);
        const { unmount } = render(
            <MemoryRouter>
                <LanguageProvider>
                    <ActionButtons
                        selectedYearDays={[]}
                        viewMode="year"
                        toggleMode={jest.fn()}
                        onSetMode={jest.fn()}
                    />
                </LanguageProvider>
            </MemoryRouter>
        );

        expect(screen.getAllByRole("button", { name: "Compact year view" }).length).toBeGreaterThanOrEqual(1);
        const mobileDropdownTrigger = screen.getByRole("button", { name: /View mode:/i });
        fireEvent.click(mobileDropdownTrigger);
        expect(screen.getByRole("menuitemradio", { name: "Compact year view" })).toBeInTheDocument();
        unmount();

        window.matchMedia = mockMatchMedia(false);
        render(
            <MemoryRouter>
                <LanguageProvider>
                    <ActionButtons
                        selectedYearDays={[]}
                        viewMode="year"
                        toggleMode={jest.fn()}
                        onSetMode={jest.fn()}
                    />
                </LanguageProvider>
            </MemoryRouter>
        );

        expect(screen.queryByRole("button", { name: "Compact year view" })).not.toBeInTheDocument();
        const desktopDropdownTrigger = screen.getByRole("button", { name: /View mode:/i });
        fireEvent.click(desktopDropdownTrigger);
        expect(screen.queryByRole("menuitemradio", { name: "Compact year view" })).not.toBeInTheDocument();
    });

    it("calls scrollIntoView on mount to frame CompactYearView below the sticky toolbar", () => {
        const scrollSpy = jest.fn();
        HTMLElement.prototype.scrollIntoView = scrollSpy;

        const { container } = render(
            <LanguageProvider>
                <CompactYearView
                    currentDate={new UTCDate("2025-05-01")}
                    onModeChange={jest.fn()}
                />
            </LanguageProvider>
        );

        const compactContainer = container.querySelector(".compactYearContainer");
        expect(compactContainer).not.toBeNull();
        expect(scrollSpy).toHaveBeenCalledTimes(1);
        expect(scrollSpy).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
        expect(scrollSpy.mock.instances[0]).toBe(compactContainer);
    });

    it("ActionButtons renders 1-tap quick Compact button only on mobile in year mode and calls onSetMode('compactYear')", () => {
        const onSetMode = jest.fn();
        window.matchMedia = mockMatchMedia(true);
        const { container, rerender, unmount } = render(
            <MemoryRouter>
                <LanguageProvider>
                    <ActionButtons
                        selectedYearDays={[]}
                        viewMode="year"
                        toggleMode={jest.fn()}
                        onSetMode={onSetMode}
                    />
                </LanguageProvider>
            </MemoryRouter>
        );

        const quickBtn = container.querySelector(".compactQuickBtn");
        expect(quickBtn).not.toBeNull();
        fireEvent.click(quickBtn!);
        expect(onSetMode).toHaveBeenCalledTimes(1);
        expect(onSetMode).toHaveBeenCalledWith("compactYear");

        rerender(
            <MemoryRouter>
                <LanguageProvider>
                    <ActionButtons
                        selectedYearDays={[]}
                        viewMode="compactYear"
                        toggleMode={jest.fn()}
                        onSetMode={onSetMode}
                    />
                </LanguageProvider>
            </MemoryRouter>
        );
        expect(container.querySelector(".compactQuickBtn")).toBeNull();
        unmount();

        window.matchMedia = mockMatchMedia(false);
        const desktopRender = render(
            <MemoryRouter>
                <LanguageProvider>
                    <ActionButtons
                        selectedYearDays={[]}
                        viewMode="year"
                        toggleMode={jest.fn()}
                        onSetMode={jest.fn()}
                    />
                </LanguageProvider>
            </MemoryRouter>
        );
        expect(desktopRender.container.querySelector(".compactQuickBtn")).toBeNull();
    });

    it("highlights long-holiday streaks with contiguous positions when highlightLongHolidays is true and renders none when omitted", () => {
        const makeLongDay = (dateStr: DateString, hasEvent = false): CalendarDay => {
            const date = new UTCDate(dateStr);
            return {
                date,
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                isToday: false,
                isWeekend: date.getDay() === 0 || date.getDay() === 6,
                isLongHoliday: true,
                longHolidayColors: ["#f59e0b"],
                events: hasEvent
                    ? [
                        {
                            date: dateStr,
                            name: "New Year's Day",
                            localName: "Jaungada diena",
                            kind: "publicHoliday",
                            country: "Latvia",
                            countryCode: "LV",
                        },
                    ]
                    : [],
                dayNumber: date.getDate(),
            };
        };

        // Jan 1 (Wed) - Jan 5 (Sun) 2025: same-row 5-day streak in January
        const selectedDays: CalendarDay[] = [
            makeLongDay("2025-01-01", true),
            makeLongDay("2025-01-02"),
            makeLongDay("2025-01-03"),
            makeLongDay("2025-01-04"),
            makeLongDay("2025-01-05"),
        ];

        const { container, rerender } = render(
            <LanguageProvider>
                <CompactYearView
                    currentDate={new UTCDate("2025-01-01")}
                    selectedDays={selectedDays}
                    onModeChange={jest.fn()}
                    highlightLongHolidays={true}
                />
            </LanguageProvider>
        );

        const janCard = container.querySelector("[data-month=\"1\"]") as HTMLElement;
        expect(within(janCard).getByText("1")).toHaveAttribute("data-long-holiday", "true");
        expect(within(janCard).getByText("1")).toHaveAttribute("data-long-holiday-pos", "start");
        expect(within(janCard).getByText("1")).toHaveAttribute("data-holiday", "true");
        expect(within(janCard).getByText("2")).toHaveAttribute("data-long-holiday-pos", "middle");
        expect(within(janCard).getByText("3")).toHaveAttribute("data-long-holiday-pos", "middle");
        expect(within(janCard).getByText("4")).toHaveAttribute("data-long-holiday-pos", "middle");
        expect(within(janCard).getByText("5")).toHaveAttribute("data-long-holiday", "true");
        expect(within(janCard).getByText("5")).toHaveAttribute("data-long-holiday-pos", "end");
        expect(within(janCard).getByText("6")).not.toHaveAttribute("data-long-holiday");

        // Omitting highlightLongHolidays renders no long-holiday or other-month attributes
        rerender(
            <LanguageProvider>
                <CompactYearView
                    currentDate={new UTCDate("2025-01-01")}
                    selectedDays={selectedDays}
                    onModeChange={jest.fn()}
                />
            </LanguageProvider>
        );

        expect(container.querySelector("[data-long-holiday]")).toBeNull();
        expect(container.querySelector("[data-long-holiday-pos]")).toBeNull();
        expect(container.querySelector("[data-other-month]")).toBeNull();
    });

    it("renders cross-month long holidays with leading and trailing other-month days seamlessly connected", () => {
        const makeLongDay = (dateStr: DateString, hasEvent = false): CalendarDay => {
            const date = new UTCDate(dateStr);
            return {
                date,
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                isToday: false,
                isWeekend: date.getDay() === 0 || date.getDay() === 6,
                isLongHoliday: true,
                longHolidayColors: ["#0ea5e9"],
                events: hasEvent
                    ? [
                        {
                            date: dateStr,
                            name: "Labour Day",
                            localName: "Darba svētki",
                            kind: "publicHoliday",
                            country: "Latvia",
                            countryCode: "LV",
                        },
                    ]
                    : [],
                dayNumber: date.getDate(),
            };
        };

        // Apr 29 (Tue) - May 2 (Fri) 2025 crosses the April/May month boundary mid-week
        const selectedDays: CalendarDay[] = [
            makeLongDay("2025-04-29"),
            makeLongDay("2025-04-30"),
            makeLongDay("2025-05-01", true),
            makeLongDay("2025-05-02"),
        ];

        const { container } = render(
            <LanguageProvider>
                <CalendarGrid
                    selectedYearDays={selectedDays}
                    selectedMonthDays={[]}
                    currentDate={new UTCDate("2025-01-01")}
                    mode="compactYear"
                    countryData={{}}
                    onModeChange={jest.fn()}
                    highlightLongHolidays={true}
                />
            </LanguageProvider>
        );

        // April card: Apr 29 (start) -> Apr 30 (middle) -> trailing May 1 (middle, other-month) -> trailing May 2 (end, other-month)
        const aprCard = container.querySelector("[data-month=\"4\"]") as HTMLElement;
        const aprLongCells = Array.from(aprCard.querySelectorAll("[data-long-holiday=\"true\"]"));
        expect(aprLongCells.map((el) => el.textContent)).toEqual(["29", "30", "1", "2"]);
        expect(aprLongCells.map((el) => el.getAttribute("data-long-holiday-pos"))).toEqual([
            "start",
            "middle",
            "middle",
            "end",
        ]);
        expect(aprLongCells.map((el) => el.getAttribute("data-other-month"))).toEqual([
            null,
            null,
            "true",
            "true",
        ]);

        // May card: leading Apr 29 (start, other-month) -> leading Apr 30 (middle, other-month) -> May 1 (middle) -> May 2 (end)
        const mayCard = container.querySelector("[data-month=\"5\"]") as HTMLElement;
        const mayLongCells = Array.from(mayCard.querySelectorAll("[data-long-holiday=\"true\"]"));
        expect(mayLongCells.map((el) => el.textContent)).toEqual(["29", "30", "1", "2"]);
        expect(mayLongCells.map((el) => el.getAttribute("data-long-holiday-pos"))).toEqual([
            "start",
            "middle",
            "middle",
            "end",
        ]);
        expect(mayLongCells.map((el) => el.getAttribute("data-other-month"))).toEqual([
            "true",
            "true",
            null,
            null,
        ]);
    });

    it("does not render disconnected prev-month or next-month long holidays in leading/trailing week rows when the 1st/last day is not a long holiday", () => {
        const makeLongDay = (dateStr: DateString): CalendarDay => {
            const date = new UTCDate(dateStr);
            return {
                date,
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                isToday: false,
                isWeekend: date.getDay() === 0 || date.getDay() === 6,
                isLongHoliday: true,
                longHolidayColors: ["#10b981"],
                events: [],
                dayNumber: date.getDate(),
            };
        };

        // Jan 27-29 (Mon-Wed) falls in February 2025's leading row (Jan 30-31 and Feb 1 are NOT long holidays).
        // Feb 2 (Sun) falls in January 2025's trailing row (Jan 31 and Feb 1 are NOT long holidays).
        const selectedDays: CalendarDay[] = [
            makeLongDay("2025-01-27"),
            makeLongDay("2025-01-28"),
            makeLongDay("2025-01-29"),
            makeLongDay("2025-02-02"),
        ];

        const { container: compactContainer } = render(
            <LanguageProvider>
                <CalendarGrid
                    selectedYearDays={selectedDays}
                    selectedMonthDays={[]}
                    currentDate={new UTCDate("2025-01-01")}
                    mode="compactYear"
                    countryData={{}}
                    onModeChange={jest.fn()}
                    highlightLongHolidays={true}
                />
            </LanguageProvider>
        );

        const compactJanCard = compactContainer.querySelector("[data-month=\"1\"]") as HTMLElement;
        const compactJanOtherLong = Array.from(
            compactJanCard.querySelectorAll("[data-long-holiday=\"true\"][data-other-month=\"true\"]")
        );
        expect(compactJanOtherLong).toEqual([]);

        const compactFebCard = compactContainer.querySelector("[data-month=\"2\"]") as HTMLElement;
        const compactFebOtherLong = Array.from(
            compactFebCard.querySelectorAll("[data-long-holiday=\"true\"][data-other-month=\"true\"]")
        );
        expect(compactFebOtherLong).toEqual([]);

        const { container: yearContainer } = render(
            <LanguageProvider>
                <CalendarGrid
                    selectedYearDays={selectedDays}
                    selectedMonthDays={[]}
                    currentDate={new UTCDate("2025-01-01")}
                    mode="year"
                    countryData={{}}
                    onModeChange={jest.fn()}
                    highlightLongHolidays={true}
                />
            </LanguageProvider>
        );

        const yearJanOtherLong = Array.from(
            yearContainer.querySelectorAll("[data-month=\"1\"][data-other-month=\"true\"].longHoliday")
        );
        expect(yearJanOtherLong).toEqual([]);

        const yearFebOtherLong = Array.from(
            yearContainer.querySelectorAll("[data-month=\"2\"][data-other-month=\"true\"].longHoliday")
        );
        expect(yearFebOtherLong).toEqual([]);
    });
});
