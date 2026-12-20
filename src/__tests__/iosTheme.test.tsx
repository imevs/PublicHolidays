import "@testing-library/jest-dom";
import { cleanup, renderHook } from "@testing-library/react";
import { BREAKAWAY_THEME_KEY, useBreakawaySettings } from "../hooks/useBreakawaySettings.ts";
import { isIOSDevice } from "../utils/isIOSDevice.ts";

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
    });
});
