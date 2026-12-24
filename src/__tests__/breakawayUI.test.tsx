import "@testing-library/jest-dom";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

let mockSearchParams = new URLSearchParams();
jest.mock("react-router", () => ({
    useNavigate: () => jest.fn(),
    useSearchParams: () => [mockSearchParams],
    useInRouterContext: () => false,
}));

import { Holidays } from "../Holidays.tsx";
import { DesktopMonthView } from "../components/Breakaway/desktop/DesktopMonthView.tsx";
import { DesktopShell } from "../components/Breakaway/desktop/DesktopShell.tsx";
import { DesktopYearView } from "../components/Breakaway/desktop/DesktopYearView.tsx";
import { RightDetailPanel } from "../components/Breakaway/desktop/RightDetailPanel.tsx";
import { HolidayDetailSheet } from "../components/Breakaway/mobile/HolidayDetailSheet.tsx";
import { MobileMonthView } from "../components/Breakaway/mobile/MobileMonthView.tsx";
import { MobileYearView } from "../components/Breakaway/mobile/MobileYearView.tsx";
import { holidays_DE } from "../data/holidays_v2/DE.ts";
import { holidays_LV } from "../data/holidays_v2/LV.ts";
import {
    BREAKAWAY_THEME_KEY,
    useBreakawaySettings,
} from "../hooks/useBreakawaySettings.ts";
import { LanguageProvider } from "../i18n/LanguageContext.tsx";
import { setStoredLanguage } from "../i18n/languageStore.ts";
import { DEFAULT_LANGUAGE, LANGUAGE_STORAGE_KEY } from "../i18n/locales/index.ts";
import type { CalendarEvent } from "../types/index.ts";
import {
    computeBreaksForYear,
    computeSchoolHolidayBarsForWeek,
} from "../utils/breakPlanner.ts";
import { convertEvents } from "../utils/convertEvents.ts";
import { UTCDate } from "../utils/UTCDate.ts";

function installViewportMock(width: number, prefersDark = false) {
    Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: width,
    });
    window.matchMedia = jest.fn().mockImplementation((query: string) => {
        let matches = false;
        if (query.includes("max-width: 767px")) {
            matches = width <= 767;
        } else if (query.includes("prefers-color-scheme: dark")) {
            matches = prefersDark;
        }
        return {
            matches,
            media: query,
            onchange: null,
            addEventListener: jest.fn(),
            removeEventListener: jest.fn(),
            addListener: jest.fn(),
            removeListener: jest.fn(),
            dispatchEvent: jest.fn(),
        };
    });
}

describe("Breakaway v2 UI interactions", () => {
    const origScrollIntoView = HTMLElement.prototype.scrollIntoView;
    const origScrollTo = window.scrollTo;
    const origResizeObserver = globalThis.ResizeObserver;

    beforeAll(() => {
        HTMLElement.prototype.scrollIntoView = jest.fn();
        window.scrollTo = jest.fn();
        globalThis.ResizeObserver = class {
            observe = jest.fn();
            unobserve = jest.fn();
            disconnect = jest.fn();
        };
    });

    afterAll(() => {
        HTMLElement.prototype.scrollIntoView = origScrollIntoView;
        window.scrollTo = origScrollTo;
        globalThis.ResizeObserver = origResizeObserver;
    });

    beforeEach(() => {
        window.localStorage.clear();
        window.sessionStorage.clear();
        window.location.hash = "";
        setStoredLanguage(DEFAULT_LANGUAGE);
        document.documentElement.removeAttribute("data-theme");
        document.documentElement.lang = "en";
        mockSearchParams = new URLSearchParams();
    });

    afterEach(() => {
        cleanup();
        window.localStorage.clear();
        window.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
        window.location.hash = "";
    });

    describe("Desktop view (>= 1280px)", () => {
        beforeEach(() => {
            installViewportMock(1280);
            window.location.hash = "date=2025-05-01&countries=LV";
        });

        it("switches between Year, Month, and Breaks views", async () => {
            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            await screen.findByRole("button", { name: /Remove Latvia/i });

            const yearBtn = screen.getByRole("button", { name: "Year" });
            const monthBtn = screen.getByRole("button", { name: "Month" });
            const breaksBtn = screen.getByRole("button", { name: "Breaks" });

            expect(yearBtn).toHaveAttribute("aria-current", "page");
            expect(screen.getByRole("grid", { name: "2025 12-month calendar grid" })).toBeInTheDocument();

            fireEvent.click(monthBtn);
            expect(monthBtn).toHaveAttribute("aria-current", "page");
            expect(screen.getByRole("grid", { name: "May 2025 calendar" })).toBeInTheDocument();

            fireEvent.click(breaksBtn);
            expect(breaksBtn).toHaveAttribute("aria-current", "page");
            expect(screen.getByRole("region", { name: "2025 long weekend breaks" })).toBeInTheDocument();

            fireEvent.click(yearBtn);
            expect(yearBtn).toHaveAttribute("aria-current", "page");
        });

        it("toggles all 5 sidebar layer switches and persists them", async () => {
            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            await screen.findByRole("button", { name: /Remove Latvia/i });

            const layerSpecs = [
                { name: "Public holidays", key: "publicHolidays", initial: "true", next: "false" },
                { name: "School holidays", key: "schoolHolidays", initial: "true", next: "false" },
                { name: "Long weekends", key: "longWeekends", initial: "true", next: "false" },
                { name: "Bridge-day suggestions", key: "bridgeDays", initial: "true", next: "false" },
            ] as const;

            for (const spec of layerSpecs) {
                const sw = screen.getByRole("switch", { name: spec.name });
                expect(sw).toHaveAttribute("aria-checked", spec.initial);
                fireEvent.click(sw);
                expect(sw).toHaveAttribute("aria-checked", spec.next);
            }

            const persisted = JSON.parse(window.localStorage.getItem("breakaway_layers") || "{}");
            expect(persisted).toEqual({
                publicHolidays: false,
                schoolHolidays: false,
                longWeekends: false,
                bridgeDays: false,
                otherCountries: true,
            });
        });

        it("opens SearchModal with Cmd+K and AddCountryModal from sidebar", async () => {
            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            await screen.findByRole("button", { name: /Remove Latvia/i });

            // Open SearchModal via Cmd+K
            fireEvent.keyDown(window, { key: "k", metaKey: true });
            const searchDialog = screen.getByRole("dialog");
            expect(
                within(searchDialog).getByRole("heading", { name: /Search 2025 Holidays/i }),
            ).toBeInTheDocument();

            const searchInput = within(searchDialog).getByLabelText("Search holidays and school breaks");
            fireEvent.change(searchInput, { target: { value: "Proclamation" } });
            await waitFor(() => {
                expect(within(searchDialog).getByText("Republic of Latvia Proclamation Day")).toBeInTheDocument();
            });

            fireEvent.click(within(searchDialog).getByRole("button", { name: "Close search dialog" }));
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

            // Open AddCountryModal via "+ Add country"
            fireEvent.click(screen.getByRole("button", { name: /\+ Add country/i }));
            const countryDialog = screen.getByRole("dialog");
            expect(within(countryDialog).getByRole("heading", { name: "Add Countries" })).toBeInTheDocument();

            const countrySearch = within(countryDialog).getByLabelText("Search countries");
            fireEvent.change(countrySearch, { target: { value: "Germany" } });
            const germanySwitch = within(countryDialog).getByRole("switch", { name: /^Germany\b/i });
            expect(germanySwitch).not.toHaveTextContent("(DE)");
            expect(germanySwitch).toHaveAttribute("aria-checked", "false");
            fireEvent.click(germanySwitch);

            fireEvent.click(within(countryDialog).getByRole("button", { name: "Done" }));
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
            await screen.findByRole("button", { name: /Remove Germany/i });
        });

        it("opens SettingsModal and updates Week starts on (Sun) and Theme (Dark)", async () => {
            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            await screen.findByRole("button", { name: /Remove Latvia/i });

            fireEvent.click(screen.getByRole("button", { name: "Open settings" }));
            const settingsDialog = screen.getByRole("dialog");
            expect(within(settingsDialog).getByRole("heading", { name: "Settings" })).toBeInTheDocument();

            fireEvent.click(within(settingsDialog).getByRole("button", { name: "Sun" }));
            expect(window.localStorage.getItem("breakaway_week_start")).toBe("sun");

            fireEvent.click(within(settingsDialog).getByRole("radio", { name: "Dark" }));
            expect(window.localStorage.getItem(BREAKAWAY_THEME_KEY)).toBe("dark");
            expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

            fireEvent.click(within(settingsDialog).getByRole("button", { name: "Done" }));
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

            // Switch to Month view and confirm Sunday is the first column header
            fireEvent.click(screen.getByRole("button", { name: "Month" }));
            const headers = screen.getAllByRole("columnheader");
            expect(headers[0]).toHaveTextContent("SU");
        });
    });

    describe("Mobile view (< 768px)", () => {
        beforeEach(() => {
            installViewportMock(390);
            window.location.hash = "date=2025-05-01&countries=LV";
        });

        it("switches between all 5 bottom tabs (Calendar, Breaks, Countries, Settings, Info)", async () => {
            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            const nav = screen.getByRole("navigation", { name: "Primary" });
            const calendarTab = within(nav).getByRole("button", { name: "Calendar" });
            const breaksTab = within(nav).getByRole("button", { name: "Breaks" });
            const countriesTab = within(nav).getByRole("button", { name: "Countries" });
            const settingsTab = within(nav).getByRole("button", { name: "Settings" });
            const infoTab = within(nav).getByRole("button", { name: "Info" });

            expect(calendarTab).toHaveAttribute("aria-current", "page");
            expect(screen.getByRole("region", { name: "2025 12-month calendar overview" })).toBeInTheDocument();

            fireEvent.click(breaksTab);
            expect(breaksTab).toHaveAttribute("aria-current", "page");
            expect(screen.getByRole("heading", { name: "Breaks" })).toBeInTheDocument();

            fireEvent.click(countriesTab);
            expect(countriesTab).toHaveAttribute("aria-current", "page");
            expect(screen.getByRole("heading", { name: "My countries" })).toBeInTheDocument();

            fireEvent.click(settingsTab);
            expect(settingsTab).toHaveAttribute("aria-current", "page");
            expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();

            fireEvent.click(infoTab);
            expect(infoTab).toHaveAttribute("aria-current", "page");
            expect(screen.getByRole("heading", { level: 2, name: /International Holiday Planning/i })).toBeInTheDocument();

            fireEvent.click(screen.getByRole("button", { name: /Back to Calendar/i }));
            expect(calendarTab).toHaveAttribute("aria-current", "page");
            expect(screen.getByRole("region", { name: "2025 12-month calendar overview" })).toBeInTheDocument();
        });

        it("opens LayersFilterSheet and applies layer changes immediately", async () => {
            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            fireEvent.click(screen.getByRole("button", { name: "Layers and filters" }));
            const sheet = screen.getByRole("dialog");
            expect(within(sheet).getByRole("heading", { name: "Layers & Filters" })).toBeInTheDocument();
            expect(within(sheet).queryByRole("button", { name: /apply filters/i })).toBeNull();

            const lwSwitch = within(sheet).getByRole("switch", { name: "Long weekends layer" });
            expect(lwSwitch).toHaveAttribute("aria-checked", "true");
            fireEvent.click(lwSwitch);
            expect(lwSwitch).toHaveAttribute("aria-checked", "false");

            const persisted = JSON.parse(window.localStorage.getItem("breakaway_layers") || "{}");
            expect(persisted.longWeekends).toBe(false);

            fireEvent.click(within(sheet).getByRole("button", { name: "Reset all" }));
            expect(lwSwitch).toHaveAttribute("aria-checked", "true");
            const resetPersisted = JSON.parse(window.localStorage.getItem("breakaway_layers") || "{}");
            expect(resetPersisted.longWeekends).toBe(true);

            fireEvent.click(within(sheet).getByRole("button", { name: "Close layers and filters" }));
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        });

        it("toggles a country in the Countries tab", async () => {
            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            const nav = screen.getByRole("navigation", { name: "Primary" });
            fireEvent.click(within(nav).getByRole("button", { name: "Countries" }));

            const searchInput = screen.getByLabelText("Search countries or school regions");
            fireEvent.change(searchInput, { target: { value: "Germany" } });

            const germanyToggle = screen.getByRole("switch", { name: "Toggle Germany calendar" });
            expect(germanyToggle).toHaveAttribute("aria-checked", "false");

            fireEvent.click(germanyToggle);
            await waitFor(() => {
                expect(screen.getByRole("switch", { name: "Toggle Germany calendar" })).toHaveAttribute(
                    "aria-checked",
                    "true",
                );
            });
            expect(screen.getByText(/2(\/\d+)? selected/)).toBeInTheDocument();
        });

        it("renders and dismisses the MobileYearView region banner and opens Countries on Manage", async () => {
            window.location.hash = "date=2027-05-01&countries=DE,FR";
            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            await screen.findByText(/Germany detected \(\+1 added\)/i);
            fireEvent.click(screen.getByRole("button", { name: /Manage/i }));
            expect(screen.getByRole("heading", { name: "My countries" })).toBeInTheDocument();

            const nav = screen.getByRole("navigation", { name: "Primary" });
            fireEvent.click(within(nav).getByRole("button", { name: "Calendar" }));

            const dismissBtn = await screen.findByRole("button", { name: "Dismiss region banner" });
            fireEvent.click(dismissBtn);
            expect(screen.queryByText(/Germany detected/i)).not.toBeInTheDocument();
            expect(window.localStorage.getItem("breakaway_region_banner_dismissed")).toBe("1");
        });

        it("changes the year via the mobile year select and updates the displayed year", async () => {
            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            expect(screen.getByRole("region", { name: "2025 12-month calendar overview" })).toBeInTheDocument();
            const yearSelect = screen.getByLabelText("Select Year");
            expect(yearSelect).toHaveValue("2025");

            fireEvent.change(yearSelect, { target: { value: "2026" } });

            await waitFor(() => {
                expect(screen.getByRole("region", { name: "2026 12-month calendar overview" })).toBeInTheDocument();
            });
            expect(screen.getByLabelText("Select Year")).toHaveValue("2026");
            expect(screen.getByRole("combobox", { name: "Select Year" }).previousElementSibling).toHaveTextContent(
                "2026 ▾",
            );
        });
    });

    describe("Single-country Breaks & Month bridge pills", () => {
        it("Desktop Breaks shows no All countries pill, defaults to primaryCountry, and switches country cleanly", async () => {
            installViewportMock(1280);
            window.location.hash = "date=2027-05-01&countries=DE,FR&mode=breaks";

            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            const breaksRegion = await screen.findByRole("region", { name: "2027 long weekend breaks" });
            const countryGroup = within(breaksRegion).getByRole("group", { name: "Filter by country" });
            expect(within(countryGroup).queryByRole("button", { name: "All countries" })).not.toBeInTheDocument();
            expect(within(countryGroup).getByRole("button", { name: /Germany/i })).toHaveAttribute("aria-pressed", "true");

            let deCardTexts: string[] = [];
            await waitFor(() => {
                const heading = within(breaksRegion).getByRole("heading", { level: 3 });
                expect(heading.textContent).toMatch(/for Germany in 2027/i);
                const match = heading.textContent?.match(/^(\d+)\s+long/);
                expect(match).not.toBeNull();
                expect(Number(match?.[1])).toBeGreaterThan(0);
                // Only Germany breaks should be shown, and cards should not repeat country names
                const cards = within(breaksRegion).getAllByRole("article");
                expect(cards).toHaveLength(Number(match?.[1]));
                for (const card of cards) {
                    expect(within(card).queryByText(/France/)).not.toBeInTheDocument();
                    expect(within(card).queryByText(/Germany/)).not.toBeInTheDocument();
                }
                deCardTexts = cards.map((card) => card.textContent ?? "");
            });

            const frPill = within(countryGroup).getByRole("button", { name: /France/i });
            fireEvent.click(frPill);
            expect(window.location.hash).toContain("country=FR");

            await waitFor(() => {
                const heading = within(breaksRegion).getByRole("heading", { level: 3 });
                expect(heading.textContent).toMatch(/for France in 2027/i);
                const match = heading.textContent?.match(/^(\d+)\s+long/);
                expect(match).not.toBeNull();
                const bigNum = heading.parentElement?.nextElementSibling;
                expect(bigNum?.textContent).toBe(match?.[1]);
                expect(Number(match?.[1])).toBeGreaterThan(0);
                const cards = within(breaksRegion).getAllByRole("article");
                expect(cards).toHaveLength(Number(match?.[1]));
                for (const card of cards) {
                    expect(within(card).queryByText(/Germany/)).not.toBeInTheDocument();
                    expect(within(card).queryByText(/France/)).not.toBeInTheDocument();
                }
                const frCardTexts = cards.map((card) => card.textContent ?? "");
                expect(frCardTexts).not.toEqual(deCardTexts);
            });
        });

        it("Desktop Breaks updates BreaksAnalyticsPanel KPIs and monthly chart when switching country or length", async () => {
            installViewportMock(1280);
            window.location.hash = "date=2027-05-01&countries=DE,FR&mode=breaks";

            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            const breaksRegion = await screen.findByRole("region", { name: "2027 long weekend breaks" });
            const analyticsPanel = screen.getByRole("complementary", { name: "2027 break analytics" });

            const readKpiValue = (label: string) =>
                Number(within(analyticsPanel).getByText(label).previousElementSibling?.textContent);
            const readMonthBarValues = () =>
                ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map(
                    (m) => {
                        const col = analyticsPanel.querySelector(`[title^="${m}: "]`);
                        return Number(col?.querySelector("span")?.textContent ?? "0");
                    },
                );

            let deTotalDays = 0;
            await waitFor(() => {
                deTotalDays = readKpiValue("Total break days");
                expect(deTotalDays).toBeGreaterThan(0);
            });
            const deMonthly = readMonthBarValues();
            expect(deMonthly.reduce((sum, n) => sum + n, 0)).toBe(deTotalDays);

            // Click France country filter pill
            const countryGroup = within(breaksRegion).getByRole("group", { name: "Filter by country" });
            fireEvent.click(within(countryGroup).getByRole("button", { name: /France/i }));

            let frTotalDays = 0;
            await waitFor(() => {
                frTotalDays = readKpiValue("Total break days");
                expect(frTotalDays).toBeGreaterThan(0);
                expect(frTotalDays).not.toBe(deTotalDays);
            });
            const frMonthly = readMonthBarValues();
            expect(frMonthly.reduce((sum, n) => sum + n, 0)).toBe(frTotalDays);
            expect(frMonthly).not.toEqual(deMonthly);

            // Click "Needs bridge day" length filter pill while FR is selected
            const lengthGroup = within(breaksRegion).getByRole("group", { name: "Filter by break length" });
            fireEvent.click(within(lengthGroup).getByRole("button", { name: "Needs bridge day" }));

            await waitFor(() => {
                const frBridgeTotalDays = readKpiValue("Total break days");
                const frBridgePtoDays = readKpiValue("Bridge PTO days");
                expect(frBridgeTotalDays).toBeLessThan(frTotalDays);
                expect(frBridgePtoDays).toBeGreaterThan(0);
            });
        });

        it("Mobile Breaks shows no All countries pill, defaults to primaryCountry, and switches country cleanly", async () => {
            installViewportMock(390);
            window.location.hash = "date=2027-05-01&countries=DE,FR&mode=breaks";

            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            const countryGroup = await screen.findByRole("group", { name: "Country filters" });
            expect(within(countryGroup).queryByRole("button", { name: "All countries" })).not.toBeInTheDocument();
            expect(within(countryGroup).getByRole("button", { name: /Germany/i })).toHaveAttribute("aria-pressed", "true");

            let deCardTexts: string[] = [];
            await waitFor(() => {
                const heading = screen.getByRole("heading", { level: 3 });
                expect(heading.textContent).toMatch(/for Germany in 2027/i);
                const match = heading.textContent?.match(/^(\d+)\s+long/);
                expect(match).not.toBeNull();
                expect(Number(match?.[1])).toBeGreaterThan(0);
                const cards = screen.getAllByRole("article");
                expect(cards).toHaveLength(Number(match?.[1]));
                for (const card of cards) {
                    expect(within(card).queryByText(/France/)).not.toBeInTheDocument();
                    expect(within(card).queryByText(/Germany/)).not.toBeInTheDocument();
                }
                deCardTexts = cards.map((card) => card.textContent ?? "");
            });

            fireEvent.click(within(countryGroup).getByRole("button", { name: /France/i }));
            expect(window.location.hash).toContain("country=FR");

            await waitFor(() => {
                const heading = screen.getByRole("heading", { level: 3 });
                expect(heading.textContent).toMatch(/for France in 2027/i);
                const match = heading.textContent?.match(/^(\d+)\s+long/);
                expect(match).not.toBeNull();
                const cards = screen.getAllByRole("article");
                expect(cards).toHaveLength(Number(match?.[1]));
                for (const card of cards) {
                    expect(within(card).queryByText(/Germany/)).not.toBeInTheDocument();
                    expect(within(card).queryByText(/France/)).not.toBeInTheDocument();
                }
                const frCardTexts = cards.map((card) => card.textContent ?? "");
                expect(frCardTexts).not.toEqual(deCardTexts);
            });
        });

        it("Desktop Month renders holidayPills inside dBridgeBox when a bridge day also has a holiday pill", () => {
            const events: CalendarEvent[] = [
                {
                    date: "2027-05-06",
                    name: "Ascension Day",
                    localName: "Christi Himmelfahrt",
                    kind: "publicHoliday",
                    type: ["National holiday"],
                    country: "Germany",
                    countryCode: "DE",
                },
                {
                    date: "2027-05-07",
                    name: "Secondary Holiday",
                    localName: "Secondary Holiday",
                    kind: "publicHoliday",
                    type: ["National holiday"],
                    country: "France",
                    countryCode: "FR",
                },
            ];

            const Harness: React.FC = () => {
                const baseSettings = useBreakawaySettings(["DE", "FR"]);
                const settings = {
                    ...baseSettings,
                    layers: {
                        ...baseSettings.layers,
                        longWeekends: true,
                        bridgeDays: true,
                    },
                };
                const breakPlan = computeBreaksForYear(
                    2027,
                    events,
                    ["DE", "FR"],
                    "DE",
                    settings.countrySubregions,
                    { includeBridges: true },
                );
                return (
                    <LanguageProvider>
                        <DesktopMonthView
                            currentDate={new UTCDate("2027-05-01")}
                            holidaysData={events}
                            selectedCountries={["DE", "FR"]}
                            settings={settings}
                            breakPlan={breakPlan}
                            selectedDateStr="2027-05-06"
                            onSelectDate={jest.fn()}
                        />
                    </LanguageProvider>
                );
            };

            render(<Harness />);
            const bridgeCell = screen.getByRole("gridcell", { name: "2027-05-07" });
            const bridgeBadge = within(bridgeCell).getByText("+1 bridge");
            const holidayText = within(bridgeCell).getByText("Secondary Holiday");

            // Holiday pill is nested inside the same bridge box container as +1 bridge, not directly under the gridcell
            const bridgeBox = bridgeBadge.parentElement;
            expect(bridgeBox).not.toBe(bridgeCell);
            expect(bridgeBox?.contains(holidayText)).toBe(true);
        });
    });

    describe("School holidays rendering, layer legend visibility, and LeftSidebar country persistence", () => {
        it("renders LV 2026 school holiday bars in DesktopMonthView, DesktopYearView, MobileMonthView, and MobileYearView when schoolHolidays is true and hides them when false", () => {
            const lvEvents = convertEvents([holidays_LV]);
            const breakPlan = computeBreaksForYear(
                2026,
                lvEvents,
                ["LV"],
                "LV",
                {},
                { includeBridges: true },
            );

            const AllViewsHarness: React.FC<{ schoolHolidays: boolean; monthStr: "2026-03-01" | "2026-06-01" | "2026-12-01" }> = ({
                schoolHolidays,
                monthStr,
            }) => {
                const settings = useBreakawaySettings(["LV"]);
                const customSettings = {
                    ...settings,
                    layers: {
                        ...settings.layers,
                        schoolHolidays,
                    },
                };
                const targetDate = new UTCDate(monthStr);
                return (
                    <LanguageProvider>
                        <div data-testid="desktop-month">
                            <DesktopMonthView
                                currentDate={targetDate}
                                holidaysData={lvEvents}
                                selectedCountries={["LV"]}
                                settings={customSettings}
                                breakPlan={breakPlan}
                                selectedDateStr={monthStr}
                                onSelectDate={jest.fn()}
                            />
                        </div>
                        <div data-testid="desktop-year">
                            <DesktopYearView
                                currentDate={targetDate}
                                holidaysData={lvEvents}
                                selectedCountries={["LV"]}
                                settings={customSettings}
                                breakPlan={breakPlan}
                                selectedDateStr={monthStr}
                                onSelectDate={jest.fn()}
                                onOpenMonth={jest.fn()}
                            />
                        </div>
                        <div data-testid="mobile-month">
                            <MobileMonthView
                                currentDate={targetDate}
                                holidaysData={lvEvents}
                                selectedCountries={["LV"]}
                                primaryCountry="LV"
                                countrySubregions={customSettings.countrySubregions}
                                weekStart={customSettings.weekStart}
                                layers={customSettings.layers}
                                onBackToYear={jest.fn()}
                                onNavigateMonth={jest.fn()}
                                onToday={jest.fn()}
                                onOpenSearch={jest.fn()}
                                onOpenLayers={jest.fn()}
                                onOpenCountries={jest.fn()}
                                onSelectDate={jest.fn()}
                            />
                        </div>
                        <div data-testid="mobile-year">
                            <MobileYearView
                                currentDate={targetDate}
                                holidaysData={lvEvents}
                                selectedCountries={["LV"]}
                                primaryCountry="LV"
                                countrySubregions={customSettings.countrySubregions}
                                weekStart={customSettings.weekStart}
                                layers={customSettings.layers}
                                onYearChange={jest.fn()}
                                onSelectMonth={jest.fn()}
                                onSwitchToMonth={jest.fn()}
                                onToday={jest.fn()}
                                onOpenSearch={jest.fn()}
                                onOpenLayers={jest.fn()}
                                onOpenCountries={jest.fn()}
                            />
                        </div>
                    </LanguageProvider>
                );
            };

            const { rerender } = render(<AllViewsHarness schoolHolidays={true} monthStr="2026-03-01" />);

            // March 2026 has LV Spring holidays (Mar 9-15)
            expect(within(screen.getByTestId("desktop-month")).getAllByTitle(/Spring holidays · Latvia/i).length).toBeGreaterThan(0);
            expect(screen.getByTestId("desktop-year").querySelectorAll("span[aria-hidden=\"true\"][style*=\"background\"]").length).toBeGreaterThan(0);
            expect(screen.getByTestId("mobile-month").querySelectorAll("[style*=\"--bar-color\"]").length).toBeGreaterThan(0);
            expect(screen.getByTestId("mobile-year").querySelectorAll("span[aria-hidden=\"true\"][style*=\"background\"]").length).toBeGreaterThan(0);

            // June 2026 & December 2026 also render LV school holiday bars
            rerender(<AllViewsHarness schoolHolidays={true} monthStr="2026-06-01" />);
            expect(within(screen.getByTestId("desktop-month")).getAllByTitle(/Summer holidays · Latvia/i).length).toBeGreaterThan(0);
            expect(screen.getByTestId("mobile-month").querySelectorAll("[style*=\"--bar-color\"]").length).toBeGreaterThan(0);

            rerender(<AllViewsHarness schoolHolidays={true} monthStr="2026-12-01" />);
            expect(within(screen.getByTestId("desktop-month")).getAllByTitle(/Winter holidays · Latvia/i).length).toBeGreaterThan(0);
            expect(screen.getByTestId("mobile-month").querySelectorAll("[style*=\"--bar-color\"]").length).toBeGreaterThan(0);

            // Disappear everywhere when schoolHolidays is false
            rerender(<AllViewsHarness schoolHolidays={false} monthStr="2026-03-01" />);
            expect(within(screen.getByTestId("desktop-month")).queryByTitle(/Spring holidays · Latvia/i)).not.toBeInTheDocument();
            expect(screen.getByTestId("desktop-year").querySelectorAll("span[aria-hidden=\"true\"][style*=\"background\"]")).toHaveLength(0);
            expect(screen.getByTestId("mobile-month").querySelectorAll("[style*=\"--bar-color\"]")).toHaveLength(0);
            expect(screen.getByTestId("mobile-year").querySelectorAll("span[aria-hidden=\"true\"][style*=\"background\"]")).toHaveLength(0);
        });

        it("collapses DE school holiday case variants in computeSchoolHolidayBarsForWeek so LV remains visible alongside DE in 2026", () => {
            const combinedEvents = convertEvents([holidays_DE, holidays_LV]);
            const decWeek = Array.from({ length: 7 }, (_, i) => new UTCDate(`2026-12-${21 + i}`));
            const bars = computeSchoolHolidayBarsForWeek(decWeek, combinedEvents, ["DE", "LV"], {});

            const deBars = bars.filter((b) => b.countryCode === "DE");
            const lvBars = bars.filter((b) => b.countryCode === "LV");
            expect(deBars).toHaveLength(1);
            expect(lvBars).toHaveLength(1);
            expect(lvBars[0].trackIndex).toBe(1);
        });

        it("hides and shows legend chips, month public counts, and detail sections when toggling layers", async () => {
            installViewportMock(1280);
            window.location.hash = "date=2026-05-01&countries=LV";

            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            await screen.findByRole("button", { name: /Remove Latvia/i });

            // Year view initially shows all 4 legend chips
            expect(screen.getByText("Shared holiday")).toBeInTheDocument();
            expect(screen.getByText("School break")).toBeInTheDocument();
            expect(screen.getByText("Long weekend")).toBeInTheDocument();
            expect(screen.getByText("Bridge day")).toBeInTheDocument();

            // Select a long-weekend date in May 2026 (2026-05-01 is Friday -> May 1-3 long weekend)
            const may1Btns = await screen.findAllByRole("button", { name: "2026-05-01" });
            const may1Btn = may1Btns.find((btn) => !btn.hasAttribute("data-other-month"))!;
            fireEvent.click(may1Btn);
            await waitFor(() => {
                expect(screen.getByText("Long-Weekend Opportunity")).toBeInTheDocument();
            });
            expect(screen.getByText("School Holiday Status")).toBeInTheDocument();

            // Toggle all 4 layers off via sidebar switches
            fireEvent.click(screen.getByRole("switch", { name: "Public holidays" }));
            fireEvent.click(screen.getByRole("switch", { name: "School holidays" }));
            fireEvent.click(screen.getByRole("switch", { name: "Long weekends" }));
            fireEvent.click(screen.getByRole("switch", { name: "Bridge-day suggestions" }));

            // Year view legend chips and detail panel sections disappear
            expect(screen.queryByText("Shared holiday")).not.toBeInTheDocument();
            expect(screen.queryByText("School break")).not.toBeInTheDocument();
            expect(screen.queryByText("Long weekend")).not.toBeInTheDocument();
            expect(screen.queryByText("Bridge day")).not.toBeInTheDocument();
            expect(screen.queryByText("Long-Weekend Opportunity")).not.toBeInTheDocument();
            expect(screen.queryByText("School Holiday Status")).not.toBeInTheDocument();

            // Year view month count badges should be 0 when publicHolidays is false
            const yearGrid = screen.getByRole("grid", { name: "2026 12-month calendar grid" });
            const monthHeaders = within(yearGrid).getAllByRole("button", { name: /^Open .* 2026$/i });
            expect(monthHeaders).toHaveLength(12);
            monthHeaders.forEach((btn) => {
                expect(btn.querySelectorAll("span")[1]?.textContent).toBe("0");
            });

            // Switch to Month view: legend chips remain hidden
            fireEvent.click(screen.getByRole("button", { name: "Month" }));
            const mainPane = screen.getByRole("main");
            expect(within(mainPane).queryByText("Public holiday")).not.toBeInTheDocument();
            expect(within(mainPane).queryByText("School break bar")).not.toBeInTheDocument();
            expect(within(mainPane).queryByText("Long weekend")).not.toBeInTheDocument();
            expect(within(mainPane).queryByText("+1 bridge day")).not.toBeInTheDocument();

            // Re-enable Public holidays and School holidays -> Month legend chips appear again
            fireEvent.click(screen.getByRole("switch", { name: "Public holidays" }));
            fireEvent.click(screen.getByRole("switch", { name: "School holidays" }));
            expect(within(mainPane).getByText("Public holiday")).toBeInTheDocument();
            expect(within(mainPane).getByText("School break bar")).toBeInTheDocument();
            expect(within(mainPane).queryByText("Long weekend")).not.toBeInTheDocument();
            expect(within(mainPane).queryByText("+1 bridge day")).not.toBeInTheDocument();
        });

        it("hides MobileYearView, MobileMonthView, RightDetailPanel, and HolidayDetailSheet layer-dependent elements when layers are disabled", () => {
            const lvEvents = convertEvents([holidays_LV]);
            const breakPlan = computeBreaksForYear(
                2026,
                lvEvents,
                ["LV"],
                "LV",
                {},
                { includeBridges: true },
            );

            const MobileAndDetailHarness: React.FC<{
                layers: {
                    publicHolidays: boolean;
                    schoolHolidays: boolean;
                    longWeekends: boolean;
                    bridgeDays: boolean;
                    otherCountries: boolean;
                };
            }> = ({ layers }) => {
                const settings = useBreakawaySettings(["LV"]);
                const customSettings = { ...settings, layers };
                const may1 = new UTCDate("2026-05-01");
                const opp = breakPlan.breaks[0] ?? null;

                return (
                    <LanguageProvider>
                        <div data-testid="mob-year">
                            <MobileYearView
                                currentDate={may1}
                                holidaysData={lvEvents}
                                selectedCountries={["LV"]}
                                primaryCountry="LV"
                                countrySubregions={customSettings.countrySubregions}
                                weekStart="mon"
                                layers={layers}
                                onYearChange={jest.fn()}
                                onSelectMonth={jest.fn()}
                                onSwitchToMonth={jest.fn()}
                                onToday={jest.fn()}
                                onOpenSearch={jest.fn()}
                                onOpenLayers={jest.fn()}
                                onOpenCountries={jest.fn()}
                            />
                        </div>
                        <div data-testid="mob-month">
                            <MobileMonthView
                                currentDate={may1}
                                holidaysData={lvEvents}
                                selectedCountries={["LV"]}
                                primaryCountry="LV"
                                countrySubregions={customSettings.countrySubregions}
                                weekStart="mon"
                                layers={layers}
                                onBackToYear={jest.fn()}
                                onNavigateMonth={jest.fn()}
                                onToday={jest.fn()}
                                onOpenSearch={jest.fn()}
                                onOpenLayers={jest.fn()}
                                onOpenCountries={jest.fn()}
                                onSelectDate={jest.fn()}
                            />
                        </div>
                        <div data-testid="right-panel">
                            <RightDetailPanel
                                currentDate={may1}
                                selectedDateStr="2026-05-01"
                                holidaysData={lvEvents}
                                selectedCountries={["LV"]}
                                settings={customSettings}
                                breakPlan={breakPlan}
                                onSelectDate={jest.fn()}
                            />
                        </div>
                        <div data-testid="detail-sheet">
                            <HolidayDetailSheet
                                date="2026-05-01"
                                breakOpportunity={opp}
                                holidaysData={lvEvents}
                                selectedCountries={["LV"]}
                                countrySubregions={customSettings.countrySubregions}
                                showSchoolHolidays={layers.schoolHolidays}
                                showLongWeekends={layers.longWeekends}
                                onClose={jest.fn()}
                            />
                        </div>
                    </LanguageProvider>
                );
            };

            const { rerender } = render(
                <MobileAndDetailHarness
                    layers={{
                        publicHolidays: true,
                        schoolHolidays: true,
                        longWeekends: true,
                        bridgeDays: true,
                        otherCountries: true,
                    }}
                />,
            );

            const mobYearLegend = within(screen.getByTestId("mob-year")).getByLabelText("Year view legend");
            expect(mobYearLegend).toBeInTheDocument();
            expect(within(mobYearLegend).getByText("Long wknd")).toBeInTheDocument();
            expect(within(mobYearLegend).getByText("+1 Bridge")).toBeInTheDocument();
            expect(within(mobYearLegend).getByText("School bar")).toBeInTheDocument();
            const mobMonth = screen.getByTestId("mob-month");
            expect(within(mobMonth).getByText("4 days")).toBeInTheDocument();
            expect(within(mobMonth).getAllByText("Long wknd").length).toBeGreaterThan(0);
            expect(within(mobMonth).getAllByText("Public").length).toBeGreaterThan(0);
            expect(within(screen.getByTestId("right-panel")).getByText("Long-Weekend Opportunity")).toBeInTheDocument();
            expect(within(screen.getByTestId("right-panel")).getByText("School Holiday Status")).toBeInTheDocument();
            expect(within(screen.getByTestId("detail-sheet")).getByText("Long weekend opportunity")).toBeInTheDocument();
            expect(within(screen.getByTestId("detail-sheet")).getByText("School Holiday Status")).toBeInTheDocument();

            rerender(
                <MobileAndDetailHarness
                    layers={{
                        publicHolidays: false,
                        schoolHolidays: false,
                        longWeekends: false,
                        bridgeDays: false,
                        otherCountries: false,
                    }}
                />,
            );

            expect(within(screen.getByTestId("mob-year")).queryByLabelText("Year view legend")).not.toBeInTheDocument();
            expect(within(mobMonth).queryByText("4 days")).not.toBeInTheDocument();
            expect(within(mobMonth).queryByText("Long wknd")).not.toBeInTheDocument();
            expect(within(mobMonth).queryByText("Public")).not.toBeInTheDocument();
            expect(within(screen.getByTestId("right-panel")).queryByText("Long-Weekend Opportunity")).not.toBeInTheDocument();
            expect(within(screen.getByTestId("right-panel")).queryByText("School Holiday Status")).not.toBeInTheDocument();
            expect(within(screen.getByTestId("detail-sheet")).queryByText("Long weekend opportunity")).not.toBeInTheDocument();
            expect(within(screen.getByTestId("detail-sheet")).queryByText("School Holiday Status")).not.toBeInTheDocument();
        });

        it("keeps unchecked country visible in LeftSidebar until AddCountryModal or SettingsModal is opened and closed", async () => {
            installViewportMock(1280);
            window.location.hash = "date=2026-05-01&countries=LV,DE";

            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            const removeDeBtn = await screen.findByRole("button", { name: /Remove Germany/i });
            expect(removeDeBtn).toHaveAttribute("aria-pressed", "true");

            // Uncheck Germany in LeftSidebar -> stays visible in unchecked state
            fireEvent.click(removeDeBtn);
            const toggleDeBtn = await screen.findByRole("button", { name: /Toggle Germany/i });
            expect(toggleDeBtn).toBeInTheDocument();
            expect(toggleDeBtn).toHaveAttribute("aria-pressed", "false");
            expect(toggleDeBtn).toHaveTextContent("");
            expect(screen.getByText("Germany")).toBeInTheDocument();

            // Can re-enable it directly by clicking the unchecked checkbox
            fireEvent.click(toggleDeBtn);
            const recheckedDeBtn = await screen.findByRole("button", { name: /Remove Germany/i });
            expect(recheckedDeBtn).toHaveAttribute("aria-pressed", "true");

            // Uncheck again, then open and close AddCountryModal -> Germany is pruned from sidebar
            fireEvent.click(recheckedDeBtn);
            await screen.findByRole("button", { name: /Toggle Germany/i });

            fireEvent.click(screen.getByRole("button", { name: /\+ Add country/i }));
            const countryDialog = screen.getByRole("dialog");
            fireEvent.click(within(countryDialog).getByRole("button", { name: "Done" }));
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

            await waitFor(() => {
                expect(screen.queryByRole("button", { name: /Toggle Germany/i })).not.toBeInTheDocument();
                expect(screen.queryByRole("button", { name: /Remove Germany/i })).not.toBeInTheDocument();
            });
            expect(screen.queryByText("Germany")).not.toBeInTheDocument();

            // Also verify SettingsModal close syncs sidebarCountries
            const removeLvBtn = screen.getByRole("button", { name: /Remove Latvia/i });
            fireEvent.click(removeLvBtn);
            expect(await screen.findByRole("button", { name: /Toggle Latvia/i })).toBeInTheDocument();

            fireEvent.click(screen.getByRole("button", { name: "Open settings" }));
            const settingsDialog = screen.getByRole("dialog");
            fireEvent.click(within(settingsDialog).getByRole("button", { name: "Done" }));
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

            await waitFor(() => {
                expect(screen.queryByRole("button", { name: /Toggle Latvia/i })).not.toBeInTheDocument();
            });
        });

        it("renders only contiguous cross-month long-weekend other-month days in DesktopYearView for 2026 Latvia", async () => {
            installViewportMock(1280);
            window.location.hash = "mode=year&countries=LV&date=2026-01-01";

            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            await screen.findByRole("button", { name: /Remove Latvia/i });

            const janCard = screen.getByRole("button", { name: "Open January 2026" }).closest("article")!;
            const decCard = screen.getByRole("button", { name: "Open December 2026" }).closest("article")!;
            const marCard = screen.getByRole("button", { name: "Open March 2026" }).closest("article")!;
            const aprCard = screen.getByRole("button", { name: "Open April 2026" }).closest("article")!;

            await waitFor(() => {
                const dec31 = janCard.querySelector("[aria-label=\"2025-12-31\"][data-other-month=\"true\"]");
                expect(dec31).toBeInTheDocument();
            });

            expect(decCard.querySelector("[aria-label=\"2027-01-01\"][data-other-month=\"true\"]")).toBeInTheDocument();
            expect(decCard.querySelector("[aria-label=\"2027-01-02\"][data-other-month=\"true\"]")).toBeInTheDocument();
            expect(decCard.querySelector("[aria-label=\"2027-01-03\"][data-other-month=\"true\"]")).toBeInTheDocument();

            expect(marCard.querySelector("[aria-label=\"2026-04-03\"]")).not.toBeInTheDocument();
            expect(marCard.querySelector("[aria-label=\"2026-04-04\"]")).not.toBeInTheDocument();
            expect(marCard.querySelector("[aria-label=\"2026-04-05\"]")).not.toBeInTheDocument();

            expect(aprCard.querySelector("[aria-label=\"2026-05-01\"]")).not.toBeInTheDocument();
            expect(aprCard.querySelector("[aria-label=\"2026-05-02\"]")).not.toBeInTheDocument();
            expect(aprCard.querySelector("[aria-label=\"2026-05-03\"]")).not.toBeInTheDocument();
        });

        it("supports ArrowLeft, ArrowRight, and t keyboard shortcuts on DesktopShell and ignores them inside inputs", () => {
            installViewportMock(1280);
            const onDateChange = jest.fn();
            const onNavigateMonth = jest.fn();

            const ShellHarness: React.FC = () => {
                const settings = useBreakawaySettings(["LV"]);
                return (
                    <LanguageProvider>
                        <input aria-label="Sample input" />
                        <DesktopShell
                            currentDate={new UTCDate("2025-05-01")}
                            viewMode="month"
                            onViewModeChange={jest.fn()}
                            onDateChange={onDateChange}
                            onNavigateMonth={onNavigateMonth}
                            holidaysData={[]}
                            selectedCountries={["LV"]}
                            onToggleCountry={jest.fn()}
                            settings={settings}
                        />
                    </LanguageProvider>
                );
            };

            render(<ShellHarness />);

            fireEvent.keyDown(window, { key: "ArrowRight" });
            expect(onNavigateMonth).toHaveBeenCalledWith(1);

            fireEvent.keyDown(window, { key: "ArrowLeft" });
            expect(onNavigateMonth).toHaveBeenCalledWith(-1);

            fireEvent.keyDown(window, { key: "t" });
            expect(onDateChange).toHaveBeenCalledTimes(1);
            const todayArg = onDateChange.mock.calls[0][0] as UTCDate;
            expect(todayArg.isToday()).toBe(true);

            onNavigateMonth.mockClear();
            onDateChange.mockClear();

            const input = screen.getByLabelText("Sample input");
            fireEvent.keyDown(input, { key: "ArrowRight" });
            fireEvent.keyDown(input, { key: "ArrowLeft" });
            fireEvent.keyDown(input, { key: "t" });
            expect(onNavigateMonth).not.toHaveBeenCalled();
            expect(onDateChange).not.toHaveBeenCalled();
        });

        it("renders all distinct public holidays in DesktopMonthView tooltip on hover", () => {
            const multiHolidayEvents: CalendarEvent[] = [
                {
                    date: "2026-05-01",
                    name: "Spring Festival",
                    localName: "Spring Festival",
                    kind: "publicHoliday",
                    type: ["National holiday"],
                    country: "Latvia",
                    countryCode: "LV",
                },
                {
                    date: "2026-05-01",
                    name: "Workers Day",
                    localName: "Workers Day",
                    kind: "publicHoliday",
                    type: ["National holiday"],
                    country: "Germany",
                    countryCode: "DE",
                },
            ];
            const breakPlan = computeBreaksForYear(2026, multiHolidayEvents, ["LV", "DE"], "LV", {}, { includeBridges: true });

            const MonthTooltipHarness: React.FC = () => {
                const settings = useBreakawaySettings(["LV", "DE"]);
                return (
                    <LanguageProvider>
                        <DesktopMonthView
                            currentDate={new UTCDate("2026-05-01")}
                            holidaysData={multiHolidayEvents}
                            selectedCountries={["LV", "DE"]}
                            settings={settings}
                            breakPlan={breakPlan}
                            selectedDateStr="2026-05-01"
                            onSelectDate={jest.fn()}
                        />
                    </LanguageProvider>
                );
            };

            render(<MonthTooltipHarness />);

            const cell = screen.getByRole("gridcell", { name: "2026-05-01" });
            fireEvent.mouseEnter(cell);

            const tooltip = screen.getByRole("tooltip");
            expect(within(tooltip).getByText("Spring Festival · Latvia")).toBeInTheDocument();
            expect(within(tooltip).getByText("Workers Day · Germany")).toBeInTheDocument();
        });
    });
});
