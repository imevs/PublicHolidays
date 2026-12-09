import * as fs from "fs";
import * as path from "path";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";

const mockNavigate = jest.fn();
const mockCreateBrowserRouter = jest.fn(() => ({}));
let mockSearchParams = new URLSearchParams();

jest.mock("react-router", () => ({
    createBrowserRouter: mockCreateBrowserRouter,
    Outlet: () => null,
    useNavigate: () => mockNavigate,
    useSearchParams: () => [mockSearchParams],
    useInRouterContext: () => false,
}));

jest.mock("react-router/dom", () => ({
    RouterProvider: () => null,
}));

jest.mock("../components/CalendarGrid/UsePrevious.tsx", () => ({
    usePrevious: () => null,
}));

import { SeoInfoPage } from "../components/Breakaway/SeoInfoPage.tsx";
import { SeoLandingSection } from "../components/SeoLandingSection/SeoLandingSection.tsx";
import { Holidays } from "../Holidays.tsx";
import { Index } from "../main.tsx";
import { TRANSLATIONS } from "../i18n/locales/index.ts";

describe("SeoLandingSection and root Index routing", () => {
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

    beforeEach(() => {
        mockNavigate.mockReset();
        mockSearchParams = new URLSearchParams();
        window.location.hash = "";
        window.localStorage.clear();
        window.sessionStorage.clear();
    });

    it("renders features, all 7 presets, and 4 FAQs and updates hash on Holidays preset click", () => {
        render(<SeoLandingSection activeRoute="Holidays" />);

        const seo = TRANSLATIONS.en.seoLanding;
        expect(screen.getByRole("heading", { level: 2, name: seo.featuresHeading })).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 3, name: seo.features.multiCountryTitle })).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 3, name: seo.features.longWeekendsTitle })).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 3, name: seo.features.printableExportTitle })).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 3, name: seo.features.customBuilderTitle })).toBeInTheDocument();

        const expectedPresets = [
            { label: seo.presets.baltic, codes: "LV,EE,LT" },
            { label: seo.presets.dach, codes: "DE,AT,CH" },
            { label: seo.presets.ukUsCa, codes: "GB,US,CA" },
            { label: seo.presets.nordic, codes: "SE,NO,FI,DK,IS" },
            { label: seo.presets.westernEurope, codes: "FR,DE,NL,BE,LU" },
            { label: seo.presets.southernEurope, codes: "ES,IT,PT,GR" },
            { label: seo.presets.asiaPacific, codes: "JP,KR,AU,NZ,IN" },
        ];

        for (const preset of expectedPresets) {
            const link = screen.getByRole("link", { name: new RegExp(preset.label) });
            expect(link).toHaveAttribute("href", `/PublicHolidays/Holidays#countries=${preset.codes}`);
        }

        expect(screen.getByText(seo.faqs.compareQuestion)).toBeInTheDocument();
        expect(screen.getByText(seo.faqs.longWeekendsQuestion)).toBeInTheDocument();
        expect(screen.getByText(seo.faqs.exportPrintQuestion)).toBeInTheDocument();
        expect(screen.getByText(seo.faqs.customCalendarQuestion)).toBeInTheDocument();

        window.location.hash = "date=2026-05-01";
        fireEvent.click(screen.getByRole("link", { name: new RegExp(seo.presets.dach) }));
        expect(window.location.hash).toBe("#date=2026-05-01&countries=DE,AT,CH");
        expect(mockNavigate).not.toHaveBeenCalled();
    });

    it("navigates to Holidays with preset hash when clicked from EditEvents", () => {
        render(<SeoLandingSection activeRoute="EditEvents" />);
        fireEvent.click(screen.getByRole("link", { name: new RegExp(TRANSLATIONS.en.seoLanding.presets.baltic) }));
        expect(mockNavigate).toHaveBeenCalledWith("/PublicHolidays/Holidays#countries=LV,EE,LT");
    });

    it("configures router with Holidays, EditEvents, and unknown path fallback to Holidays", () => {
        expect(mockCreateBrowserRouter).toHaveBeenCalledTimes(1);
        const routes = (mockCreateBrowserRouter.mock.calls[0] as unknown[])[0] as Array<{
            path: string;
            children?: Array<{ index?: boolean; path?: string; Component?: unknown }>;
        }>;
        const rootRoute = routes[0];
        expect(rootRoute.path).toBe("/PublicHolidays");
        const children = rootRoute.children ?? [];
        expect(children.find((c) => c.index)?.Component).toBe(Index);
        expect(children.find((c) => c.path === "Holidays")?.Component).toBe(Holidays);
        expect(children.find((c) => c.path === "About")).toBeDefined();
        expect(children.find((c) => c.path === "EditEvents")).toBeDefined();
        expect(children.find((c) => c.path === "*")?.Component).toBe(Holidays);
    });

    it("Index renders Breakaway v2 Holidays with metadata when ?path= is absent and redirects when ?path= includes APP_BASE_NAME", async () => {
        window.location.hash = "date=2026-05-01&countries=LV";
        render(<Index />);
        expect(mockNavigate).not.toHaveBeenCalled();

        await waitFor(() => {
            expect(document.title).toBe("Breakaway — Public & School Holidays 2026");
        });
        expect(document.querySelector("meta[name=\"description\"]")?.getAttribute("content")).toBe(
            TRANSLATIONS.en.app.holidaysMetaDescription.replace("{year}", "2026")
        );
        expect(screen.getByRole("navigation", { name: "Calendar view" })).toBeInTheDocument();
        await screen.findByRole("button", { name: /Remove Latvia/i });

        mockSearchParams = new URLSearchParams("path=/PublicHolidays/EditEvents");
        window.location.hash = "#date=2026-01-01";
        render(<Index />);
        await waitFor(() => {
            expect(mockNavigate).toHaveBeenCalledWith("EditEvents#date=2026-01-01", { replace: true });
        });
    });

    it("hides languageSelector, topUtilityBar, and seoSection in @media print stylesheets", () => {
        const indexCss = fs.readFileSync(path.join(process.cwd(), "src/index.css"), "utf-8");
        const langCss = fs.readFileSync(
            path.join(process.cwd(), "src/components/LanguageSelector/LanguageSelector.module.css"),
            "utf-8",
        );
        const holidaysCss = fs.readFileSync(path.join(process.cwd(), "src/Holidays.module.css"), "utf-8");
        const seoCss = fs.readFileSync(
            path.join(process.cwd(), "src/components/SeoLandingSection/SeoLandingSection.module.css"),
            "utf-8",
        );

        const indexPrint = indexCss.slice(indexCss.indexOf("@media print"));
        expect(indexPrint).toContain("[class*=\"languageSelector\"]");
        expect(indexPrint).toContain("[class*=\"topUtilityBar\"]");
        expect(langCss).toMatch(/@media print\s*\{[\s\S]*\.languageSelector\s*\{[\s\S]*display:\s*none\s*!important;/);
        expect(holidaysCss).toMatch(/@media print\s*\{[\s\S]*\.topUtilityBar\s*\{[\s\S]*display:\s*none\s*!important;/);
        expect(seoCss).toMatch(/@media print\s*\{[\s\S]*\.seoSection\s*\{[\s\S]*display:\s*none\s*!important;/);
    });

    it("toggles the Long weekends layer switch in Breakaway v2 Holidays and triggers onHighlightLongHolidays in SeoLandingSection", async () => {
        const onHighlightLongHolidays = jest.fn();
        const { unmount } = render(
            <SeoLandingSection activeRoute="Holidays" onHighlightLongHolidays={onHighlightLongHolidays} />
        );
        fireEvent.click(screen.getByRole("button", { name: TRANSLATIONS.en.countryFilter.highlightLongHolidays }));
        expect(onHighlightLongHolidays).toHaveBeenCalledTimes(1);
        unmount();

        render(<Holidays />);
        const longWeekendsSwitch = screen.getByRole("switch", { name: "Long weekends" });
        expect(longWeekendsSwitch).toHaveAttribute("aria-checked", "true");

        fireEvent.click(longWeekendsSwitch);
        expect(longWeekendsSwitch).toHaveAttribute("aria-checked", "false");

        fireEvent.click(longWeekendsSwitch);
        expect(longWeekendsSwitch).toHaveAttribute("aria-checked", "true");
        await screen.findByRole("button", { name: /Remove Latvia/i });
    });

    it("sets sessionStorage and navigates to Holidays when clicking the Long Weekend Finder action button from EditEvents, and initializes Holidays with longWeekends enabled", async () => {
        window.localStorage.setItem(
            "breakaway_layers",
            JSON.stringify({
                publicHolidays: true,
                schoolHolidays: true,
                longWeekends: false,
                bridgeDays: true,
            })
        );
        window.location.hash = "#date=2026-06-01";
        const { unmount } = render(<SeoLandingSection activeRoute="EditEvents" />);

        const actionBtn = screen.getByRole("button", { name: TRANSLATIONS.en.countryFilter.highlightLongHolidays });
        fireEvent.click(actionBtn);

        expect(sessionStorage.getItem("enableLongHolidays")).toBe("1");
        expect(mockNavigate).toHaveBeenCalledWith("/PublicHolidays/Holidays#date=2026-06-01");
        unmount();

        render(<Holidays />);
        const longWeekendsSwitch = screen.getByRole("switch", { name: "Long weekends" });
        expect(longWeekendsSwitch).toHaveAttribute("aria-checked", "true");
        expect(sessionStorage.getItem("enableLongHolidays")).toBeNull();
        await screen.findByRole("button", { name: /Remove Latvia/i });
    });

    it("SeoInfoPage renders top bar with Back to Calendar, theme toggle, and navigates on Highlight long holidays", () => {
        window.location.hash = "#date=2026-05-01&countries=LV";
        const { unmount } = render(<SeoInfoPage />);

        expect(document.documentElement.getAttribute("data-theme")).toBe("light");
        fireEvent.click(screen.getByRole("button", { name: TRANSLATIONS.en.breakaway.toggleTheme }));
        expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

        fireEvent.click(screen.getByRole("button", { name: TRANSLATIONS.en.countryFilter.highlightLongHolidays }));
        expect(sessionStorage.getItem("enableLongHolidays")).toBe("1");
        expect(mockNavigate).toHaveBeenCalledWith("/PublicHolidays/Holidays#date=2026-05-01&countries=LV");

        fireEvent.click(screen.getByRole("button", { name: new RegExp(TRANSLATIONS.en.breakaway.backToCalendar) }));
        expect(mockNavigate).toHaveBeenLastCalledWith("/PublicHolidays/Holidays#date=2026-05-01&countries=LV");
        unmount();

        const onBack = jest.fn();
        render(<SeoInfoPage onBack={onBack} />);
        fireEvent.click(screen.getByRole("button", { name: new RegExp(TRANSLATIONS.en.breakaway.backToCalendar) }));
        expect(onBack).toHaveBeenCalledTimes(1);
    });
});
