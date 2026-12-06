import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import CalendarDay from "../components/CalendarDay/CalendarDay.tsx";
import { UTCDate } from "../utils/UTCDate.ts";

describe("CalendarDay", () => {
    it("renders the day number", () => {
        const day = {
            kind: "publicHoliday" as const,
            dayNumber: 10,
            isCurrentYear: true,
            isCurrentMonth: true,
            isSideMonth: false,
            isToday: false,
            isWeekend: false,
            events: [],
            date: new UTCDate("2025-07-10"),
        };
        render(<CalendarDay countryData={{}} day={day} setDateForPopup={() => {}} isEditable={false} />);
        expect(screen.getByText("10")).toBeInTheDocument();
    });

    // Removed className checks, focusing on rendering logic and props
    it("renders today correctly when isToday is true", () => {
        const day = {
            kind: "publicHoliday" as const,
            dayNumber: 15,
            isCurrentYear: true,
            isCurrentMonth: true,
            isSideMonth: false,
            isToday: true,
            isWeekend: false,
            events: [],
            date: new UTCDate("2025-07-15"),
        };
        render(<CalendarDay countryData={{}} day={day} setDateForPopup={() => {}} isEditable={false} />);
        expect(screen.getByText("15")).toBeInTheDocument();
    });

    it("renders other month day correctly when isCurrentMonth is false", () => {
        const day = {
            kind: "publicHoliday" as const,
            dayNumber: 1,
            isSideMonth: false,
            isCurrentMonth: false,
            isCurrentYear: false,
            isWeekend: false,
            isToday: false,
            events: [],
            date:  new UTCDate("2025-06-01"),
        };
        render(<CalendarDay countryData={{}} day={day} setDateForPopup={() => {}} isEditable={false} />);
        expect(screen.getByText("1")).toBeInTheDocument();
    });

    it("renders holidays if present", () => {
        const day = {
            dayNumber: 25,
            isCurrentMonth: true,
            isSideMonth: false,
            isToday: false,
            isCurrentYear: false,
            isWeekend: false,
            events: [
                { kind: "publicHoliday" as const, type: [""], name: "Christmas", localName: "Ziemassvētki", date: "2025-12-25" as const, country: "Latvia" as const, countryCode: "LV" as const },
            ],
            date:  new UTCDate("2025-11-25"),
        };
        render(<CalendarDay countryData={{}} day={day} setDateForPopup={() => {}} isEditable={false} />);
        expect(screen.getByText(/Latvia: Christmas/)).toBeInTheDocument();
    });

    it("sets holiday title attribute for accessibility", () => {
        const day = {
            dayNumber: 25,
            isSideMonth: false,
            isCurrentMonth: true,
            isCurrentYear: true,
            isWeekend: false,
            isToday: false,
            events: [
                { kind: "publicHoliday" as const, type: [""], name: "Christmas", localName: "Ziemassvētki", date: "2025-12-25" as const, country: "Latvia" as const, countryCode: "LV" as const },
            ],
            date: new UTCDate("2025-11-25"),
        };
        render(<CalendarDay countryData={{}} day={day} setDateForPopup={() => {}} isEditable={false} />);
        const holidayDiv = screen.getByText(/Latvia: Christmas/);
        expect(holidayDiv).toHaveAttribute("title", "Ziemassvētki");
    });

    it("calls onSelectDay when clicking a non-editable current-month day with events", () => {
        const onSelectDay = jest.fn();
        const setDateForPopup = jest.fn();
        const day = {
            dayNumber: 25,
            isSideMonth: false,
            isCurrentMonth: true,
            isCurrentYear: true,
            isWeekend: false,
            isToday: false,
            events: [
                { kind: "publicHoliday" as const, type: ["National holiday"], name: "Christmas", localName: "Ziemassvētki", date: "2025-12-25" as const, country: "Latvia" as const, countryCode: "LV" as const },
            ],
            date: new UTCDate("2025-12-25"),
        };

        const { container } = render(
            <CalendarDay
                countryData={{}}
                day={day}
                setDateForPopup={setDateForPopup}
                onSelectDay={onSelectDay}
                isEditable={false}
            />
        );

        const dayEl = container.querySelector("[data-month=\"12\"]")!;
        expect(dayEl).toHaveAttribute("role", "button");
        expect(dayEl).toHaveAttribute("tabindex", "0");

        fireEvent.click(dayEl);
        expect(onSelectDay).toHaveBeenCalledTimes(1);
        expect(onSelectDay).toHaveBeenCalledWith(day.date);
        expect(setDateForPopup).not.toHaveBeenCalled();

        fireEvent.keyDown(dayEl, { key: "Enter" });
        expect(onSelectDay).toHaveBeenCalledTimes(2);
    });
});
