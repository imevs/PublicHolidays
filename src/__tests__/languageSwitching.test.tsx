import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";

let mockSearchParams = new URLSearchParams();
jest.mock("react-router", () => ({
    useNavigate: () => jest.fn(),
    useSearchParams: () => [mockSearchParams],
}));
jest.mock("../components/CalendarGrid/UsePrevious.tsx", () => ({
    usePrevious: () => null,
}));

import { Holidays } from "../Holidays.tsx";
import { AnyEvents } from "../AnyEvents.tsx";
import { LanguageProvider } from "../i18n/LanguageContext.tsx";
import { setStoredLanguage } from "../i18n/languageStore.ts";
import {
    DEFAULT_LANGUAGE,
    formatTemplate,
    isSupportedLanguage,
    LANGUAGE_STORAGE_KEY,
    SUPPORTED_LANGUAGES,
    TRANSLATIONS,
} from "../i18n/locales/index.ts";
import type { LanguageCode } from "../i18n/types.ts";
import { STORAGE_KEY } from "../consts.ts";

const TARGET_LANGUAGES: readonly LanguageCode[] = ["ru", "fr", "es", "lv", "de"];

function selectLanguageViaSettingsModal(lang: LanguageCode) {
    const option = SUPPORTED_LANGUAGES.find((item) => item.code === lang);
    if (!option) {
        throw new Error(`Unsupported language in test: ${lang}`);
    }
    const rawCurrentLang = document.documentElement.lang;
    const currentLang: LanguageCode = isSupportedLanguage(rawCurrentLang)
        ? rawCurrentLang
        : DEFAULT_LANGUAGE;
    const currentDict = TRANSLATIONS[currentLang];
    const targetDict = TRANSLATIONS[lang];

    fireEvent.click(screen.getByRole("button", { name: currentDict.breakaway.openSettings }));
    fireEvent.click(screen.getByRole("button", { name: currentDict.languageSelector.ariaLabel }));
    fireEvent.click(screen.getByRole("option", { name: option.nativeName }));
    fireEvent.click(screen.getByRole("button", { name: targetDict.breakaway.done }));
}

describe("UI language selection and multi-language switching", () => {
    const origScrollIntoView = HTMLElement.prototype.scrollIntoView;
    const origResizeObserver = globalThis.ResizeObserver;

    beforeAll(() => {
        HTMLElement.prototype.scrollIntoView = jest.fn();
        globalThis.ResizeObserver = class {
            observe = jest.fn();
            unobserve = jest.fn();
            disconnect = jest.fn();
        };
    });

    afterAll(() => {
        HTMLElement.prototype.scrollIntoView = origScrollIntoView;
        globalThis.ResizeObserver = origResizeObserver;
    });

    afterEach(() => {
        cleanup();
        jest.restoreAllMocks();
        setStoredLanguage(DEFAULT_LANGUAGE);
        localStorage.removeItem(LANGUAGE_STORAGE_KEY);
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem("theme");
        window.location.hash = "";
        document.documentElement.lang = "en";
        mockSearchParams = new URLSearchParams();
    });

    it.each(TARGET_LANGUAGES)(
        "switches localized UI labels, metadata, calendar headers, and holiday names on Breakaway v2 Holidays to %s via SettingsModal",
        async (lang) => {
            window.location.hash = "date=2025-05-01&countries=LV&mode=month";
            const dict = TRANSLATIONS[lang];

            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>
            );

            // Starts in English by default
            expect(document.documentElement.lang).toBe("en");
            expect(screen.getByRole("button", { name: TRANSLATIONS.en.controls.today })).toBeInTheDocument();
            await screen.findByRole("button", { name: `Remove ${TRANSLATIONS.en.countries.LV}` });

            selectLanguageViaSettingsModal(lang);

            await waitFor(() => {
                expect(document.documentElement.lang).toBe(lang);
            });

            // Document metadata
            expect(document.title).toBe("Breakaway — Public & School Holidays 2025");
            expect(document.querySelector("meta[name=\"description\"]")?.getAttribute("content")).toBe(
                dict.app.holidaysMetaDescription.replace("{year}", "2025")
            );
            expect(document.querySelector("meta[name=\"keywords\"]")?.getAttribute("content")).toBe(
                dict.app.holidaysMetaKeywords.replace(/\{year\}/g, "2025")
            );

            // Topbar controls & date switcher (both topbar and mini-calendar render month arrows & month label)
            expect(screen.getByRole("button", { name: dict.controls.today })).toBeInTheDocument();
            expect(screen.getAllByRole("button", { name: dict.controls.previousMonthAria }).length).toBeGreaterThan(0);
            expect(screen.getAllByRole("button", { name: dict.controls.nextMonthAria }).length).toBeGreaterThan(0);
            expect(screen.getAllByText(`${dict.dates.months[4]} 2025`).length).toBeGreaterThan(0);

            // LeftSidebar country name, section headings, & localized mini-calendar month header
            expect(
                screen.getByRole("button", {
                    name: formatTemplate(dict.breakaway.removeCountryAria, { country: dict.countries.LV }),
                }),
            ).toBeInTheDocument();
            expect(screen.getByText(dict.breakaway.myCountries)).toBeInTheDocument();
            expect(screen.getByText(dict.breakaway.layers)).toBeInTheDocument();

            // Month view weekday column headers
            dict.dates.weekdaysShort.forEach((dayShort) => {
                expect(
                    screen.getByRole("columnheader", { name: dayShort.toUpperCase() })
                ).toBeInTheDocument();
            });

            // Holiday event name is localized when language matches country/local, or stays in English otherwise
            await waitFor(() => {
                const expectedHolidayName = lang === "lv" ? "Darba svētki" : /Labour Day\/May Day/;
                expect(screen.getAllByText(expectedHolidayName).length).toBeGreaterThan(0);
            });

            // Switch to Year view and verify localized month header button
            fireEvent.click(screen.getByRole("button", { name: dict.breakaway.year }));
            expect(
                screen.getByRole("button", {
                    name: formatTemplate(dict.breakaway.openMonthAria, {
                        month: dict.dates.months[4],
                        year: 2025,
                    }),
                }),
            ).toBeInTheDocument();
        }
    );

    it.each(TARGET_LANGUAGES)(
        "switches all UI labels, validation tooltips, import modal, and EventPopup on AnyEvents to %s",
        async (lang) => {
            localStorage.setItem(
                STORAGE_KEY,
                "2025-09-10 🎂 Birthday of Joe\ninvalid-date 🎂 Broken"
            );
            window.location.hash = "date=2025-09-01&mode=year";
            const dict = TRANSLATIONS[lang];

            const { container } = render(<AnyEvents />);

            const langSelect = screen.getByLabelText(TRANSLATIONS.en.languageSelector.ariaLabel) as HTMLSelectElement;
            fireEvent.change(langSelect, { target: { value: lang } });

            await waitFor(() => {
                expect(document.documentElement.lang).toBe(lang);
            });

            expect(document.title).toBe(dict.app.eventsDocumentTitle.replace("{year}", "2025"));
            expect(document.querySelector("meta[name=\"description\"]")?.getAttribute("content")).toBe(
                dict.app.eventsMetaDescription.replace("{year}", "2025")
            );
            expect(document.querySelector("meta[name=\"keywords\"]")?.getAttribute("content")).toBe(
                dict.app.eventsMetaKeywords.replace(/\{year\}/g, "2025")
            );
            expect(screen.getAllByRole("heading", { level: 1 })[0]).toHaveTextContent(dict.app.eventsTitle);
            expect(screen.getByText(dict.app.eventsSubtitle)).toBeInTheDocument();

            // EventListInput label and validation tooltip
            expect(screen.getByText(dict.eventListInput.formatSingleExample)).toBeInTheDocument();
            expect(screen.getByText(dict.eventListInput.formatRangeExample)).toBeInTheDocument();
            const invalidRow = container.querySelector(`[data-tooltip="${dict.eventListInput.errors.invalidDate}"]`);
            expect(invalidRow).toBeInTheDocument();

            // EventListInputButtons dropdown and URL modal
            fireEvent.click(screen.getByRole("button", { name: new RegExp(dict.eventListInputButtons.importButton) }));
            expect(screen.getByRole("menu", { name: dict.eventListInputButtons.importOptionsAria })).toBeInTheDocument();
            expect(screen.getByRole("menuitem", { name: dict.eventListInputButtons.importIcsFile })).toBeInTheDocument();
            fireEvent.click(screen.getByRole("menuitem", { name: dict.eventListInputButtons.loadIcsFromLink }));

            expect(screen.getByRole("heading", { name: dict.eventListInputButtons.urlModalTitle })).toBeInTheDocument();
            expect(screen.getByLabelText(dict.eventListInputButtons.calendarIcsUrlLabel)).toBeInTheDocument();
            expect(screen.getByPlaceholderText(dict.eventListInputButtons.urlPlaceholder)).toBeInTheDocument();
            expect(screen.getByRole("button", { name: dict.eventListInputButtons.loadIcsButton })).toBeInTheDocument();
            fireEvent.click(screen.getByRole("button", { name: dict.eventListInputButtons.cancelButton }));

            // Day popup & EventPopup
            const sept10Cell = screen.getAllByText("🎂")[0].closest("[data-month=\"9\"]")!;
            fireEvent.click(sept10Cell);

            expect(screen.getByText(dict.calendarGrid.eventsOnDate.replace("{date}", "2025-09-10"))).toBeInTheDocument();
            fireEvent.click(screen.getByRole("button", { name: dict.calendarGrid.addEvent }));

            expect(
                screen.getByText(dict.eventPopup.addEventForDate.replace("{date}", "2025-09-10"))
            ).toBeInTheDocument();
            expect(screen.getByLabelText(dict.eventPopup.nameLabel)).toBeInTheDocument();
            expect(screen.getByLabelText(dict.eventPopup.oneTimeLabel)).toBeInTheDocument();
            const rangeCheckbox = screen.getByLabelText(dict.eventPopup.dateRangeLabel);
            fireEvent.click(rangeCheckbox);

            expect(screen.getByLabelText(dict.eventPopup.endDateLabel)).toBeInTheDocument();
            expect(screen.getByText(dict.eventPopup.highlightColorLabel)).toBeInTheDocument();
            expect(screen.getByRole("button", { name: dict.eventPopup.colors.teal })).toBeInTheDocument();
            expect(screen.getByRole("button", { name: dict.eventPopup.colors.red })).toBeInTheDocument();
            expect(screen.getByRole("button", { name: dict.eventPopup.saveButton })).toBeInTheDocument();
            expect(screen.getByRole("button", { name: dict.eventPopup.cancelButton })).toBeInTheDocument();

            // Sample/user event content stays untranslated
            const eventsTextarea = container.querySelector("#events-data") as HTMLTextAreaElement;
            expect(eventsTextarea.value).toContain("Birthday of Joe");
        }
    );

    it("persists selected language in localStorage across remounts and supports switching back to English", async () => {
        const { unmount } = render(
            <LanguageProvider>
                <Holidays />
            </LanguageProvider>
        );

        selectLanguageViaSettingsModal("lv");

        await waitFor(() => {
            expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("lv");
        });
        expect(document.documentElement.lang).toBe("lv");
        expect(screen.getByRole("button", { name: TRANSLATIONS.lv.controls.today })).toBeInTheDocument();

        // Wait for async mount data to settle before unmount
        await screen.findByRole("button", {
            name: formatTemplate(TRANSLATIONS.lv.breakaway.removeCountryAria, {
                country: TRANSLATIONS.lv.countries.LV,
            }),
        });
        unmount();

        // Remount fresh instance: must restore "lv" from localStorage
        render(
            <LanguageProvider>
                <Holidays />
            </LanguageProvider>
        );

        expect(document.documentElement.lang).toBe("lv");
        expect(screen.getByRole("button", { name: TRANSLATIONS.lv.controls.today })).toBeInTheDocument();
        await screen.findByRole("button", {
            name: formatTemplate(TRANSLATIONS.lv.breakaway.removeCountryAria, {
                country: TRANSLATIONS.lv.countries.LV,
            }),
        });

        // Switch back to English
        selectLanguageViaSettingsModal("en");
        await waitFor(() => {
            expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("en");
        });
        expect(document.documentElement.lang).toBe("en");
        expect(screen.getByRole("button", { name: TRANSLATIONS.en.controls.today })).toBeInTheDocument();
        await screen.findByRole("button", {
            name: formatTemplate(TRANSLATIONS.en.breakaway.removeCountryAria, {
                country: TRANSLATIONS.en.countries.LV,
            }),
        });
    });

    it("falls back safely to English when localStorage contains an unsupported language code", async () => {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, "xx-INVALID");
        render(
            <LanguageProvider>
                <Holidays />
            </LanguageProvider>
        );
        expect(document.documentElement.lang).toBe("en");
        expect(screen.getByRole("button", { name: TRANSLATIONS.en.controls.today })).toBeInTheDocument();
        await screen.findByRole("button", { name: `Remove ${TRANSLATIONS.en.countries.LV}` });
    });

    it.each<string | null>([null, "en"])(
        "preserves selected language in memory when localStorage.setItem throws QuotaExceededError and getItem returns %s",
        async (storedValue) => {
            if (storedValue !== null) {
                localStorage.setItem(LANGUAGE_STORAGE_KEY, storedValue);
            }
            expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe(storedValue);

            const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
            const setItemSpy = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
                throw new DOMException("QuotaExceededError");
            });

            render(
                <LanguageProvider>
                    <Holidays />
                </LanguageProvider>
            );

            expect(document.documentElement.lang).toBe("en");
            expect(screen.getByRole("button", { name: TRANSLATIONS.en.controls.today })).toBeInTheDocument();

            selectLanguageViaSettingsModal("de");

            await waitFor(() => {
                expect(document.documentElement.lang).toBe("de");
            });
            expect(screen.getByRole("button", { name: TRANSLATIONS.de.controls.today })).toBeInTheDocument();
            expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe(storedValue);

            // Ensure async holiday data settles without reverting language back to English
            await screen.findByRole("button", {
                name: formatTemplate(TRANSLATIONS.de.breakaway.removeCountryAria, {
                    country: TRANSLATIONS.de.countries.LV,
                }),
            });
            expect(document.documentElement.lang).toBe("de");
            expect(screen.getByRole("button", { name: TRANSLATIONS.de.controls.today })).toBeInTheDocument();

            // Verify recovery once storage writes succeed again
            setItemSpy.mockRestore();
            consoleErrorSpy.mockRestore();
            selectLanguageViaSettingsModal("fr");
            await waitFor(() => {
                expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("fr");
            });
            expect(document.documentElement.lang).toBe("fr");
            expect(screen.getByRole("button", { name: TRANSLATIONS.fr.controls.today })).toBeInTheDocument();
        }
    );
});
