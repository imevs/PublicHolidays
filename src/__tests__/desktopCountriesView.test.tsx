import { TextEncoder, TextDecoder } from "util";
if (typeof global.TextEncoder === "undefined") {
    global.TextEncoder = TextEncoder as unknown as typeof global.TextEncoder;
    global.TextDecoder = TextDecoder as unknown as typeof global.TextDecoder;
}

import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { Holidays } from "../Holidays.tsx";
import { DesktopCountriesView } from "../components/Breakaway/desktop/DesktopCountriesView.tsx";
import { DesktopShell } from "../components/Breakaway/desktop/DesktopShell.tsx";
import type { DesktopViewMode } from "../components/Breakaway/desktop/types.ts";
import { MAX_COUNTRIES } from "../config/edition.ts";
import { isAllowedCountry } from "../data/holidays_v2/continents/index.ts";
import { useBreakawaySettings } from "../hooks/useBreakawaySettings.ts";
import { LanguageProvider } from "../i18n/LanguageContext.tsx";
import { setStoredLanguage } from "../i18n/languageStore.ts";
import { DEFAULT_LANGUAGE, TRANSLATIONS } from "../i18n/locales/index.ts";
import type { CalendarEvent } from "../types/index.ts";
import { UTCDate } from "../utils/UTCDate.ts";

describe("Desktop Countries tab and DesktopCountriesView", () => {
    const origScrollIntoView = HTMLElement.prototype.scrollIntoView;
    const origScrollTo = window.scrollTo;
    const origMatchMedia = window.matchMedia;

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

    it("DesktopShell renders Countries tab button, calls onViewModeChange('countries', ...), and renders DesktopCountriesView when active", () => {
        const onViewModeChange = jest.fn();

        const Harness: React.FC<{ viewMode: DesktopViewMode }> = ({ viewMode }) => {
            const settings = useBreakawaySettings(["LV", "DE"]);
            return (
                <LanguageProvider>
                    <MemoryRouter initialEntries={["/PublicHolidays/Holidays#countries=LV,DE"]}>
                        <DesktopShell
                            currentDate={new UTCDate("2026-04-15")}
                            viewMode={viewMode}
                            onViewModeChange={onViewModeChange}
                            onDateChange={jest.fn()}
                            holidaysData={[]}
                            selectedCountries={["LV", "DE"]}
                            onToggleCountry={jest.fn()}
                            settings={settings}
                        />
                    </MemoryRouter>
                </LanguageProvider>
            );
        };

        const { rerender } = render(<Harness viewMode="year" />);

        const nav = screen.getByRole("navigation", { name: TRANSLATIONS.en.breakaway.calendarViewAria });
        const countriesTab = within(nav).getByRole("button", { name: TRANSLATIONS.en.breakaway.countries });
        expect(countriesTab).toBeInTheDocument();
        expect(countriesTab).not.toHaveAttribute("aria-current", "page");

        fireEvent.click(countriesTab);
        expect(onViewModeChange).toHaveBeenCalledWith("countries", 3);

        rerender(<Harness viewMode="countries" />);
        expect(countriesTab).toHaveAttribute("aria-current", "page");
        const countriesRegion = screen.getByRole("region", { name: TRANSLATIONS.en.breakaway.countries });
        expect(countriesRegion).toBeInTheDocument();
        expect(within(countriesRegion).getByRole("heading", { level: 2, name: TRANSLATIONS.en.breakaway.countries })).toBeInTheDocument();
        // Right detail panel is hidden on Countries tab
        expect(screen.queryByRole("complementary", { name: TRANSLATIONS.en.breakaway.selectedHolidayDetailsAria })).not.toBeInTheDocument();
    });

    it("DesktopCountriesView renders allowed countries, filters by search query, toggles selection, and links to Breaks view preserving hash", async () => {
        window.location.hash = "#countries=LV,DE&mode=countries";
        const onToggleCountry = jest.fn();
        const onSetPrimaryCountry = jest.fn();
        const onSetCountrySubregion = jest.fn();
        const onClearCountrySubregion = jest.fn();
        const onOpenCountryBreaks = jest.fn();

        const holidaysData: CalendarEvent[] = [
            {
                date: "2026-08-15",
                name: "Assumption Day",
                localName: "Mariä Himmelfahrt",
                kind: "publicHoliday",
                country: "Germany",
                countryCode: "DE",
                subregion: "DE-BY",
                type: ["Common local holiday"],
            },
        ];

        const LocationDisplay = () => {
            const loc = useLocation();
            return <div data-testid="loc">{`${loc.pathname}${loc.search}${loc.hash}`}</div>;
        };

        render(
            <LanguageProvider>
                <MemoryRouter initialEntries={["/PublicHolidays/Holidays#countries=LV,DE&mode=countries"]}>
                    <Routes>
                        <Route
                            path="/PublicHolidays/Holidays"
                            element={
                                <>
                                    <LocationDisplay />
                                    <DesktopCountriesView
                                        holidaysData={holidaysData}
                                        selectedCountries={["LV", "DE"]}
                                        primaryCountry="LV"
                                        countrySubregions={{}}
                                        year={2026}
                                        onToggleCountry={onToggleCountry}
                                        onSetPrimaryCountry={onSetPrimaryCountry}
                                        onSetCountrySubregion={onSetCountrySubregion}
                                        onClearCountrySubregion={onClearCountrySubregion}
                                        onOpenCountryBreaks={onOpenCountryBreaks}
                                    />
                                </>
                            }
                        />
                    </Routes>
                </MemoryRouter>
            </LanguageProvider>,
        );

        // Allowed countries rendered purely alphabetically (not grouped by selected status)
        const links = screen.getAllByRole("link");
        expect(links.length).toBeGreaterThan(2);
        const renderedNames = links.map((link) => link.textContent ?? "");
        const expectedSortedNames = [...renderedNames].sort((a, b) => a.localeCompare(b, "en"));
        expect(renderedNames).toEqual(expectedSortedNames);
        expect(renderedNames[0]).toBe("Albania");
        expect(renderedNames.indexOf("Albania")).toBeLessThan(renderedNames.indexOf("Germany"));
        expect(renderedNames.indexOf("Germany")).toBeLessThan(renderedNames.indexOf("Latvia"));
        expect(screen.getByRole("link", { name: "View Latvia holidays" })).toHaveAttribute(
            "href",
            "/PublicHolidays/Holidays#countries=LV,DE&mode=breaks&country=LV&date=2026-01-01",
        );
        expect(screen.getByRole("link", { name: "View Germany holidays" })).toHaveAttribute(
            "href",
            "/PublicHolidays/Holidays#countries=LV,DE&mode=breaks&country=DE&date=2026-01-01",
        );

        if (!isAllowedCountry("US")) {
            expect(screen.queryByRole("link", { name: "View United States holidays" })).not.toBeInTheDocument();
        }

        // Selected count pill
        const expectedCount = MAX_COUNTRIES !== null ? `2/${MAX_COUNTRIES} selected` : "2 selected";
        expect(screen.getByText(expectedCount)).toBeInTheDocument();

        // Primary toggle & subregion select for selected countries
        const setDePrimaryBtn = screen.getByRole("button", { name: "Set Germany as primary country" });
        fireEvent.click(setDePrimaryBtn);
        expect(onSetPrimaryCountry).toHaveBeenCalledWith("DE");

        const regionSelect = screen.getByLabelText(/Change Germany region/i) as HTMLSelectElement;
        fireEvent.change(regionSelect, { target: { value: "DE-BY" } });
        expect(onSetCountrySubregion).toHaveBeenCalledWith("DE", "DE-BY");

        // Toggle France on
        const frSwitch = screen.getByRole("switch", { name: "Toggle France calendar" });
        expect(frSwitch).toHaveAttribute("aria-checked", "false");
        fireEvent.click(frSwitch);
        expect(onToggleCountry).toHaveBeenCalledWith("FR");

        // Search filters by name/code/subregion
        const searchInput = screen.getByRole("searchbox", { name: TRANSLATIONS.en.breakaway.searchCountriesRegionsAria });
        fireEvent.change(searchInput, { target: { value: "Bavaria" } });
        expect(screen.getByRole("link", { name: "View Germany holidays" })).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "View Latvia holidays" })).not.toBeInTheDocument();

        fireEvent.change(searchInput, { target: { value: "LV" } });
        const lvLink = screen.getByRole("link", { name: "View Latvia holidays" });
        expect(lvLink).toBeInTheDocument();

        // Clicking CountryDetailsLink invokes onOpenCountryBreaks
        fireEvent.click(lvLink);
        expect(onOpenCountryBreaks).toHaveBeenCalledWith("LV");
    });

    it("DesktopCountriesView keeps alphabetical order regardless of selected countries and toggling does not move a country to the top", () => {
        const Harness = () => {
            const [selected, setSelected] = useState<("LV" | "DE" | "FR" | "AT")[]>(["LV", "DE"]);
            const toggle = (cc: string) => {
                setSelected((prev) =>
                    prev.includes(cc as "LV" | "DE" | "FR" | "AT")
                        ? prev.filter((item) => item !== cc)
                        : [...prev, cc as "LV" | "DE" | "FR" | "AT"],
                );
            };
            return (
                <LanguageProvider>
                    <MemoryRouter initialEntries={["/PublicHolidays/Holidays#countries=LV,DE&mode=countries"]}>
                        <DesktopCountriesView
                            holidaysData={[]}
                            selectedCountries={selected}
                            primaryCountry="LV"
                            countrySubregions={{}}
                            year={2026}
                            onToggleCountry={toggle}
                            onSetPrimaryCountry={jest.fn()}
                            onSetCountrySubregion={jest.fn()}
                            onClearCountrySubregion={jest.fn()}
                        />
                    </MemoryRouter>
                </LanguageProvider>
            );
        };

        render(<Harness />);

        const getNames = () => screen.getAllByRole("link").map((el) => el.textContent ?? "");
        const initialNames = getNames();
        expect(initialNames).toEqual([...initialNames].sort((a, b) => a.localeCompare(b, "en")));
        expect(initialNames.indexOf("Austria")).toBeLessThan(initialNames.indexOf("Germany"));
        expect(initialNames.indexOf("Germany")).toBeLessThan(initialNames.indexOf("Latvia"));

        // Toggle France on and Latvia off — order of countries must remain identical
        fireEvent.click(screen.getByRole("switch", { name: "Toggle France calendar" }));
        expect(screen.getByRole("switch", { name: "Toggle France calendar" })).toHaveAttribute("aria-checked", "true");
        expect(getNames()).toEqual(initialNames);

        fireEvent.click(screen.getByRole("switch", { name: "Toggle Latvia calendar" }));
        expect(screen.getByRole("switch", { name: "Toggle Latvia calendar" })).toHaveAttribute("aria-checked", "false");
        expect(getNames()).toEqual(initialNames);
    });

    it("lands directly on desktop Breaks tab with country filter when mode=breaks&country=FR is in hash", async () => {
        window.location.hash = "#countries=LV,DE&mode=breaks&country=FR";

        render(
            <LanguageProvider>
                <MemoryRouter initialEntries={["/PublicHolidays/Holidays#countries=LV,DE&mode=breaks&country=FR"]}>
                    <Holidays />
                </MemoryRouter>
            </LanguageProvider>,
        );

        const nav = screen.getByRole("navigation", { name: TRANSLATIONS.en.breakaway.calendarViewAria });
        const breaksTab = within(nav).getByRole("button", { name: TRANSLATIONS.en.breakaway.breaks });
        expect(breaksTab).toHaveAttribute("aria-current", "page");

        const countryFilters = await screen.findByRole("group", { name: TRANSLATIONS.en.breakaway.filterByCountryAria });
        const frPill = within(countryFilters).getByRole("button", { name: "France" });
        expect(frPill).toHaveAttribute("aria-pressed", "true");

        await waitFor(() => {
            expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(/France in 2026/);
        });
    });
});
