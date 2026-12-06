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
import { UTCDate } from "../utils/UTCDate.ts";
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

        expect(screen.getByRole("heading", { level: 1, name: "2025" })).toBeInTheDocument();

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
});
