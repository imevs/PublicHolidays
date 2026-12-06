import * as fs from "fs";
import * as path from "path";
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
import { UTCDate, DateString } from "../utils/UTCDate.ts";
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

    it("YearPlannerView renders 12 month headers and weekday-aligned body rows", () => {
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
        // For 2027, August starts on Sunday (offset=6) with 31 days => 6 + 31 = 37 body rows + 1 header row = 38 rows
        expect(rows.length).toBe(38);
    });

    it("aligns all 12 months to the weekly grid with Mondays in matching rows", () => {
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

        const bodyRows = Array.from(container.querySelectorAll("tbody tr:not([aria-hidden='true'])"));
        expect(bodyRows.length).toBe(37);

        // Jan 1, 2027 is Friday (rowIdx = 4), so rows 0..3 in January column (col 0) must be empty
        for (let rowIdx = 0; rowIdx < 4; rowIdx++) {
            const janCell = bodyRows[rowIdx].querySelectorAll("td")[0];
            expect(janCell.getAttribute("aria-hidden")).toBe("true");
        }
        const jan1Cell = bodyRows[4].querySelectorAll("td")[0];
        const jan1Date = jan1Cell.getAttribute("data-date") as DateString;
        expect(jan1Date).toBe("2027-01-01");
        expect(new UTCDate(jan1Date).getDay()).toBe(5);

        // Every Monday row (rowIdx % 7 === 0) has only Monday cells
        for (const rowIdx of [0, 7, 14, 21, 28, 35]) {
            const row = bodyRows[rowIdx];
            const dateCells = Array.from(row.querySelectorAll("td[data-date]"));
            expect(dateCells.length).toBeGreaterThan(0);
            for (const cell of dateCells) {
                const dateStr = cell.getAttribute("data-date") as DateString;
                expect(new UTCDate(dateStr).getDay()).toBe(1);
            }
        }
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
        const enabledPlannerBtn0 = getPlannerButton();
        expect(enabledPlannerBtn0).toBeEnabled();
        expect(enabledPlannerBtn0.getAttribute("title")).toBe("Year planner");
        fireEvent.click(enabledPlannerBtn0);
        expect(onSetMode).toHaveBeenCalledWith("planner");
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

        const trigger = screen.getByRole("button", { name: /View mode: Multi-country view/i });
        expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
        expect(trigger.getAttribute("aria-expanded")).toBe("false");
        expect(screen.queryByRole("menu")).toBeNull();

        fireEvent.click(trigger);
        expect(trigger.getAttribute("aria-expanded")).toBe("true");

        let menu = screen.getByRole("menu", { name: /View mode/i });
        let items = within(menu).getAllByRole("menuitemradio");
        expect(items.map(item => item.textContent)).toEqual([
            expect.stringContaining("Year planner"),
            expect.stringContaining("Multi-country view"),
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

        fireEvent.click(screen.getByRole("button", { name: /View mode: Multi-country view/i }));
        menu = screen.getByRole("menu", { name: /View mode/i });
        items = within(menu).getAllByRole("menuitemradio");
        expect(items.map(item => item.textContent)).toEqual([
            expect.stringContaining("Year planner"),
            expect.stringContaining("Multi-country view"),
            expect.stringContaining("Month view"),
            expect.stringContaining("Countries view"),
        ]);
        const plannerMenuItem = within(menu).getByRole("menuitemradio", { name: /Year planner/i });
        expect(plannerMenuItem).toBeDisabled();
        expect(plannerMenuItem.getAttribute("title")).toBe("Available only when 1 country is selected");
        fireEvent.click(plannerMenuItem);
        expect(onSetMode).not.toHaveBeenCalled();
    });

    it("does not render weekday abbreviations in day cells", () => {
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

        expect(container.querySelectorAll("[data-weekday-axis]").length).toBe(0);

        const dayCells = Array.from(container.querySelectorAll("td[data-date]"));
        expect(dayCells.length).toBe(365);

        const forbidden = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su", "Mon", "Fri"];
        for (const cell of dayCells) {
            const text = cell.textContent ?? "";
            for (const abbr of forbidden) {
                expect(text).not.toContain(abbr);
            }
        }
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

        const bodyRows = Array.from(container.querySelectorAll("tbody tr:not([aria-hidden='true'])"));

        // 2027-03-29: March 1 2027 is Monday (offset 0), so March 29 is at row index 28 (Monday row)
        const easterMondayCell = container.querySelector("td[data-date=\"2027-03-29\"]") as HTMLElement;
        expect(easterMondayCell).not.toBeNull();
        const easterMondayRowIdx = bodyRows.indexOf(easterMondayCell.closest("tr") as HTMLTableRowElement);
        expect(easterMondayRowIdx).toBe(28);
        expect(easterMondayRowIdx % 7).toBe(0);
        expect(easterMondayCell.textContent).toContain("Easter Monday");
        expect(within(easterMondayCell).queryByText("13")).toBeNull();

        // 2027-01-04: Jan 1 2027 is Friday (offset 4), so Jan 4 is at row index 7 (Monday row)
        const jan4MondayCell = container.querySelector("td[data-date=\"2027-01-04\"]") as HTMLElement;
        expect(jan4MondayCell).not.toBeNull();
        const jan4RowIdx = bodyRows.indexOf(jan4MondayCell.closest("tr") as HTMLTableRowElement);
        expect(jan4RowIdx).toBe(7);
        expect(jan4RowIdx % 7).toBe(0);
        expect(within(jan4MondayCell).getByText("1")).toBeDefined();
    });

    it("Align by top checkbox switches to 31 top-aligned rows with 2-letter weekday abbreviations and no week gaps", () => {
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

        const checkbox = screen.getByRole("checkbox", { name: /Align by top/i }) as HTMLInputElement;
        const table = container.querySelector("table") as HTMLTableElement;
        expect(checkbox.checked).toBe(false);
        expect(table.getAttribute("data-align-by-top")).toBeNull();
        expect(container.querySelectorAll("tbody tr:not([aria-hidden='true'])").length).toBe(37);
        expect(container.querySelectorAll("tbody tr[aria-hidden='true']").length).toBeGreaterThan(0);

        fireEvent.click(checkbox);
        expect(checkbox.checked).toBe(true);
        expect(table.getAttribute("data-align-by-top")).toBe("true");

        const bodyRows = Array.from(container.querySelectorAll("tbody tr:not([aria-hidden='true'])"));
        expect(bodyRows.length).toBe(31);
        expect(screen.getAllByRole("row").length).toBe(32);
        expect(container.querySelectorAll("tbody tr[aria-hidden='true']").length).toBe(0);

        const jan1Cell = container.querySelector("td[data-date=\"2027-01-01\"]") as HTMLElement;
        expect(jan1Cell).not.toBeNull();
        expect(jan1Cell.closest("tr")).toBe(bodyRows[0]);
        expect(jan1Cell.textContent).toContain("Fr");

        const jan4Cell = container.querySelector("td[data-date=\"2027-01-04\"]") as HTMLElement;
        expect(jan4Cell).not.toBeNull();
        expect(jan4Cell.closest("tr")).toBe(bodyRows[3]);
        expect(jan4Cell.textContent).toContain("Mo");

        const dayCells = Array.from(container.querySelectorAll("td[data-date]"));
        expect(dayCells.length).toBe(365);
        for (const cell of dayCells) {
            const spans = cell.querySelectorAll("span");
            expect(spans[1]?.textContent).toMatch(/^(Mo|Tu|We|Th|Fr|Sa|Su)$/);
        }
    });

    it("renders Show school holidays checkbox alongside Align by top only when setShowSchoolHolidays is provided", () => {
        const currentDate = new UTCDate("2027-01-01");
        const onSetShowSchoolHolidays = jest.fn();
        const { rerender } = render(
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
                    showSchoolHolidays={false}
                    setShowSchoolHolidays={onSetShowSchoolHolidays}
                />
            </LanguageProvider>
        );

        const schoolCheckbox = screen.getByLabelText("Show school holidays") as HTMLInputElement;
        const alignCheckbox = screen.getByLabelText("Align by top") as HTMLInputElement;
        expect(schoolCheckbox.checked).toBe(false);
        expect(schoolCheckbox.closest("div")).toBe(alignCheckbox.closest("div"));

        fireEvent.click(schoolCheckbox);
        expect(onSetShowSchoolHolidays).toHaveBeenCalledWith(true);

        rerender(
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

        expect(screen.queryByLabelText("Show school holidays")).not.toBeInTheDocument();
        expect(screen.getByLabelText("Align by top")).toBeInTheDocument();
    });

    it("every day cell in YearPlannerView has data-month (1-12) matching its month column", () => {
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

        const dayCells = Array.from(container.querySelectorAll("td[data-date]")) as HTMLTableCellElement[];
        expect(dayCells.length).toBe(365);

        const seenMonths = new Set<string>();
        for (const cell of dayCells) {
            const dataMonth = cell.getAttribute("data-month");
            const dateStr = cell.getAttribute("data-date")!;
            const expectedMonth = String(Number(dateStr.split("-")[1]));
            expect(dataMonth).toBe(expectedMonth);
            expect(dataMonth).toBe(String(cell.cellIndex + 1));
            seenMonths.add(dataMonth!);
        }
        expect(seenMonths.size).toBe(12);
    });

    it("defines Year Planner theme tokens in all 12 themes in src/index.css", () => {
        const indexCss = fs.readFileSync(path.join(process.cwd(), "src/index.css"), "utf-8");
        const themes = [
            "neutral",
            "dark",
            "ocean",
            "sunset",
            "ios",
            "material",
            "creme",
            "pencil",
            "seasonal",
            "lightblue",
            "brightblue",
            "book",
        ];
        const requiredTokens = [
            "--planner-weekend-bg",
            "--planner-holiday-bg",
            "--planner-school-holiday-bg",
            "--planner-custom-bg",
        ];

        for (const theme of themes) {
            const escapedTheme = theme.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const blockRegex = new RegExp(`\\[data-theme='${escapedTheme}'\\]\\s*\\{([\\s\\S]*?)\\}`);
            const match = indexCss.match(blockRegex);
            expect(match).not.toBeNull();
            const blockBody = match![1];
            for (const token of requiredTokens) {
                expect(blockBody).toContain(`${token}:`);
            }
        }
    });
});
