import * as fs from "fs";
import * as path from "path";
import "@testing-library/jest-dom";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";

let mockSearchParams = new URLSearchParams();
let mockInRouterContext = false;
jest.mock("react-router", () => ({
    useNavigate: () => jest.fn(),
    useSearchParams: () => [mockSearchParams],
    useInRouterContext: () => mockInRouterContext,
}));
jest.mock("../components/Breakaway/mobile/MobileShell.module.css", () => ({
    __esModule: true,
    default: new Proxy({}, { get: (_target, prop) => String(prop) }),
}));
jest.mock("../components/Breakaway/desktop/DesktopShell.module.css", () => ({
    __esModule: true,
    default: new Proxy({}, { get: (_target, prop) => String(prop) }),
}));

import { AnyEvents } from "../AnyEvents.tsx";
import { Holidays } from "../Holidays.tsx";
import { AddCountryModal } from "../components/Breakaway/desktop/AddCountryModal.tsx";
import { CustomEventsWorkspace } from "../components/Breakaway/CustomEventsWorkspace.tsx";
import { DesktopBreaksView } from "../components/Breakaway/desktop/DesktopBreaksView.tsx";
import { DesktopMonthView } from "../components/Breakaway/desktop/DesktopMonthView.tsx";
import { DesktopShell } from "../components/Breakaway/desktop/DesktopShell.tsx";
import { DesktopYearPlannerView } from "../components/Breakaway/desktop/DesktopYearPlannerView.tsx";
import { DesktopYearView } from "../components/Breakaway/desktop/DesktopYearView.tsx";
import { LeftSidebar } from "../components/Breakaway/desktop/LeftSidebar.tsx";
import { holidays_LV } from "../data/holidays_v2/LV.ts";
import { convertEvents } from "../utils/convertEvents.ts";
import { computeBreaksForYear } from "../utils/breakPlanner.ts";
import { LayersFilterSheet } from "../components/Breakaway/mobile/LayersFilterSheet.tsx";
import { MobileBreaksView } from "../components/Breakaway/mobile/MobileBreaksView.tsx";
import { MobileCountriesView } from "../components/Breakaway/mobile/MobileCountriesView.tsx";
import { MobileMonthView } from "../components/Breakaway/mobile/MobileMonthView.tsx";
import { MobileShell } from "../components/Breakaway/mobile/MobileShell.tsx";
import { MobileYearView } from "../components/Breakaway/mobile/MobileYearView.tsx";
import { getMonthYearOptions, getYearOptions } from "../components/Breakaway/mobile/mobileUtils.ts";
import { SeoInfoPage } from "../components/Breakaway/SeoInfoPage.tsx";
import { SeoLandingSection } from "../components/SeoLandingSection/SeoLandingSection.tsx";
import { STORAGE_KEY } from "../consts.ts";
import { DEFAULT_CALENDAR_LAYERS, useBreakawaySettings } from "../hooks/useBreakawaySettings.ts";
import { useHorizontalSwipe } from "../hooks/useHorizontalSwipe.ts";
import { useLiveClock } from "../hooks/useLiveClock.ts";
import { LanguageProvider } from "../i18n/LanguageContext.tsx";
import { setStoredLanguage } from "../i18n/languageStore.ts";
import { DEFAULT_LANGUAGE, LANGUAGE_STORAGE_KEY, SUPPORTED_LANGUAGES, TRANSLATIONS } from "../i18n/locales/index.ts";
import type { BreakPlanResult } from "../utils/breakPlanner.ts";
import { formatCountryLocalClock, formatCountryUtcOffset } from "../utils/timeZones.ts";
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

describe("Breakaway v2 Requested Features", () => {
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
        mockInRouterContext = false;
        installViewportMock(1280);
    });

    afterEach(() => {
        cleanup();
        jest.restoreAllMocks();
        window.localStorage.clear();
        window.location.hash = "";
    });

    describe("useHorizontalSwipe", () => {
        it("triggers onSwipeLeft and onSwipeRight for horizontal swipes and ignores vertical/short/interactive swipes", () => {
            const onSwipeLeft = jest.fn();
            const onSwipeRight = jest.fn();

            const SwipeBox: React.FC = () => {
                const swipe = useHorizontalSwipe({ onSwipeLeft, onSwipeRight });
                return (
                    <div
                        data-testid="swipe-area"
                        data-dragging={String(swipe.isDragging)}
                        data-offset={String(swipe.dragOffset)}
                        data-direction={String(swipe.swipeDirection)}
                        data-nonce={String(swipe.swipeNonce)}
                        {...swipe.handlers}
                    >
                        <input data-testid="swipe-input" />
                        <div data-testid="horiz-scroller" style={{ overflowX: "auto" }}>
                            scrollable
                        </div>
                    </div>
                );
            };

            render(<SwipeBox />);
            const area = screen.getByTestId("swipe-area");

            // Touchmove updates dragOffset (clamped to [-140, 140]) and resets on touchend
            fireEvent.touchStart(area, { touches: [{ clientX: 300, clientY: 100 }] });
            fireEvent.touchMove(area, { touches: [{ clientX: 240, clientY: 102 }] });
            expect(area).toHaveAttribute("data-dragging", "true");
            expect(Number(area.getAttribute("data-offset"))).toBeLessThan(0);

            fireEvent.touchMove(area, { touches: [{ clientX: -100, clientY: 102 }] });
            expect(area).toHaveAttribute("data-offset", "-140");

            fireEvent.touchEnd(area, { changedTouches: [{ clientX: 200, clientY: 100 }] });
            expect(area).toHaveAttribute("data-dragging", "false");
            expect(area).toHaveAttribute("data-offset", "0");
            expect(area).toHaveAttribute("data-direction", "left");
            expect(area).toHaveAttribute("data-nonce", "1");
            expect(onSwipeLeft).toHaveBeenCalledTimes(1);
            expect(onSwipeRight).not.toHaveBeenCalled();

            // touchcancel resets dragOffset and isDragging
            fireEvent.touchStart(area, { touches: [{ clientX: 100, clientY: 100 }] });
            fireEvent.touchMove(area, { touches: [{ clientX: 180, clientY: 100 }] });
            expect(area).toHaveAttribute("data-dragging", "true");
            fireEvent.touchCancel(area);
            expect(area).toHaveAttribute("data-dragging", "false");
            expect(area).toHaveAttribute("data-offset", "0");

            // Right swipe (dx = +90, dy = -15)
            fireEvent.touchStart(area, { touches: [{ clientX: 100, clientY: 100 }] });
            fireEvent.touchEnd(area, { changedTouches: [{ clientX: 190, clientY: 85 }] });
            expect(onSwipeRight).toHaveBeenCalledTimes(1);
            expect(area).toHaveAttribute("data-direction", "right");
            expect(area).toHaveAttribute("data-nonce", "2");

            // Vertical scroll (dx = -20, dy = -120) -> ignored
            fireEvent.touchStart(area, { touches: [{ clientX: 150, clientY: 200 }] });
            fireEvent.touchEnd(area, { changedTouches: [{ clientX: 130, clientY: 80 }] });
            expect(onSwipeLeft).toHaveBeenCalledTimes(1);
            expect(onSwipeRight).toHaveBeenCalledTimes(1);

            // Short swipe (dx = -30) -> ignored
            fireEvent.touchStart(area, { touches: [{ clientX: 150, clientY: 100 }] });
            fireEvent.touchEnd(area, { changedTouches: [{ clientX: 120, clientY: 100 }] });
            expect(onSwipeLeft).toHaveBeenCalledTimes(1);

            // Swipe starting on <input> -> ignored
            const input = screen.getByTestId("swipe-input");
            fireEvent.touchStart(input, { touches: [{ clientX: 200, clientY: 100 }] });
            fireEvent.touchEnd(input, { changedTouches: [{ clientX: 100, clientY: 100 }] });
            expect(onSwipeLeft).toHaveBeenCalledTimes(1);

            // Swipe inside horizontal scrollable child (scrollWidth > clientWidth) -> ignored
            const scroller = screen.getByTestId("horiz-scroller");
            Object.defineProperty(scroller, "scrollWidth", { configurable: true, value: 400 });
            Object.defineProperty(scroller, "clientWidth", { configurable: true, value: 150 });
            fireEvent.touchStart(scroller, { touches: [{ clientX: 200, clientY: 100 }] });
            fireEvent.touchEnd(scroller, { changedTouches: [{ clientX: 100, clientY: 100 }] });
            expect(onSwipeLeft).toHaveBeenCalledTimes(1);
        });

        it("wires horizontal swipes in MobileYearView, MobileMonthView, and MobileBreaksView", () => {
            const onYearChange = jest.fn();
            const onNavigateMonth = jest.fn();
            const onBreaksYearChange = jest.fn();
            const jan2026 = new UTCDate("2026-01-15");

            jest.useFakeTimers();
            try {
                const { unmount: unmountYear } = render(
                    <LanguageProvider>
                        <MobileYearView
                            currentDate={jan2026}
                            holidaysData={[]}
                            selectedCountries={["LV"]}
                            primaryCountry="LV"
                            countrySubregions={{}}
                            weekStart="mon"
                            layers={DEFAULT_CALENDAR_LAYERS}
                            onYearChange={onYearChange}
                            onSelectMonth={jest.fn()}
                            onSwitchToMonth={jest.fn()}
                            onToday={jest.fn()}
                            onOpenSearch={jest.fn()}
                            onOpenLayers={jest.fn()}
                            onOpenCountries={jest.fn()}
                        />
                    </LanguageProvider>,
                );
                const yearRegion = screen.getByRole("region", { name: "2026 12-month calendar overview" });
                fireEvent.touchStart(yearRegion, { touches: [{ clientX: 220, clientY: 100 }] });
                fireEvent.touchEnd(yearRegion, { changedTouches: [{ clientX: 120, clientY: 100 }] });
                expect(onYearChange).not.toHaveBeenCalled();
                act(() => {
                    jest.advanceTimersByTime(260);
                });
                expect(onYearChange).toHaveBeenCalledWith(2027);

                fireEvent.touchStart(yearRegion, { touches: [{ clientX: 100, clientY: 100 }] });
                fireEvent.touchEnd(yearRegion, { changedTouches: [{ clientX: 200, clientY: 100 }] });
                act(() => {
                    jest.advanceTimersByTime(260);
                });
                expect(onYearChange).toHaveBeenCalledWith(2025);
                unmountYear();

                const { unmount: unmountMonth } = render(
                    <LanguageProvider>
                        <MobileMonthView
                            currentDate={jan2026}
                            holidaysData={[]}
                            selectedCountries={["LV"]}
                            primaryCountry="LV"
                            countrySubregions={{}}
                            weekStart="mon"
                            layers={DEFAULT_CALENDAR_LAYERS}
                            onBackToYear={jest.fn()}
                            onNavigateMonth={onNavigateMonth}
                            onToday={jest.fn()}
                            onOpenSearch={jest.fn()}
                            onOpenLayers={jest.fn()}
                            onOpenCountries={jest.fn()}
                            onSelectDate={jest.fn()}
                        />
                    </LanguageProvider>,
                );
                const monthGrid = screen.getByRole("grid", { name: /Jan 2026 calendar/i });
                fireEvent.touchStart(monthGrid, { touches: [{ clientX: 240, clientY: 150 }] });
                fireEvent.touchEnd(monthGrid, { changedTouches: [{ clientX: 140, clientY: 150 }] });
                act(() => {
                    jest.advanceTimersByTime(260);
                });
                expect(onNavigateMonth).toHaveBeenCalledWith(1);

                fireEvent.touchStart(monthGrid, { touches: [{ clientX: 120, clientY: 150 }] });
                fireEvent.touchEnd(monthGrid, { changedTouches: [{ clientX: 220, clientY: 150 }] });
                act(() => {
                    jest.advanceTimersByTime(260);
                });
                expect(onNavigateMonth).toHaveBeenCalledWith(-1);
                unmountMonth();

                render(
                    <LanguageProvider>
                        <MobileBreaksView
                            currentDate={jan2026}
                            holidaysData={[]}
                            selectedCountries={["LV"]}
                            primaryCountry="LV"
                            countrySubregions={{}}
                            layers={DEFAULT_CALENDAR_LAYERS}
                            onYearChange={onBreaksYearChange}
                            onOpenLayers={jest.fn()}
                            onSelectBreak={jest.fn()}
                        />
                    </LanguageProvider>,
                );
                const breaksTitle = screen.getByRole("heading", { name: "Breaks" });
                fireEvent.touchStart(breaksTitle, { touches: [{ clientX: 220, clientY: 100 }] });
                fireEvent.touchEnd(breaksTitle, { changedTouches: [{ clientX: 110, clientY: 100 }] });
                act(() => {
                    jest.advanceTimersByTime(260);
                });
                expect(onBreaksYearChange).toHaveBeenCalledWith(2027);
            } finally {
                jest.useRealTimers();
            }
        });

        it("supports animateTransition mode in useHorizontalSwipe with 1:1 drag, settlingDirection, and triggerSlide", () => {
            const onSwipeLeft = jest.fn();
            const onSwipeRight = jest.fn();

            const AnimatedSwipeBox: React.FC = () => {
                const swipe = useHorizontalSwipe({
                    onSwipeLeft,
                    onSwipeRight,
                    animateTransition: true,
                });
                return (
                    <div>
                        <div
                            data-testid="anim-swipe"
                            data-dragging={String(swipe.isDragging)}
                            data-offset={String(swipe.dragOffset)}
                            data-settling={String(swipe.settlingDirection)}
                            data-transitioning={String(swipe.isTransitioning)}
                            {...swipe.handlers}
                        />
                        <button type="button" onClick={() => swipe.triggerSlide("right")}>
                            Prev
                        </button>
                    </div>
                );
            };

            jest.useFakeTimers();
            try {
                render(<AnimatedSwipeBox />);
                const area = screen.getByTestId("anim-swipe");
                Object.defineProperty(area, "clientWidth", { configurable: true, value: 360 });

                fireEvent.touchStart(area, { touches: [{ clientX: 300, clientY: 100 }] });
                fireEvent.touchMove(area, { touches: [{ clientX: 80, clientY: 102 }] });
                expect(area).toHaveAttribute("data-dragging", "true");
                expect(area).toHaveAttribute("data-offset", "-220");

                fireEvent.touchEnd(area, { changedTouches: [{ clientX: 80, clientY: 102 }] });
                expect(area).toHaveAttribute("data-dragging", "false");
                expect(area).toHaveAttribute("data-settling", "left");
                expect(area).toHaveAttribute("data-transitioning", "true");
                expect(onSwipeLeft).not.toHaveBeenCalled();

                act(() => {
                    jest.advanceTimersByTime(260);
                });
                expect(onSwipeLeft).toHaveBeenCalledTimes(1);
                expect(area).toHaveAttribute("data-settling", "null");
                expect(area).toHaveAttribute("data-transitioning", "false");
                expect(area).toHaveAttribute("data-offset", "0");

                // triggerSlide("right") settles and commits onSwipeRight
                fireEvent.click(screen.getByRole("button", { name: "Prev" }));
                expect(area).toHaveAttribute("data-settling", "right");
                expect(area).toHaveAttribute("data-transitioning", "true");
                expect(onSwipeRight).not.toHaveBeenCalled();

                act(() => {
                    jest.advanceTimersByTime(260);
                });
                expect(onSwipeRight).toHaveBeenCalledTimes(1);
                expect(area).toHaveAttribute("data-settling", "null");
                expect(area).toHaveAttribute("data-transitioning", "false");
            } finally {
                jest.useRealTimers();
            }
        });

        it("renders adjacent month and year panes side-by-side during horizontal drag in MobileMonthView and MobileYearView", () => {
            const jan2026 = new UTCDate("2026-01-15");

            const { unmount: unmountMonth } = render(
                <LanguageProvider>
                    <MobileMonthView
                        currentDate={jan2026}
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

            // Idle: only current month is mounted
            expect(screen.getByRole("grid", { name: /Jan 2026 calendar/i })).toBeInTheDocument();
            expect(screen.queryByRole("grid", { name: /Feb 2026 calendar/i })).not.toBeInTheDocument();
            expect(screen.queryByRole("grid", { name: /Dec 2025 calendar/i })).not.toBeInTheDocument();

            // Dragging horizontally mounts adjacent panes side-by-side
            const monthGrid = screen.getByRole("grid", { name: /Jan 2026 calendar/i });
            fireEvent.touchStart(monthGrid, { touches: [{ clientX: 250, clientY: 150 }] });
            fireEvent.touchMove(monthGrid, { touches: [{ clientX: 160, clientY: 150 }] });
            expect(screen.getByRole("grid", { name: /Feb 2026 calendar/i })).toBeInTheDocument();
            expect(screen.getByRole("grid", { name: /Dec 2025 calendar/i })).toBeInTheDocument();
            unmountMonth();

            render(
                <LanguageProvider>
                    <MobileYearView
                        currentDate={jan2026}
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
                </LanguageProvider>,
            );

            // Idle: only current year is mounted
            expect(screen.getByRole("region", { name: "2026 12-month calendar overview" })).toBeInTheDocument();
            expect(screen.queryByRole("region", { name: "2027 12-month calendar overview" })).not.toBeInTheDocument();

            // Dragging left mounts 2027 adjacent year pane
            const yearRegion = screen.getByRole("region", { name: "2026 12-month calendar overview" });
            fireEvent.touchStart(yearRegion, { touches: [{ clientX: 250, clientY: 150 }] });
            fireEvent.touchMove(yearRegion, { touches: [{ clientX: 170, clientY: 150 }] });
            expect(screen.getByRole("region", { name: "2027 12-month calendar overview" })).toBeInTheDocument();
        });

        it("applies Year↔Month zoom transform animation classes and month-based transformOrigin in MobileShell and DesktopShell", () => {
            installViewportMock(390);
            const may2026 = new UTCDate("2026-05-15");

            const { rerender: rerenderMobile, unmount: unmountMobile } = render(
                <LanguageProvider>
                    <MobileShell
                        currentDate={may2026}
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

            rerenderMobile(
                <LanguageProvider>
                    <MobileShell
                        currentDate={may2026}
                        holidaysData={[]}
                        selectedCountries={["LV"]}
                        mode="month"
                        onDateChange={jest.fn()}
                        onNavigateMonth={jest.fn()}
                        onModeChange={jest.fn()}
                        onToggleCountry={jest.fn()}
                    />
                </LanguageProvider>,
            );

            // May (month=4) in 3x4 mobile grid: col=1 (50%), row=1 (37.5%)
            const mobileZoomInWrap = screen
                .getByRole("grid", { name: /May 2026 calendar/i })
                .closest("[class*='calendarZoomIn']") as HTMLElement | null;
            expect(mobileZoomInWrap).not.toBeNull();
            expect(mobileZoomInWrap?.className).toContain("swipeViewport");
            expect(mobileZoomInWrap?.style.transformOrigin).toBe("50% 37.5%");
            const mobileMonthLabel = screen.getAllByText("May 2026")[0];
            const mobileMonthHeader = mobileMonthLabel.closest("[class*='monthHeader']") as HTMLElement | null;
            expect(mobileMonthHeader).not.toBeNull();
            expect(mobileMonthHeader?.className).not.toMatch(/topBarZoom|Zoom/);
            expect(mobileMonthLabel.className).not.toMatch(/Zoom/);
            expect(mobileMonthHeader?.closest("[class*='calendarZoomIn']")).toBeNull();

            rerenderMobile(
                <LanguageProvider>
                    <MobileShell
                        currentDate={may2026}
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

            const mobileZoomOutWrap = screen
                .getByRole("region", { name: "2026 12-month calendar overview" })
                .closest("[class*='calendarZoomOut']") as HTMLElement | null;
            expect(mobileZoomOutWrap).not.toBeNull();
            expect(mobileZoomOutWrap?.className).toContain("swipeViewport");
            expect(mobileZoomOutWrap?.style.transformOrigin).toBe("50% 37.5%");
            const mobileYearSelect = screen.getByRole("combobox", { name: /Select year/i });
            const mobileYearTopNav = mobileYearSelect.closest("[class*='topNav']") as HTMLElement | null;
            expect(mobileYearTopNav).not.toBeNull();
            expect(mobileYearTopNav?.className).not.toMatch(/topBarZoom|Zoom/);
            expect(mobileYearSelect.closest("[class*='calendarZoomOut']")).toBeNull();
            expect(mobileYearTopNav?.closest("[class*='calendarZoomOut']")).toBeNull();
            unmountMobile();

            installViewportMock(1280);
            const jun2026 = new UTCDate("2026-06-15");
            const DesktopHarness: React.FC<{ viewMode: "year" | "month" }> = ({ viewMode }) => {
                const settings = useBreakawaySettings(["LV"]);
                return (
                    <DesktopShell
                        currentDate={jun2026}
                        viewMode={viewMode}
                        onViewModeChange={jest.fn()}
                        onDateChange={jest.fn()}
                        holidaysData={[]}
                        selectedCountries={["LV"]}
                        onToggleCountry={jest.fn()}
                        settings={settings}
                    />
                );
            };

            const { rerender: rerenderDesktop } = render(
                <LanguageProvider>
                    <DesktopHarness viewMode="year" />
                </LanguageProvider>,
            );

            rerenderDesktop(
                <LanguageProvider>
                    <DesktopHarness viewMode="month" />
                </LanguageProvider>,
            );

            // June (month=5) in 4x3 desktop grid: col=1 (37.5%), row=1 (50%)
            const desktopMain = screen.getByRole("main");
            expect(desktopMain.className).toContain("calendarZoomIn");
            expect(desktopMain.style.transformOrigin).toBe("37.5% 50%");
            const desktopTopbar = screen.getByRole("banner");
            expect(desktopTopbar.className).not.toContain("topbarTransitioning");
            const desktopMonthLabel = within(desktopTopbar).getAllByText("June 2026")[0];
            expect(desktopMonthLabel.className).not.toContain("dateLabelZoomIn");
            expect(desktopMonthLabel.className).not.toMatch(/Zoom/);

            rerenderDesktop(
                <LanguageProvider>
                    <DesktopHarness viewMode="year" />
                </LanguageProvider>,
            );
            expect(desktopMain.className).toContain("calendarZoomOut");
            expect(desktopMain.style.transformOrigin).toBe("37.5% 50%");
            expect(desktopTopbar.className).not.toContain("topbarTransitioning");
            const desktopYearLabel = within(desktopTopbar).getAllByText("2026")[0];
            expect(desktopYearLabel.className).not.toContain("dateLabelZoomOut");
            expect(desktopYearLabel.className).not.toMatch(/Zoom/);
        });
    });

    describe("Mobile 3-column year layout & fixed tabBar CSS", () => {
        it("defines 3-column mobile yearGrid (4-column landscape) and fixed bottom tabBar", () => {
            const yearCss = fs.readFileSync(
                path.join(process.cwd(), "src/components/Breakaway/mobile/MobileYearView.module.css"),
                "utf-8",
            );
            const shellCss = fs.readFileSync(
                path.join(process.cwd(), "src/components/Breakaway/mobile/MobileShell.module.css"),
                "utf-8",
            );

            expect(yearCss).toMatch(/\.yearGrid\s*\{[\s\S]*grid-template-columns:\s*repeat\(3,\s*1fr\);/);
            expect(yearCss).toMatch(
                /@media \(orientation:\s*landscape\) and \(min-width:\s*560px\)\s*\{[\s\S]*grid-template-columns:\s*repeat\(4,\s*1fr\);/,
            );
            expect(shellCss).toMatch(/\.shell\s*\{[\s\S]*min-height:\s*100dvh;/);
            expect(shellCss).toMatch(/\.tabBar\s*\{[\s\S]*position:\s*fixed;[\s\S]*bottom:\s*0;/);
        });
    });

    describe("Country timezones and live local time", () => {
        it("formats UTC offsets and 24h local clocks, and useLiveClock ticks and cleans up", () => {
            const sampleDate = new Date("2026-01-15T12:00:00Z");
            expect(formatCountryUtcOffset("IN", sampleDate)).toBe("UTC+5:30");
            expect(formatCountryUtcOffset("LV", sampleDate)).toMatch(/^UTC[+-]\d+/);
            expect(formatCountryLocalClock("JP", "en-GB", sampleDate)).toBe("21:00");

            jest.useFakeTimers();
            try {
                const clearSpy = jest.spyOn(window, "clearInterval");
                const { result, unmount } = renderHook(() => useLiveClock(1000));
                const t0 = result.current.getTime();
                act(() => {
                    jest.advanceTimersByTime(1000);
                });
                expect(result.current.getTime()).toBeGreaterThanOrEqual(t0);
                unmount();
                expect(clearSpy).toHaveBeenCalled();
            } finally {
                jest.useRealTimers();
            }
        });

        it("displays UTC offset and live local time in LeftSidebar, AddCountryModal, and MobileCountriesView", () => {
            const Harness: React.FC = () => {
                const settings = useBreakawaySettings(["LV", "DE"]);
                return (
                    <LanguageProvider>
                        <LeftSidebar
                            currentDate={new UTCDate("2026-05-01")}
                            viewMode="year"
                            holidaysData={[]}
                            selectedCountries={["LV", "DE"]}
                            settings={settings}
                            breakPlan={EMPTY_PLAN}
                            selectedDateStr="2026-05-01"
                            onSelectDate={jest.fn()}
                            onDateChange={jest.fn()}
                            onToggleCountry={jest.fn()}
                            onOpenAddCountry={jest.fn()}
                        />
                        <AddCountryModal
                            isOpen={true}
                            selectedCountries={["LV"]}
                            onToggleCountry={jest.fn()}
                            onClose={jest.fn()}
                        />
                        <MobileCountriesView
                            holidaysData={[]}
                            selectedCountries={["LV"]}
                            primaryCountry="LV"
                            countrySubregions={{}}
                            onToggleCountry={jest.fn()}
                            onSetPrimaryCountry={jest.fn()}
                            onSetCountrySubregion={jest.fn()}
                            onClearCountrySubregion={jest.fn()}
                        />
                    </LanguageProvider>
                );
            };

            render(<Harness />);
            const sidebar = screen.getByRole("complementary", { name: "Countries and layers" });
            expect(within(sidebar).getAllByText(/UTC[+-]\d+.*·.*\d{2}:\d{2}/).length).toBeGreaterThanOrEqual(2);

            const dialog = screen.getByRole("dialog");
            expect(within(dialog).getAllByText(/UTC[+-]\d+.*·.*\d{2}:\d{2}/).length).toBeGreaterThan(0);

            expect(screen.getAllByText(/UTC[+-]\d+.*·.*\d{2}:\d{2}/).length).toBeGreaterThan(3);
        });
    });

    describe("Desktop Year Planner mode (premium) & print", () => {
        it("renders DesktopYearPlannerView in Holidays premium edition, supports Align by top and Print", async () => {
            installViewportMock(1280);
            window.location.hash = "date=2026-05-01&countries=LV";
            const printSpy = jest.spyOn(window, "print").mockImplementation(() => {});

            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            await screen.findByRole("button", { name: /Remove Latvia/i });
            const plannerBtn = screen.getByRole("button", { name: "Planner" });
            fireEvent.click(plannerBtn);

            expect(plannerBtn).toHaveAttribute("aria-current", "page");
            const plannerSection = screen.getByRole("region", { name: "Year planner calendar for 2026" });
            expect(within(plannerSection).getAllByRole("columnheader")).toHaveLength(12);
            expect(plannerSection.querySelector("style[media='print']")?.textContent).toContain("A4 landscape");

            const alignCheckbox = within(plannerSection).getByRole("checkbox", { name: "Align by top" });
            expect(alignCheckbox).not.toBeChecked();
            fireEvent.click(alignCheckbox);
            expect(alignCheckbox).toBeChecked();
            expect(plannerSection.querySelector("table")).toHaveAttribute("data-align-by-top", "true");

            fireEvent.click(within(plannerSection).getByRole("button", { name: "Print" }));
            expect(printSpy).toHaveBeenCalledTimes(1);
        });

        it("DesktopYearPlannerView renders public holidays, ISO week numbers, and custom events", () => {
            const Harness: React.FC = () => {
                const settings = useBreakawaySettings(["LV"]);
                return (
                    <LanguageProvider>
                        <DesktopYearPlannerView
                            currentDate={new UTCDate("2027-01-01")}
                            holidaysData={[
                                {
                                    kind: "publicHoliday",
                                    date: "2027-01-01",
                                    name: "New Year's Day",
                                    localName: "Jaungada diena",
                                    country: "Latvia",
                                    countryCode: "LV",
                                    type: ["National holiday"],
                                },
                                {
                                    kind: "other",
                                    date: "2027-01-10",
                                    name: "Team Offsite",
                                    localName: "",
                                    icon: "🚀",
                                },
                            ]}
                            selectedCountries={["LV"]}
                            settings={settings}
                            breakPlan={EMPTY_PLAN}
                            onSelectDate={jest.fn()}
                        />
                    </LanguageProvider>
                );
            };

            render(<Harness />);
            expect(screen.getByText("New Year's Day")).toBeInTheDocument();
            expect(screen.getByText(/Team Offsite/)).toBeInTheDocument();
        });
    });

    describe("SEO page separation, bottom panel entry, continent filters & country name display", () => {
        it("hides inline SeoLandingSection on Holidays and EditEvents, provides bottom-panel About/Info actions, and opens SeoInfoPage on mobile", async () => {
            installViewportMock(1280);
            window.location.hash = "date=2026-05-01&countries=LV";
            const { unmount: unmountDesktop } = render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );
            await screen.findByRole("button", { name: /Remove Latvia/i });
            expect(screen.queryByRole("region", { name: TRANSLATIONS.en.seoLanding.sectionAriaLabel })).not.toBeInTheDocument();
            const desktopAboutLink = screen.getByRole("link", { name: TRANSLATIONS.en.breakaway.aboutFaq });
            expect(desktopAboutLink).toHaveAttribute("href", "/PublicHolidays/About#date=2026-05-01&countries=LV");
            unmountDesktop();

            installViewportMock(390);
            const { unmount: unmountMobile } = render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );
            await screen.findByRole("button", { name: /Latvia/i });
            expect(screen.queryByRole("region", { name: TRANSLATIONS.en.seoLanding.sectionAriaLabel })).not.toBeInTheDocument();
            const mobileNav = screen.getByRole("navigation", { name: "Primary" });
            fireEvent.click(within(mobileNav).getByRole("button", { name: TRANSLATIONS.en.breakaway.info }));
            expect(mobileNav).toBeInTheDocument();
            expect(within(mobileNav).getByRole("button", { name: TRANSLATIONS.en.breakaway.info })).toHaveAttribute(
                "aria-current",
                "page",
            );
            expect(screen.getByRole("region", { name: TRANSLATIONS.en.seoLanding.sectionAriaLabel })).toBeInTheDocument();
            fireEvent.click(screen.getByRole("button", { name: TRANSLATIONS.en.breakaway.backToCalendar }));
            expect(screen.queryByRole("region", { name: TRANSLATIONS.en.seoLanding.sectionAriaLabel })).not.toBeInTheDocument();
            unmountMobile();

            installViewportMock(1280);
            render(
                <LanguageProvider>
                    <AnyEvents />
                </LanguageProvider>,
            );
            expect(screen.queryByRole("region", { name: TRANSLATIONS.en.seoLanding.sectionAriaLabel })).not.toBeInTheDocument();
            expect(screen.getByRole("link", { name: TRANSLATIONS.en.breakaway.aboutFaq })).toHaveAttribute(
                "href",
                "/PublicHolidays/About#date=2026-05-01&countries=LV",
            );
        });

        it("keeps mobile bottom nav visible with Info active for initialMobileTab='about' and inside RouterMobileShell", async () => {
            installViewportMock(390);
            window.location.hash = "date=2026-05-01&countries=LV";

            const { unmount } = render(
                <LanguageProvider>
                    <Holidays initialMobileTab="about" />
                </LanguageProvider>,
            );
            expect(screen.getByRole("region", { name: TRANSLATIONS.en.seoLanding.sectionAriaLabel })).toBeInTheDocument();
            const initialMobileNav = screen.getByRole("navigation", { name: "Primary" });
            expect(initialMobileNav).toBeInTheDocument();
            expect(
                within(initialMobileNav).getByRole("button", { name: TRANSLATIONS.en.breakaway.info }),
            ).toHaveAttribute("aria-current", "page");
            unmount();

            mockInRouterContext = true;
            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );
            await screen.findByRole("button", { name: /Latvia/i });
            const routerMobileNav = screen.getByRole("navigation", { name: "Primary" });
            fireEvent.click(within(routerMobileNav).getByRole("button", { name: TRANSLATIONS.en.breakaway.info }));
            expect(routerMobileNav).toBeInTheDocument();
            expect(
                within(routerMobileNav).getByRole("button", { name: TRANSLATIONS.en.breakaway.info }),
            ).toHaveAttribute("aria-current", "page");
            expect(screen.getByRole("region", { name: TRANSLATIONS.en.seoLanding.sectionAriaLabel })).toBeInTheDocument();
        });

        it("filters by continent in AddCountryModal and MobileCountriesView, resets on modal close, and omits ISO country codes", () => {
            const onClose = jest.fn();
            const { rerender } = render(
                <LanguageProvider>
                    <AddCountryModal
                        isOpen={true}
                        selectedCountries={["LV"]}
                        onToggleCountry={jest.fn()}
                        onClose={onClose}
                    />
                    <MobileCountriesView
                        holidaysData={[]}
                        selectedCountries={["LV"]}
                        primaryCountry="LV"
                        countrySubregions={{}}
                        onToggleCountry={jest.fn()}
                        onSetPrimaryCountry={jest.fn()}
                        onSetCountrySubregion={jest.fn()}
                        onClearCountrySubregion={jest.fn()}
                    />
                </LanguageProvider>,
            );

            const dialog = screen.getByRole("dialog");
            const modalContinentBar = within(dialog).getByRole("group", { name: "Filter by continent" });
            expect(within(modalContinentBar).getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
            expect(within(modalContinentBar).queryByRole("button", { name: "Oceania" })).not.toBeInTheDocument();

            // Under All, Australia and New Zealand are visible
            expect(within(dialog).getByRole("switch", { name: /^Australia/i })).toBeInTheDocument();
            expect(within(dialog).getByRole("switch", { name: /^New Zealand/i })).toBeInTheDocument();

            // Filter AddCountryModal to Asia -> Japan, Australia, and New Zealand visible, Germany hidden, no (JP) code shown
            fireEvent.click(within(modalContinentBar).getByRole("button", { name: "Asia" }));
            expect(within(dialog).getByRole("switch", { name: /^Japan/i })).toBeInTheDocument();
            expect(within(dialog).getByRole("switch", { name: /^Australia/i })).toBeInTheDocument();
            expect(within(dialog).getByRole("switch", { name: /^New Zealand/i })).toBeInTheDocument();
            expect(within(dialog).queryByText(/\(JP\)/)).not.toBeInTheDocument();
            expect(within(dialog).queryByRole("switch", { name: /^Germany/i })).not.toBeInTheDocument();

            // Search by ISO code still works even though code isn't rendered
            fireEvent.change(within(dialog).getByLabelText("Search countries"), { target: { value: "jp" } });
            expect(within(dialog).getByRole("switch", { name: /^Japan/i })).toBeInTheDocument();

            // Closing and reopening AddCountryModal resets continent filter back to All
            rerender(
                <LanguageProvider>
                    <AddCountryModal
                        isOpen={false}
                        selectedCountries={["LV"]}
                        onToggleCountry={jest.fn()}
                        onClose={onClose}
                    />
                    <MobileCountriesView
                        holidaysData={[]}
                        selectedCountries={["LV"]}
                        primaryCountry="LV"
                        countrySubregions={{}}
                        onToggleCountry={jest.fn()}
                        onSetPrimaryCountry={jest.fn()}
                        onSetCountrySubregion={jest.fn()}
                        onClearCountrySubregion={jest.fn()}
                    />
                </LanguageProvider>,
            );
            rerender(
                <LanguageProvider>
                    <AddCountryModal
                        isOpen={true}
                        selectedCountries={["LV"]}
                        onToggleCountry={jest.fn()}
                        onClose={onClose}
                    />
                    <MobileCountriesView
                        holidaysData={[]}
                        selectedCountries={["LV"]}
                        primaryCountry="LV"
                        countrySubregions={{}}
                        onToggleCountry={jest.fn()}
                        onSetPrimaryCountry={jest.fn()}
                        onSetCountrySubregion={jest.fn()}
                        onClearCountrySubregion={jest.fn()}
                    />
                </LanguageProvider>,
            );
            const reopenedDialog = screen.getByRole("dialog");
            expect(
                within(reopenedDialog)
                    .getByRole("group", { name: "Filter by continent" })
                    .querySelector("button[aria-pressed='true']"),
            ).toHaveTextContent("All");

            // MobileCountriesView continent filtering: no Oceania chip; AU and NZ appear under All and Asia
            const mobileGroup = screen.getAllByRole("group", { name: "Filter by continent" })[1];
            expect(within(mobileGroup).queryByRole("button", { name: "Oceania" })).not.toBeInTheDocument();
            expect(screen.getByRole("switch", { name: "Toggle Australia calendar" })).toBeInTheDocument();
            expect(screen.getByRole("switch", { name: "Toggle New Zealand calendar" })).toBeInTheDocument();

            fireEvent.click(within(mobileGroup).getByRole("button", { name: "Asia" }));
            expect(screen.getByRole("switch", { name: "Toggle Japan calendar" })).toBeInTheDocument();
            expect(screen.getByRole("switch", { name: "Toggle Australia calendar" })).toBeInTheDocument();
            expect(screen.getByRole("switch", { name: "Toggle New Zealand calendar" })).toBeInTheDocument();
            expect(screen.queryByRole("switch", { name: "Toggle Latvia calendar" })).not.toBeInTheDocument();
        });

        it("renders full country names instead of ISO codes in mobile chips, LayersFilterSheet, MobileBreaksView, and DesktopBreaksView", () => {
            const Harness: React.FC = () => {
                const settings = useBreakawaySettings(["DE", "GB"]);
                return (
                    <LanguageProvider>
                        <div data-testid="mob-year-chips">
                            <MobileYearView
                                currentDate={new UTCDate("2026-05-01")}
                                holidaysData={[]}
                                selectedCountries={["DE", "GB"]}
                                primaryCountry="DE"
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
                        </div>
                        <div data-testid="mob-month-chips">
                            <MobileMonthView
                                currentDate={new UTCDate("2026-05-01")}
                                holidaysData={[]}
                                selectedCountries={["DE", "GB"]}
                                primaryCountry="DE"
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
                        </div>
                        <div data-testid="layers-sheet">
                            <LayersFilterSheet
                                isOpen={true}
                                layers={DEFAULT_CALENDAR_LAYERS}
                                selectedCountries={["DE", "GB"]}
                                primaryCountry="DE"
                                countrySubregions={{}}
                                onToggleLayer={jest.fn()}
                                onResetLayers={jest.fn()}
                                onToggleCountry={jest.fn()}
                                onClose={jest.fn()}
                            />
                        </div>
                        <div data-testid="mob-breaks">
                            <MobileBreaksView
                                currentDate={new UTCDate("2026-05-01")}
                                holidaysData={[]}
                                selectedCountries={["DE", "GB"]}
                                primaryCountry="DE"
                                countrySubregions={{}}
                                layers={DEFAULT_CALENDAR_LAYERS}
                                onYearChange={jest.fn()}
                                onOpenLayers={jest.fn()}
                                onSelectBreak={jest.fn()}
                            />
                        </div>
                        <div data-testid="desk-breaks">
                            <DesktopBreaksView
                                year={2026}
                                holidaysData={[]}
                                selectedCountries={["DE", "GB"]}
                                settings={settings}
                                breakPlan={EMPTY_PLAN}
                                onSelectBreakDate={jest.fn()}
                            />
                        </div>
                    </LanguageProvider>
                );
            };

            render(<Harness />);

            for (const testId of ["mob-year-chips", "mob-month-chips", "layers-sheet", "mob-breaks", "desk-breaks"]) {
                const container = screen.getByTestId(testId);
                expect(within(container).getByRole("button", { name: /Germany/ })).toBeInTheDocument();
                expect(within(container).getByRole("button", { name: /United Kingdom/ })).toBeInTheDocument();
                expect(within(container).queryByRole("button", { name: /^(DE|GB|UK)$/ })).not.toBeInTheDocument();
            }
        });

        it("disables mobile swipe animations under prefers-reduced-motion: reduce", () => {
            for (const file of [
                "src/components/Breakaway/mobile/MobileYearView.module.css",
                "src/components/Breakaway/mobile/MobileMonthView.module.css",
                "src/components/Breakaway/mobile/MobileBreaksView.module.css",
            ]) {
                const css = fs.readFileSync(path.join(process.cwd(), file), "utf-8");
                expect(css).toContain("@media (prefers-reduced-motion: reduce)");
                expect(css).toContain("animation: none !important;");
            }
        });

        it("AnyEvents supports adding an event via Quick Add form, switching views & theme, and printing", async () => {
            installViewportMock(1280);
            localStorage.setItem(STORAGE_KEY, "2026-06-15 🎉 Launch Party");
            window.location.hash = "date=2026-06-01&mode=year";
            const printSpy = jest.spyOn(window, "print").mockImplementation(() => {});

            render(
                <LanguageProvider>
                    <AnyEvents />
                </LanguageProvider>,
            );

            // Toggle theme in top bar
            fireEvent.click(screen.getByRole("button", { name: "Toggle color theme" }));
            expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

            // Select 2026-06-20 and add an event via the Quick Add form
            fireEvent.click(screen.getByRole("button", { name: "2026-06-20" }));
            const nameInput = screen.getByLabelText("Name") as HTMLInputElement;
            fireEvent.change(nameInput, { target: { value: "Summer Picnic" } });
            fireEvent.click(screen.getByRole("button", { name: "Add event" }));

            await waitFor(() => {
                const textarea = screen.getByLabelText(/Calendar events/i) as HTMLTextAreaElement;
                expect(textarea.value).toContain("2026-06-20 🎂 Summer Picnic");
            });

            // Switch to Month and Planner views
            fireEvent.click(screen.getByRole("button", { name: "Month" }));
            expect(screen.getByRole("grid", { name: "June 2026 calendar" })).toBeInTheDocument();

            fireEvent.click(screen.getByRole("button", { name: "Planner" }));
            expect(screen.getByRole("region", { name: "Year planner calendar for 2026" })).toBeInTheDocument();

            // Export, Save PNG, Print buttons exist
            expect(screen.getByRole("button", { name: "Export .ics" })).toBeEnabled();
            expect(screen.getByRole("button", { name: "Save PNG" })).toBeEnabled();
            fireEvent.click(screen.getAllByRole("button", { name: "Print" })[0]);
            expect(printSpy).toHaveBeenCalledTimes(1);
        });

        it("SeoLandingSection renders cleanly without a router mock", () => {
            render(
                <LanguageProvider>
                    <SeoLandingSection activeRoute="Holidays" />
                </LanguageProvider>,
            );
            expect(screen.getByRole("heading", { level: 2, name: TRANSLATIONS.en.seoLanding.featuresHeading })).toBeInTheDocument();
        });
    });

    describe("Single-country restriction for long weekends & bridge days", () => {
        it("activates longWeekends and bridgeDays for 1 country, disables them for 2+ countries, and restores saved preferences on return to 1 country", () => {
            const { result, rerender } = renderHook(
                ({ countries }: { countries: readonly ("LV" | "DE")[] }) => useBreakawaySettings(countries),
                { initialProps: { countries: ["LV"] } },
            );

            expect(result.current.layers.longWeekends).toBe(true);
            expect(result.current.layers.bridgeDays).toBe(true);
            expect(result.current.storedLayers.longWeekends).toBe(true);
            expect(result.current.storedLayers.bridgeDays).toBe(true);

            // Customize bridgeDays to false while on 1 country
            act(() => {
                result.current.setLayer("bridgeDays", false);
            });
            expect(result.current.layers.longWeekends).toBe(true);
            expect(result.current.layers.bridgeDays).toBe(false);

            // Add a second country -> both longWeekends and bridgeDays become inactive
            rerender({ countries: ["LV", "DE"] });
            expect(result.current.layers.longWeekends).toBe(false);
            expect(result.current.layers.bridgeDays).toBe(false);
            expect(result.current.storedLayers.longWeekends).toBe(true);
            expect(result.current.storedLayers.bridgeDays).toBe(false);

            // Toggling/setting longWeekends or bridgeDays while multi-country is ignored
            act(() => {
                result.current.toggleLayer("longWeekends");
                result.current.setLayer("bridgeDays", true);
            });
            expect(result.current.layers.longWeekends).toBe(false);
            expect(result.current.layers.bridgeDays).toBe(false);
            expect(result.current.storedLayers.longWeekends).toBe(true);
            expect(result.current.storedLayers.bridgeDays).toBe(false);

            // Remove the second country -> saved preferences (longWeekends: true, bridgeDays: false) are restored
            rerender({ countries: ["LV"] });
            expect(result.current.layers.longWeekends).toBe(true);
            expect(result.current.layers.bridgeDays).toBe(false);
        });

        it("enables switches for 1 country and disables & unchecks them in LeftSidebar and LayersFilterSheet while hiding highlights/legends for 2+ countries", () => {
            const lvEvents = convertEvents([holidays_LV]);
            const lvBreakPlan = computeBreaksForYear(2026, lvEvents, ["LV"], "LV", {}, { includeBridges: true });

            const Harness: React.FC<{ countries: readonly ("LV" | "DE")[] }> = ({ countries }) => {
                const settings = useBreakawaySettings(countries);
                const breakPlan = computeBreaksForYear(2026, lvEvents, countries, countries[0], {}, { includeBridges: true });
                return (
                    <LanguageProvider>
                        <div data-testid="sidebar-wrap">
                            <LeftSidebar
                                currentDate={new UTCDate("2026-05-01")}
                                viewMode="year"
                                holidaysData={lvEvents}
                                selectedCountries={countries}
                                settings={settings}
                                breakPlan={breakPlan}
                                selectedDateStr="2026-05-01"
                                onSelectDate={jest.fn()}
                                onDateChange={jest.fn()}
                                onToggleCountry={jest.fn()}
                                onOpenAddCountry={jest.fn()}
                            />
                        </div>
                        <div data-testid="sheet-wrap">
                            <LayersFilterSheet
                                isOpen={true}
                                layers={settings.layers}
                                selectedCountries={countries}
                                primaryCountry={countries[0]}
                                countrySubregions={{}}
                                onToggleLayer={settings.toggleLayer}
                                onResetLayers={jest.fn()}
                                onToggleCountry={jest.fn()}
                                onClose={jest.fn()}
                            />
                        </div>
                        <div data-testid="year-wrap">
                            <DesktopYearView
                                currentDate={new UTCDate("2026-05-01")}
                                holidaysData={lvEvents}
                                selectedCountries={countries}
                                settings={settings}
                                breakPlan={lvBreakPlan}
                                selectedDateStr="2026-05-01"
                                onSelectDate={jest.fn()}
                                onOpenMonth={jest.fn()}
                            />
                        </div>
                        <div data-testid="month-wrap">
                            <DesktopMonthView
                                currentDate={new UTCDate("2026-05-01")}
                                holidaysData={lvEvents}
                                selectedCountries={countries}
                                settings={settings}
                                breakPlan={lvBreakPlan}
                                selectedDateStr="2026-05-01"
                                onSelectDate={jest.fn()}
                            />
                        </div>
                    </LanguageProvider>
                );
            };

            const { rerender } = render(<Harness countries={["LV"]} />);

            const sidebar = screen.getByTestId("sidebar-wrap");
            const sheet = screen.getByTestId("sheet-wrap");
            const yearWrap = screen.getByTestId("year-wrap");
            const monthWrap = screen.getByTestId("month-wrap");

            // Single country: switches enabled and checked; legends visible
            const sbLw = within(sidebar).getByRole("switch", { name: "Long weekends" });
            const sbBridge = within(sidebar).getByRole("switch", { name: "Bridge-day suggestions" });
            expect(sbLw).toBeEnabled();
            expect(sbLw).toHaveAttribute("aria-checked", "true");
            expect(sbBridge).toBeEnabled();
            expect(sbBridge).toHaveAttribute("aria-checked", "true");

            const shLw = within(sheet).getByRole("switch", { name: "Long weekends layer" });
            const shBridge = within(sheet).getByRole("switch", { name: "Bridge-day suggestions layer" });
            expect(shLw).toBeEnabled();
            expect(shLw).toHaveAttribute("aria-checked", "true");
            expect(shBridge).toBeEnabled();
            expect(shBridge).toHaveAttribute("aria-checked", "true");

            expect(within(yearWrap).getByText("Long weekend")).toBeInTheDocument();
            expect(within(yearWrap).getByText("Bridge day")).toBeInTheDocument();
            expect(within(monthWrap).getByText("Long weekend")).toBeInTheDocument();
            expect(within(monthWrap).getByText("+1 bridge day")).toBeInTheDocument();

            // Multi-country: switches disabled & unchecked, tooltip/subtext shown, highlights & legends hidden
            rerender(<Harness countries={["LV", "DE"]} />);

            expect(sbLw).toBeDisabled();
            expect(sbLw).toHaveAttribute("aria-checked", "false");
            expect(sbLw).toHaveAttribute("title", TRANSLATIONS.en.actionButtons.plannerSingleCountryOnly);
            expect(sbBridge).toBeDisabled();
            expect(sbBridge).toHaveAttribute("aria-checked", "false");
            expect(sbBridge).toHaveAttribute("title", TRANSLATIONS.en.actionButtons.plannerSingleCountryOnly);

            expect(shLw).toBeDisabled();
            expect(shLw).toHaveAttribute("aria-checked", "false");
            expect(shBridge).toBeDisabled();
            expect(shBridge).toHaveAttribute("aria-checked", "false");
            expect(within(sheet).getAllByText(TRANSLATIONS.en.actionButtons.plannerSingleCountryOnly)).toHaveLength(2);

            expect(within(yearWrap).queryByText("Long weekend")).not.toBeInTheDocument();
            expect(within(yearWrap).queryByText("Bridge day")).not.toBeInTheDocument();
            expect(within(monthWrap).queryByText("Long weekend")).not.toBeInTheDocument();
            expect(within(monthWrap).queryByText("+1 bridge day")).not.toBeInTheDocument();

            // Back to single country: switches re-enabled & checked, legends return
            rerender(<Harness countries={["LV"]} />);

            expect(sbLw).toBeEnabled();
            expect(sbLw).toHaveAttribute("aria-checked", "true");
            expect(sbBridge).toBeEnabled();
            expect(sbBridge).toHaveAttribute("aria-checked", "true");
            expect(shLw).toBeEnabled();
            expect(shLw).toHaveAttribute("aria-checked", "true");
            expect(shBridge).toBeEnabled();
            expect(shBridge).toHaveAttribute("aria-checked", "true");
            expect(within(yearWrap).getByText("Long weekend")).toBeInTheDocument();
            expect(within(monthWrap).getByText("Long weekend")).toBeInTheDocument();
        });
    });

    describe("Unified combined year/month selector", () => {
        it("getYearOptions and getMonthYearOptions return 10 items centered on target date and roll across year boundaries", () => {
            const years = getYearOptions(2026);
            expect(years).toHaveLength(10);
            expect(years.length).toBeLessThanOrEqual(10);
            expect(years[0]).toBe(2022);
            expect(years[years.length - 1]).toBe(2031);

            const months = getMonthYearOptions(2026, 11); // December 2026
            expect(months).toHaveLength(10);
            expect(months.length).toBeLessThanOrEqual(10);
            expect(months[0]).toEqual({ year: 2026, month: 7, value: "2026-08" });
            expect(months[4]).toEqual({ year: 2026, month: 11, value: "2026-12" });
            expect(months[5]).toEqual({ year: 2027, month: 0, value: "2027-01" });
            expect(months[9]).toEqual({ year: 2027, month: 4, value: "2027-05" });
        });

        it("MobileYearView renders prev/next year buttons and a Select Year dropdown with <= 10 options", () => {
            const onYearChange = jest.fn();
            jest.useFakeTimers();
            try {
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
                            onYearChange={onYearChange}
                            onSelectMonth={jest.fn()}
                            onSwitchToMonth={jest.fn()}
                            onToday={jest.fn()}
                            onOpenSearch={jest.fn()}
                            onOpenLayers={jest.fn()}
                            onOpenCountries={jest.fn()}
                        />
                    </LanguageProvider>,
                );

                const prevBtn = screen.getByRole("button", { name: "Previous year" });
                const nextBtn = screen.getByRole("button", { name: "Next year" });
                const yearSelect = screen.getByRole("combobox", { name: "Select Year" }) as HTMLSelectElement;
                expect(yearSelect.options.length).toBe(10);
                expect(yearSelect.options.length).toBeLessThanOrEqual(10);
                expect(yearSelect).toHaveValue("2026");

                fireEvent.change(yearSelect, { target: { value: "2028" } });
                expect(onYearChange).toHaveBeenCalledWith(2028);

                fireEvent.click(nextBtn);
                act(() => {
                    jest.advanceTimersByTime(260);
                });
                expect(onYearChange).toHaveBeenCalledWith(2027);

                fireEvent.click(prevBtn);
                act(() => {
                    jest.advanceTimersByTime(260);
                });
                expect(onYearChange).toHaveBeenCalledWith(2025);
            } finally {
                jest.useRealTimers();
            }
        });

        it("MobileMonthView renders prev/next month buttons and a Select Month dropdown with <= 10 options that navigates across year boundaries", () => {
            const onNavigateMonth = jest.fn();
            render(
                <LanguageProvider>
                    <MobileMonthView
                        currentDate={new UTCDate("2026-12-15")}
                        holidaysData={[]}
                        selectedCountries={["LV"]}
                        primaryCountry="LV"
                        countrySubregions={{}}
                        weekStart="mon"
                        layers={DEFAULT_CALENDAR_LAYERS}
                        onBackToYear={jest.fn()}
                        onNavigateMonth={onNavigateMonth}
                        onToday={jest.fn()}
                        onOpenSearch={jest.fn()}
                        onOpenLayers={jest.fn()}
                        onOpenCountries={jest.fn()}
                        onSelectDate={jest.fn()}
                    />
                </LanguageProvider>,
            );

            expect(screen.getByRole("button", { name: "Previous month" })).toBeInTheDocument();
            expect(screen.getByRole("button", { name: "Next month" })).toBeInTheDocument();
            const monthSelect = screen.getByRole("combobox", { name: "Select Month" }) as HTMLSelectElement;
            expect(monthSelect.options.length).toBe(10);
            expect(monthSelect.options.length).toBeLessThanOrEqual(10);
            expect(monthSelect).toHaveValue("2026-12");

            fireEvent.change(monthSelect, { target: { value: "2027-02" } });
            expect(onNavigateMonth).toHaveBeenCalledWith(2);

            fireEvent.change(monthSelect, { target: { value: "2026-09" } });
            expect(onNavigateMonth).toHaveBeenCalledWith(-3);
        });

        it("DesktopShell renders combined prev/next + select with <= 10 options in both year and month modes", () => {
            installViewportMock(1280);
            const onDateChange = jest.fn();

            const Harness: React.FC<{ viewMode: "year" | "month" }> = ({ viewMode }) => {
                const settings = useBreakawaySettings(["LV"]);
                return (
                    <LanguageProvider>
                        <DesktopShell
                            currentDate={new UTCDate("2026-12-15")}
                            viewMode={viewMode}
                            onViewModeChange={jest.fn()}
                            onDateChange={onDateChange}
                            holidaysData={[]}
                            selectedCountries={["LV"]}
                            onToggleCountry={jest.fn()}
                            settings={settings}
                        />
                    </LanguageProvider>
                );
            };

            const { rerender } = render(<Harness viewMode="year" />);
            const topbar = screen.getByRole("banner");
            expect(within(topbar).getByRole("button", { name: "Previous year" })).toBeInTheDocument();
            expect(within(topbar).getByRole("button", { name: "Next year" })).toBeInTheDocument();
            const yearSelect = within(topbar).getByRole("combobox", { name: "Select Year" }) as HTMLSelectElement;
            expect(yearSelect.options.length).toBe(10);
            expect(yearSelect.options.length).toBeLessThanOrEqual(10);
            expect(yearSelect).toHaveValue("2026");

            fireEvent.change(yearSelect, { target: { value: "2029" } });
            expect(onDateChange).toHaveBeenCalledTimes(1);
            expect(onDateChange.mock.calls[0][0].getFullYear()).toBe(2029);

            rerender(<Harness viewMode="month" />);
            expect(within(topbar).getByRole("button", { name: "Previous month" })).toBeInTheDocument();
            expect(within(topbar).getByRole("button", { name: "Next month" })).toBeInTheDocument();
            const monthSelect = within(topbar).getByRole("combobox", { name: "Select Month" }) as HTMLSelectElement;
            expect(monthSelect.options.length).toBe(10);
            expect(monthSelect.options.length).toBeLessThanOrEqual(10);
            expect(monthSelect).toHaveValue("2026-12");

            fireEvent.change(monthSelect, { target: { value: "2027-03" } });
            expect(onDateChange).toHaveBeenCalledTimes(2);
            expect(onDateChange.mock.calls[1][0].getFullYear()).toBe(2027);
            expect(onDateChange.mock.calls[1][0].getMonth()).toBe(2);
        });
    });

    describe("Top-panel language selector across Desktop and Mobile", () => {
        it("renders in DesktopShell, AnyEvents, and SeoInfoPage top bars and switches UI language", async () => {
            installViewportMock(1280);
            const DesktopHarness: React.FC = () => {
                const settings = useBreakawaySettings(["LV"]);
                return (
                    <LanguageProvider>
                        <DesktopShell
                            currentDate={new UTCDate("2026-05-01")}
                            viewMode="year"
                            onViewModeChange={jest.fn()}
                            onDateChange={jest.fn()}
                            holidaysData={[]}
                            selectedCountries={["LV"]}
                            onToggleCountry={jest.fn()}
                            settings={settings}
                        />
                    </LanguageProvider>
                );
            };

            const { unmount: unmountDesktop } = render(<DesktopHarness />);
            const topbar = screen.getByRole("banner");
            const desktopSelect = within(topbar).getByRole("combobox", {
                name: TRANSLATIONS.en.languageSelector.ariaLabel,
            }) as HTMLSelectElement;
            expect(desktopSelect.options).toHaveLength(SUPPORTED_LANGUAGES.length);
            expect(desktopSelect).toHaveValue("en");
            expect(within(topbar).getByText("EN")).toBeInTheDocument();

            fireEvent.change(desktopSelect, { target: { value: "de" } });
            await waitFor(() => {
                expect(document.documentElement.lang).toBe("de");
            });
            expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("de");
            expect(within(topbar).getByText("DE")).toBeInTheDocument();
            expect(within(topbar).getByRole("button", { name: TRANSLATIONS.de.controls.today })).toBeInTheDocument();
            expect(
                within(topbar).getByRole("combobox", { name: TRANSLATIONS.de.languageSelector.ariaLabel }),
            ).toHaveValue("de");
            unmountDesktop();

            // CustomEventsWorkspace (AnyEvents) top bar
            setStoredLanguage(DEFAULT_LANGUAGE);
            document.documentElement.lang = "en";
            const { unmount: unmountEvents } = render(
                <LanguageProvider>
                    <AnyEvents />
                </LanguageProvider>,
            );
            const eventsTopbar = screen.getByRole("banner");
            const eventsLangSelect = within(eventsTopbar).getByRole("combobox", {
                name: TRANSLATIONS.en.languageSelector.ariaLabel,
            }) as HTMLSelectElement;
            fireEvent.change(eventsLangSelect, { target: { value: "fr" } });
            await waitFor(() => {
                expect(document.documentElement.lang).toBe("fr");
            });
            expect(
                screen.getByRole("heading", { level: 1, name: TRANSLATIONS.fr.breakaway.customEventsEditor }),
            ).toBeInTheDocument();
            unmountEvents();

            // SeoInfoPage top bar
            setStoredLanguage(DEFAULT_LANGUAGE);
            document.documentElement.lang = "en";
            render(
                <LanguageProvider>
                    <SeoInfoPage onBack={jest.fn()} />
                </LanguageProvider>,
            );
            const seoTopbar = screen.getByRole("banner");
            const seoLangSelect = within(seoTopbar).getByRole("combobox", {
                name: TRANSLATIONS.en.languageSelector.ariaLabel,
            }) as HTMLSelectElement;
            fireEvent.change(seoLangSelect, { target: { value: "es" } });
            await waitFor(() => {
                expect(document.documentElement.lang).toBe("es");
            });
            expect(within(seoTopbar).getByRole("button", { name: new RegExp(TRANSLATIONS.es.breakaway.backToCalendar) })).toBeInTheDocument();
        });

        it("renders compact mobile selector in MobileYearView and MobileMonthView .topNavGroup and switches UI language", async () => {
            installViewportMock(390);
            const may2026 = new UTCDate("2026-05-15");

            const { rerender } = render(
                <LanguageProvider>
                    <MobileShell
                        currentDate={may2026}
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

            const yearSelect = screen.getByRole("combobox", {
                name: TRANSLATIONS.en.languageSelector.ariaLabel,
            }) as HTMLSelectElement;
            expect(yearSelect.options).toHaveLength(SUPPORTED_LANGUAGES.length);
            expect(yearSelect).toHaveValue("en");
            expect(screen.queryByText("EN")).not.toBeInTheDocument();

            fireEvent.change(yearSelect, { target: { value: "lv" } });
            await waitFor(() => {
                expect(document.documentElement.lang).toBe("lv");
            });
            expect(screen.getByRole("button", { name: TRANSLATIONS.lv.controls.todayAria })).toHaveTextContent(
                TRANSLATIONS.lv.controls.today,
            );
            expect(screen.getByRole("tab", { name: TRANSLATIONS.lv.breakaway.year })).toBeInTheDocument();

            // Switch to MobileMonthView and verify selector stays mounted and switches language
            rerender(
                <LanguageProvider>
                    <MobileShell
                        currentDate={may2026}
                        holidaysData={[]}
                        selectedCountries={["LV"]}
                        mode="month"
                        onDateChange={jest.fn()}
                        onNavigateMonth={jest.fn()}
                        onModeChange={jest.fn()}
                        onToggleCountry={jest.fn()}
                    />
                </LanguageProvider>,
            );

            const monthLangSelect = screen.getByRole("combobox", {
                name: TRANSLATIONS.lv.languageSelector.ariaLabel,
            }) as HTMLSelectElement;
            expect(monthLangSelect).toHaveValue("lv");
            fireEvent.change(monthLangSelect, { target: { value: "ru" } });
            await waitFor(() => {
                expect(document.documentElement.lang).toBe("ru");
            });
            expect(screen.getByRole("button", { name: TRANSLATIONS.ru.controls.todayAria })).toHaveTextContent(
                TRANSLATIONS.ru.controls.today,
            );
        });
    });

    describe("Desktop swipe actions (trackpad wheel & mouse pointer drag)", () => {
        it("DesktopShell responds to horizontal trackpad wheel swipes with live finger tracking, gesture-end commit, spring-back below threshold, and inertia cooldown", () => {
            installViewportMock(1280);
            const onNavigateMonth = jest.fn();
            const onDateChange = jest.fn();

            const Harness: React.FC<{ viewMode: "month" | "year" }> = ({ viewMode }) => {
                const settings = useBreakawaySettings(["LV"]);
                return (
                    <LanguageProvider>
                        <DesktopShell
                            currentDate={new UTCDate("2026-05-15")}
                            viewMode={viewMode}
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

            jest.useFakeTimers();
            try {
                const { rerender } = render(<Harness viewMode="month" />);
                const main = screen.getByRole("main");
                Object.defineProperty(main, "clientWidth", { configurable: true, value: 800 });
                const swipeViewport = main.firstElementChild as HTMLElement;
                const swipeTrack = swipeViewport.firstElementChild as HTMLElement;
                expect(swipeViewport).toHaveClass("swipeViewport");
                expect(swipeTrack).toHaveClass("swipeTrack");

                // Vertical scroll (absX <= absY * 1.3) and sub-pixel noise -> ignored
                fireEvent.wheel(main, { deltaX: 25, deltaY: 120 });
                fireEvent.wheel(main, { deltaX: 80, deltaY: 120 });
                fireEvent.wheel(main, { deltaX: 0.5, deltaY: 0 });
                expect(onNavigateMonth).not.toHaveBeenCalled();
                expect(swipeTrack).not.toHaveClass("swipeDragging");
                expect(within(main).queryByRole("region", { name: /June 2026 month view/i })).not.toBeInTheDocument();

                // Active 2-finger gesture: updates .swipeTrack live and mounts adjacent pane, without committing mid-gesture
                fireEvent.wheel(main, { deltaX: 40, deltaY: 0 });
                expect(onNavigateMonth).not.toHaveBeenCalled();
                expect(swipeTrack).toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(-40px)");
                expect(swipeTrack.style.transition).toBe("none");
                expect(within(main).getByRole("region", { name: /June 2026 month view/i })).toBeInTheDocument();

                act(() => {
                    jest.advanceTimersByTime(30);
                });
                fireEvent.wheel(main, { deltaX: 55, deltaY: 0 });
                // Even above 80px threshold, stays in live drag until gesture finishes
                expect(onNavigateMonth).not.toHaveBeenCalled();
                expect(swipeTrack).toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(-95px)");

                // Advancing past WHEEL_GESTURE_END_MS (70ms) starts the 260ms settle transition
                act(() => {
                    jest.advanceTimersByTime(70);
                });
                expect(onNavigateMonth).not.toHaveBeenCalled();
                expect(swipeTrack).not.toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(-100%)");
                expect(swipeTrack.style.transition).toBe("transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)");
                expect(within(main).getByRole("region", { name: /June 2026 month view/i })).toBeInTheDocument();

                // Inertia tail arriving during settle is ignored and extends inertia tracking
                act(() => {
                    jest.advanceTimersByTime(100);
                });
                fireEvent.wheel(main, { deltaX: 60, deltaY: 0 });
                expect(swipeTrack.style.transform).toBe("translateX(-100%)");
                act(() => {
                    jest.advanceTimersByTime(100);
                });
                fireEvent.wheel(main, { deltaX: 40, deltaY: 0 });
                expect(swipeTrack.style.transform).toBe("translateX(-100%)");

                // Finish remaining 60ms of 260ms settle -> commits month change
                act(() => {
                    jest.advanceTimersByTime(60);
                });
                expect(onNavigateMonth).toHaveBeenCalledTimes(1);
                expect(onNavigateMonth).toHaveBeenCalledWith(1);
                expect(swipeTrack.style.transform).toBe("translateX(0)");
                expect(within(main).queryByRole("region", { name: /June 2026 month view/i })).not.toBeInTheDocument();

                // Trailing momentum wheel events arriving right after commit (< 140ms gap within 550ms cooldown) -> ignored
                act(() => {
                    jest.advanceTimersByTime(60);
                });
                fireEvent.wheel(main, { deltaX: 120, deltaY: 0 });
                act(() => {
                    jest.advanceTimersByTime(60);
                });
                fireEvent.wheel(main, { deltaX: -120, deltaY: 0 });
                expect(swipeTrack).not.toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(0)");
                act(() => {
                    jest.advanceTimersByTime(200);
                });
                expect(onNavigateMonth).toHaveBeenCalledTimes(1);

                // Small horizontal wheel nudge below 80px springs back to translateX(0) without changing month
                fireEvent.wheel(main, { deltaX: 50, deltaY: 0 });
                expect(swipeTrack).toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(-50px)");
                expect(within(main).getByRole("region", { name: /June 2026 month view/i })).toBeInTheDocument();

                act(() => {
                    jest.advanceTimersByTime(70);
                });
                expect(swipeTrack).not.toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(0)");
                expect(swipeTrack.style.transition).toBe("transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)");
                expect(within(main).getByRole("region", { name: /June 2026 month view/i })).toBeInTheDocument();

                act(() => {
                    jest.advanceTimersByTime(220);
                });
                expect(onNavigateMonth).toHaveBeenCalledTimes(1);
                expect(within(main).queryByRole("region", { name: /June 2026 month view/i })).not.toBeInTheDocument();

                // Negative deltaX -> previous month ("right" swipe)
                fireEvent.wheel(main, { deltaX: -90, deltaY: 0 });
                expect(swipeTrack.style.transform).toBe("translateX(90px)");
                expect(within(main).getByRole("region", { name: /April 2026 month view/i })).toBeInTheDocument();
                expect(onNavigateMonth).toHaveBeenCalledTimes(1);

                act(() => {
                    jest.advanceTimersByTime(70);
                });
                expect(swipeTrack.style.transform).toBe("translateX(100%)");
                expect(swipeTrack.style.transition).toBe("transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)");

                act(() => {
                    jest.advanceTimersByTime(260);
                });
                expect(onNavigateMonth).toHaveBeenCalledTimes(2);
                expect(onNavigateMonth).toHaveBeenLastCalledWith(-1);

                // Quiet gap >= 140ms allows a brand-new gesture even within 550ms cooldown; Year mode steps year
                rerender(<Harness viewMode="year" />);
                act(() => {
                    jest.advanceTimersByTime(150);
                });
                fireEvent.wheel(main, { deltaX: 85, deltaY: 0 });
                expect(onDateChange).not.toHaveBeenCalled();
                expect(swipeTrack).toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(-85px)");
                expect(within(main).getByRole("grid", { name: /2027/i })).toBeInTheDocument();

                act(() => {
                    jest.advanceTimersByTime(70);
                });
                expect(onDateChange).not.toHaveBeenCalled();
                expect(swipeTrack.style.transform).toBe("translateX(-100%)");

                act(() => {
                    jest.advanceTimersByTime(260);
                });
                expect(onDateChange).toHaveBeenCalledTimes(1);
                expect(onDateChange.mock.calls[0][0].getFullYear()).toBe(2027);
            } finally {
                jest.useRealTimers();
            }
        });

        it("DesktopShell commits macOS trackpad flicks immediately on deceleration or autoCommitDist while keeping 70ms debounce for slow drags and spring-back for nudges", () => {
            installViewportMock(1280);
            const onNavigateMonth = jest.fn();

            const Harness: React.FC = () => {
                const settings = useBreakawaySettings(["LV"]);
                return (
                    <LanguageProvider>
                        <DesktopShell
                            currentDate={new UTCDate("2026-05-15")}
                            viewMode="month"
                            onViewModeChange={jest.fn()}
                            onDateChange={jest.fn()}
                            onNavigateMonth={onNavigateMonth}
                            holidaysData={[]}
                            selectedCountries={["LV"]}
                            onToggleCountry={jest.fn()}
                            settings={settings}
                        />
                    </LanguageProvider>
                );
            };

            jest.useFakeTimers();
            try {
                render(<Harness />);
                const main = screen.getByRole("main");
                Object.defineProperty(main, "clientWidth", { configurable: true, value: 800 });
                const swipeViewport = main.firstElementChild as HTMLElement;
                const swipeTrack = swipeViewport.firstElementChild as HTMLElement;

                // 1. macOS-style flick with inertial deceleration (45, 50, 10) commits immediately on deceleration
                fireEvent.wheel(main, { deltaX: 45, deltaY: 0 });
                expect(swipeTrack).toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(-45px)");

                act(() => {
                    jest.advanceTimersByTime(16);
                });
                fireEvent.wheel(main, { deltaX: 50, deltaY: 0 });
                expect(swipeTrack).toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(-95px)");

                act(() => {
                    jest.advanceTimersByTime(16);
                });
                fireEvent.wheel(main, { deltaX: 10, deltaY: 0 });
                // Immediately enters 260ms settle without waiting 70ms gesture-end timer
                expect(swipeTrack).not.toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(-100%)");
                expect(swipeTrack.style.transition).toBe("transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)");
                expect(onNavigateMonth).not.toHaveBeenCalled();

                // Trailing inertia ticks during settle (3, 2, 1, ...) are absorbed
                for (const deltaX of [3, 2, 1, 1, 1]) {
                    act(() => {
                        jest.advanceTimersByTime(50);
                    });
                    fireEvent.wheel(main, { deltaX, deltaY: 0 });
                    expect(swipeTrack.style.transform).toBe("translateX(-100%)");
                }

                // Finish remaining settle (260 - 250 = 10ms) -> commits exactly once
                act(() => {
                    jest.advanceTimersByTime(10);
                });
                expect(onNavigateMonth).toHaveBeenCalledTimes(1);
                expect(onNavigateMonth).toHaveBeenCalledWith(1);

                // Post-settle trailing inertia ticks arriving every 80ms (< 140ms gap) are absorbed past 550ms
                for (let i = 0; i < 8; i++) {
                    act(() => {
                        jest.advanceTimersByTime(80);
                    });
                    fireEvent.wheel(main, { deltaX: 2, deltaY: 0 });
                    expect(swipeTrack).not.toHaveClass("swipeDragging");
                    expect(swipeTrack.style.transform).toBe("translateX(0)");
                }
                expect(onNavigateMonth).toHaveBeenCalledTimes(1);

                // Quiet gap >= 140ms resets inertia cooldown
                act(() => {
                    jest.advanceTimersByTime(150);
                });

                // 2. Large drag hitting autoCommitDist (min(800 * 0.55, 320) = 320px) commits immediately
                fireEvent.wheel(main, { deltaX: -180, deltaY: 0 });
                expect(swipeTrack).toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(180px)");

                act(() => {
                    jest.advanceTimersByTime(16);
                });
                fireEvent.wheel(main, { deltaX: -150, deltaY: 0 });
                expect(swipeTrack).not.toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(100%)");

                act(() => {
                    jest.advanceTimersByTime(260);
                });
                expect(onNavigateMonth).toHaveBeenCalledTimes(2);
                expect(onNavigateMonth).toHaveBeenLastCalledWith(-1);

                // Quiet gap >= 140ms for next gesture
                act(() => {
                    jest.advanceTimersByTime(150);
                });

                // 3. Slow, moderate 2-finger drag (45, 45 = 90px, no deceleration) tracks live and commits 70ms after gesture ends
                fireEvent.wheel(main, { deltaX: 45, deltaY: 0 });
                expect(swipeTrack).toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(-45px)");

                act(() => {
                    jest.advanceTimersByTime(30);
                });
                fireEvent.wheel(main, { deltaX: 45, deltaY: 0 });
                expect(swipeTrack).toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(-90px)");
                expect(onNavigateMonth).toHaveBeenCalledTimes(2);

                act(() => {
                    jest.advanceTimersByTime(69);
                });
                expect(swipeTrack).toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(-90px)");

                act(() => {
                    jest.advanceTimersByTime(1);
                });
                expect(swipeTrack).not.toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(-100%)");

                act(() => {
                    jest.advanceTimersByTime(260);
                });
                expect(onNavigateMonth).toHaveBeenCalledTimes(3);
                expect(onNavigateMonth).toHaveBeenLastCalledWith(1);

                // Quiet gap >= 140ms
                act(() => {
                    jest.advanceTimersByTime(150);
                });

                // 4. Small nudge (< 80px) springs back smoothly to translateX(0) after 70ms
                fireEvent.wheel(main, { deltaX: 35, deltaY: 0 });
                act(() => {
                    jest.advanceTimersByTime(20);
                });
                fireEvent.wheel(main, { deltaX: 25, deltaY: 0 });
                expect(swipeTrack).toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(-60px)");

                act(() => {
                    jest.advanceTimersByTime(70);
                });
                expect(swipeTrack).not.toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(0)");
                expect(swipeTrack.style.transition).toBe("transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)");

                act(() => {
                    jest.advanceTimersByTime(220);
                });
                expect(onNavigateMonth).toHaveBeenCalledTimes(3);
            } finally {
                jest.useRealTimers();
            }
        });

        it("DesktopShell responds to horizontal mouse pointer drag with 1:1 side-by-side carousel, 260ms settle, 220ms spring-back, and click suppression", () => {
            installViewportMock(1280);
            const onNavigateMonth = jest.fn();
            const onDateChange = jest.fn();

            const Harness: React.FC = () => {
                const settings = useBreakawaySettings(["LV"]);
                return (
                    <LanguageProvider>
                        <DesktopShell
                            currentDate={new UTCDate("2026-05-15")}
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

            jest.useFakeTimers();
            try {
                render(<Harness />);
                const main = screen.getByRole("main");
                Object.defineProperty(main, "clientWidth", { configurable: true, value: 800 });
                const swipeViewport = main.firstElementChild as HTMLElement;
                const swipeTrack = swipeViewport.firstElementChild as HTMLElement;
                expect(swipeViewport).toHaveClass("swipeViewport");
                expect(swipeTrack).toHaveClass("swipeTrack");

                // Secondary button drag is ignored
                fireEvent.pointerDown(main, { pointerType: "mouse", button: 2, clientX: 300, clientY: 150 });
                fireEvent.pointerMove(main, { pointerType: "mouse", clientX: 160, clientY: 150 });
                fireEvent.pointerUp(main, { pointerType: "mouse", clientX: 160, clientY: 150 });
                expect(onNavigateMonth).not.toHaveBeenCalled();

                // Primary mouse drag left -> 1:1 translate + adjacent next pane mounted side-by-side
                fireEvent.pointerDown(main, { pointerType: "mouse", button: 0, clientX: 300, clientY: 150 });
                fireEvent.pointerMove(main, { pointerType: "mouse", clientX: 200, clientY: 150 });
                expect(swipeTrack).toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(-100px)");
                expect(swipeTrack.style.transition).toBe("none");
                const nextRegion = within(main).getByRole("region", { name: /June 2026 month view/i });
                expect(nextRegion.parentElement).toHaveClass("adjacentPane", "nextPane");

                // Release above threshold -> transitions to translateX(-100%) and commits after 260ms
                fireEvent.pointerUp(main, { pointerType: "mouse", clientX: 200, clientY: 150 });
                expect(onNavigateMonth).not.toHaveBeenCalled();
                expect(swipeTrack).not.toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(-100%)");
                expect(swipeTrack.style.transition).toBe("transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)");
                expect(within(main).getByRole("region", { name: /June 2026 month view/i })).toBeInTheDocument();

                // Stray click right after drag release is suppressed (does not select the day)
                const currentPane = swipeTrack.querySelector(".swipePane") as HTMLElement;
                const dayCell = within(currentPane).getByRole("gridcell", { name: "2026-05-10" });
                expect(dayCell).toHaveAttribute("aria-selected", "false");
                const clickResult = fireEvent.click(dayCell);
                expect(clickResult).toBe(false);
                expect(dayCell).toHaveAttribute("aria-selected", "false");

                act(() => {
                    jest.advanceTimersByTime(260);
                });
                expect(onNavigateMonth).toHaveBeenCalledTimes(1);
                expect(onNavigateMonth).toHaveBeenCalledWith(1);
                expect(swipeTrack.style.transform).toBe("translateX(0)");
                expect(within(main).queryByRole("region", { name: /June 2026 month view/i })).not.toBeInTheDocument();

                // Short drag below minDistance (dx = -30) -> springs back over 220ms without committing
                fireEvent.pointerDown(main, { pointerType: "mouse", button: 0, clientX: 300, clientY: 150 });
                fireEvent.pointerMove(main, { pointerType: "mouse", clientX: 270, clientY: 150 });
                expect(swipeTrack.style.transform).toBe("translateX(-30px)");
                expect(within(main).getByRole("region", { name: /June 2026 month view/i })).toBeInTheDocument();

                fireEvent.pointerUp(main, { pointerType: "mouse", clientX: 270, clientY: 150 });
                expect(swipeTrack.style.transform).toBe("translateX(0)");
                expect(swipeTrack.style.transition).toBe("transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)");
                expect(within(main).getByRole("region", { name: /June 2026 month view/i })).toBeInTheDocument();

                act(() => {
                    jest.advanceTimersByTime(220);
                });
                expect(onNavigateMonth).toHaveBeenCalledTimes(1);
                expect(within(main).queryByRole("region", { name: /June 2026 month view/i })).not.toBeInTheDocument();

                // Primary mouse drag right -> previous month side-by-side + 260ms settle to translateX(100%)
                fireEvent.pointerDown(main, { pointerType: "mouse", button: 0, clientX: 150, clientY: 150 });
                fireEvent.pointerMove(main, { pointerType: "mouse", clientX: 260, clientY: 150 });
                expect(swipeTrack).toHaveClass("swipeDragging");
                expect(swipeTrack.style.transform).toBe("translateX(110px)");
                const prevRegion = within(main).getByRole("region", { name: /April 2026 month view/i });
                expect(prevRegion.parentElement).toHaveClass("adjacentPane", "prevPane");

                fireEvent.pointerUp(main, { pointerType: "mouse", clientX: 260, clientY: 150 });
                expect(swipeTrack.style.transform).toBe("translateX(100%)");
                expect(swipeTrack.style.transition).toBe("transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)");

                act(() => {
                    jest.advanceTimersByTime(260);
                });
                expect(onNavigateMonth).toHaveBeenCalledTimes(2);
                expect(onNavigateMonth).toHaveBeenLastCalledWith(-1);
            } finally {
                jest.useRealTimers();
            }
        });

        it("CustomEventsWorkspace uses side-by-side carousel swipe on desktop Month & Year views", () => {
            installViewportMock(1280);
            const onDateChange = jest.fn();
            const onNavigateMonth = jest.fn();

            const Harness: React.FC<{ mode: "year" | "month" }> = ({ mode }) => {
                const settings = useBreakawaySettings([]);
                return (
                    <LanguageProvider>
                        <CustomEventsWorkspace
                            currentDate={new UTCDate("2026-05-15")}
                            mode={mode}
                            isMobile={false}
                            holidaysData={[]}
                            dataText=""
                            setDataText={jest.fn()}
                            setHolidaysData={jest.fn()}
                            settings={settings}
                            onDateChange={onDateChange}
                            onNavigateMonth={onNavigateMonth}
                            onModeChange={jest.fn()}
                            onNewEvent={jest.fn()}
                            onEditEvent={jest.fn()}
                            onDeleteEvent={jest.fn()}
                        />
                    </LanguageProvider>
                );
            };

            jest.useFakeTimers();
            try {
                const { rerender } = render(<Harness mode="year" />);
                const main = screen.getByRole("main");
                Object.defineProperty(main, "clientWidth", { configurable: true, value: 900 });
                const swipeViewport = main.firstElementChild as HTMLElement;
                const swipeTrack = swipeViewport.firstElementChild as HTMLElement;
                expect(swipeViewport).toHaveClass("swipeViewport");
                expect(swipeTrack).toHaveClass("swipeTrack");

                // Drag left on Year view mounts 2027 adjacent pane side-by-side and settles over 260ms
                fireEvent.pointerDown(main, { pointerType: "mouse", button: 0, clientX: 400, clientY: 150 });
                fireEvent.pointerMove(main, { pointerType: "mouse", clientX: 280, clientY: 150 });
                expect(swipeTrack.style.transform).toBe("translateX(-120px)");
                expect(within(main).getByRole("grid", { name: /2027/i })).toBeInTheDocument();

                fireEvent.pointerUp(main, { pointerType: "mouse", clientX: 280, clientY: 150 });
                expect(onDateChange).not.toHaveBeenCalled();
                expect(swipeTrack.style.transform).toBe("translateX(-100%)");
                expect(swipeTrack.style.transition).toBe("transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)");
                act(() => {
                    jest.advanceTimersByTime(260);
                });
                expect(onDateChange).toHaveBeenCalledTimes(1);
                expect(onDateChange.mock.calls[0][0].getFullYear()).toBe(2027);

                // Switch to Month view and swipe right via wheel -> April 2026
                rerender(<Harness mode="month" />);
                fireEvent.wheel(main, { deltaX: -90, deltaY: 0 });
                expect(onNavigateMonth).not.toHaveBeenCalled();
                expect(swipeTrack.style.transform).toBe("translateX(90px)");
                expect(within(main).getByRole("region", { name: /April 2026 month view/i })).toBeInTheDocument();
                act(() => {
                    jest.advanceTimersByTime(70);
                });
                expect(onNavigateMonth).not.toHaveBeenCalled();
                expect(swipeTrack.style.transform).toBe("translateX(100%)");
                act(() => {
                    jest.advanceTimersByTime(260);
                });
                expect(onNavigateMonth).toHaveBeenCalledTimes(1);
                expect(onNavigateMonth).toHaveBeenCalledWith(-1);
            } finally {
                jest.useRealTimers();
            }
        });
    });
});
