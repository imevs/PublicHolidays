import * as fs from "fs";
import * as path from "path";
import "@testing-library/jest-dom";
import { cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";

jest.mock("react-router", () => ({
    useNavigate: () => jest.fn(),
    useSearchParams: () => [new URLSearchParams()],
    useInRouterContext: () => false,
}));
jest.mock("../components/Breakaway/mobile/MobileShell.module.css", () => ({
    __esModule: true,
    default: new Proxy({}, { get: (_target, prop) => String(prop) }),
}));

import { MobileShell } from "../components/Breakaway/mobile/MobileShell.tsx";
import { BREAKAWAY_THEME_KEY, useBreakawaySettings } from "../hooks/useBreakawaySettings.ts";
import { LanguageProvider } from "../i18n/LanguageContext.tsx";
import { isIOSDevice } from "../utils/isIOSDevice.ts";
import { UTCDate } from "../utils/UTCDate.ts";

const NAVIGATOR_KEYS = ["userAgent", "platform", "maxTouchPoints"] as const;
type NavigatorKey = (typeof NAVIGATOR_KEYS)[number];

const originalDescriptors: Partial<Record<NavigatorKey, PropertyDescriptor | undefined>> = {
    userAgent: Object.getOwnPropertyDescriptor(window.navigator, "userAgent"),
    platform: Object.getOwnPropertyDescriptor(window.navigator, "platform"),
    maxTouchPoints: Object.getOwnPropertyDescriptor(window.navigator, "maxTouchPoints"),
};

function mockNavigator(opts: { userAgent: string; platform: string; maxTouchPoints: number }) {
    Object.defineProperty(window.navigator, "userAgent", {
        value: opts.userAgent,
        configurable: true,
    });
    Object.defineProperty(window.navigator, "platform", {
        value: opts.platform,
        configurable: true,
    });
    Object.defineProperty(window.navigator, "maxTouchPoints", {
        value: opts.maxTouchPoints,
        configurable: true,
    });
}

function restoreNavigator() {
    for (const key of NAVIGATOR_KEYS) {
        const descriptor = originalDescriptors[key];
        if (descriptor) {
            Object.defineProperty(window.navigator, key, descriptor);
        } else {
            delete (window.navigator as unknown as Record<string, unknown>)[key];
        }
    }
}

function installMatchMediaMock(prefersDark: boolean) {
    window.matchMedia = jest.fn().mockImplementation((query: string) => ({
        matches: query.includes("prefers-color-scheme: dark") ? prefersDark : false,
        media: query,
        onchange: null,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        addListener: jest.fn(),
        removeListener: jest.fn(),
        dispatchEvent: jest.fn(),
    }));
}

describe("iOS device detection and default Liquid Glass theme", () => {
    beforeEach(() => {
        window.localStorage.clear();
        document.documentElement.removeAttribute("data-theme");
        installMatchMediaMock(false);
    });

    afterEach(() => {
        cleanup();
        window.localStorage.clear();
        restoreNavigator();
    });

    describe("isIOSDevice", () => {
        it("returns true for iPhone user agent", () => {
            mockNavigator({
                userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
                platform: "iPhone",
                maxTouchPoints: 5,
            });
            expect(isIOSDevice()).toBe(true);
        });

        it("returns true for iPad user agent", () => {
            mockNavigator({
                userAgent: "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
                platform: "iPad",
                maxTouchPoints: 5,
            });
            expect(isIOSDevice()).toBe(true);
        });

        it("returns true for iPod user agent", () => {
            mockNavigator({
                userAgent: "Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1",
                platform: "iPod touch",
                maxTouchPoints: 5,
            });
            expect(isIOSDevice()).toBe(true);
        });

        it("returns true for iPadOS desktop-mode (MacIntel with maxTouchPoints > 1)", () => {
            mockNavigator({
                userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
                platform: "MacIntel",
                maxTouchPoints: 5,
            });
            expect(isIOSDevice()).toBe(true);
        });

        it("returns false for desktop macOS (MacIntel with maxTouchPoints 0)", () => {
            mockNavigator({
                userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
                platform: "MacIntel",
                maxTouchPoints: 0,
            });
            expect(isIOSDevice()).toBe(false);
        });

        it("returns false for Android and Windows user agents", () => {
            mockNavigator({
                userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36",
                platform: "Linux armv8l",
                maxTouchPoints: 5,
            });
            expect(isIOSDevice()).toBe(false);

            mockNavigator({
                userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
                platform: "Win32",
                maxTouchPoints: 0,
            });
            expect(isIOSDevice()).toBe(false);
        });
    });

    describe("useBreakawaySettings iOS default theme", () => {
        const iPhoneNav = {
            userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
            platform: "iPhone",
            maxTouchPoints: 5,
        };

        const desktopNav = {
            userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
            platform: "MacIntel",
            maxTouchPoints: 0,
        };

        it("defaults to themeMode ios and resolvedTheme ios on iOS in light mode", () => {
            mockNavigator(iPhoneNav);
            installMatchMediaMock(false);

            const { result } = renderHook(() => useBreakawaySettings());
            expect(result.current.themeMode).toBe("ios");
            expect(result.current.resolvedTheme).toBe("ios");
            expect(document.documentElement.getAttribute("data-theme")).toBe("ios");
        });

        it("defaults to themeMode ios and resolvedTheme ios-dark on iOS in dark mode", () => {
            mockNavigator(iPhoneNav);
            installMatchMediaMock(true);

            const { result } = renderHook(() => useBreakawaySettings());
            expect(result.current.themeMode).toBe("ios");
            expect(result.current.resolvedTheme).toBe("ios-dark");
            expect(document.documentElement.getAttribute("data-theme")).toBe("ios-dark");
        });

        it("defaults to themeMode light on non-iOS with empty localStorage", () => {
            mockNavigator(desktopNav);
            installMatchMediaMock(false);

            const { result } = renderHook(() => useBreakawaySettings());
            expect(result.current.themeMode).toBe("light");
            expect(result.current.resolvedTheme).toBe("light");
        });

        it.each(["light", "dark", "system"] as const)(
            "respects saved breakaway_theme %s even on iOS",
            (savedMode) => {
                mockNavigator(iPhoneNav);
                installMatchMediaMock(false);
                window.localStorage.setItem(BREAKAWAY_THEME_KEY, savedMode);

                const { result } = renderHook(() => useBreakawaySettings());
                expect(result.current.themeMode).toBe(savedMode);
            },
        );

        it("resolves themeMode ios-light to ios even when prefers-color-scheme: dark is true", () => {
            mockNavigator(desktopNav);
            installMatchMediaMock(true);
            window.localStorage.setItem(BREAKAWAY_THEME_KEY, "ios-light");

            const { result } = renderHook(() => useBreakawaySettings());
            expect(result.current.themeMode).toBe("ios-light");
            expect(result.current.resolvedTheme).toBe("ios");
            expect(document.documentElement.getAttribute("data-theme")).toBe("ios");
        });

        it("resolves themeMode ios-dark to ios-dark even when prefers-color-scheme: dark is false", () => {
            mockNavigator(desktopNav);
            installMatchMediaMock(false);
            window.localStorage.setItem(BREAKAWAY_THEME_KEY, "ios-dark");

            const { result } = renderHook(() => useBreakawaySettings());
            expect(result.current.themeMode).toBe("ios-dark");
            expect(result.current.resolvedTheme).toBe("ios-dark");
            expect(document.documentElement.getAttribute("data-theme")).toBe("ios-dark");
        });
    });

    describe("MobileShell bottom tab bar indicator and sticky mobile headers", () => {
        it("renders .tabIndicator in MobileShell and updates --active-tab-index when clicking tabs", () => {
            render(
                <LanguageProvider>
                    <MobileShell
                        currentDate={new UTCDate("2026-05-15")}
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
            const indicator = nav.querySelector(".tabIndicator");
            expect(indicator).toBeInTheDocument();
            expect(nav.style.getPropertyValue("--active-tab-index")).toBe("0");

            fireEvent.click(within(nav).getByRole("button", { name: "Breaks" }));
            expect(nav.style.getPropertyValue("--active-tab-index")).toBe("1");

            fireEvent.click(within(nav).getByRole("button", { name: "Countries" }));
            expect(nav.style.getPropertyValue("--active-tab-index")).toBe("2");

            fireEvent.click(within(nav).getByRole("button", { name: "Settings" }));
            expect(nav.style.getPropertyValue("--active-tab-index")).toBe("3");

            fireEvent.click(within(nav).getByRole("button", { name: "Info" }));
            expect(nav.style.getPropertyValue("--active-tab-index")).toBe("4");

            fireEvent.click(within(nav).getByRole("button", { name: "Calendar" }));
            expect(nav.style.getPropertyValue("--active-tab-index")).toBe("0");
        });

        it("defines position: sticky top bars and overflow-x: clip on mobile views", () => {
            const mobileDir = path.join(process.cwd(), "src/components/Breakaway/mobile");
            const shellCss = fs.readFileSync(path.join(mobileDir, "MobileShell.module.css"), "utf-8");
            const yearCss = fs.readFileSync(path.join(mobileDir, "MobileYearView.module.css"), "utf-8");
            const monthCss = fs.readFileSync(path.join(mobileDir, "MobileMonthView.module.css"), "utf-8");
            const breaksCss = fs.readFileSync(path.join(mobileDir, "MobileBreaksView.module.css"), "utf-8");
            const countriesCss = fs.readFileSync(path.join(mobileDir, "MobileCountriesView.module.css"), "utf-8");
            const settingsCss = fs.readFileSync(path.join(mobileDir, "MobileSettingsView.module.css"), "utf-8");

            expect(shellCss).toMatch(/\.calendarTransitionWrap\s*\{[^}]*overflow-x:\s*clip;/);
            expect(shellCss).not.toMatch(/\.calendarTransitionWrap\s*\{[^}]*overflow-x:\s*hidden;/);

            expect(yearCss).toMatch(/\.root\s*\{[^}]*overflow-x:\s*clip;/);
            expect(yearCss).not.toMatch(/\.root\s*\{[^}]*overflow-x:\s*hidden;/);
            expect(yearCss).toMatch(/\.stickyTop\s*\{[^}]*position:\s*sticky;[^}]*top:\s*0;[^}]*background:\s*transparent;/);

            expect(monthCss).toMatch(/\.root\s*\{[^}]*overflow-x:\s*clip;/);
            expect(monthCss).not.toMatch(/\.root\s*\{[^}]*overflow-x:\s*hidden;/);
            expect(monthCss).toMatch(/\.stickyTop\s*\{[^}]*position:\s*sticky;[^}]*top:\s*0;[^}]*background:\s*transparent;/);

            expect(breaksCss).toMatch(/\.root\s*\{[^}]*overflow-x:\s*clip;/);
            expect(breaksCss).not.toMatch(/\.root\s*\{[^}]*overflow-x:\s*hidden;/);
            expect(breaksCss).toMatch(/\.topNav\s*\{[^}]*position:\s*sticky;[^}]*top:\s*0;[^}]*background:\s*transparent;/);

            expect(countriesCss).toMatch(/\.root\s*\{[^}]*overflow-x:\s*clip;/);
            expect(countriesCss).not.toMatch(/\.root\s*\{[^}]*overflow:\s*hidden;/);
            expect(countriesCss).toMatch(/\.stickyTop\s*\{[^}]*position:\s*sticky;[^}]*top:\s*0;[^}]*background:\s*transparent;/);

            expect(settingsCss).toMatch(/\.root\s*\{[^}]*overflow-x:\s*clip;/);
            expect(settingsCss).not.toMatch(/\.root\s*\{[^}]*overflow:\s*hidden;/);
            expect(settingsCss).toMatch(/\.settingsHeader\s*\{[^}]*position:\s*sticky;[^}]*top:\s*0;[^}]*background:\s*transparent;/);
        });

        it("defines --floating-bg tokens across all themes and uses var(--floating-bg) in all 5 mobile CSS modules", () => {
            const tokensCss = fs.readFileSync(
                path.join(process.cwd(), "src/styles/breakawayTokens.css"),
                "utf-8",
            );

            expect(tokensCss).toMatch(/:root,\s*\[data-theme="light"\]\s*\{[^}]*--floating-bg:/s);
            expect(tokensCss).toMatch(/\[data-theme="dark"\]\s*\{[^}]*--floating-bg:/s);
            expect(tokensCss).toMatch(/\[data-theme="ios"\]\s*\{[^}]*--floating-bg:/s);
            expect(tokensCss).toMatch(/\[data-theme="ios-dark"\]\s*\{[^}]*--floating-bg:/s);

            const mobileDir = path.join(process.cwd(), "src/components/Breakaway/mobile");
            for (const file of [
                "MobileYearView.module.css",
                "MobileMonthView.module.css",
                "MobileBreaksView.module.css",
                "MobileCountriesView.module.css",
                "MobileSettingsView.module.css",
            ]) {
                const css = fs.readFileSync(path.join(mobileDir, file), "utf-8");
                expect(css).toContain("var(--floating-bg)");
            }
        });
    });
});
