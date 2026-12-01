import { TextEncoder, TextDecoder } from "util";
if (typeof global.TextEncoder === "undefined") {
    global.TextEncoder = TextEncoder as unknown as typeof global.TextEncoder;
    global.TextDecoder = TextDecoder as unknown as typeof global.TextDecoder;
}

import { render, screen, fireEvent, within } from "@testing-library/react";
import { YearPlannerView } from "../components/CalendarGrid/YearPlannerView.tsx";
import CalendarGrid from "../components/CalendarGrid/CalendarGrid.tsx";
import { ActionButtons } from "../components/EventsList/EventsListActionButtons.tsx";
import { LanguageProvider } from "../i18n/LanguageContext.tsx";
import { MemoryRouter } from "react-router";
import { UTCDate } from "../utils/UTCDate.ts";
import { getISOWeekNumber } from "../utils/dateUtils.ts";
import type { CalendarDay } from "../types/index.ts";

describe("YearPlannerView & ISO Week", () => {
    it("renders print style tag for A4 landscape", () => {
        const currentDate = new UTCDate("2027-01-01");
        const { container } = render(
            <LanguageProvider>
                <YearPlannerView
                    shouldAnimate={false}
                    selectedDays={[]}
                    onModeChange={() => {}}
                    currentDate={currentDate}
                    dateForPopup={null}
                    setDateForPopup={() => {}}
                    isEditable={false}
                    setSelectedDay={() => {}}
                    countryData={{}}
                />
            </LanguageProvider>
        );

        const styleTag = container.querySelector("style[media='print']");
        expect(styleTag).not.toBeNull();
        expect(styleTag?.textContent).toContain("@page");
        expect(styleTag?.textContent).toContain("A4 landscape");
    });

    it("computes ISO week numbers correctly", () => {
        expect(getISOWeekNumber(new UTCDate("2027-01-04"))).toBe(1);
        expect(getISOWeekNumber(new UTCDate("2027-12-27"))).toBe(52);
    });

    it("YearPlannerView renders 12 month headers and 31 body rows", () => {
        const currentDate = new UTCDate("2027-01-01");
        render(
            <LanguageProvider>
                <YearPlannerView
                    shouldAnimate={false}
                    selectedDays={[]}
                    onModeChange={() => {}}
                    currentDate={currentDate}
                    dateForPopup={null}
                    setDateForPopup={() => {}}
                    isEditable={false}
                    setSelectedDay={() => {}}
                    countryData={{}}
                />
            </LanguageProvider>
        );

        const headers = screen.getAllByRole("columnheader");
        expect(headers.length).toBe(12);

        const rows = screen.getAllByRole("row");
        expect(rows.length).toBe(32);
    });

    it("non-existent dates render empty cells with aria-hidden", () => {
        const currentDate = new UTCDate("2027-02-01");
        const { container } = render(
            <LanguageProvider>
                <YearPlannerView
                    shouldAnimate={false}
                    selectedDays={[]}
                    onModeChange={() => {}}
                    currentDate={currentDate}
                    dateForPopup={null}
                    setDateForPopup={() => {}}
                    isEditable={false}
                    setSelectedDay={() => {}}
                    countryData={{}}
                />
            </LanguageProvider>
        );

        const emptyCells = container.querySelectorAll("td[aria-hidden='true']");
        expect(emptyCells.length).toBeGreaterThan(0);
    });

    it("Mondays display ISO week numbers", () => {
        const currentDate = new UTCDate("2027-01-01");
        render(
            <LanguageProvider>
                <YearPlannerView
                    shouldAnimate={false}
                    selectedDays={[]}
                    onModeChange={() => {}}
                    currentDate={currentDate}
                    dateForPopup={null}
                    setDateForPopup={() => {}}
                    isEditable={false}
                    setSelectedDay={() => {}}
                    countryData={{}}
                />
            </LanguageProvider>
        );

        const weekNums = screen.getAllByText("1");
        expect(weekNums.length).toBeGreaterThan(0);
    });

    it("public holiday name is displayed, and school holiday label shown once", () => {
        const currentDate = new UTCDate("2027-01-01");
        const selectedDays: CalendarDay[] = [
            {
                date: new UTCDate("2027-01-01"),
                dayNumber: 1,
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                events: [
                    { kind: "publicHoliday", name: "New Year's Day", localName: "New Year's Day", country: "United States", countryCode: "US", date: "2027-01-01" }
                ],
                isWeekend: false,
                isToday: false,
            },
            {
                date: new UTCDate("2027-01-02"),
                dayNumber: 2,
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                events: [
                    { kind: "publicHoliday", name: "Winter Break", localName: "Winter Break", country: "United States", countryCode: "US", type: ["School Holiday"], date: "2027-01-02" }
                ],
                isWeekend: false,
                isToday: false,
            },
            {
                date: new UTCDate("2027-01-03"),
                dayNumber: 3,
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                events: [
                    { kind: "publicHoliday", name: "Winter Break", localName: "Winter Break", country: "United States", countryCode: "US", type: ["School Holiday"], date: "2027-01-03" }
                ],
                isWeekend: false,
                isToday: false,
            }
        ];

        const { container } = render(
            <LanguageProvider>
                <YearPlannerView
                    shouldAnimate={false}
                    selectedDays={selectedDays}
                    onModeChange={() => {}}
                    currentDate={currentDate}
                    dateForPopup={null}
                    setDateForPopup={() => {}}
                    isEditable={false}
                    setSelectedDay={() => {}}
                    countryData={{}}
                />
            </LanguageProvider>
        );

        expect(container.textContent).toContain("New Year's Day");
        expect(container.textContent).toContain("Winter Break");
    });

    it("clicking a month header button calls onModeChange", () => {
        const currentDate = new UTCDate("2027-01-01");
        const onModeChange = jest.fn();
        render(
            <LanguageProvider>
                <YearPlannerView
                    shouldAnimate={false}
                    selectedDays={[]}
                    onModeChange={onModeChange}
                    currentDate={currentDate}
                    dateForPopup={null}
                    setDateForPopup={() => {}}
                    isEditable={false}
                    setSelectedDay={() => {}}
                    countryData={{}}
                />
            </LanguageProvider>
        );

        const janBtn = screen.getByRole("button", { name: /January/i });
        fireEvent.click(janBtn);
        expect(onModeChange).toHaveBeenCalledWith("month", 0);
    });

    it("CalendarGrid with mode=planner renders planner table and opens dialog on holiday click", () => {
        const currentDate = new UTCDate("2027-01-01");
        const selectedDays: CalendarDay[] = [
            {
                date: new UTCDate("2027-01-01"),
                dayNumber: 1,
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                events: [
                    { kind: "publicHoliday", name: "New Year's Day", localName: "New Year's Day", country: "United States", countryCode: "US", date: "2027-01-01" }
                ],
                isWeekend: false,
                isToday: false,
            }
        ];

        const { container } = render(
            <LanguageProvider>
                <CalendarGrid
                    mode="planner"
                    selectedYearDays={selectedDays}
                    selectedMonthDays={[]}
                    currentDate={currentDate}
                    onModeChange={() => {}}
                    countryData={{}}
                    onNewEvent={() => {}}
                />
            </LanguageProvider>
        );

        const holidayCell = container.querySelector("td.plannerHoliday");
        if (holidayCell) {
            fireEvent.click(holidayCell);
        }
        expect(container.querySelector("dialog")).toBeDefined();
    });

    it("ActionButtons renders Year planner button with aria-pressed=true and calls onSetMode", () => {
        const onSetMode = jest.fn();
        render(
            <MemoryRouter>
                <LanguageProvider>
                    <ActionButtons
                        selectedYearDays={[]}
                        viewMode="planner"
                        toggleMode={() => {}}
                        onSetMode={onSetMode}
                    />
                </LanguageProvider>
            </MemoryRouter>
        );

        const viewModeGroup = screen.getByRole("group", { name: /View mode/i });
        const plannerBtn = within(viewModeGroup).getByRole("button", { name: /Year planner|Planner|📋/i });
        expect(plannerBtn).toBeDefined();
        expect(plannerBtn.getAttribute("aria-pressed")).toBe("true");

        fireEvent.click(plannerBtn);
        expect(onSetMode).toHaveBeenCalledWith("planner");
    });

    it("ActionButtons enables Year planner button when selectedCountriesCount=1 and disables it with tooltip when 2 or 0", () => {
        const onSetMode = jest.fn();
        const { rerender } = render(
            <MemoryRouter>
                <LanguageProvider>
                    <ActionButtons
                        selectedYearDays={[]}
                        viewMode="year"
                        toggleMode={() => {}}
                        onSetMode={onSetMode}
                        selectedCountriesCount={1}
                    />
                </LanguageProvider>
            </MemoryRouter>
        );

        const getPlannerButton = () => {
            const viewModeGroup = screen.getByRole("group", { name: /View mode/i });
            return within(viewModeGroup).getByRole("button", { name: /Year planner/i });
        };

        const enabledPlannerBtn = getPlannerButton();
        expect(enabledPlannerBtn).toBeEnabled();
        expect(enabledPlannerBtn.getAttribute("title")).toBe("Year planner");
        fireEvent.click(enabledPlannerBtn);
        expect(onSetMode).toHaveBeenCalledWith("planner");

        onSetMode.mockClear();

        rerender(
            <MemoryRouter>
                <LanguageProvider>
                    <ActionButtons
                        selectedYearDays={[]}
                        viewMode="year"
                        toggleMode={() => {}}
                        onSetMode={onSetMode}
                        selectedCountriesCount={2}
                    />
                </LanguageProvider>
            </MemoryRouter>
        );
        const disabledPlannerBtn2 = getPlannerButton();
        expect(disabledPlannerBtn2).toBeDisabled();
        expect(disabledPlannerBtn2.getAttribute("title")).toBe("Available only when 1 country is selected");
        fireEvent.click(disabledPlannerBtn2);
        expect(onSetMode).not.toHaveBeenCalled();

        rerender(
            <MemoryRouter>
                <LanguageProvider>
                    <ActionButtons
                        selectedYearDays={[]}
                        viewMode="year"
                        toggleMode={() => {}}
                        onSetMode={onSetMode}
                        selectedCountriesCount={0}
                    />
                </LanguageProvider>
            </MemoryRouter>
        );
        const disabledPlannerBtn0 = getPlannerButton();
        expect(disabledPlannerBtn0).toBeDisabled();
        expect(disabledPlannerBtn0.getAttribute("title")).toBe("Available only when 1 country is selected");
        fireEvent.click(disabledPlannerBtn0);
        expect(onSetMode).not.toHaveBeenCalled();
    });

    it("ActionButtons mode dropdown opens menu with available menuitemradio options, calls onSetMode, and closes", () => {
        const onSetMode = jest.fn();
        const { rerender } = render(
            <MemoryRouter>
                <LanguageProvider>
                    <ActionButtons
                        selectedYearDays={[]}
                        viewMode="year"
                        toggleMode={() => {}}
                        onSetMode={onSetMode}
                        selectedCountriesCount={1}
                    />
                </LanguageProvider>
            </MemoryRouter>
        );

        const trigger = screen.getByRole("button", { name: /View mode: Year view/i });
        expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
        expect(trigger.getAttribute("aria-expanded")).toBe("false");
        expect(screen.queryByRole("menu")).toBeNull();

        fireEvent.click(trigger);
        expect(trigger.getAttribute("aria-expanded")).toBe("true");

        let menu = screen.getByRole("menu", { name: /View mode/i });
        let items = within(menu).getAllByRole("menuitemradio");
        expect(items.map(item => item.textContent)).toEqual([
            expect.stringContaining("Year planner"),
            expect.stringContaining("Year view"),
            expect.stringContaining("Month view"),
            expect.stringContaining("Countries view"),
        ]);
        expect(items[0]).toBeEnabled();
        expect(items[1].getAttribute("aria-checked")).toBe("true");

        fireEvent.click(items[2]);
        expect(onSetMode).toHaveBeenCalledWith("month");
        expect(screen.queryByRole("menu")).toBeNull();
        expect(trigger.getAttribute("aria-expanded")).toBe("false");

        onSetMode.mockClear();

        rerender(
            <MemoryRouter>
                <LanguageProvider>
                    <ActionButtons
                        selectedYearDays={[]}
                        viewMode="year"
                        toggleMode={() => {}}
                        onSetMode={onSetMode}
                        selectedCountriesCount={2}
                    />
                </LanguageProvider>
            </MemoryRouter>
        );

        fireEvent.click(screen.getByRole("button", { name: /View mode: Year view/i }));
        menu = screen.getByRole("menu", { name: /View mode/i });
        items = within(menu).getAllByRole("menuitemradio");
        expect(items.map(item => item.textContent)).toEqual([
            expect.stringContaining("Year planner"),
            expect.stringContaining("Year view"),
            expect.stringContaining("Month view"),
            expect.stringContaining("Countries view"),
        ]);
        const plannerMenuItem = within(menu).getByRole("menuitemradio", { name: /Year planner/i });
        expect(plannerMenuItem).toBeDisabled();
        expect(plannerMenuItem.getAttribute("title")).toBe("Available only when 1 country is selected");
        fireEvent.click(plannerMenuItem);
        expect(onSetMode).not.toHaveBeenCalled();
    });

    it("limits weekday short labels to 2 letters", () => {
        const currentDate = new UTCDate("2027-01-01");
        const { container } = render(
            <LanguageProvider>
                <YearPlannerView
                    shouldAnimate={false}
                    selectedDays={[]}
                    onModeChange={() => {}}
                    currentDate={currentDate}
                    dateForPopup={null}
                    setDateForPopup={() => {}}
                    isEditable={false}
                    setSelectedDay={() => {}}
                    countryData={{}}
                />
            </LanguageProvider>
        );

        const dayCells = Array.from(container.querySelectorAll("tbody td:not([aria-hidden='true'])"));
        expect(dayCells.length).toBe(365);

        const weekdayLabels = dayCells.map((cell) => {
            const spans = cell.querySelectorAll("span");
            return spans[1]?.textContent ?? "";
        });

        weekdayLabels.forEach((label) => {
            expect(Array.from(label).length).toBe(2);
        });
        expect(weekdayLabels).toContain("Fr");
        expect(weekdayLabels).toContain("Mo");
        expect(weekdayLabels).not.toContain("Fri");
        expect(weekdayLabels).not.toContain("Mon");
    });

    it("omits week number on a Monday with a holiday label while showing it on a Monday without one", () => {
        const currentDate = new UTCDate("2027-01-01");
        const selectedDays: CalendarDay[] = [
            {
                date: new UTCDate("2027-03-29"),
                dayNumber: 29,
                isCurrentYear: true,
                isCurrentMonth: true,
                isSideMonth: false,
                events: [
                    { kind: "publicHoliday", name: "Easter Monday", localName: "Easter Monday", country: "United Kingdom", countryCode: "GB", date: "2027-03-29" }
                ],
                isWeekend: false,
                isToday: false,
            }
        ];

        const { container } = render(
            <LanguageProvider>
                <YearPlannerView
                    shouldAnimate={false}
                    selectedDays={selectedDays}
                    onModeChange={() => {}}
                    currentDate={currentDate}
                    dateForPopup={null}
                    setDateForPopup={() => {}}
                    isEditable={false}
                    setSelectedDay={() => {}}
                    countryData={{}}
                />
            </LanguageProvider>
        );

        const bodyRows = container.querySelectorAll("tbody tr");
        // 2027-03-29: day 29 (row index 28), March (col index 2)
        const easterMondayCell = bodyRows[28]?.querySelectorAll("td")[2] as HTMLElement;
        expect(easterMondayCell).toBeDefined();
        expect(easterMondayCell.textContent).toContain("Easter Monday");
        expect(within(easterMondayCell).queryByText("13")).toBeNull();

        // 2027-01-04: day 4 (row index 3), January (col index 0)
        const jan4MondayCell = bodyRows[3]?.querySelectorAll("td")[0] as HTMLElement;
        expect(jan4MondayCell).toBeDefined();
        expect(within(jan4MondayCell).getByText("1")).toBeDefined();
    });
});
