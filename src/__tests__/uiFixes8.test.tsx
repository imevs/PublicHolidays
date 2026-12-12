import { type FC, useState } from "react";
import * as fs from "fs";
import * as path from "path";
import "@testing-library/jest-dom";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

let mockSearchParams = new URLSearchParams();
jest.mock("react-router", () => ({
    useNavigate: () => jest.fn(),
    useSearchParams: () => [mockSearchParams],
    useInRouterContext: () => false,
}));
jest.mock("../components/Breakaway/mobile/MobileShell.module.css", () => ({
    __esModule: true,
    default: new Proxy({}, { get: (_target, prop) => String(prop) }),
}));

const mockCaptureElementAsPng = jest.fn<Promise<void>, [HTMLElement, string]>(() => Promise.resolve());
jest.mock("../utils/saveCalendarImage.ts", () => ({
    captureElementAsPng: (el: HTMLElement, fileName: string) => mockCaptureElementAsPng(el, fileName),
}));

import { AnyEvents } from "../AnyEvents.tsx";
import { DesktopMonthView } from "../components/Breakaway/desktop/DesktopMonthView.tsx";
import { DesktopShell } from "../components/Breakaway/desktop/DesktopShell.tsx";
import { DesktopYearView } from "../components/Breakaway/desktop/DesktopYearView.tsx";
import { LayersFilterSheet } from "../components/Breakaway/mobile/LayersFilterSheet.tsx";
import { MobileCountriesView } from "../components/Breakaway/mobile/MobileCountriesView.tsx";
import { MobileMonthView } from "../components/Breakaway/mobile/MobileMonthView.tsx";
import { MobileShell } from "../components/Breakaway/mobile/MobileShell.tsx";
import { MobileYearView } from "../components/Breakaway/mobile/MobileYearView.tsx";
import { STORAGE_KEY } from "../consts.ts";
import { holidays_LV } from "../data/holidays_v2/LV.ts";
import { DEFAULT_CALENDAR_LAYERS, useBreakawaySettings } from "../hooks/useBreakawaySettings.ts";
import { LanguageProvider } from "../i18n/LanguageContext.tsx";
import { setStoredLanguage } from "../i18n/languageStore.ts";
import { DEFAULT_LANGUAGE, TRANSLATIONS } from "../i18n/locales/index.ts";
import type { CalendarMode } from "../types/index.ts";
import type { BreakPlanResult } from "../utils/breakPlanner.ts";
import { convertEvents } from "../utils/convertEvents.ts";
import { UTCDate } from "../utils/UTCDate.ts";

const EMPTY_PLAN: BreakPlanResult = {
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

function readCss(relPath: string): string {
    return fs.readFileSync(path.resolve(__dirname, "..", relPath), "utf8");
}

describe("8 UI/UX fixes verification", () => {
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
        mockSearchParams = new URLSearchParams();
        mockCaptureElementAsPng.mockClear();
        Object.defineProperty(window, "innerWidth", {
            configurable: true,
            writable: true,
            value: 1280,
        });
        window.matchMedia = jest.fn().mockImplementation((query: string) => ({
            matches: query.includes("max-width: 767px") ? window.innerWidth <= 767 : false,
            media: query,
            onchange: null,
            addEventListener: jest.fn(),
            removeEventListener: jest.fn(),
            addListener: jest.fn(),
            removeListener: jest.fn(),
            dispatchEvent: jest.fn(),
        }));
    });

    afterEach(() => {
        cleanup();
        jest.restoreAllMocks();
        window.localStorage.clear();
        window.location.hash = "";
    });

    it("1. Year planner CSS sets --planner-row-height >= 28px (30px) and compact print heights without clipping", () => {
        const css = readCss("components/Breakaway/desktop/DesktopYearPlannerView.module.css");
        const rowHeightMatch = css.match(/\.plannerTable\s*\{[^}]*--planner-row-height:\s*(\d+)px/s);
        expect(rowHeightMatch).not.toBeNull();
        expect(Number(rowHeightMatch?.[1])).toBeGreaterThanOrEqual(28);
        expect(Number(rowHeightMatch?.[1])).toBe(30);

        expect(css).toMatch(/\.plannerCellWithLabel\s*\{[^}]*line-height:\s*1\.15/s);
        expect(css).toMatch(/\.plannerEventLabel\s*\{[^}]*line-height:\s*1\.12/s);

        const printBlock = css.slice(css.indexOf("@media print"));
        const printRowHeightMatch = printBlock.match(/\.plannerTable\s*\{[^}]*--planner-row-height:\s*(\d+(?:\.\d+)?)px/s);
        expect(printRowHeightMatch).not.toBeNull();
        expect(Number(printRowHeightMatch?.[1])).toBeGreaterThanOrEqual(18);
        expect(Number(printRowHeightMatch?.[1])).toBe(18.5);
        expect(printBlock).toMatch(/\.plannerTable\[data-align-by-top="true"\]\s*\{[^}]*--planner-row-height:\s*22px/s);
        expect(printBlock).toMatch(/\.plannerCellWithLabel\s*\{[^}]*max-height:\s*var\(--planner-row-height\)/s);
    });

    it("2 & 3. Desktop Year and Month views render Save PNG and Print buttons and trigger captureElementAsPng / window.print", async () => {
        const printSpy = jest.spyOn(window, "print").mockImplementation(() => {});

        const DesktopHarness: FC<{ initialMode: "year" | "month" }> = ({ initialMode }) => {
            const [mode, setMode] = useState<"year" | "month">(initialMode);
            const [date, setDate] = useState(() => new UTCDate("2026-05-01"));
            const settings = useBreakawaySettings(["LV"]);
            return (
                <LanguageProvider>
                    <DesktopShell
                        currentDate={date}
                        viewMode={mode}
                        onViewModeChange={(nextMode) => {
                            if (nextMode === "year" || nextMode === "month") {
                                setMode(nextMode);
                            }
                        }}
                        onDateChange={setDate}
                        holidaysData={[]}
                        selectedCountries={["LV"]}
                        onToggleCountry={jest.fn()}
                        settings={settings}
                    />
                </LanguageProvider>
            );
        };

        render(<DesktopHarness initialMode="year" />);

        const savePngYearBtn = screen.getByRole("button", { name: "Save PNG" });
        const printYearBtn = screen.getByRole("button", { name: "Print" });
        expect(savePngYearBtn).toBeInTheDocument();
        expect(printYearBtn).toBeInTheDocument();
        expect(savePngYearBtn.closest("[data-html2canvas-ignore='true']")).not.toBeNull();
        expect(
            screen.getByText(TRANSLATIONS.en.breakaway.clickMonthToOpen).closest("[data-html2canvas-ignore='true']"),
        ).not.toBeNull();

        fireEvent.click(savePngYearBtn);
        await waitFor(() => {
            expect(mockCaptureElementAsPng).toHaveBeenCalledTimes(1);
        });
        expect(mockCaptureElementAsPng.mock.calls[0][0].id).toBe("desktop-calendar-export-container");
        expect(mockCaptureElementAsPng.mock.calls[0][1]).toBe("breakaway-calendar-2026.png");

        fireEvent.click(printYearBtn);
        expect(printSpy).toHaveBeenCalledTimes(1);

        // Switch to Month view
        fireEvent.click(screen.getByRole("button", { name: "Month" }));
        const savePngMonthBtn = screen.getByRole("button", { name: "Save PNG" });
        const printMonthBtn = screen.getByRole("button", { name: "Print" });

        fireEvent.click(savePngMonthBtn);
        await waitFor(() => {
            expect(mockCaptureElementAsPng).toHaveBeenCalledTimes(2);
        });
        expect(mockCaptureElementAsPng.mock.calls[1][0].id).toBe("desktop-calendar-export-container");
        expect(mockCaptureElementAsPng.mock.calls[1][1]).toBe("breakaway-calendar-2026-05.png");

        fireEvent.click(printMonthBtn);
        expect(printSpy).toHaveBeenCalledTimes(2);
    });

    it("4. Desktop Year & Month views include print-only headings and @media print CSS hides action buttons", () => {
        const Harness: FC = () => {
            const settings = useBreakawaySettings(["LV"]);
            const date = new UTCDate("2026-05-01");
            return (
                <LanguageProvider>
                    <div data-testid="year-wrap">
                        <DesktopYearView
                            currentDate={date}
                            holidaysData={[]}
                            selectedCountries={["LV"]}
                            settings={settings}
                            breakPlan={EMPTY_PLAN}
                            selectedDateStr="2026-05-01"
                            onSelectDate={jest.fn()}
                            onOpenMonth={jest.fn()}
                            onExportPng={jest.fn()}
                            onPrint={jest.fn()}
                        />
                    </div>
                    <div data-testid="month-wrap">
                        <DesktopMonthView
                            currentDate={date}
                            holidaysData={[]}
                            selectedCountries={["LV"]}
                            settings={settings}
                            breakPlan={EMPTY_PLAN}
                            selectedDateStr="2026-05-01"
                            onSelectDate={jest.fn()}
                            onExportPng={jest.fn()}
                            onPrint={jest.fn()}
                        />
                    </div>
                </LanguageProvider>
            );
        };

        render(<Harness />);

        expect(within(screen.getByTestId("year-wrap")).getByRole("heading", { level: 1, name: "2026" })).toBeInTheDocument();
        expect(within(screen.getByTestId("month-wrap")).getByRole("heading", { level: 1, name: "May 2026" })).toBeInTheDocument();

        const yearCss = readCss("components/Breakaway/desktop/DesktopYearView.module.css");
        const yearPrint = yearCss.slice(yearCss.indexOf("@media print"));
        expect(yearCss).toMatch(/\.printTitle\s*\{\s*display:\s*none;/);
        expect(yearPrint).toMatch(/\.printTitle\s*\{[^}]*display:\s*block;/s);
        expect(yearPrint).toContain(".viewActions");
        expect(yearPrint).toContain(".actionBtn");
        expect(yearPrint).toContain("display: none !important;");

        const monthCss = readCss("components/Breakaway/desktop/DesktopMonthView.module.css");
        const monthPrint = monthCss.slice(monthCss.indexOf("@media print"));
        expect(monthCss).toMatch(/\.printTitle\s*\{\s*display:\s*none;/);
        expect(monthPrint).toMatch(/\.printTitle\s*\{[^}]*display:\s*block;/s);
        expect(monthPrint).toContain(".viewActions");
        expect(monthPrint).toContain(".actionBtn");
        expect(monthPrint).toContain("display: none !important;");

        const mobShellCss = readCss("components/Breakaway/mobile/MobileShell.module.css");
        expect(mobShellCss.slice(mobShellCss.indexOf("@media print"))).toContain(".tabBar");
        const mobYearCss = readCss("components/Breakaway/mobile/MobileYearView.module.css");
        expect(mobYearCss.slice(mobYearCss.indexOf("@media print"))).toContain(".topNavGroup");
        const mobMonthCss = readCss("components/Breakaway/mobile/MobileMonthView.module.css");
        expect(mobMonthCss.slice(mobMonthCss.indexOf("@media print"))).toContain(".topNavGroup");
    });

    it("2 & 3 (mobile). Mobile Year and Month views render Save PNG button (and NOT Print) and trigger captureElementAsPng", async () => {
        Object.defineProperty(window, "innerWidth", {
            configurable: true,
            writable: true,
            value: 390,
        });
        const MobileHarness: FC = () => {
            const [mode, setMode] = useState<CalendarMode>("year");
            const [date, setDate] = useState(() => new UTCDate("2026-05-01"));
            const settings = useBreakawaySettings(["LV"]);
            return (
                <LanguageProvider>
                    <MobileShell
                        currentDate={date}
                        holidaysData={[]}
                        selectedCountries={["LV"]}
                        mode={mode}
                        settings={settings}
                        onDateChange={setDate}
                        onNavigateMonth={jest.fn()}
                        onModeChange={(m) => setMode(m)}
                        onToggleCountry={jest.fn()}
                    />
                </LanguageProvider>
            );
        };

        render(<MobileHarness />);

        const yearSavePngBtn = screen.getByRole("button", { name: "Save PNG" });
        expect(yearSavePngBtn).toBeInTheDocument();
        expect(yearSavePngBtn).toHaveAttribute("data-html2canvas-ignore", "true");
        expect(screen.queryByRole("button", { name: "Print" })).not.toBeInTheDocument();

        fireEvent.click(yearSavePngBtn);
        await waitFor(() => {
            expect(mockCaptureElementAsPng).toHaveBeenCalledTimes(1);
        });
        expect(mockCaptureElementAsPng.mock.calls[0][0].id).toBe("mobile-calendar-export-container");
        expect(mockCaptureElementAsPng.mock.calls[0][1]).toBe("breakaway-calendar-2026.png");

        // Switch to Month mode
        fireEvent.click(screen.getByRole("tab", { name: "Month" }));
        const monthSavePngBtn = screen.getByRole("button", { name: "Save PNG" });
        expect(monthSavePngBtn).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Print" })).not.toBeInTheDocument();

        fireEvent.click(monthSavePngBtn);
        await waitFor(() => {
            expect(mockCaptureElementAsPng).toHaveBeenCalledTimes(2);
        });
        expect(mockCaptureElementAsPng.mock.calls[1][0].id).toBe("mobile-calendar-export-container");
        expect(mockCaptureElementAsPng.mock.calls[1][1]).toBe("breakaway-calendar-2026-05.png");
    });

    it("MobileYearView and MobileMonthView omit Save PNG button when onExportPng is not provided", () => {
        render(
            <LanguageProvider>
                <MobileYearView
                    currentDate={new UTCDate("2026-05-01")}
                    holidaysData={[]}
                    selectedCountries={["LV"]}
                    primaryCountry="LV"
                    countrySubregions={{}}
                    weekStart="mon"
                    layers={DEFAULT_CALENDAR_LAYERS}
                    onYearChange={jest.fn()}
                    onSelectMonth={jest.fn()}
                    onSwitchToMonth={jest.fn()}
                    onToday={jest.fn()}
                    onOpenSearch={jest.fn()}
                    onOpenLayers={jest.fn()}
                    onOpenCountries={jest.fn()}
                />
                <MobileMonthView
                    currentDate={new UTCDate("2026-05-01")}
                    holidaysData={[]}
                    selectedCountries={["LV"]}
                    primaryCountry="LV"
                    countrySubregions={{}}
                    weekStart="mon"
                    layers={DEFAULT_CALENDAR_LAYERS}
                    onBackToYear={jest.fn()}
                    onNavigateMonth={jest.fn()}
                    onToday={jest.fn()}
                    onOpenSearch={jest.fn()}
                    onOpenLayers={jest.fn()}
                    onOpenCountries={jest.fn()}
                    onSelectDate={jest.fn()}
                />
            </LanguageProvider>,
        );

        expect(screen.queryByRole("button", { name: "Save PNG" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Print" })).not.toBeInTheDocument();
    });

    it("5. Mobile search sheet CSS prevents horizontal overflow and MobileShell renders truncated srSubText", () => {
        const css = readCss("components/Breakaway/mobile/MobileShell.module.css");
        expect(css).toMatch(/\.searchSheet\s*\{[^}]*max-width:\s*100%;[^}]*overflow-x:\s*hidden;/s);
        expect(css).toMatch(/\.searchResults\s*\{[^}]*overflow-x:\s*hidden;/s);
        expect(css).toMatch(/\.searchResultRow\s*\{[^}]*max-width:\s*100%;[^}]*overflow:\s*hidden;/s);
        expect(css).toMatch(/\.srLeft\s*\{[^}]*flex:\s*1;[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;/s);
        expect(css).toMatch(/\.srText\s*\{[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;/s);
        expect(css).toMatch(/\.srSub\s*\{[^}]*min-width:\s*0;[^}]*max-width:\s*100%;[^}]*overflow:\s*hidden;/s);
        expect(css).toMatch(/\.srSubText\s*\{[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;[^}]*text-overflow:\s*ellipsis;/s);
        expect(css).toMatch(/\.srTag\s*\{[^}]*white-space:\s*nowrap;[^}]*flex-shrink:\s*0;/s);

        Object.defineProperty(window, "innerWidth", {
            configurable: true,
            writable: true,
            value: 390,
        });
        const lvEvents = convertEvents([holidays_LV]);
        render(
            <LanguageProvider>
                <MobileShell
                    currentDate={new UTCDate("2026-05-01")}
                    holidaysData={lvEvents}
                    selectedCountries={["LV"]}
                    mode="year"
                    onDateChange={jest.fn()}
                    onNavigateMonth={jest.fn()}
                    onModeChange={jest.fn()}
                    onToggleCountry={jest.fn()}
                />
            </LanguageProvider>,
        );

        fireEvent.click(screen.getByRole("button", { name: "Search holidays" }));
        const dialog = screen.getByRole("dialog");
        const firstSub = within(dialog).getAllByText(/Latvia/i)[0];
        expect(firstSub.className).toBe("srSubText");
    });

    it("6. Mobile LayersFilterSheet renders Done button that closes the sheet", () => {
        const onClose = jest.fn();
        render(
            <LanguageProvider>
                <LayersFilterSheet
                    isOpen={true}
                    layers={DEFAULT_CALENDAR_LAYERS}
                    selectedCountries={["LV"]}
                    primaryCountry="LV"
                    countrySubregions={{}}
                    onToggleLayer={jest.fn()}
                    onResetLayers={jest.fn()}
                    onToggleCountry={jest.fn()}
                    onClose={onClose}
                />
            </LanguageProvider>,
        );

        const dialog = screen.getByRole("dialog");
        const doneBtn = within(dialog).getByRole("button", { name: "Done" });
        expect(doneBtn).toBeInTheDocument();
        fireEvent.click(doneBtn);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("7. MobileCountriesView renders Done button and clicking Done in MobileShell switches back to calendar view", () => {
        const onDone = jest.fn();
        const { unmount } = render(
            <LanguageProvider>
                <MobileCountriesView
                    holidaysData={[]}
                    selectedCountries={["LV"]}
                    primaryCountry="LV"
                    countrySubregions={{}}
                    onToggleCountry={jest.fn()}
                    onSetPrimaryCountry={jest.fn()}
                    onSetCountrySubregion={jest.fn()}
                    onClearCountrySubregion={jest.fn()}
                    onDone={onDone}
                />
            </LanguageProvider>,
        );

        const doneBtn = screen.getByRole("button", { name: "Done" });
        fireEvent.click(doneBtn);
        expect(onDone).toHaveBeenCalledTimes(1);
        unmount();

        // Integration check with MobileShell
        Object.defineProperty(window, "innerWidth", {
            configurable: true,
            writable: true,
            value: 390,
        });
        render(
            <LanguageProvider>
                <MobileShell
                    currentDate={new UTCDate("2026-05-01")}
                    holidaysData={[]}
                    selectedCountries={["LV"]}
                    mode="year"
                    onDateChange={jest.fn()}
                    onNavigateMonth={jest.fn()}
                    onModeChange={jest.fn()}
                    onToggleCountry={jest.fn()}
                />
            </LanguageProvider>,
        );

        const nav = screen.getByRole("navigation", { name: "Primary" });
        fireEvent.click(within(nav).getByRole("button", { name: "Countries" }));
        expect(screen.getByRole("heading", { level: 2, name: TRANSLATIONS.en.breakaway.myCountries })).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Done" }));
        expect(
            screen.queryByRole("heading", { level: 2, name: TRANSLATIONS.en.breakaway.myCountries }),
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole("region", {
                name: TRANSLATIONS.en.breakaway.yearOverviewMobileAria.replace("{year}", "2026"),
            }),
        ).toBeInTheDocument();
    });

    it("8. AnyEvents starts with empty dataText when localStorage has no saved custom events", () => {
        expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();

        render(
            <LanguageProvider>
                <AnyEvents />
            </LanguageProvider>,
        );

        const textarea = screen.getByLabelText(/Calendar events/i) as HTMLTextAreaElement;
        expect(textarea.value).toBe("");
        expect(screen.queryByText(/Birthday of Joe/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/Birthday of Chuck/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/Birthday of Dima/i)).not.toBeInTheDocument();
    });

    it("9. Free edition disables ALLOW_PNG_EXPORT and omits Save PNG button in DesktopShell and MobileShell", async () => {
        const originalEdition = process.env.APP_EDITION;
        let cleanupPure: (() => void) | undefined;
        try {
            jest.resetModules();
            process.env.APP_EDITION = "free";

            const { ALLOW_PNG_EXPORT } = await import("../config/edition.ts");
            expect(ALLOW_PNG_EXPORT).toBe(false);

            const { render, screen, cleanup: pureCleanup } = await import("@testing-library/react/pure");
            cleanupPure = pureCleanup;
            const { DesktopShell: FreeDesktopShell } = await import("../components/Breakaway/desktop/DesktopShell.tsx");
            const { MobileShell: FreeMobileShell } = await import("../components/Breakaway/mobile/MobileShell.tsx");
            const { useBreakawaySettings: useFreeSettings } = await import("../hooks/useBreakawaySettings.ts");
            const { LanguageProvider: FreeLanguageProvider } = await import("../i18n/LanguageContext.tsx");
            const { UTCDate: FreeUTCDate } = await import("../utils/UTCDate.ts");

            const DesktopFree: FC = () => {
                const settings = useFreeSettings(["LV"]);
                return (
                    <FreeLanguageProvider>
                        <FreeDesktopShell
                            currentDate={new FreeUTCDate("2026-05-01")}
                            viewMode="year"
                            onViewModeChange={jest.fn()}
                            onDateChange={jest.fn()}
                            holidaysData={[]}
                            selectedCountries={["LV"]}
                            onToggleCountry={jest.fn()}
                            settings={settings}
                        />
                    </FreeLanguageProvider>
                );
            };

            const { unmount } = render(<DesktopFree />);
            expect(screen.queryByRole("button", { name: "Save PNG" })).not.toBeInTheDocument();
            unmount();

            Object.defineProperty(window, "innerWidth", {
                configurable: true,
                writable: true,
                value: 390,
            });
            const MobileFree: FC = () => {
                const settings = useFreeSettings(["LV"]);
                return (
                    <FreeLanguageProvider>
                        <FreeMobileShell
                            currentDate={new FreeUTCDate("2026-05-01")}
                            holidaysData={[]}
                            selectedCountries={["LV"]}
                            mode="year"
                            settings={settings}
                            onDateChange={jest.fn()}
                            onNavigateMonth={jest.fn()}
                            onModeChange={jest.fn()}
                            onToggleCountry={jest.fn()}
                        />
                    </FreeLanguageProvider>
                );
            };

            render(<MobileFree />);
            expect(screen.queryByRole("button", { name: "Save PNG" })).not.toBeInTheDocument();
        } finally {
            cleanupPure?.();
            jest.resetModules();
            if (originalEdition === undefined) {
                delete process.env.APP_EDITION;
            } else {
                process.env.APP_EDITION = originalEdition;
            }
        }
    });
});
