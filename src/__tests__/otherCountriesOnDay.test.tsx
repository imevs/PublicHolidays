import { TextDecoder, TextEncoder } from "util";
if (typeof global.TextEncoder === "undefined") {
    global.TextEncoder = TextEncoder as unknown as typeof global.TextEncoder;
}
if (typeof global.TextDecoder === "undefined") {
    global.TextDecoder = TextDecoder as unknown as typeof global.TextDecoder;
}

import "@testing-library/jest-dom";
jest.mock("react-router", () => ({
    useNavigate: () => jest.fn(),
    useSearchParams: () => [new URLSearchParams()],
    useInRouterContext: () => false,
}));
import { countryNames, type CountryCode } from "../data/countryNames.ts";
import type { BreakawaySettingsResult } from "../hooks/useBreakawaySettings.ts";
import type { CalendarEvent, HolidayWithCountry, OtherEvent } from "../types/index.ts";
import type { BreakPlanResult } from "../utils/breakPlanner.ts";
import { type DateString, UTCDate } from "../utils/UTCDate.ts";

function makeHoliday(
    overrides: Partial<HolidayWithCountry> & {
        date: DateString;
        countryCode: CountryCode;
        name: string;
    },
): HolidayWithCountry {
    return {
        localName: overrides.name,
        kind: "publicHoliday",
        country: overrides.country ?? countryNames[overrides.countryCode],
        type: ["Public"],
        ...overrides,
    };
}

function makeSchoolHoliday(
    overrides: Partial<HolidayWithCountry> & {
        date: DateString;
        countryCode: CountryCode;
        name: string;
    },
): HolidayWithCountry {
    return makeHoliday({
        type: ["School Holiday"],
        ...overrides,
    });
}

function makeCustomEvent(date: DateString, name: string): OtherEvent {
    return {
        date,
        name,
        localName: name,
        kind: "other",
        icon: "★",
    };
}

function makeSettings(
    primaryCountry: CountryCode = "LV",
    showSchoolHolidays = true,
    showOtherCountries = true,
): BreakawaySettingsResult {
    const layers = {
        publicHolidays: true,
        schoolHolidays: showSchoolHolidays,
        longWeekends: true,
        bridgeDays: true,
        otherCountries: showOtherCountries,
    };
    return {
        themeMode: "light",
        resolvedTheme: "light",
        setThemeMode: jest.fn(),
        weekStart: "mon",
        setWeekStart: jest.fn(),
        defaultView: "year",
        setDefaultView: jest.fn(),
        layers,
        storedLayers: layers,
        setLayers: jest.fn(),
        toggleLayer: jest.fn(),
        setLayer: jest.fn(),
        primaryCountry,
        setPrimaryCountry: jest.fn(),
        countrySubregions: {},
        setCountrySubregion: jest.fn(),
        clearCountrySubregion: jest.fn(),
        getAvailableSubregions: jest.fn(() => []),
    };
}

function makeEmptyBreakPlan(): BreakPlanResult {
    return {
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
}

describe("otherCountriesOnDay", () => {
    const originalAppEdition = process.env.APP_EDITION;

    afterEach(async () => {
        const { cleanup } = await import("@testing-library/react/pure");
        cleanup();
        if (originalAppEdition === undefined) {
            delete process.env.APP_EDITION;
        } else {
            process.env.APP_EDITION = originalAppEdition;
        }
    });

    describe("otherCountriesOnDayUtils", () => {
        beforeEach(() => {
            jest.resetModules();
            process.env.APP_EDITION = "premium";
        });

        it("excludes selected countries and custom events, splits public vs school, and respects showSchoolHolidays", async () => {
            const { getOtherCountriesForContinentOnDate } = await import(
                "../components/Breakaway/otherCountriesOnDayUtils.ts"
            );

            const dateStr = "2026-05-01" as DateString;
            const events: CalendarEvent[] = [
                makeHoliday({ date: dateStr, countryCode: "LV", name: "Labour Day" }),
                makeHoliday({ date: dateStr, countryCode: "DE", name: "Labour Day" }),
                makeHoliday({ date: dateStr, countryCode: "FR", name: "Labour Day" }),
                makeSchoolHoliday({ date: dateStr, countryCode: "EE", name: "Spring Break" }),
                makeSchoolHoliday({ date: dateStr, countryCode: "LV", name: "Spring Break" }),
                makeCustomEvent(dateStr, "Team Offsite"),
                makeHoliday({ date: "2026-05-02", countryCode: "PL", name: "Flag Day" }),
                makeHoliday({ date: dateStr, countryCode: "JP", name: "Showa Day" }),
            ];

            const withSchool = getOtherCountriesForContinentOnDate(
                dateStr,
                "europe",
                events,
                ["LV"],
                true,
                "en",
            );

            expect(withSchool.publicHolidays.map((e) => e.countryCode)).toEqual(["FR", "DE"]);
            expect(withSchool.schoolHolidays.map((e) => e.countryCode)).toEqual(["EE"]);

            const withoutSchool = getOtherCountriesForContinentOnDate(
                dateStr,
                "europe",
                events,
                ["LV"],
                false,
                "en",
            );

            expect(withoutSchool.publicHolidays.map((e) => e.countryCode)).toEqual(["FR", "DE"]);
            expect(withoutSchool.schoolHolidays).toEqual([]);
        });

        it("detects regional-only vs nationwide holidays and sorts nationwide first then alphabetically", async () => {
            const { getOtherCountriesForContinentOnDate } = await import(
                "../components/Breakaway/otherCountriesOnDayUtils.ts"
            );

            const dateStr = "2026-06-04" as DateString;
            const events: CalendarEvent[] = [
                // Regional only with 2 subregions
                makeHoliday({
                    date: dateStr,
                    countryCode: "DE",
                    name: "Corpus Christi",
                    subregion: "DE-BY",
                }),
                makeHoliday({
                    date: dateStr,
                    countryCode: "DE",
                    name: "Corpus Christi",
                    subregion: "DE-BW",
                }),
                // Regional only with 1 subregion
                makeHoliday({
                    date: dateStr,
                    countryCode: "AT",
                    name: "Regional Day",
                    subregion: "AT-WI",
                }),
                // Mixed nationwide + regional => NOT regional only
                makeHoliday({
                    date: dateStr,
                    countryCode: "CH",
                    name: "Mixed Holiday",
                    subregion: "CH-ZH",
                }),
                makeHoliday({
                    date: dateStr,
                    countryCode: "CH",
                    name: "National Day",
                }),
                // Nationwide
                makeHoliday({
                    date: dateStr,
                    countryCode: "BE",
                    name: "Public Holiday",
                }),
            ];

            const result = getOtherCountriesForContinentOnDate(
                dateStr,
                "europe",
                events,
                ["LV"],
                true,
                "en",
            );

            // Nationwide first (Belgium, Switzerland), then regional (Austria, Germany)
            expect(result.publicHolidays.map((e) => e.countryCode)).toEqual([
                "BE",
                "CH",
                "AT",
                "DE",
            ]);
            expect(result.publicHolidays[0].isRegionalOnly).toBe(false);
            expect(result.publicHolidays[0].subregions).toEqual([]);
            expect(result.publicHolidays[1].isRegionalOnly).toBe(false);
            expect(result.publicHolidays[1].subregions).toEqual([]);
            expect(result.publicHolidays[2].isRegionalOnly).toBe(true);
            expect(result.publicHolidays[2].subregions).toEqual(["AT-WI"]);
            expect(result.publicHolidays[3].isRegionalOnly).toBe(true);
            expect(result.publicHolidays[3].subregions).toEqual(["DE-BY", "DE-BW"]);
        });

        it("orders primary country continent first in getSelectedContinents and checks loaded continents", async () => {
            const {
                getSelectedContinents,
                isContinentLoaded,
                inferLoadedContinents,
            } = await import("../components/Breakaway/otherCountriesOnDayUtils.ts");

            expect(getSelectedContinents(["LV", "JP", "US"], "JP")).toEqual([
                "asia",
                "europe",
                "northAmerica",
            ]);
            expect(getSelectedContinents(["DE", "FR"], "DE")).toEqual(["europe"]);

            const loaded = new Set(["europe-all", "asia"]);
            expect(isContinentLoaded("europe", loaded, 2026)).toBe(true);
            expect(isContinentLoaded("asia", loaded, 2026)).toBe(true);
            expect(isContinentLoaded("northAmerica", loaded, 2026)).toBe(false);

            const inferred = inferLoadedContinents(
                [makeHoliday({ date: "2026-01-01", countryCode: "JP", name: "New Year" })],
                ["LV"],
                2026,
            );
            expect(inferred.has("asia")).toBe(true);
            expect(inferred.has("europe-2026")).toBe(true);
        });
    });

    describe("premium edition components", () => {
        beforeEach(() => {
            jest.resetModules();
            process.env.APP_EDITION = "premium";
        });

        it("expands primary continent by default and starts second selected continent collapsed", async () => {
            const { render, screen, fireEvent } = await import("@testing-library/react/pure");
            const { OtherCountriesOnDay } = await import(
                "../components/Breakaway/OtherCountriesOnDay.tsx"
            );

            const dateStr = "2026-05-01" as DateString;
            const holidaysData: CalendarEvent[] = [
                makeHoliday({ date: dateStr, countryCode: "DE", name: "Labour Day" }),
                makeHoliday({ date: dateStr, countryCode: "KR", name: "Workers Day" }),
            ];

            render(
                <OtherCountriesOnDay
                    dateStr={dateStr}
                    year={2026}
                    holidaysData={holidaysData}
                    selectedCountries={["LV", "JP"]}
                    primaryCountry="LV"
                    showSchoolHolidays={true}
                    loadedContinents={new Set(["europe-2026", "asia"])}
                    onAddCountry={jest.fn()}
                />,
            );

            const europeToggle = screen.getByRole("button", { name: /Europe/ });
            const asiaToggle = screen.getByRole("button", { name: /Asia/ });

            expect(europeToggle).toHaveAttribute("aria-expanded", "true");
            expect(asiaToggle).toHaveAttribute("aria-expanded", "false");
            expect(screen.getByText("Germany")).toBeInTheDocument();
            expect(screen.queryByText("South Korea")).not.toBeInTheDocument();

            fireEvent.click(asiaToggle);
            expect(asiaToggle).toHaveAttribute("aria-expanded", "true");
            expect(screen.getByText("South Korea")).toBeInTheDocument();
        });

        it("respects showSchoolHolidays toggle and shows regional labels", async () => {
            const { render, screen } = await import("@testing-library/react/pure");
            const { OtherCountriesOnDay } = await import(
                "../components/Breakaway/OtherCountriesOnDay.tsx"
            );

            const dateStr = "2026-06-04" as DateString;
            const holidaysData: CalendarEvent[] = [
                makeHoliday({
                    date: dateStr,
                    countryCode: "DE",
                    name: "Corpus Christi",
                    subregion: "DE-BY",
                }),
                makeHoliday({
                    date: dateStr,
                    countryCode: "AT",
                    name: "Corpus Christi",
                    subregion: "AT-WI",
                }),
                makeHoliday({
                    date: dateStr,
                    countryCode: "AT",
                    name: "Corpus Christi",
                    subregion: "AT-TI",
                }),
                makeSchoolHoliday({
                    date: dateStr,
                    countryCode: "EE",
                    name: "Summer Break",
                }),
            ];

            const { rerender } = render(
                <OtherCountriesOnDay
                    dateStr={dateStr}
                    year={2026}
                    holidaysData={holidaysData}
                    selectedCountries={["LV"]}
                    primaryCountry="LV"
                    showSchoolHolidays={true}
                    loadedContinents={new Set(["europe-2026"])}
                    onAddCountry={jest.fn()}
                />,
            );

            expect(screen.getByText("Germany · Bavaria")).toBeInTheDocument();
            expect(screen.getByText("Austria · 2 regions")).toBeInTheDocument();
            expect(screen.getByText("Estonia")).toBeInTheDocument();

            rerender(
                <OtherCountriesOnDay
                    dateStr={dateStr}
                    year={2026}
                    holidaysData={holidaysData}
                    selectedCountries={["LV"]}
                    primaryCountry="LV"
                    showSchoolHolidays={false}
                    loadedContinents={new Set(["europe-2026"])}
                    onAddCountry={jest.fn()}
                />,
            );

            expect(screen.queryByText("Estonia")).not.toBeInTheDocument();
        });

        it("caps >6 countries with Show all (N), toggles Show less, and resets on date change", async () => {
            const { render, screen, fireEvent } = await import("@testing-library/react/pure");
            const { OtherCountriesOnDay } = await import(
                "../components/Breakaway/OtherCountriesOnDay.tsx"
            );

            const date1 = "2026-05-01" as DateString;
            const date2 = "2026-05-02" as DateString;
            const codes: CountryCode[] = ["AT", "BE", "DE", "EE", "ES", "FI", "FR", "IT"];
            const holidaysData: CalendarEvent[] = [
                ...codes.map((cc) => makeHoliday({ date: date1, countryCode: cc, name: "Labour Day" })),
                ...codes.map((cc) => makeHoliday({ date: date2, countryCode: cc, name: "Day Two" })),
            ];

            const { rerender } = render(
                <OtherCountriesOnDay
                    dateStr={date1}
                    year={2026}
                    holidaysData={holidaysData}
                    selectedCountries={["LV"]}
                    primaryCountry="LV"
                    showSchoolHolidays={false}
                    loadedContinents={new Set(["europe-2026"])}
                    onAddCountry={jest.fn()}
                />,
            );

            expect(screen.getByText("Austria")).toBeInTheDocument();
            expect(screen.queryByText("Italy")).not.toBeInTheDocument();

            const showAllBtn = screen.getByRole("button", { name: "Show all (8)" });
            fireEvent.click(showAllBtn);

            expect(screen.getByText("Italy")).toBeInTheDocument();
            expect(screen.getByRole("button", { name: "Show less" })).toBeInTheDocument();

            // Changing date resets showAll state
            rerender(
                <OtherCountriesOnDay
                    dateStr={date2}
                    year={2026}
                    holidaysData={holidaysData}
                    selectedCountries={["LV"]}
                    primaryCountry="LV"
                    showSchoolHolidays={false}
                    loadedContinents={new Set(["europe-2026"])}
                    onAddCountry={jest.fn()}
                />,
            );

            expect(screen.getByRole("button", { name: "Show all (8)" })).toBeInTheDocument();
            expect(screen.queryByText("Italy")).not.toBeInTheDocument();
        });

        it("calls onLoadContinent when clicking unloaded continent chip and shows Loading… while loading", async () => {
            const { render, screen, fireEvent } = await import("@testing-library/react/pure");
            const { OtherCountriesOnDay } = await import(
                "../components/Breakaway/OtherCountriesOnDay.tsx"
            );

            const onLoadContinent = jest.fn();
            const dateStr = "2026-05-01" as DateString;

            const { rerender } = render(
                <OtherCountriesOnDay
                    dateStr={dateStr}
                    year={2026}
                    holidaysData={[]}
                    selectedCountries={["LV"]}
                    primaryCountry="LV"
                    showSchoolHolidays={true}
                    loadedContinents={new Set(["europe-2026"])}
                    loadingContinents={new Set()}
                    onLoadContinent={onLoadContinent}
                    onAddCountry={jest.fn()}
                />,
            );

            const asiaChip = screen.getByRole("button", { name: "Asia" });
            fireEvent.click(asiaChip);
            expect(onLoadContinent).toHaveBeenCalledWith("asia");

            rerender(
                <OtherCountriesOnDay
                    dateStr={dateStr}
                    year={2026}
                    holidaysData={[]}
                    selectedCountries={["LV"]}
                    primaryCountry="LV"
                    showSchoolHolidays={true}
                    loadedContinents={new Set(["europe-2026"])}
                    loadingContinents={new Set(["asia"])}
                    onLoadContinent={onLoadContinent}
                    onAddCountry={jest.fn()}
                />,
            );

            expect(screen.getByText("Loading…")).toBeInTheDocument();

            rerender(
                <OtherCountriesOnDay
                    dateStr={dateStr}
                    year={2026}
                    holidaysData={[
                        makeHoliday({ date: dateStr, countryCode: "JP", name: "Golden Week" }),
                    ]}
                    selectedCountries={["LV"]}
                    primaryCountry="LV"
                    showSchoolHolidays={true}
                    loadedContinents={new Set(["europe-2026", "asia"])}
                    loadingContinents={new Set()}
                    onLoadContinent={onLoadContinent}
                    onAddCountry={jest.fn()}
                />,
            );

            expect(screen.getByText("Japan")).toBeInTheDocument();
        });

        it("renders in RightDetailPanel when isMonthView is true, calls onToggleCountry on + Add, and omits when isMonthView is false", async () => {
            const { render, screen, fireEvent } = await import("@testing-library/react/pure");
            const { RightDetailPanel } = await import(
                "../components/Breakaway/desktop/RightDetailPanel.tsx"
            );

            const dateStr = "2026-05-01" as DateString;
            const onToggleCountry = jest.fn();
            const holidaysData: CalendarEvent[] = [
                makeHoliday({ date: dateStr, countryCode: "LV", name: "Labour Day" }),
                makeHoliday({ date: dateStr, countryCode: "DE", name: "Labour Day" }),
            ];

            const { rerender } = render(
                <RightDetailPanel
                    currentDate={new UTCDate("2026-05-01")}
                    selectedDateStr={dateStr}
                    holidaysData={holidaysData}
                    selectedCountries={["LV"]}
                    settings={makeSettings("LV", true)}
                    breakPlan={makeEmptyBreakPlan()}
                    isMonthView={true}
                    onSelectDate={jest.fn()}
                    onToggleCountry={onToggleCountry}
                    loadedContinents={new Set(["europe-2026"])}
                />,
            );

            expect(screen.getByText("Other countries off on this day")).toBeInTheDocument();
            const addBtn = screen.getByRole("button", { name: "Add Germany to selected countries" });
            fireEvent.click(addBtn);
            expect(onToggleCountry).toHaveBeenCalledWith("DE");

            rerender(
                <RightDetailPanel
                    currentDate={new UTCDate("2026-05-01")}
                    selectedDateStr={dateStr}
                    holidaysData={holidaysData}
                    selectedCountries={["LV"]}
                    settings={makeSettings("LV", true)}
                    breakPlan={makeEmptyBreakPlan()}
                    isMonthView={false}
                    onSelectDate={jest.fn()}
                    onToggleCountry={onToggleCountry}
                    loadedContinents={new Set(["europe-2026"])}
                />,
            );

            expect(screen.queryByText("Other countries off on this day")).not.toBeInTheDocument();

            rerender(
                <RightDetailPanel
                    currentDate={new UTCDate("2026-05-01")}
                    selectedDateStr={dateStr}
                    holidaysData={holidaysData}
                    selectedCountries={["LV"]}
                    settings={makeSettings("LV", true, false)}
                    breakPlan={makeEmptyBreakPlan()}
                    isMonthView={true}
                    onSelectDate={jest.fn()}
                    onToggleCountry={onToggleCountry}
                    loadedContinents={new Set(["europe-2026"])}
                />,
            );

            expect(screen.queryByText("Other countries off on this day")).not.toBeInTheDocument();
        });

        it("renders in HolidayDetailSheet when isMonthView is true, calls onToggleCountry on + Add, and omits when isMonthView or showOtherCountries is false", async () => {
            const { render, screen, fireEvent } = await import("@testing-library/react/pure");
            const { HolidayDetailSheet } = await import(
                "../components/Breakaway/mobile/HolidayDetailSheet.tsx"
            );

            const dateStr = "2026-05-01" as DateString;
            const onToggleCountry = jest.fn();
            const holidaysData: CalendarEvent[] = [
                makeHoliday({ date: dateStr, countryCode: "LV", name: "Labour Day" }),
                makeHoliday({ date: dateStr, countryCode: "FR", name: "Labour Day" }),
            ];

            const { rerender } = render(
                <HolidayDetailSheet
                    date={dateStr}
                    holidaysData={holidaysData}
                    selectedCountries={["LV"]}
                    countrySubregions={{}}
                    showSchoolHolidays={true}
                    showLongWeekends={true}
                    isMonthView={true}
                    primaryCountry="LV"
                    onToggleCountry={onToggleCountry}
                    loadedContinents={new Set(["europe-2026"])}
                    onClose={jest.fn()}
                />,
            );

            expect(screen.getByText("Other countries off on this day")).toBeInTheDocument();
            const addBtn = screen.getByRole("button", { name: "Add France to selected countries" });
            fireEvent.click(addBtn);
            expect(onToggleCountry).toHaveBeenCalledWith("FR");

            rerender(
                <HolidayDetailSheet
                    date={dateStr}
                    holidaysData={holidaysData}
                    selectedCountries={["LV"]}
                    countrySubregions={{}}
                    showSchoolHolidays={true}
                    showLongWeekends={true}
                    showOtherCountries={false}
                    isMonthView={true}
                    primaryCountry="LV"
                    onToggleCountry={onToggleCountry}
                    loadedContinents={new Set(["europe-2026"])}
                    onClose={jest.fn()}
                />,
            );

            expect(screen.queryByText("Other countries off on this day")).not.toBeInTheDocument();

            rerender(
                <HolidayDetailSheet
                    date={dateStr}
                    holidaysData={holidaysData}
                    selectedCountries={["LV"]}
                    countrySubregions={{}}
                    showSchoolHolidays={true}
                    showLongWeekends={true}
                    showOtherCountries={true}
                    isMonthView={false}
                    primaryCountry="LV"
                    onToggleCountry={onToggleCountry}
                    loadedContinents={new Set(["europe-2026"])}
                    onClose={jest.fn()}
                />,
            );

            expect(screen.queryByText("Other countries off on this day")).not.toBeInTheDocument();
        });

        it("defaults DEFAULT_CALENDAR_LAYERS.otherCountries to true and toggles/persists it in useBreakawaySettings even in multi-country mode", async () => {
            const { renderHook, act } = await import("@testing-library/react/pure");
            const { DEFAULT_CALENDAR_LAYERS, useBreakawaySettings } = await import(
                "../hooks/useBreakawaySettings.ts"
            );

            window.localStorage.removeItem("breakaway_layers");
            expect(DEFAULT_CALENDAR_LAYERS.otherCountries).toBe(true);

            const { result, rerender } = renderHook(
                ({ countries }: { countries: readonly CountryCode[] }) =>
                    useBreakawaySettings(countries),
                { initialProps: { countries: ["LV"] as readonly CountryCode[] } },
            );

            expect(result.current.layers.otherCountries).toBe(true);

            act(() => {
                result.current.toggleLayer("otherCountries");
            });

            expect(result.current.layers.otherCountries).toBe(false);
            expect(
                JSON.parse(window.localStorage.getItem("breakaway_layers") || "{}").otherCountries,
            ).toBe(false);

            rerender({ countries: ["LV", "DE"] });
            expect(result.current.layers.otherCountries).toBe(false);

            act(() => {
                result.current.toggleLayer("otherCountries");
            });
            expect(result.current.layers.otherCountries).toBe(true);
            expect(
                JSON.parse(window.localStorage.getItem("breakaway_layers") || "{}").otherCountries,
            ).toBe(true);
        });

        it("renders Other countries layer switch in LeftSidebar, SettingsModal, and LayersFilterSheet and calls toggleLayer", async () => {
            const { render, screen, fireEvent } = await import("@testing-library/react/pure");
            const { LeftSidebar } = await import(
                "../components/Breakaway/desktop/LeftSidebar.tsx"
            );
            const { SettingsModal } = await import(
                "../components/Breakaway/desktop/SettingsModal.tsx"
            );
            const { LayersFilterSheet } = await import(
                "../components/Breakaway/mobile/LayersFilterSheet.tsx"
            );

            const settings = makeSettings("LV", true, true);
            const dateStr = "2026-05-01" as DateString;

            render(
                <LeftSidebar
                    currentDate={new UTCDate("2026-05-01")}
                    viewMode="month"
                    holidaysData={[]}
                    selectedCountries={["LV", "DE"]}
                    settings={settings}
                    breakPlan={makeEmptyBreakPlan()}
                    selectedDateStr={dateStr}
                    onSelectDate={jest.fn()}
                    onDateChange={jest.fn()}
                    onToggleCountry={jest.fn()}
                    onOpenAddCountry={jest.fn()}
                />,
            );

            const sidebarSwitch = screen.getByRole("switch", { name: "Other countries" });
            expect(sidebarSwitch).toHaveAttribute("aria-checked", "true");
            expect(sidebarSwitch).not.toBeDisabled();
            fireEvent.click(sidebarSwitch);
            expect(settings.toggleLayer).toHaveBeenCalledWith("otherCountries");

            const settingsForModal = makeSettings("LV", true, false);
            render(
                <SettingsModal
                    isOpen={true}
                    year={2026}
                    holidaysData={[]}
                    selectedCountries={["LV", "DE"]}
                    onToggleCountry={jest.fn()}
                    settings={settingsForModal}
                    onClose={jest.fn()}
                />,
            );

            fireEvent.click(screen.getByRole("tab", { name: "Appearance" }));
            const modalSwitches = screen.getAllByRole("switch", { name: "Other countries" });
            const modalSwitch = modalSwitches[modalSwitches.length - 1];
            expect(modalSwitch).toHaveAttribute("aria-checked", "false");
            expect(modalSwitch).not.toBeDisabled();
            fireEvent.click(modalSwitch);
            expect(settingsForModal.toggleLayer).toHaveBeenCalledWith("otherCountries");

            const onToggleLayerMobile = jest.fn();
            render(
                <LayersFilterSheet
                    isOpen={true}
                    layers={settings.layers}
                    selectedCountries={["LV"]}
                    primaryCountry="LV"
                    countrySubregions={{}}
                    onToggleLayer={onToggleLayerMobile}
                    onResetLayers={jest.fn()}
                    onToggleCountry={jest.fn()}
                    onClose={jest.fn()}
                />,
            );

            const mobileSwitch = screen.getByRole("switch", { name: "Toggle other countries layer" });
            expect(mobileSwitch).toHaveAttribute("aria-checked", "true");
            fireEvent.click(mobileSwitch);
            expect(onToggleLayerMobile).toHaveBeenCalledWith("otherCountries");
        });
    });

    describe("free edition enforcement", () => {
        beforeEach(() => {
            jest.resetModules();
            process.env.APP_EDITION = "free";
        });

        it("sets ALLOW_OTHER_COUNTRIES_ON_DAY to false and omits section and layer switches in free edition", async () => {
            const { render, screen, fireEvent } = await import("@testing-library/react/pure");
            const edition = await import("../config/edition.ts");
            const { RightDetailPanel } = await import(
                "../components/Breakaway/desktop/RightDetailPanel.tsx"
            );
            const { HolidayDetailSheet } = await import(
                "../components/Breakaway/mobile/HolidayDetailSheet.tsx"
            );
            const { LeftSidebar } = await import(
                "../components/Breakaway/desktop/LeftSidebar.tsx"
            );
            const { SettingsModal } = await import(
                "../components/Breakaway/desktop/SettingsModal.tsx"
            );
            const { LayersFilterSheet } = await import(
                "../components/Breakaway/mobile/LayersFilterSheet.tsx"
            );

            expect(edition.ALLOW_OTHER_COUNTRIES_ON_DAY).toBe(false);

            const dateStr = "2026-05-01" as DateString;
            const holidaysData: CalendarEvent[] = [
                makeHoliday({ date: dateStr, countryCode: "LV", name: "Labour Day" }),
                makeHoliday({ date: dateStr, countryCode: "DE", name: "Labour Day" }),
            ];
            const settings = makeSettings("LV", true, true);

            render(
                <RightDetailPanel
                    currentDate={new UTCDate("2026-05-01")}
                    selectedDateStr={dateStr}
                    holidaysData={holidaysData}
                    selectedCountries={["LV"]}
                    settings={settings}
                    breakPlan={makeEmptyBreakPlan()}
                    isMonthView={true}
                    onSelectDate={jest.fn()}
                    onToggleCountry={jest.fn()}
                    loadedContinents={new Set(["europe-2026"])}
                />,
            );

            expect(screen.queryByText("Other countries off on this day")).not.toBeInTheDocument();

            render(
                <HolidayDetailSheet
                    date={dateStr}
                    holidaysData={holidaysData}
                    selectedCountries={["LV"]}
                    countrySubregions={{}}
                    showSchoolHolidays={true}
                    showLongWeekends={true}
                    isMonthView={true}
                    primaryCountry="LV"
                    onToggleCountry={jest.fn()}
                    loadedContinents={new Set(["europe-2026"])}
                    onClose={jest.fn()}
                />,
            );

            expect(screen.queryByText("Other countries off on this day")).not.toBeInTheDocument();

            render(
                <LeftSidebar
                    currentDate={new UTCDate("2026-05-01")}
                    viewMode="month"
                    holidaysData={[]}
                    selectedCountries={["LV"]}
                    settings={settings}
                    breakPlan={makeEmptyBreakPlan()}
                    selectedDateStr={dateStr}
                    onSelectDate={jest.fn()}
                    onDateChange={jest.fn()}
                    onToggleCountry={jest.fn()}
                    onOpenAddCountry={jest.fn()}
                />,
            );

            render(
                <SettingsModal
                    isOpen={true}
                    year={2026}
                    holidaysData={[]}
                    selectedCountries={["LV"]}
                    onToggleCountry={jest.fn()}
                    settings={settings}
                    onClose={jest.fn()}
                />,
            );
            fireEvent.click(screen.getByRole("tab", { name: "Appearance" }));

            render(
                <LayersFilterSheet
                    isOpen={true}
                    layers={settings.layers}
                    selectedCountries={["LV"]}
                    primaryCountry="LV"
                    countrySubregions={{}}
                    onToggleLayer={jest.fn()}
                    onResetLayers={jest.fn()}
                    onToggleCountry={jest.fn()}
                    onClose={jest.fn()}
                />,
            );

            expect(screen.queryByRole("switch", { name: "Other countries" })).not.toBeInTheDocument();
            expect(
                screen.queryByRole("switch", { name: "Toggle other countries layer" }),
            ).not.toBeInTheDocument();
        });
    });
});
