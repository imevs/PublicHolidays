import { TextEncoder, TextDecoder } from "util";
if (typeof global.TextEncoder === "undefined") {
    global.TextEncoder = TextEncoder as unknown as typeof global.TextEncoder;
    global.TextDecoder = TextDecoder as unknown as typeof global.TextDecoder;
}

import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";

jest.mock("../components/Breakaway/desktop/DesktopBreaksView.module.css", () => ({
    __esModule: true,
    default: new Proxy({}, { get: (_target, prop) => String(prop) }),
}));
jest.mock("../components/Breakaway/mobile/MobileBreaksView.module.css", () => ({
    __esModule: true,
    default: new Proxy({}, { get: (_target, prop) => String(prop) }),
}));
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { Holidays } from "../Holidays.tsx";
import { getDateTileParts } from "../components/Breakaway/breaksListUtils.ts";
import { buildCountryBreaksHref } from "../components/Breakaway/buildCountryBreaksHref.ts";
import { CountryRedirect } from "../components/Breakaway/CountryRedirect.tsx";
import { DesktopBreaksView } from "../components/Breakaway/desktop/DesktopBreaksView.tsx";
import { DesktopShell } from "../components/Breakaway/desktop/DesktopShell.tsx";
import { LeftSidebar } from "../components/Breakaway/desktop/LeftSidebar.tsx";
import { MobileBreaksView } from "../components/Breakaway/mobile/MobileBreaksView.tsx";
import { MobileCountriesView } from "../components/Breakaway/mobile/MobileCountriesView.tsx";
import { MobileShell } from "../components/Breakaway/mobile/MobileShell.tsx";
import { MonthCountriesView } from "../components/CalendarGrid/MonthCountriesView.tsx";
import type { CountryCode } from "../data/countryNames.ts";
import {
    BREAKAWAY_LAYERS_KEY,
    DEFAULT_CALENDAR_LAYERS,
    useBreakawaySettings,
} from "../hooks/useBreakawaySettings.ts";
import { LanguageProvider } from "../i18n/LanguageContext.tsx";
import { setStoredLanguage } from "../i18n/languageStore.ts";
import { DEFAULT_LANGUAGE, TRANSLATIONS } from "../i18n/locales/index.ts";
import type { CalendarDay, CalendarEvent } from "../types/index.ts";
import {
    type BreakPlanResult,
    computeBreaksForYear,
    computeSchoolHolidayBreaksForYear,
    computeStandalonePublicHolidaysForYear,
} from "../utils/breakPlanner.ts";
import * as generateICSModule from "../utils/generateICS.ts";
import { UTCDate } from "../utils/UTCDate.ts";

function LocationDisplay() {
    const location = useLocation();
    return (
        <div data-testid="current-location">
            {`${location.pathname}${location.search}${location.hash}`}
        </div>
    );
}

describe("Country Breaks navigation, MonthCountriesView links, and /Country redirect", () => {
    const origMatchMedia = window.matchMedia;
    const origScrollIntoView = HTMLElement.prototype.scrollIntoView;
    const origScrollTo = window.scrollTo;

    beforeAll(() => {
        HTMLElement.prototype.scrollIntoView = jest.fn();
        window.scrollTo = jest.fn();
    });

    afterAll(() => {
        HTMLElement.prototype.scrollIntoView = origScrollIntoView;
        window.scrollTo = origScrollTo;
        window.matchMedia = origMatchMedia;
    });

    beforeEach(() => {
        jest.useFakeTimers({
            doNotFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "queueMicrotask"],
        });
        jest.setSystemTime(new Date("2026-04-15T12:00:00.000Z"));
        window.location.hash = "";
        sessionStorage.clear();
        localStorage.clear();
        document.documentElement.removeAttribute("data-theme");
        setStoredLanguage(DEFAULT_LANGUAGE);
        window.matchMedia = jest.fn().mockImplementation((query: string) => ({
            matches: false,
            media: query,
            onchange: null,
            addListener: jest.fn(),
            removeListener: jest.fn(),
            addEventListener: jest.fn(),
            removeEventListener: jest.fn(),
            dispatchEvent: jest.fn(),
        }));
    });

    afterEach(() => {
        cleanup();
        jest.useRealTimers();
        jest.restoreAllMocks();
        window.location.hash = "";
        sessionStorage.clear();
        localStorage.clear();
        document.documentElement.removeAttribute("data-theme");
        setStoredLanguage(DEFAULT_LANGUAGE);
    });

    it("buildCountryBreaksHref preserves hash params, sets mode=breaks and country, and handles date/year", () => {
        expect(buildCountryBreaksHref("LV", 2026, "#countries=LV,DE&mode=countries")).toBe(
            "/PublicHolidays/Holidays#countries=LV,DE&mode=breaks&country=LV&date=2026-01-01",
        );
        expect(buildCountryBreaksHref("DE", 2027, "#countries=LV&date=2027-05-10")).toBe(
            "/PublicHolidays/Holidays#countries=LV&date=2027-05-10&mode=breaks&country=DE",
        );
        expect(buildCountryBreaksHref("FR", 2028, "#countries=LV&date=2027-05-10")).toBe(
            "/PublicHolidays/Holidays#countries=LV&date=2028-01-01&mode=breaks&country=FR",
        );
        expect(buildCountryBreaksHref("LV", undefined, "#countries=LV")).toBe(
            "/PublicHolidays/Holidays#countries=LV&mode=breaks&country=LV",
        );
    });

    it("clicking an unselected country link in DesktopCountriesView opens Breaks with that country filtered and loads its holidays", async () => {
        window.location.hash = "#countries=LV&mode=countries";

        render(
            <LanguageProvider>
                <MemoryRouter initialEntries={["/PublicHolidays/Holidays#countries=LV&mode=countries"]}>
                    <Holidays />
                </MemoryRouter>
            </LanguageProvider>,
        );

        const frLink = await screen.findByRole("link", { name: "View France holidays" });
        fireEvent.click(frLink);

        const nav = screen.getByRole("navigation", { name: TRANSLATIONS.en.breakaway.calendarViewAria });
        expect(within(nav).getByRole("button", { name: TRANSLATIONS.en.breakaway.breaks })).toHaveAttribute(
            "aria-current",
            "page",
        );

        expect(window.location.hash).toContain("mode=breaks");
        expect(window.location.hash).toContain("country=FR");

        const countryFilters = await screen.findByRole("group", { name: TRANSLATIONS.en.breakaway.filterByCountryAria });
        expect(within(countryFilters).getByRole("button", { name: "Latvia" })).toHaveAttribute("aria-pressed", "false");
        expect(within(countryFilters).getByRole("button", { name: "France" })).toHaveAttribute("aria-pressed", "true");

        await waitFor(() => {
            expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(/France in 2026/);
        });
    });

    it("clicking a country link in LeftSidebar opens Breaks with that country filtered and syncs hash", async () => {
        window.location.hash = "#countries=LV,DE&mode=year";

        render(
            <LanguageProvider>
                <MemoryRouter initialEntries={["/PublicHolidays/Holidays#countries=LV,DE&mode=year"]}>
                    <Holidays />
                </MemoryRouter>
            </LanguageProvider>,
        );

        const deLink = await screen.findByRole("link", { name: "View Germany holidays" });
        fireEvent.click(deLink);

        const nav = screen.getByRole("navigation", { name: TRANSLATIONS.en.breakaway.calendarViewAria });
        expect(within(nav).getByRole("button", { name: TRANSLATIONS.en.breakaway.breaks })).toHaveAttribute(
            "aria-current",
            "page",
        );

        expect(window.location.hash).toContain("mode=breaks");
        expect(window.location.hash).toContain("country=DE");

        const countryFilters = await screen.findByRole("group", { name: TRANSLATIONS.en.breakaway.filterByCountryAria });
        expect(within(countryFilters).getByRole("button", { name: "Germany" })).toHaveAttribute("aria-pressed", "true");

        // Switching back to Year mode clears country from hash
        fireEvent.click(within(nav).getByRole("button", { name: TRANSLATIONS.en.breakaway.year }));
        expect(window.location.hash).toContain("mode=year");
        expect(window.location.hash).not.toContain("country=");
    });

    it("clicking a country link in MobileCountriesView switches MobileShell to Breaks with that country filtered (including unselected)", async () => {
        window.matchMedia = jest.fn().mockImplementation((query: string) => ({
            matches: query.includes("max-width"),
            media: query,
            onchange: null,
            addListener: jest.fn(),
            removeListener: jest.fn(),
            addEventListener: jest.fn(),
            removeEventListener: jest.fn(),
            dispatchEvent: jest.fn(),
        }));
        window.location.hash = "#countries=LV&mode=countries";

        render(
            <LanguageProvider>
                <MemoryRouter initialEntries={["/PublicHolidays/Holidays#countries=LV&mode=countries"]}>
                    <Holidays />
                </MemoryRouter>
            </LanguageProvider>,
        );

        const frLink = await screen.findByRole("link", { name: "View France holidays" });
        fireEvent.click(frLink);

        expect(window.location.hash).toContain("mode=breaks");
        expect(window.location.hash).toContain("country=FR");

        const countryFilters = await screen.findByRole("group", { name: TRANSLATIONS.en.breakaway.countryFiltersAria });
        expect(within(countryFilters).getByRole("button", { name: "France" })).toHaveAttribute("aria-pressed", "true");

        await waitFor(() => {
            expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(/France in 2026/);
        });

        // No "All countries" button on mobile Breaks; switching to Latvia updates hash and heading
        expect(within(countryFilters).queryByRole("button", { name: TRANSLATIONS.en.breakaway.allCountries })).not.toBeInTheDocument();
        fireEvent.click(within(countryFilters).getByRole("button", { name: "Latvia" }));
        expect(window.location.hash).toContain("country=LV");
        await waitFor(() => {
            expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(/Latvia in 2026/);
        });
    });

    it("links country row headers in MonthCountriesView to Breaks preserving hash and year, ignoring modifier clicks", async () => {
        window.location.hash = "#countries=LV,DE&mode=monthCountries";
        const currentDate = new UTCDate("2026-04-15");
        const selectedDays: CalendarDay[] = [];

        render(
            <LanguageProvider>
                <MemoryRouter initialEntries={["/PublicHolidays/Holidays#countries=LV,DE&mode=monthCountries"]}>
                    <Routes>
                        <Route
                            path="/PublicHolidays/Holidays"
                            element={
                                <>
                                    <LocationDisplay />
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
                                </>
                            }
                        />
                    </Routes>
                </MemoryRouter>
            </LanguageProvider>,
        );

        const lvLink = screen.getByRole("link", { name: "View Latvia holidays" });
        expect(lvLink).toHaveAttribute(
            "href",
            "/PublicHolidays/Holidays#countries=LV,DE&mode=breaks&country=LV&date=2026-01-01",
        );
        expect(lvLink).toHaveAttribute("title", "View Latvia holidays");

        const deLink = screen.getByRole("link", { name: "View Germany holidays" });
        expect(deLink).toHaveAttribute(
            "href",
            "/PublicHolidays/Holidays#countries=LV,DE&mode=breaks&country=DE&date=2026-01-01",
        );

        // Modifier-key click should NOT trigger SPA navigation
        fireEvent.click(lvLink, { ctrlKey: true });
        expect(screen.getByTestId("current-location")).toHaveTextContent(
            "/PublicHolidays/Holidays#countries=LV,DE&mode=monthCountries",
        );

        fireEvent.click(lvLink);
        expect(sessionStorage.getItem("skipMonthScroll")).toBe("1");
        expect(window.location.hash).toBe("#countries=LV,DE&mode=breaks&country=LV&date=2026-01-01");
        expect(screen.getByTestId("current-location")).toHaveTextContent(
            "/PublicHolidays/Holidays#countries=LV,DE&mode=breaks&country=LV&date=2026-01-01",
        );
    });

    it("redirects /PublicHolidays/Country/:countryCode to Breaks with country filter & year, and falls back cleanly on invalid codes", async () => {
        const { unmount } = render(
            <LanguageProvider>
                <MemoryRouter initialEntries={["/PublicHolidays/Country/lv?year=2027#countries=LV,DE&mode=monthCountries"]}>
                    <Routes>
                        <Route path="/PublicHolidays/Country/:countryCode" element={<CountryRedirect />} />
                        <Route path="/PublicHolidays/Holidays" element={<LocationDisplay />} />
                    </Routes>
                </MemoryRouter>
            </LanguageProvider>,
        );

        await waitFor(() => {
            expect(screen.getByTestId("current-location")).toHaveTextContent(
                "/PublicHolidays/Holidays#countries=LV,DE&mode=breaks&country=LV&date=2027-01-01",
            );
        });
        expect(window.location.hash).toBe("#countries=LV,DE&mode=breaks&country=LV&date=2027-01-01");
        unmount();

        window.location.hash = "";
        render(
            <LanguageProvider>
                <MemoryRouter initialEntries={["/PublicHolidays/Country/XX#countries=LV&country=DE"]}>
                    <Routes>
                        <Route path="/PublicHolidays/Country/:countryCode" element={<CountryRedirect />} />
                        <Route path="/PublicHolidays/Holidays" element={<LocationDisplay />} />
                    </Routes>
                </MemoryRouter>
            </LanguageProvider>,
        );

        await waitFor(() => {
            expect(screen.getByTestId("current-location")).toHaveTextContent(
                "/PublicHolidays/Holidays#countries=LV&mode=breaks",
            );
        });
        expect(window.location.hash).toBe("#countries=LV&mode=breaks");
    });

    it("exports ICS on DesktopBreaksView and MobileBreaksView for only the active country filter", () => {
        const exportSpy = jest.spyOn(generateICSModule, "exportCalendarToFile").mockImplementation(() => {});
        const mixedEvents: CalendarEvent[] = [
            {
                date: "2026-05-01",
                name: "Labour Day",
                localName: "Fête du Travail",
                kind: "publicHoliday",
                country: "France",
                countryCode: "FR",
                type: ["National holiday"],
            },
            {
                date: "2026-05-01",
                name: "Labour Day LV",
                localName: "Darba svētki",
                kind: "publicHoliday",
                country: "Latvia",
                countryCode: "LV",
                type: ["National holiday"],
            },
        ];

        const DesktopHarness: React.FC = () => {
            const settings = useBreakawaySettings(["LV", "FR"]);
            const plan: BreakPlanResult = {
                breaks: [
                    {
                        id: "fr-may1",
                        startDate: "2026-05-01",
                        endDate: "2026-05-03",
                        totalDays: 3,
                        bridgeDaysCount: 0,
                        bridgeDates: [],
                        isBridge: false,
                        title: "Labour Day",
                        countryCodes: ["FR"],
                        days: [
                            { date: "2026-05-01", kind: "holiday", holidayNames: ["Labour Day"], countryCodes: ["FR"] },
                            { date: "2026-05-02", kind: "weekend", holidayNames: [], countryCodes: [] },
                            { date: "2026-05-03", kind: "weekend", holidayNames: [], countryCodes: [] },
                        ],
                    },
                ],
                longWeekendDateMap: new Map(),
                monthlyDaysOff: Array.from({ length: 12 }, () => 0),
                kpis: {
                    totalBreakDays: 3,
                    totalBridgePtoDays: 0,
                    peakMonthIndex: 4,
                    peakMonthDays: 3,
                    longestBreak: null,
                    totalBreaksCount: 1,
                },
            };
            return (
                <LanguageProvider>
                    <DesktopBreaksView
                        year={2026}
                        holidaysData={mixedEvents}
                        selectedCountries={["LV", "FR"]}
                        settings={settings}
                        breakPlan={plan}
                        countryFilter="FR"
                        onSelectBreakDate={jest.fn()}
                    />
                </LanguageProvider>
            );
        };

        const { unmount } = render(<DesktopHarness />);
        fireEvent.click(screen.getByRole("button", { name: TRANSLATIONS.en.breakaway.addToCalendar }));
        expect(exportSpy).toHaveBeenCalledTimes(1);
        expect(exportSpy.mock.calls[0][0].some((ev) => ev.kind === "publicHoliday" && ev.countryCode === "FR")).toBe(true);
        expect(exportSpy.mock.calls[0][0].some((ev) => ev.kind === "publicHoliday" && ev.countryCode === "LV")).toBe(false);
        unmount();

        exportSpy.mockClear();

        const MobileHarness: React.FC = () => {
            const settings = useBreakawaySettings(["LV", "FR"]);
            return (
                <LanguageProvider>
                    <MobileBreaksView
                        currentDate={new UTCDate("2026-05-01")}
                        holidaysData={mixedEvents}
                        selectedCountries={["LV", "FR"]}
                        primaryCountry="LV"
                        countrySubregions={{}}
                        layers={settings.layers}
                        countryFilter="FR"
                        onYearChange={jest.fn()}
                        onOpenLayers={jest.fn()}
                        onSelectBreak={jest.fn()}
                    />
                </LanguageProvider>
            );
        };

        render(<MobileHarness />);
        fireEvent.click(screen.getByRole("button", { name: /Add .* to calendar/i }));
        expect(exportSpy).toHaveBeenCalledTimes(1);
        expect(exportSpy.mock.calls[0][0].some((ev) => ev.kind === "publicHoliday" && ev.countryCode === "FR")).toBe(true);
        expect(exportSpy.mock.calls[0][0].some((ev) => ev.kind === "publicHoliday" && ev.countryCode === "LV")).toBe(false);
    });

    it("wires LeftSidebar, MobileCountriesView, and MobileShell country links to Breaks hrefs and callbacks", () => {
        window.location.hash = "#countries=LV,DE";
        const emptyPlan: BreakPlanResult = {
            breaks: [],
            longWeekendDateMap: new Map(),
            monthlyDaysOff: Array.from({ length: 12 }, () => 0),
            kpis: {
                totalBreakDays: 0,
                totalBridgePtoDays: 0,
                peakMonthIndex: 0,
                peakMonthDays: 0,
                longestBreak: null,
                totalBreaksCount: 0,
            },
        };
        const onOpenCountryBreaks = jest.fn();
        const onModeChange = jest.fn();

        const Harness: React.FC = () => {
            const settings = useBreakawaySettings(["LV", "DE"]);
            return (
                <LanguageProvider>
                    <MemoryRouter initialEntries={["/PublicHolidays/Holidays#countries=LV,DE"]}>
                        <LeftSidebar
                            currentDate={new UTCDate("2027-04-15")}
                            viewMode="year"
                            holidaysData={[]}
                            selectedCountries={["LV", "DE"]}
                            settings={settings}
                            breakPlan={emptyPlan}
                            selectedDateStr="2027-04-15"
                            onSelectDate={jest.fn()}
                            onDateChange={jest.fn()}
                            onToggleCountry={jest.fn()}
                            onOpenAddCountry={jest.fn()}
                            onOpenCountryBreaks={onOpenCountryBreaks}
                        />
                        <MobileCountriesView
                            holidaysData={[]}
                            selectedCountries={["LV"]}
                            primaryCountry="LV"
                            countrySubregions={{}}
                            year={2027}
                            onToggleCountry={jest.fn()}
                            onSetPrimaryCountry={jest.fn()}
                            onSetCountrySubregion={jest.fn()}
                            onClearCountrySubregion={jest.fn()}
                            onOpenCountryBreaks={onOpenCountryBreaks}
                        />
                        <MobileShell
                            currentDate={new UTCDate("2027-04-15")}
                            holidaysData={[]}
                            selectedCountries={["LV"]}
                            mode="countries"
                            settings={settings}
                            onDateChange={jest.fn()}
                            onNavigateMonth={jest.fn()}
                            onModeChange={onModeChange}
                            onToggleCountry={jest.fn()}
                        />
                    </MemoryRouter>
                </LanguageProvider>
            );
        };

        render(<Harness />);
        const lvLinks = screen.getAllByRole("link", { name: "View Latvia holidays" });
        expect(lvLinks).toHaveLength(3);
        for (const link of lvLinks) {
            expect(link).toHaveAttribute(
                "href",
                "/PublicHolidays/Holidays#countries=LV,DE&mode=breaks&country=LV&date=2027-01-01",
            );
        }

        // Ctrl+click does not call callback
        fireEvent.click(lvLinks[0], { ctrlKey: true });
        expect(onOpenCountryBreaks).not.toHaveBeenCalled();

        // Normal click on LeftSidebar and MobileCountriesView invokes callback
        fireEvent.click(lvLinks[0]);
        fireEvent.click(lvLinks[1]);
        expect(onOpenCountryBreaks).toHaveBeenNthCalledWith(1, "LV");
        expect(onOpenCountryBreaks).toHaveBeenNthCalledWith(2, "LV");

        // Normal click inside uncontrolled MobileShell switches to breaks mode
        fireEvent.click(lvLinks[2]);
        expect(onModeChange).toHaveBeenCalledWith("breaks", 3);
    });

    it("computeSchoolHolidayBreaksForYear deduplicates ranges, computes totalDays & coversAllRegions, and sorts chronologically", () => {
        const events: CalendarEvent[] = [
            // Autumn break in DE-BY and DE-BE on the same dates -> should deduplicate and coverAllRegions=true
            {
                date: "2026-10-19",
                rangeStart: "2026-10-19",
                endDate: "2026-10-24",
                isRange: true,
                name: "Autumn Break",
                localName: "Herbstferien",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                subregion: "DE-BY",
                type: ["School Holiday"],
            },
            {
                date: "2026-10-20",
                rangeStart: "2026-10-19",
                endDate: "2026-10-24",
                isRange: true,
                name: "autumn break",
                localName: "Herbstferien",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                subregion: "DE-BE",
                type: ["School Holiday"],
            },
            // Winter break only in DE-BE -> coversAllRegions=false
            {
                date: "2026-02-02",
                rangeStart: "2026-02-02",
                endDate: "2026-02-07",
                isRange: true,
                name: "Winter Break",
                localName: "Winterferien",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                subregion: "DE-BE",
                type: ["School Holiday"],
            },
            // Public holiday should be ignored
            {
                date: "2026-05-01",
                name: "Labour Day",
                localName: "Tag der Arbeit",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
        ];

        const items = computeSchoolHolidayBreaksForYear(2026, events, "DE", {});
        expect(items).toHaveLength(2);

        expect(items[0]).toMatchObject({
            id: "school-DE-2026-02-02-2026-02-07-winter-break",
            startDate: "2026-02-02",
            endDate: "2026-02-07",
            totalDays: 6,
            title: "Winter Break",
            countryCode: "DE",
            subregions: ["DE-BE"],
            coversAllRegions: false,
        });

        expect(items[1]).toMatchObject({
            id: "school-DE-2026-10-19-2026-10-24-autumn-break",
            startDate: "2026-10-19",
            endDate: "2026-10-24",
            totalDays: 6,
            title: "Autumn Break",
            countryCode: "DE",
            subregions: ["DE-BE", "DE-BY"],
            coversAllRegions: true,
        });
    });

    it("toggles Public holidays and School holidays on DesktopBreaksView and DesktopShell, updates counts/analytics, and exports school ICS", () => {
        const exportSpy = jest.spyOn(generateICSModule, "exportCalendarToFile").mockImplementation(() => {});
        const onSelectBreakDate = jest.fn();

        const deEvents: CalendarEvent[] = [
            {
                date: "2026-05-01",
                name: "Labour Day",
                localName: "Tag der Arbeit",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            {
                date: "2026-02-02",
                rangeStart: "2026-02-02",
                endDate: "2026-02-11",
                isRange: true,
                name: "Winter Break",
                localName: "Winterferien",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                subregion: "DE-BE",
                type: ["School Holiday"],
            },
            {
                date: "2026-10-19",
                rangeStart: "2026-10-19",
                endDate: "2026-10-24",
                isRange: true,
                name: "Autumn Break",
                localName: "Herbstferien",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                subregion: "DE-BE",
                type: ["School Holiday"],
            },
            {
                date: "2026-10-19",
                rangeStart: "2026-10-19",
                endDate: "2026-10-24",
                isRange: true,
                name: "Autumn Break",
                localName: "Herbstferien",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                subregion: "DE-BY",
                type: ["School Holiday"],
            },
        ];

        const DesktopHarness: React.FC = () => {
            const settings = useBreakawaySettings(["DE"]);
            return (
                <LanguageProvider>
                    <DesktopShell
                        currentDate={new UTCDate("2026-05-01")}
                        viewMode="breaks"
                        onViewModeChange={jest.fn()}
                        onDateChange={jest.fn()}
                        holidaysData={deEvents}
                        selectedCountries={["DE"]}
                        onToggleCountry={jest.fn()}
                        settings={settings}
                        breaksCountryFilter="DE"
                        onBreaksCountryFilterChange={jest.fn()}
                    />
                </LanguageProvider>
            );
        };

        render(<DesktopHarness />);

        const breaksRegion = screen.getByRole("region", { name: "2026 long weekend breaks" });
        const publicCheckbox = within(breaksRegion).getByRole("checkbox", {
            name: TRANSLATIONS.en.breakaway.publicHolidays,
        });
        const schoolCheckbox = within(breaksRegion).getByRole("checkbox", {
            name: TRANSLATIONS.en.breakaway.schoolHolidays,
        });

        expect(publicCheckbox).toBeChecked();
        expect(schoolCheckbox).not.toBeChecked();
        expect(within(breaksRegion).getByRole("heading", { level: 3 })).toHaveTextContent(
            "1 long weekend for Germany in 2026",
        );
        expect(within(breaksRegion).getByText("Labour Day")).toBeInTheDocument();
        expect(within(breaksRegion).queryByText("Winter Break")).not.toBeInTheDocument();

        // Toggle School holidays ON -> 1 public + 2 deduplicated school cards = 3 total
        fireEvent.click(schoolCheckbox);
        expect(schoolCheckbox).toBeChecked();
        expect(within(breaksRegion).getByRole("heading", { level: 3 })).toHaveTextContent(
            "3 long weekends for Germany in 2026",
        );
        expect(within(breaksRegion).getByText("Labour Day")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Winter Break")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Autumn Break")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Berlin")).toBeInTheDocument();
        expect(within(breaksRegion).getByText(TRANSLATIONS.en.breakaway.allRegions)).toBeInTheDocument();
        expect(within(breaksRegion).queryByText(TRANSLATIONS.en.breakaway.publicHoliday)).not.toBeInTheDocument();
        expect(within(breaksRegion).queryByText(TRANSLATIONS.en.breakaway.schoolKind)).not.toBeInTheDocument();
        for (const card of within(breaksRegion).getAllByRole("article")) {
            expect(within(card).queryByText(/Germany/)).not.toBeInTheDocument();
        }
        expect(within(breaksRegion).getByText("Labour Day").closest("article")).toHaveClass("bCardPublic");
        expect(within(breaksRegion).getByText("Winter Break").closest("article")).toHaveClass("bCardSchool");
        expect(within(breaksRegion).getByText("Autumn Break").closest("article")).toHaveClass("bCardSchool");
        expect(within(breaksRegion).getByText("10 days")).toBeInTheDocument();

        // Export ICS from a school holiday card
        fireEvent.click(
            within(breaksRegion).getByRole("button", { name: "Add Winter Break to calendar" }),
        );
        expect(exportSpy).toHaveBeenCalledTimes(1);
        expect(exportSpy.mock.calls[0][0][0]).toMatchObject({
            kind: "publicHoliday",
            countryCode: "DE",
            date: "2026-02-02",
            endDate: "2026-02-11",
        });

        // Toggle Public holidays OFF -> hides Labour Day, keeps school holidays, updates analytics total break days to 0
        fireEvent.click(publicCheckbox);
        expect(publicCheckbox).not.toBeChecked();
        expect(within(breaksRegion).queryByText("Labour Day")).not.toBeInTheDocument();
        expect(within(breaksRegion).getByText("Winter Break")).toBeInTheDocument();
        expect(within(breaksRegion).getByRole("heading", { level: 3 })).toHaveTextContent(
            "2 long weekends for Germany in 2026",
        );
        const analyticsAside = screen.getByRole("complementary", { name: "2026 break analytics" });
        expect(within(analyticsAside).getAllByText("0").length).toBeGreaterThan(0);

        // Toggle School holidays OFF too -> empty state + Reset filters button
        fireEvent.click(schoolCheckbox);
        expect(within(breaksRegion).getByText(TRANSLATIONS.en.breakaway.noBreaksFound)).toBeInTheDocument();
        const resetBtn = within(breaksRegion).getByRole("button", {
            name: TRANSLATIONS.en.breakaway.resetFilters,
        });
        fireEvent.click(resetBtn);
        expect(publicCheckbox).toBeChecked();
        expect(schoolCheckbox).not.toBeChecked();
        expect(within(breaksRegion).getByText("Labour Day")).toBeInTheDocument();
        expect(onSelectBreakDate).not.toHaveBeenCalled();
    });

    it("toggles Public holidays and School holidays on MobileBreaksView, handles click & ICS export, and empty state reset", () => {
        const exportSpy = jest.spyOn(generateICSModule, "exportCalendarToFile").mockImplementation(() => {});
        const onSelectBreak = jest.fn();

        const deEvents: CalendarEvent[] = [
            {
                date: "2026-05-01",
                name: "Labour Day",
                localName: "Tag der Arbeit",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            {
                date: "2026-02-02",
                rangeStart: "2026-02-02",
                endDate: "2026-02-11",
                isRange: true,
                name: "Winter Break",
                localName: "Winterferien",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                subregion: "DE-BE",
                type: ["School Holiday"],
            },
            {
                date: "2026-10-19",
                rangeStart: "2026-10-19",
                endDate: "2026-10-24",
                isRange: true,
                name: "Autumn Break",
                localName: "Herbstferien",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                subregion: "DE-BE",
                type: ["School Holiday"],
            },
            {
                date: "2026-10-19",
                rangeStart: "2026-10-19",
                endDate: "2026-10-24",
                isRange: true,
                name: "Autumn Break",
                localName: "Herbstferien",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                subregion: "DE-BY",
                type: ["School Holiday"],
            },
        ];

        const MobileHarness: React.FC = () => {
            const settings = useBreakawaySettings(["DE"]);
            return (
                <LanguageProvider>
                    <MobileBreaksView
                        currentDate={new UTCDate("2026-05-01")}
                        holidaysData={deEvents}
                        selectedCountries={["DE"]}
                        primaryCountry="DE"
                        countrySubregions={{}}
                        layers={settings.layers}
                        countryFilter="DE"
                        onYearChange={jest.fn()}
                        onOpenLayers={jest.fn()}
                        onSelectBreak={onSelectBreak}
                    />
                </LanguageProvider>
            );
        };

        render(<MobileHarness />);

        const publicCheckbox = screen.getByRole("checkbox", {
            name: TRANSLATIONS.en.breakaway.publicHolidays,
        });
        const schoolCheckbox = screen.getByRole("checkbox", {
            name: TRANSLATIONS.en.breakaway.schoolHolidays,
        });

        expect(publicCheckbox).toBeChecked();
        expect(schoolCheckbox).not.toBeChecked();
        expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
            "1 long weekend for Germany in 2026",
        );
        expect(screen.getByText("Labour Day")).toBeInTheDocument();

        // Toggle School holidays ON
        fireEvent.click(schoolCheckbox);
        expect(schoolCheckbox).toBeChecked();
        expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
            "3 long weekends for Germany in 2026",
        );
        expect(screen.getByText("Winter Break")).toBeInTheDocument();
        expect(screen.getByText("Autumn Break")).toBeInTheDocument();
        expect(screen.getByText("Berlin")).toBeInTheDocument();
        expect(screen.getByText(TRANSLATIONS.en.breakaway.allRegions)).toBeInTheDocument();
        expect(screen.queryByText(TRANSLATIONS.en.breakaway.publicHoliday)).not.toBeInTheDocument();
        expect(screen.queryByText(TRANSLATIONS.en.breakaway.schoolKind)).not.toBeInTheDocument();
        for (const card of screen.getAllByRole("article")) {
            expect(within(card).queryByText(/Germany/)).not.toBeInTheDocument();
        }
        expect(screen.getByText("Labour Day").closest("article")).toHaveClass("breakCardPublic");
        expect(screen.getByText("Winter Break").closest("article")).toHaveClass("breakCardSchool");
        expect(screen.getByText("Autumn Break").closest("article")).toHaveClass("breakCardSchool");
        expect(screen.getByText("10 days")).toBeInTheDocument();

        // Clicking a school card invokes onSelectBreak(startDate, null)
        fireEvent.click(screen.getByRole("button", { name: /Winter Break.*Feb 2/ }));
        expect(onSelectBreak).toHaveBeenCalledWith("2026-02-02", null);

        // Exporting ICS for a school holiday card works
        fireEvent.click(screen.getByRole("button", { name: "Add Winter Break to calendar" }));
        expect(exportSpy).toHaveBeenCalledTimes(1);
        expect(exportSpy.mock.calls[0][0][0]).toMatchObject({
            kind: "publicHoliday",
            countryCode: "DE",
            date: "2026-02-02",
            endDate: "2026-02-11",
        });

        // Toggle Public holidays OFF -> hides Labour Day, keeps school holidays
        fireEvent.click(publicCheckbox);
        expect(publicCheckbox).not.toBeChecked();
        expect(screen.queryByText("Labour Day")).not.toBeInTheDocument();
        expect(screen.getByText("Winter Break")).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
            "2 long weekends for Germany in 2026",
        );

        // Toggle School holidays OFF -> empty state + Reset filters
        fireEvent.click(schoolCheckbox);
        expect(screen.getByText("No matching breaks in 2026 for the current filters.")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: TRANSLATIONS.en.breakaway.resetFilters }));
        expect(publicCheckbox).toBeChecked();
        expect(schoolCheckbox).not.toBeChecked();
        expect(screen.getByText("Labour Day")).toBeInTheDocument();
    });

    it("keeps an unselected country pill in DesktopBreaksView filter bar when switching to a selected country and back", () => {
        const events: CalendarEvent[] = [
            {
                date: "2026-05-01",
                name: "Labour Day",
                localName: "Darba svētki",
                kind: "publicHoliday",
                country: "Latvia",
                countryCode: "LV",
                type: ["Public"],
            },
            {
                date: "2026-05-14",
                name: "Ascension Day",
                localName: "Kristi himmelfartsdag",
                kind: "publicHoliday",
                country: "Denmark",
                countryCode: "DK",
                type: ["Public"],
            },
        ];

        const DesktopHarness: React.FC = () => {
            const settings = useBreakawaySettings(["LV"]);
            const [countryFilter, setCountryFilter] = useState<"ALL" | CountryCode>("DK");
            return (
                <LanguageProvider>
                    <DesktopShell
                        currentDate={new UTCDate("2026-05-01")}
                        viewMode="breaks"
                        onViewModeChange={jest.fn()}
                        onDateChange={jest.fn()}
                        holidaysData={events}
                        selectedCountries={["LV"]}
                        onToggleCountry={jest.fn()}
                        settings={settings}
                        breaksCountryFilter={countryFilter}
                        onBreaksCountryFilterChange={setCountryFilter}
                    />
                </LanguageProvider>
            );
        };

        render(<DesktopHarness />);

        const breaksRegion = screen.getByRole("region", { name: "2026 long weekend breaks" });
        const countryFilters = within(breaksRegion).getByRole("group", {
            name: TRANSLATIONS.en.breakaway.filterByCountryAria,
        });

        expect(within(countryFilters).getByRole("button", { name: "Latvia" })).toHaveAttribute(
            "aria-pressed",
            "false",
        );
        expect(within(countryFilters).getByRole("button", { name: "Denmark" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );
        expect(within(breaksRegion).getByRole("heading", { level: 3 })).toHaveTextContent(
            /Denmark in 2026/,
        );

        // Switch to selected country Latvia -> Denmark pill must remain visible
        fireEvent.click(within(countryFilters).getByRole("button", { name: "Latvia" }));
        expect(within(countryFilters).getByRole("button", { name: "Latvia" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );
        expect(within(countryFilters).getByRole("button", { name: "Denmark" })).toHaveAttribute(
            "aria-pressed",
            "false",
        );
        expect(within(breaksRegion).getByRole("heading", { level: 3 })).toHaveTextContent(
            /Latvia in 2026/,
        );

        // Switch back to unselected country Denmark
        fireEvent.click(within(countryFilters).getByRole("button", { name: "Denmark" }));
        expect(within(countryFilters).getByRole("button", { name: "Denmark" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );
        expect(within(countryFilters).getByRole("button", { name: "Latvia" })).toHaveAttribute(
            "aria-pressed",
            "false",
        );
        expect(within(breaksRegion).getByRole("heading", { level: 3 })).toHaveTextContent(
            /Denmark in 2026/,
        );
    });

    it("keeps an unselected country pill in MobileBreaksView filter bar when switching to a selected country and back", () => {
        const events: CalendarEvent[] = [
            {
                date: "2026-05-01",
                name: "Labour Day",
                localName: "Darba svētki",
                kind: "publicHoliday",
                country: "Latvia",
                countryCode: "LV",
                type: ["Public"],
            },
            {
                date: "2026-05-14",
                name: "Ascension Day",
                localName: "Kristi himmelfartsdag",
                kind: "publicHoliday",
                country: "Denmark",
                countryCode: "DK",
                type: ["Public"],
            },
        ];

        const MobileHarness: React.FC = () => {
            const settings = useBreakawaySettings(["LV"]);
            const [countryFilter, setCountryFilter] = useState<"ALL" | CountryCode>("DK");
            return (
                <LanguageProvider>
                    <MobileBreaksView
                        currentDate={new UTCDate("2026-05-01")}
                        holidaysData={events}
                        selectedCountries={["LV"]}
                        primaryCountry="LV"
                        countrySubregions={{}}
                        layers={settings.layers}
                        countryFilter={countryFilter}
                        onCountryFilterChange={setCountryFilter}
                        onYearChange={jest.fn()}
                        onOpenLayers={jest.fn()}
                        onSelectBreak={jest.fn()}
                    />
                </LanguageProvider>
            );
        };

        render(<MobileHarness />);

        const countryFilters = screen.getByRole("group", {
            name: TRANSLATIONS.en.breakaway.countryFiltersAria,
        });

        expect(within(countryFilters).getByRole("button", { name: "Latvia" })).toHaveAttribute(
            "aria-pressed",
            "false",
        );
        expect(within(countryFilters).getByRole("button", { name: "Denmark" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );
        expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(/Denmark in 2026/);

        // Switch to selected country Latvia -> Denmark pill must remain visible
        fireEvent.click(within(countryFilters).getByRole("button", { name: "Latvia" }));
        expect(within(countryFilters).getByRole("button", { name: "Latvia" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );
        expect(within(countryFilters).getByRole("button", { name: "Denmark" })).toHaveAttribute(
            "aria-pressed",
            "false",
        );
        expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(/Latvia in 2026/);

        // Switch back to unselected country Denmark
        fireEvent.click(within(countryFilters).getByRole("button", { name: "Denmark" }));
        expect(within(countryFilters).getByRole("button", { name: "Denmark" })).toHaveAttribute(
            "aria-pressed",
            "true",
        );
        expect(within(countryFilters).getByRole("button", { name: "Latvia" })).toHaveAttribute(
            "aria-pressed",
            "false",
        );
        expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(/Denmark in 2026/);
    });

    it("computeStandalonePublicHolidaysForYear returns uncovered mid-week/weekend holidays, groups consecutive dates, and excludes covered break dates", () => {
        const events: CalendarEvent[] = [
            // Covered by natural Fri-Sun long weekend (May 1-3)
            {
                date: "2026-05-01",
                name: "Labour Day",
                localName: "Tag der Arbeit",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            // Covered by Thu+Fri(bridge)+Sat+Sun break (May 14-17)
            {
                date: "2026-05-14",
                name: "Ascension Day",
                localName: "Christi Himmelfahrt",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            // Uncovered Wednesday holiday
            {
                date: "2026-04-15",
                name: "Midweek Holiday",
                localName: "Mittwochsfest",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            // Uncovered consecutive Tue+Wed holidays
            {
                date: "2026-06-23",
                name: "Midsummer Eve",
                localName: "Midsummer Eve",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            {
                date: "2026-06-24",
                name: "Midsummer Day",
                localName: "Midsummer Day",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            // Uncovered Saturday holiday (Sat+Sun is 2 days < 3, so not in computeBreaksForYear)
            {
                date: "2026-08-15",
                name: "Assumption Day",
                localName: "Mariä Himmelfahrt",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                subregion: "DE-BY",
                type: ["Regional holiday"],
            },
            // School holiday and different-year / custom events should be ignored
            {
                date: "2026-07-01",
                name: "Summer Break",
                localName: "Sommerferien",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["School Holiday"],
            },
            {
                date: "2027-01-01",
                name: "New Year 2027",
                localName: "Neujahr",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            {
                date: "2026-09-01",
                name: "Team Offsite",
                localName: "Team Offsite",
                kind: "other",
                icon: "⭐",
            },
        ];

        const breakPlan = computeBreaksForYear(2026, events, ["DE"], "DE", {}, { includeBridges: true });
        expect(breakPlan.breaks.map((b) => b.id)).toEqual([
            "2026-05-01_2026-05-03",
            "2026-05-14_2026-05-17",
            "2026-06-20_2026-06-24",
        ]);

        const coveredDates = new Set(breakPlan.breaks.flatMap((b) => b.days.map((d) => d.date)));
        const standalone = computeStandalonePublicHolidaysForYear(2026, events, "DE", {}, coveredDates);

        expect(standalone).toHaveLength(2);
        expect(standalone[0]).toMatchObject({
            id: "holiday-DE-2026-04-15",
            startDate: "2026-04-15",
            endDate: "2026-04-15",
            totalDays: 1,
            bridgeDaysCount: 0,
            bridgeDates: [],
            title: "Midweek Holiday",
            countryCodes: ["DE"],
            isBridge: false,
        });
        expect(standalone[1]).toMatchObject({
            id: "holiday-DE-2026-08-15",
            startDate: "2026-08-15",
            endDate: "2026-08-15",
            totalDays: 1,
            bridgeDaysCount: 0,
            bridgeDates: [],
            title: "Assumption Day",
            countryCodes: ["DE"],
            isBridge: false,
        });

        // When bridge breaks are not included, consecutive Tue+Wed holidays group into one 2-day item
        const noBridgePlan = computeBreaksForYear(2026, events, ["DE"], "DE", {}, { includeBridges: false });
        const noBridgeCovered = new Set(noBridgePlan.breaks.flatMap((b) => b.days.map((d) => d.date)));
        const standaloneNoBridge = computeStandalonePublicHolidaysForYear(
            2026,
            events,
            "DE",
            {},
            noBridgeCovered,
        );
        expect(standaloneNoBridge).toHaveLength(4);
        expect(standaloneNoBridge[2]).toMatchObject({
            id: "holiday-DE-2026-06-23_2026-06-24",
            startDate: "2026-06-23",
            endDate: "2026-06-24",
            totalDays: 2,
            bridgeDaysCount: 0,
            bridgeDates: [],
            title: "Midsummer Eve & Midsummer Day",
            countryCodes: ["DE"],
            isBridge: false,
        });
    });

    it("filters individual holidays, non-working holidays, ≥3 days, ≥4 days, and bridge breaks across Desktop and Mobile Breaks views", () => {
        const events: CalendarEvent[] = [
            // Uncovered Sunday National holiday (non-working, falls on Sunday)
            {
                date: "2026-05-24",
                name: "Sunday Holiday",
                localName: "Sonntagsfest",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            // Observance (not non-working)
            {
                date: "2026-03-20",
                name: "March Equinox",
                localName: "Frühlingsanfang",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["Season"],
            },
            // Uncovered Wednesday National holiday
            {
                date: "2026-04-15",
                name: "Midweek Holiday",
                localName: "Mittwochsfest",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            // Covered Fri-Mon natural 4-day break (4 days when grouped, no bridge day)
            {
                date: "2026-04-03",
                name: "Good Friday",
                localName: "Karfreitag",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            {
                date: "2026-04-06",
                name: "Easter Monday",
                localName: "Ostermontag",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            // Covered Fri-Sun long weekend (3 days when grouped)
            {
                date: "2026-05-01",
                name: "Labour Day",
                localName: "Tag der Arbeit",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            // Covered Thu-Sun bridge break (4 days when grouped)
            {
                date: "2026-05-14",
                name: "Ascension Day",
                localName: "Christi Himmelfahrt",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            // Uncovered Sunday National holiday (non-working, falls on Sunday)
            {
                date: "2026-05-24",
                name: "Sunday Holiday",
                localName: "Sonntagsfest",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            // Observance (not non-working)
            {
                date: "2026-06-21",
                name: "Father's Day Observance",
                localName: "Vatertag",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["Observance"],
            },
            // Uncovered Saturday Regional holiday (non-working)
            {
                date: "2026-08-15",
                name: "Weekend Holiday",
                localName: "Wochenendfest",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                subregion: "DE-BY",
                type: ["Regional holiday"],
            },
            // Short 2-day school holiday (shown in All / Non-working, hidden in >=3 / >=4 / bridge)
            {
                date: "2026-02-16",
                rangeStart: "2026-02-16",
                endDate: "2026-02-17",
                isRange: true,
                name: "Short Carnival Break",
                localName: "Faschingsferien",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["School Holiday"],
            },
            // 3-day school holiday (shown in >=3, hidden in >=4)
            {
                date: "2026-10-05",
                rangeStart: "2026-10-05",
                endDate: "2026-10-07",
                isRange: true,
                name: "Short Autumn Break",
                localName: "Herbstferien",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["School Holiday"],
            },
        ];

        const DesktopHarness: React.FC = () => {
            const settings = useBreakawaySettings(["DE"]);
            return (
                <LanguageProvider>
                    <DesktopShell
                        currentDate={new UTCDate("2026-05-01")}
                        viewMode="breaks"
                        onViewModeChange={jest.fn()}
                        onDateChange={jest.fn()}
                        holidaysData={events}
                        selectedCountries={["DE"]}
                        onToggleCountry={jest.fn()}
                        settings={settings}
                        breaksCountryFilter="DE"
                        onBreaksCountryFilterChange={jest.fn()}
                    />
                </LanguageProvider>
            );
        };

        const { unmount } = render(<DesktopHarness />);
        const breaksRegion = screen.getByRole("region", { name: "2026 long weekend breaks" });

        // Verify all 5 length filter pills exist in order
        const lengthGroup = within(breaksRegion).getByRole("group", {
            name: TRANSLATIONS.en.breakaway.filterByLengthAria,
        });
        const pillNames = within(lengthGroup)
            .getAllByRole("button")
            .map((btn) => btn.textContent);
        expect(pillNames).toEqual([
            TRANSLATIONS.en.breakaway.allHolidays,
            TRANSLATIONS.en.breakaway.allNonWorking,
            TRANSLATIONS.en.breakaway.threePlusDays,
            TRANSLATIONS.en.breakaway.fourPlusDays,
            TRANSLATIONS.en.breakaway.needsBridgeDay,
        ]);

        // 1) "All holidays" (default) shows all 9 individual holidays separately (including Sat/Sun), NOT grouped into multi-day breaks
        expect(within(breaksRegion).getByRole("heading", { level: 3 })).toHaveTextContent(
            "9 long weekends for Germany in 2026",
        );
        expect(within(breaksRegion).getByText("March Equinox")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Good Friday")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Easter Monday")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Midweek Holiday")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Labour Day")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Ascension Day")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Sunday Holiday")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Father's Day Observance")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Weekend Holiday")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Apr 3")).toBeInTheDocument();
        expect(within(breaksRegion).queryByText("Apr 3 – Apr 6")).not.toBeInTheDocument();
        expect(within(breaksRegion).getByText("May 1")).toBeInTheDocument();
        expect(within(breaksRegion).queryByText("May 1 – May 3")).not.toBeInTheDocument();
        expect(within(breaksRegion).getByText("May 14")).toBeInTheDocument();
        expect(within(breaksRegion).queryByText("May 14 – May 17")).not.toBeInTheDocument();
        expect(within(breaksRegion).queryByText(TRANSLATIONS.en.breakaway.publicHoliday)).not.toBeInTheDocument();
        expect(within(breaksRegion).queryByText(TRANSLATIONS.en.breakaway.schoolKind)).not.toBeInTheDocument();
        expect(within(breaksRegion).getByText("Bavaria")).toBeInTheDocument();
        for (const card of within(breaksRegion).getAllByRole("article")) {
            expect(within(card).queryByText(/Germany/)).not.toBeInTheDocument();
        }
        expect(within(breaksRegion).getByText("Labour Day").closest("article")).toHaveClass("bCardPublic");
        expect(within(breaksRegion).getByText("March Equinox").closest("article")).toHaveClass("bCardOther");
        expect(within(breaksRegion).getByText("Season")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Observance")).toBeInTheDocument();

        // 2) "All non-working" excludes observances/seasons AND Saturday/Sunday holidays, keeping Mon-Fri non-working holidays
        fireEvent.click(within(lengthGroup).getByRole("button", { name: TRANSLATIONS.en.breakaway.allNonWorking }));
        expect(within(breaksRegion).getByRole("heading", { level: 3 })).toHaveTextContent(
            "5 long weekends for Germany in 2026",
        );
        expect(within(breaksRegion).queryByText("March Equinox")).not.toBeInTheDocument();
        expect(within(breaksRegion).queryByText("Father's Day Observance")).not.toBeInTheDocument();
        expect(within(breaksRegion).queryByText("Weekend Holiday")).not.toBeInTheDocument();
        expect(within(breaksRegion).queryByText("Sunday Holiday")).not.toBeInTheDocument();
        expect(within(breaksRegion).getByText("Good Friday")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Easter Monday")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Midweek Holiday")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Labour Day")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Ascension Day")).toBeInTheDocument();
        expect(within(breaksRegion).queryByText("Apr 3 – Apr 6")).not.toBeInTheDocument();
        expect(within(breaksRegion).queryByText("May 1 – May 3")).not.toBeInTheDocument();

        // 3) "≥3 days" shows natural 3+ day breaks (Good Friday 4d & Labour Day 3d) and excludes bridge breaks (Ascension Day 4d)
        fireEvent.click(within(lengthGroup).getByRole("button", { name: TRANSLATIONS.en.breakaway.threePlusDays }));
        expect(within(breaksRegion).getByRole("heading", { level: 3 })).toHaveTextContent(
            "2 long weekends for Germany in 2026",
        );
        expect(within(breaksRegion).getByText(/Good Friday/)).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Apr 3 – Apr 6")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Labour Day")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("May 1 – May 3")).toBeInTheDocument();
        expect(within(breaksRegion).queryByText(/Ascension Day/)).not.toBeInTheDocument();
        expect(within(breaksRegion).queryByText("May 14 – May 17")).not.toBeInTheDocument();
        expect(within(breaksRegion).queryByText("Midweek Holiday")).not.toBeInTheDocument();
        expect(within(breaksRegion).queryByText("Weekend Holiday")).not.toBeInTheDocument();

        const analyticsPanel = screen.getByRole("complementary", { name: "2026 break analytics" });
        const readKpiValue = (label: string) =>
            Number(within(analyticsPanel).getByText(label).previousElementSibling?.textContent);
        expect(readKpiValue(TRANSLATIONS.en.breakaway.totalBreakDays)).toBe(7);
        expect(readKpiValue(TRANSLATIONS.en.breakaway.bridgePtoDays)).toBe(0);

        // Toggle School holidays ON while in "≥3 days" -> includes 3-day school break, excludes 2-day school break
        const schoolCheckbox = within(breaksRegion).getByRole("checkbox", {
            name: TRANSLATIONS.en.breakaway.schoolHolidays,
        });
        fireEvent.click(schoolCheckbox);
        expect(within(breaksRegion).getByText("Short Autumn Break")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Short Autumn Break").closest("article")).toHaveClass("bCardSchool");
        expect(within(breaksRegion).getByText("Labour Day").closest("article")).toHaveClass("bCardPublic");
        expect(within(breaksRegion).queryByText(TRANSLATIONS.en.breakaway.schoolKind)).not.toBeInTheDocument();
        expect(within(breaksRegion).queryByText("Short Carnival Break")).not.toBeInTheDocument();

        // 4) "≥4 days" shows only natural 4+ day breaks (Good Friday 4d) and hides 3-day Labour Day, 3-day school break, and 4-day bridge break (Ascension Day)
        fireEvent.click(within(lengthGroup).getByRole("button", { name: TRANSLATIONS.en.breakaway.fourPlusDays }));
        expect(within(breaksRegion).getByRole("heading", { level: 3 })).toHaveTextContent(
            "1 long weekend for Germany in 2026",
        );
        expect(within(breaksRegion).getByText(/Good Friday/)).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Apr 3 – Apr 6")).toBeInTheDocument();
        expect(within(breaksRegion).queryByText(/Ascension Day/)).not.toBeInTheDocument();
        expect(within(breaksRegion).queryByText("Labour Day")).not.toBeInTheDocument();
        expect(within(breaksRegion).queryByText("Short Autumn Break")).not.toBeInTheDocument();
        expect(readKpiValue(TRANSLATIONS.en.breakaway.totalBreakDays)).toBe(4);
        expect(readKpiValue(TRANSLATIONS.en.breakaway.bridgePtoDays)).toBe(0);

        // 5) "Needs bridge day" shows bridge-day breaks only
        fireEvent.click(within(lengthGroup).getByRole("button", { name: TRANSLATIONS.en.breakaway.needsBridgeDay }));
        expect(within(breaksRegion).getByText(/Ascension Day/)).toBeInTheDocument();
        expect(within(breaksRegion).queryByText(/Good Friday/)).not.toBeInTheDocument();
        expect(within(breaksRegion).queryByText("Labour Day")).not.toBeInTheDocument();
        expect(within(breaksRegion).queryByText("Midweek Holiday")).not.toBeInTheDocument();
        expect(readKpiValue(TRANSLATIONS.en.breakaway.totalBreakDays)).toBe(4);
        expect(readKpiValue(TRANSLATIONS.en.breakaway.bridgePtoDays)).toBe(1);

        // Switching back to "All holidays" and unchecking "Public holidays" hides all public/individual cards
        fireEvent.click(within(lengthGroup).getByRole("button", { name: TRANSLATIONS.en.breakaway.allHolidays }));
        expect(within(breaksRegion).getByText("Short Carnival Break")).toBeInTheDocument();
        fireEvent.click(within(breaksRegion).getByRole("checkbox", { name: TRANSLATIONS.en.breakaway.publicHolidays }));
        expect(within(breaksRegion).queryByText("Midweek Holiday")).not.toBeInTheDocument();
        expect(within(breaksRegion).queryByText("March Equinox")).not.toBeInTheDocument();
        expect(within(breaksRegion).getByText("Short Carnival Break")).toBeInTheDocument();

        unmount();
        sessionStorage.clear();

        const MobileHarness: React.FC = () => {
            const settings = useBreakawaySettings(["DE"]);
            return (
                <LanguageProvider>
                    <MobileBreaksView
                        currentDate={new UTCDate("2026-05-01")}
                        holidaysData={events}
                        selectedCountries={["DE"]}
                        primaryCountry="DE"
                        countrySubregions={{}}
                        layers={settings.layers}
                        countryFilter="DE"
                        onYearChange={jest.fn()}
                        onOpenLayers={jest.fn()}
                        onSelectBreak={jest.fn()}
                    />
                </LanguageProvider>
            );
        };

        render(<MobileHarness />);

        const mobileLengthGroup = screen.getByRole("group", {
            name: TRANSLATIONS.en.breakaway.breakLengthFiltersAria,
        });
        expect(within(mobileLengthGroup).getAllByRole("button").map((b) => b.textContent)).toEqual([
            TRANSLATIONS.en.breakaway.allHolidays,
            TRANSLATIONS.en.breakaway.allNonWorking,
            TRANSLATIONS.en.breakaway.threePlusDays,
            TRANSLATIONS.en.breakaway.fourPlusDays,
            TRANSLATIONS.en.breakaway.needsBridgeDay,
        ]);

        // 1) "All holidays" shows all 9 individual holidays separately (including Sat/Sun)
        expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
            "9 long weekends for Germany in 2026",
        );
        expect(screen.getByText("March Equinox")).toBeInTheDocument();
        expect(screen.getByText("Good Friday")).toBeInTheDocument();
        expect(screen.getByText("Easter Monday")).toBeInTheDocument();
        expect(screen.getByText("Sunday Holiday")).toBeInTheDocument();
        expect(screen.getByText("Father's Day Observance")).toBeInTheDocument();
        expect(screen.getByText("Weekend Holiday")).toBeInTheDocument();
        expect(screen.getByText("Apr 3")).toBeInTheDocument();
        expect(screen.queryByText("Apr 3–6")).not.toBeInTheDocument();
        expect(screen.getByText("May 1")).toBeInTheDocument();
        expect(screen.queryByText("May 1–3")).not.toBeInTheDocument();
        expect(screen.queryByText(TRANSLATIONS.en.breakaway.publicHoliday)).not.toBeInTheDocument();
        expect(screen.queryByText(TRANSLATIONS.en.breakaway.schoolKind)).not.toBeInTheDocument();
        expect(screen.getByText("Bavaria")).toBeInTheDocument();
        for (const card of screen.getAllByRole("article")) {
            expect(within(card).queryByText(/Germany/)).not.toBeInTheDocument();
        }
        expect(screen.getByText("Labour Day").closest("article")).toHaveClass("breakCardPublic");
        expect(screen.getByText("March Equinox").closest("article")).toHaveClass("breakCardOther");

        // 2) "All non-working" excludes observances/seasons AND Saturday/Sunday holidays
        fireEvent.click(within(mobileLengthGroup).getByRole("button", { name: TRANSLATIONS.en.breakaway.allNonWorking }));
        expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
            "5 long weekends for Germany in 2026",
        );
        expect(screen.queryByText("March Equinox")).not.toBeInTheDocument();
        expect(screen.queryByText("Father's Day Observance")).not.toBeInTheDocument();
        expect(screen.queryByText("Weekend Holiday")).not.toBeInTheDocument();
        expect(screen.queryByText("Sunday Holiday")).not.toBeInTheDocument();
        expect(screen.getByText("Good Friday")).toBeInTheDocument();
        expect(screen.getByText("Easter Monday")).toBeInTheDocument();
        expect(screen.getByText("Midweek Holiday")).toBeInTheDocument();
        expect(screen.getByText("Labour Day")).toBeInTheDocument();
        expect(screen.getByText("Ascension Day")).toBeInTheDocument();

        // 3) "≥3 days" shows natural 3+ day breaks and excludes bridge breaks
        fireEvent.click(within(mobileLengthGroup).getByRole("button", { name: TRANSLATIONS.en.breakaway.threePlusDays }));
        expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
            "2 long weekends for Germany in 2026",
        );
        expect(screen.getByText(/Good Friday/)).toBeInTheDocument();
        expect(screen.getByText("Apr 3–6")).toBeInTheDocument();
        expect(screen.getByText("Labour Day")).toBeInTheDocument();
        expect(screen.getByText("May 1–3")).toBeInTheDocument();
        expect(screen.queryByText(/Ascension Day/)).not.toBeInTheDocument();
        expect(screen.queryByText("May 14–17")).not.toBeInTheDocument();

        // 4) "≥4 days" shows only natural 4+ day breaks (excludes 3-day Labour Day and 4-day bridge Ascension Day)
        fireEvent.click(within(mobileLengthGroup).getByRole("button", { name: TRANSLATIONS.en.breakaway.fourPlusDays }));
        expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
            "1 long weekend for Germany in 2026",
        );
        expect(screen.getByText(/Good Friday/)).toBeInTheDocument();
        expect(screen.getByText("Apr 3–6")).toBeInTheDocument();
        expect(screen.queryByText(/Ascension Day/)).not.toBeInTheDocument();
        expect(screen.queryByText("Labour Day")).not.toBeInTheDocument();
        expect(screen.queryByText("Midweek Holiday")).not.toBeInTheDocument();

        // 5) "Needs bridge day" shows bridge-day breaks only
        fireEvent.click(within(mobileLengthGroup).getByRole("button", { name: TRANSLATIONS.en.breakaway.needsBridgeDay }));
        expect(screen.getByText("Ascension Day")).toBeInTheDocument();
        expect(screen.queryByText(/Good Friday/)).not.toBeInTheDocument();
        expect(screen.queryByText("Labour Day")).not.toBeInTheDocument();

        // Switching back to "All holidays" restores all, and unchecking "Public holidays" hides them
        fireEvent.click(within(mobileLengthGroup).getByRole("button", { name: TRANSLATIONS.en.breakaway.allHolidays }));
        expect(screen.getByText("March Equinox")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("checkbox", { name: TRANSLATIONS.en.breakaway.publicHolidays }));
        expect(screen.queryByText("Midweek Holiday")).not.toBeInTheDocument();
        expect(screen.queryByText("March Equinox")).not.toBeInTheDocument();
        expect(screen.queryByText("Labour Day")).not.toBeInTheDocument();
        expect(screen.queryByText("Ascension Day")).not.toBeInTheDocument();
    });

    it("renders month-grouped sections only in All holidays and All non-working modes, with temporal past/upcoming status, quick-jump banner pill, and distinct localName on Desktop and Mobile", () => {
        // System time is 2026-04-15 from beforeEach
        const events: CalendarEvent[] = [
            {
                date: "2026-01-01",
                name: "New Year's Day",
                localName: "Neujahr",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            {
                date: "2026-04-03",
                name: "Good Friday",
                localName: "Karfreitag",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            {
                date: "2026-04-06",
                name: "Easter Monday",
                localName: "Ostermontag",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            {
                date: "2026-05-01",
                name: "Labour Day",
                localName: "Tag der Arbeit",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            {
                date: "2026-05-14",
                name: "Ascension Day",
                localName: "Ascension Day", // Identical to name -> should NOT duplicate
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            {
                date: "2026-06-21",
                name: "Summer Solstice",
                localName: "Regions: Bavaria", // Starts with "Regions:" -> should NOT display
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["Observance"],
            },
        ];

        const DesktopHarness: React.FC = () => {
            const settings = useBreakawaySettings(["DE"]);
            return (
                <LanguageProvider>
                    <DesktopShell
                        currentDate={new UTCDate("2026-04-15")}
                        viewMode="breaks"
                        onViewModeChange={jest.fn()}
                        onDateChange={jest.fn()}
                        holidaysData={events}
                        selectedCountries={["DE"]}
                        onToggleCountry={jest.fn()}
                        settings={settings}
                        breaksCountryFilter="DE"
                        onBreaksCountryFilterChange={jest.fn()}
                    />
                </LanguageProvider>
            );
        };

        const { unmount } = render(<DesktopHarness />);
        const breaksRegion = screen.getByRole("region", { name: "2026 long weekend breaks" });

        // Month headings appear in "All holidays" mode
        expect(within(breaksRegion).getByRole("heading", { level: 4, name: "January" })).toBeInTheDocument();
        expect(within(breaksRegion).getByRole("heading", { level: 4, name: "April" })).toBeInTheDocument();
        expect(within(breaksRegion).getByRole("heading", { level: 4, name: "May" })).toBeInTheDocument();
        expect(within(breaksRegion).getByRole("heading", { level: 4, name: "June" })).toBeInTheDocument();

        // Distinct native localName appears, identical / "Regions:" localName does not
        expect(within(breaksRegion).getByText("Neujahr")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Karfreitag")).toBeInTheDocument();
        expect(within(breaksRegion).getByText("Tag der Arbeit")).toBeInTheDocument();
        expect(within(breaksRegion).getAllByText("Ascension Day")).toHaveLength(1);
        expect(within(breaksRegion).queryByText("Regions: Bavaria")).not.toBeInTheDocument();

        // Temporal statuses on Desktop: Jan/Apr are past, May 1 is next upcoming, May 14/Jun 21 are future
        expect(within(breaksRegion).getByText("New Year's Day").closest("article")).toHaveAttribute("data-status", "past");
        expect(within(breaksRegion).getByText("Good Friday").closest("article")).toHaveAttribute("data-status", "past");
        const upcomingDesktopCard = within(breaksRegion).getByText("Labour Day").closest("article");
        expect(upcomingDesktopCard).toHaveAttribute("data-status", "upcoming");
        expect(upcomingDesktopCard).toHaveAttribute("id", "next-upcoming-break");
        expect(within(breaksRegion).getByText("Ascension Day").closest("article")).not.toHaveAttribute("data-status");

        // Banner quick-jump pill appears and scrolls to #next-upcoming-break
        const jumpBtn = within(breaksRegion).getByRole("button", { name: /Next: Labour Day · May 1/i });
        expect(jumpBtn).toBeInTheDocument();
        const scrollSpy = jest.spyOn(HTMLElement.prototype, "scrollIntoView");
        fireEvent.click(jumpBtn);
        expect(scrollSpy).toHaveBeenCalledWith({ behavior: "smooth", block: "center" });

        // Switch to "All non-working" -> month headings still render, June (Observance) disappears
        const lengthGroup = within(breaksRegion).getByRole("group", {
            name: TRANSLATIONS.en.breakaway.filterByLengthAria,
        });
        fireEvent.click(within(lengthGroup).getByRole("button", { name: TRANSLATIONS.en.breakaway.allNonWorking }));
        expect(within(breaksRegion).getByRole("heading", { level: 4, name: "January" })).toBeInTheDocument();
        expect(within(breaksRegion).getByRole("heading", { level: 4, name: "April" })).toBeInTheDocument();
        expect(within(breaksRegion).getByRole("heading", { level: 4, name: "May" })).toBeInTheDocument();
        expect(within(breaksRegion).queryByRole("heading", { level: 4, name: "June" })).not.toBeInTheDocument();

        // Switch to "≥3 days", "≥4 days", and "Needs bridge day" -> month headings do NOT render
        for (const modeLabel of [
            TRANSLATIONS.en.breakaway.threePlusDays,
            TRANSLATIONS.en.breakaway.fourPlusDays,
            TRANSLATIONS.en.breakaway.needsBridgeDay,
        ]) {
            fireEvent.click(within(lengthGroup).getByRole("button", { name: modeLabel }));
            expect(within(breaksRegion).queryByRole("heading", { level: 4 })).not.toBeInTheDocument();
            expect(within(breaksRegion).queryByRole("button", { name: /Next:/i })).not.toBeInTheDocument();
        }

        unmount();
        sessionStorage.clear();

        // Verify MobileBreaksView month headings, temporal status, localName, and quick-jump pill
        const MobileHarness: React.FC = () => {
            const settings = useBreakawaySettings(["DE"]);
            return (
                <LanguageProvider>
                    <MobileBreaksView
                        currentDate={new UTCDate("2026-04-15")}
                        holidaysData={events}
                        selectedCountries={["DE"]}
                        primaryCountry="DE"
                        countrySubregions={{}}
                        layers={settings.layers}
                        countryFilter="DE"
                        onYearChange={jest.fn()}
                        onOpenLayers={jest.fn()}
                        onSelectBreak={jest.fn()}
                    />
                </LanguageProvider>
            );
        };

        render(<MobileHarness />);

        expect(screen.getByRole("heading", { level: 4, name: "January" })).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 4, name: "April" })).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 4, name: "May" })).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 4, name: "June" })).toBeInTheDocument();

        expect(screen.getByText("Neujahr")).toBeInTheDocument();
        expect(screen.getByText("Tag der Arbeit")).toBeInTheDocument();
        expect(screen.getAllByText("Ascension Day")).toHaveLength(1);
        expect(screen.queryByText("Regions: Bavaria")).not.toBeInTheDocument();

        expect(screen.getByText("New Year's Day").closest("article")).toHaveAttribute("data-status", "past");
        const upcomingMobileCard = screen.getByText("Labour Day").closest("article");
        expect(upcomingMobileCard).toHaveAttribute("data-status", "upcoming");
        expect(upcomingMobileCard).toHaveAttribute("id", "next-upcoming-break");

        const mobileJumpBtn = screen.getByRole("button", { name: /Next: Labour Day · May 1/i });
        expect(mobileJumpBtn).toBeInTheDocument();
        fireEvent.click(mobileJumpBtn);
        expect(scrollSpy).toHaveBeenCalledTimes(2);

        const mobileLengthGroup = screen.getByRole("group", {
            name: TRANSLATIONS.en.breakaway.breakLengthFiltersAria,
        });
        fireEvent.click(within(mobileLengthGroup).getByRole("button", { name: TRANSLATIONS.en.breakaway.allNonWorking }));
        expect(screen.getByRole("heading", { level: 4, name: "May" })).toBeInTheDocument();
        expect(screen.queryByRole("heading", { level: 4, name: "June" })).not.toBeInTheDocument();

        for (const modeLabel of [
            TRANSLATIONS.en.breakaway.threePlusDays,
            TRANSLATIONS.en.breakaway.fourPlusDays,
            TRANSLATIONS.en.breakaway.needsBridgeDay,
        ]) {
            fireEvent.click(within(mobileLengthGroup).getByRole("button", { name: modeLabel }));
            expect(screen.queryByRole("heading", { level: 4 })).not.toBeInTheDocument();
            expect(screen.queryByRole("button", { name: /Next:/i })).not.toBeInTheDocument();
        }
    });

    it("formats range date tiles for same-month and cross-month school holidays in All holidays mode on Desktop and Mobile", () => {
        expect(getDateTileParts("2026-12-21", "2027-01-03", "en-US")).toMatchObject({
            isRange: true,
            isCrossMonthRange: true,
            monthShort: "Dec",
            dayLabel: "21",
            endMonthShort: "Jan",
            endDay: 3,
        });

        expect(getDateTileParts("2026-10-19", "2026-10-25", "en-US")).toMatchObject({
            isRange: true,
            isCrossMonthRange: false,
            monthShort: "Oct",
            dayLabel: "19–25",
            weekdayShort: "Mon–Sun",
        });

        const events: CalendarEvent[] = [
            {
                date: "2026-10-19",
                rangeStart: "2026-10-19",
                endDate: "2026-10-25",
                isRange: true,
                name: "Autumn Break",
                localName: "Herbstferien",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["School Holiday"],
            },
            {
                date: "2026-12-21",
                rangeStart: "2026-12-21",
                endDate: "2027-01-03",
                isRange: true,
                name: "Winter Break",
                localName: "Winterferien",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["School Holiday"],
            },
        ];

        const DesktopHarness: React.FC = () => {
            const settings = useBreakawaySettings(["DE"]);
            const breakPlan = computeBreaksForYear(2026, events, ["DE"], "DE", {}, {
                includeBridges: true,
            });
            return (
                <LanguageProvider>
                    <DesktopBreaksView
                        year={2026}
                        holidaysData={events}
                        selectedCountries={["DE"]}
                        settings={settings}
                        breakPlan={breakPlan}
                        countryFilter="DE"
                        showSchoolHolidays
                        onSelectBreakDate={jest.fn()}
                    />
                </LanguageProvider>
            );
        };

        const { unmount } = render(<DesktopHarness />);
        const desktopWinterCard = screen.getByText("Winter Break").closest("article");
        expect(desktopWinterCard).not.toBeNull();
        const desktopWinterTile = desktopWinterCard?.querySelector(".dateTile");
        expect(desktopWinterTile).toHaveClass("dateTileRange");
        expect(desktopWinterTile).toHaveTextContent("Dec");
        expect(desktopWinterTile).toHaveTextContent("21");
        expect(desktopWinterTile).toHaveTextContent("– Jan 3");

        const desktopAutumnCard = screen.getByText("Autumn Break").closest("article");
        const desktopAutumnTile = desktopAutumnCard?.querySelector(".dateTile");
        expect(desktopAutumnTile).toHaveClass("dateTileRange");
        expect(desktopAutumnTile).toHaveTextContent("19–25");
        expect(desktopAutumnTile).toHaveTextContent("Mon–Sun");

        unmount();
        sessionStorage.clear();

        const MobileHarness: React.FC = () => {
            const settings = useBreakawaySettings(["DE"]);
            return (
                <LanguageProvider>
                    <MobileBreaksView
                        currentDate={new UTCDate("2026-04-15")}
                        holidaysData={events}
                        selectedCountries={["DE"]}
                        primaryCountry="DE"
                        countrySubregions={{}}
                        layers={settings.layers}
                        countryFilter="DE"
                        onYearChange={jest.fn()}
                        onOpenLayers={jest.fn()}
                        onSelectBreak={jest.fn()}
                    />
                </LanguageProvider>
            );
        };

        render(<MobileHarness />);
        fireEvent.click(screen.getByRole("checkbox", { name: TRANSLATIONS.en.breakaway.schoolHolidays }));
        const mobileWinterCard = screen.getByText("Winter Break").closest("article");
        expect(mobileWinterCard).not.toBeNull();
        const mobileWinterTile = mobileWinterCard?.querySelector(".dateTile");
        expect(mobileWinterTile).toHaveClass("dateTileRange");
        expect(mobileWinterTile).toHaveTextContent("Dec");
        expect(mobileWinterTile).toHaveTextContent("21");
        expect(mobileWinterTile).toHaveTextContent("– Jan 3");

        const mobileAutumnCard = screen.getByText("Autumn Break").closest("article");
        const mobileAutumnTile = mobileAutumnCard?.querySelector(".dateTile");
        expect(mobileAutumnTile).toHaveClass("dateTileRange");
        expect(mobileAutumnTile).toHaveTextContent("19–25");
        expect(mobileAutumnTile).toHaveTextContent("Mon–Sun");
    });

    it("shows bridge-day breaks when clicking 'Needs bridge day' on Desktop even when bridgeDays layer is disabled", () => {
        localStorage.setItem(
            BREAKAWAY_LAYERS_KEY,
            JSON.stringify({
                ...DEFAULT_CALENDAR_LAYERS,
                bridgeDays: false,
            }),
        );

        const events: CalendarEvent[] = [
            {
                date: "2026-05-01",
                name: "Labour Day",
                localName: "Tag der Arbeit",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            {
                date: "2026-05-14",
                name: "Ascension Day",
                localName: "Christi Himmelfahrt",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
        ];

        let capturedLayersBridgeDays: boolean | undefined;
        let capturedStoredLayersBridgeDays: boolean | undefined;

        const DesktopHarness: React.FC = () => {
            const settings = useBreakawaySettings(["DE"]);
            capturedLayersBridgeDays = settings.layers.bridgeDays;
            capturedStoredLayersBridgeDays = settings.storedLayers.bridgeDays;
            return (
                <LanguageProvider>
                    <DesktopShell
                        currentDate={new UTCDate("2026-05-01")}
                        viewMode="breaks"
                        onViewModeChange={jest.fn()}
                        onDateChange={jest.fn()}
                        holidaysData={events}
                        selectedCountries={["DE"]}
                        onToggleCountry={jest.fn()}
                        settings={settings}
                        breaksCountryFilter="DE"
                        onBreaksCountryFilterChange={jest.fn()}
                    />
                </LanguageProvider>
            );
        };

        render(<DesktopHarness />);
        expect(capturedLayersBridgeDays).toBe(false);
        expect(capturedStoredLayersBridgeDays).toBe(false);

        const breaksRegion = screen.getByRole("region", { name: "2026 long weekend breaks" });
        const lengthGroup = within(breaksRegion).getByRole("group", {
            name: TRANSLATIONS.en.breakaway.filterByLengthAria,
        });
        fireEvent.click(
            within(lengthGroup).getByRole("button", {
                name: TRANSLATIONS.en.breakaway.needsBridgeDay,
            }),
        );

        expect(within(breaksRegion).getByText(/Ascension Day/)).toBeInTheDocument();
        expect(within(breaksRegion).getByText("May 14 – May 17")).toBeInTheDocument();
        expect(within(breaksRegion).queryByText(/Labour Day/)).not.toBeInTheDocument();
    });

    it("shows bridge-day breaks when clicking 'Needs bridge day' on Mobile even when layers.bridgeDays is false (multi-country)", () => {
        const events: CalendarEvent[] = [
            {
                date: "2026-05-01",
                name: "Labour Day",
                localName: "Tag der Arbeit",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            {
                date: "2026-05-14",
                name: "Ascension Day",
                localName: "Christi Himmelfahrt",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                type: ["National holiday"],
            },
            {
                date: "2026-07-14",
                name: "Bastille Day",
                localName: "Fête nationale",
                kind: "publicHoliday",
                country: "France",
                countryCode: "FR",
                type: ["National holiday"],
            },
        ];

        let capturedLayersBridgeDays: boolean | undefined;

        const MobileHarness: React.FC = () => {
            const settings = useBreakawaySettings(["DE", "FR"]);
            capturedLayersBridgeDays = settings.layers.bridgeDays;
            return (
                <LanguageProvider>
                    <MobileBreaksView
                        currentDate={new UTCDate("2026-05-01")}
                        holidaysData={events}
                        selectedCountries={["DE", "FR"]}
                        primaryCountry="DE"
                        countrySubregions={{}}
                        layers={settings.layers}
                        countryFilter="DE"
                        onYearChange={jest.fn()}
                        onOpenLayers={jest.fn()}
                        onSelectBreak={jest.fn()}
                    />
                </LanguageProvider>
            );
        };

        render(<MobileHarness />);
        expect(capturedLayersBridgeDays).toBe(false);

        const mobileLengthGroup = screen.getByRole("group", {
            name: TRANSLATIONS.en.breakaway.breakLengthFiltersAria,
        });
        fireEvent.click(
            within(mobileLengthGroup).getByRole("button", {
                name: TRANSLATIONS.en.breakaway.needsBridgeDay,
            }),
        );

        expect(screen.getByText("Ascension Day")).toBeInTheDocument();
        expect(screen.getByText("May 14–17")).toBeInTheDocument();
        expect(screen.queryByText("Labour Day")).not.toBeInTheDocument();
    });
});
