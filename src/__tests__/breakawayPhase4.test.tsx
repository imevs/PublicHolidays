import "@testing-library/jest-dom";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";

let mockSearchParams = new URLSearchParams();
jest.mock("react-router", () => ({
    useNavigate: () => jest.fn(),
    useSearchParams: () => [mockSearchParams],
    useInRouterContext: () => false,
}));

import { Holidays } from "../Holidays.tsx";
import { SettingsModal } from "../components/Breakaway/desktop/SettingsModal.tsx";
import { ThemeSelector } from "../components/ThemeSelector/ThemeSelector.tsx";
import {
    BREAKAWAY_DEFAULT_VIEW_KEY,
    BREAKAWAY_THEME_KEY,
    LEGACY_THEME_KEY,
    useBreakawaySettings,
} from "../hooks/useBreakawaySettings.ts";
import { useIsMobileViewport } from "../hooks/useIsMobileViewport.ts";
import { LanguageProvider } from "../i18n/LanguageContext.tsx";
import { setStoredLanguage } from "../i18n/languageStore.ts";
import { DEFAULT_LANGUAGE, LANGUAGE_STORAGE_KEY, TRANSLATIONS } from "../i18n/locales/index.ts";
import type { CalendarEvent } from "../types/index.ts";

function installMatchMediaMock(opts: { width: number; prefersDark?: boolean }) {
    window.matchMedia = jest.fn().mockImplementation((query: string) => {
        let matches = false;
        if (query.includes("max-width: 767px")) {
            matches = opts.width <= 767;
        } else if (query.includes("prefers-color-scheme: dark")) {
            matches = Boolean(opts.prefersDark);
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

describe("Breakaway Phase 4 integration", () => {
    beforeEach(() => {
        window.localStorage.clear();
        window.location.hash = "";
        setStoredLanguage(DEFAULT_LANGUAGE);
        document.documentElement.removeAttribute("data-theme");
        document.documentElement.lang = "en";
        mockSearchParams = new URLSearchParams();
        installMatchMediaMock({ width: 1280, prefersDark: false });
    });

    afterEach(() => {
        cleanup();
        window.localStorage.clear();
        window.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
        window.location.hash = "";
    });

    describe("useIsMobileViewport (< 768px breakpoint)", () => {
        it("returns true at 767px and false at 768px", () => {
            installMatchMediaMock({ width: 767 });
            const { result: mobileResult } = renderHook(() => useIsMobileViewport());
            expect(mobileResult.current).toBe(true);

            installMatchMediaMock({ width: 768 });
            const { result: desktopResult } = renderHook(() => useIsMobileViewport());
            expect(desktopResult.current).toBe(false);
        });
    });

    describe("SettingsModal", () => {
        const sampleEvents: CalendarEvent[] = [
            {
                date: "2027-07-01",
                name: "Summer Holidays",
                localName: "Sommerferien",
                kind: "publicHoliday",
                type: ["School Holiday"],
                subregion: "DE-BY",
                country: "Germany",
                countryCode: "DE",
            },
            {
                date: "2027-08-01",
                name: "Summer Holidays",
                localName: "Sommerferien",
                kind: "publicHoliday",
                type: ["School Holiday"],
                subregion: "DE-BE",
                country: "Germany",
                countryCode: "DE",
            },
        ];

        const SettingsHarness: React.FC<{ onClose?: () => void }> = ({ onClose = jest.fn() }) => {
            const settings = useBreakawaySettings(["DE", "FR"]);
            return (
                <LanguageProvider>
                    <SettingsModal
                        isOpen={true}
                        year={2027}
                        holidaysData={sampleEvents}
                        selectedCountries={["DE", "FR"]}
                        onToggleCountry={jest.fn()}
                        settings={settings}
                        onClose={onClose}
                    />
                </LanguageProvider>
            );
        };

        it("renders General, Appearance, Countries tabs (no Notifications or iOS sync) and handles theme, language, and calendar defaults", () => {
            const onClose = jest.fn();
            render(<SettingsHarness onClose={onClose} />);

            const dialog = screen.getByRole("dialog");
            expect(dialog).toHaveAttribute("aria-modal", "true");

            // Tabs check
            expect(screen.getByRole("tab", { name: "General" })).toBeInTheDocument();
            expect(screen.getByRole("tab", { name: "Appearance" })).toBeInTheDocument();
            expect(screen.getByRole("tab", { name: "Countries" })).toBeInTheDocument();
            expect(screen.queryByRole("tab", { name: "Notifications" })).not.toBeInTheDocument();
            expect(screen.queryByText(/Breakaway iOS/i)).not.toBeInTheDocument();

            // Footer check
            expect(screen.getByText("Breakaway v2.0")).toBeInTheDocument();
            expect(screen.getByText("Official 2027 holiday data")).toBeInTheDocument();

            // Theme 3-card selector
            fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
            expect(window.localStorage.getItem(BREAKAWAY_THEME_KEY)).toBe("dark");
            expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

            // Flag-free Language dropdown with all 6 languages
            fireEvent.click(screen.getByRole("button", { name: "Select language" }));
            const expectedLangs = ["English", "Deutsch", "Français", "Español", "Latviešu", "Русский"];
            for (const label of expectedLangs) {
                expect(screen.getByRole("option", { name: label })).toBeInTheDocument();
            }
            fireEvent.click(screen.getByRole("option", { name: "Deutsch" }));
            expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("de");

            // Calendar Defaults (UI has switched to German immediately upon selecting Deutsch)
            fireEvent.click(screen.getByRole("button", { name: TRANSLATIONS.de.breakaway.sun }));
            expect(window.localStorage.getItem("breakaway_week_start")).toBe("sun");
            fireEvent.click(screen.getByRole("button", { name: TRANSLATIONS.de.breakaway.breaks }));
            expect(window.localStorage.getItem(BREAKAWAY_DEFAULT_VIEW_KEY)).toBe("breaks");

            // Escape closes dialog
            fireEvent.keyDown(window, { key: "Escape" });
            expect(onClose).toHaveBeenCalledTimes(1);
        });

        it("switches to Appearance and Countries tabs and toggles layers/subregions", () => {
            render(<SettingsHarness />);

            fireEvent.click(screen.getByRole("tab", { name: "Appearance" }));
            const publicHolidaysSwitch = screen.getByRole("switch", { name: /Public holidays/i });
            expect(publicHolidaysSwitch).toHaveAttribute("aria-checked", "true");
            expect(screen.getByText(/Public holidays visible/i)).toBeInTheDocument();
            fireEvent.click(publicHolidaysSwitch);
            expect(publicHolidaysSwitch).toHaveAttribute("aria-checked", "false");
            expect(screen.getByText(/Public holidays hidden/i)).toBeInTheDocument();

            fireEvent.click(screen.getByRole("tab", { name: "Countries" }));
            expect(screen.getByText("★ Primary")).toBeInTheDocument();
            const regionSelect = screen.getByLabelText("Germany region") as HTMLSelectElement;
            fireEvent.change(regionSelect, { target: { value: "DE-BY" } });
            expect(regionSelect.value).toBe("DE-BY");
        });
    });

    describe("Holidays shell integration", () => {
        it("renders DesktopShell on >= 768px, honors defaultView when #mode= is absent, and opens SettingsModal", async () => {
            window.localStorage.setItem(BREAKAWAY_DEFAULT_VIEW_KEY, "breaks");
            installMatchMediaMock({ width: 1024 });

            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            await waitFor(() => {
                expect(document.title).toContain("Breakaway — Public & School Holidays");
            });

            // Default view 'breaks' should be active in top segmented nav
            const breaksNavBtn = screen.getByRole("button", { name: "Breaks" });
            expect(breaksNavBtn).toHaveAttribute("aria-current", "page");

            // Open SettingsModal via topbar button
            fireEvent.click(screen.getByRole("button", { name: "Open settings" }));
            expect(screen.getByRole("dialog")).toBeInTheDocument();
            expect(screen.getByRole("tab", { name: "General" })).toBeInTheDocument();

            // Done button closes SettingsModal
            fireEvent.click(screen.getByRole("button", { name: "Done" }));
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        });

        it("normalizes legacy #mode=monthCountries to month view and renders MobileShell below 768px", async () => {
            window.location.hash = "date=2026-05-01&countries=LV&mode=monthCountries";
            installMatchMediaMock({ width: 390 });

            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>,
            );

            await waitFor(() => {
                expect(document.title).toBe("Breakaway — Public & School Holidays 2026");
            });

            // Mobile month view shows Year/Month tabs with Month selected and month navigation controls
            const yearTab = screen.getByRole("tab", { name: /Year/i });
            const monthTab = screen.getByRole("tab", { name: /Month/i });
            expect(yearTab).toHaveAttribute("aria-selected", "false");
            expect(monthTab).toHaveAttribute("aria-selected", "true");
            expect(screen.getByRole("button", { name: /Previous month/i })).toBeInTheDocument();
        });
    });

    describe("ThemeSelector alignment with Breakaway light/dark/system", () => {
        it("supports light, dark, and system theme modes persisted to breakaway_theme", () => {
            installMatchMediaMock({ width: 1280, prefersDark: true });

            render(
                <LanguageProvider>
                    <ThemeSelector />
                </LanguageProvider>,
            );

            const select = screen.getByLabelText("Select theme") as HTMLSelectElement;
            fireEvent.change(select, { target: { value: "system" } });

            expect(window.localStorage.getItem(BREAKAWAY_THEME_KEY)).toBe("system");
            expect(window.localStorage.getItem(LEGACY_THEME_KEY)).toBe("dark");
            expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

            act(() => {
                fireEvent.change(select, { target: { value: "light" } });
            });
            expect(window.localStorage.getItem(BREAKAWAY_THEME_KEY)).toBe("light");
            expect(document.documentElement.getAttribute("data-theme")).toBe("light");
        });
    });
});
