import "@testing-library/jest-dom";

const mockNavigate = jest.fn();

jest.mock("react-router", () => ({
    useNavigate: () => mockNavigate,
}));

describe("free edition enforcement", () => {
    const originalAppEdition = process.env.APP_EDITION;

    beforeEach(() => {
        jest.resetModules();
        process.env.APP_EDITION = "free";
        window.location.hash = "";
        mockNavigate.mockReset();
    });

    afterEach(async () => {
        const { cleanup } = await import("@testing-library/react/pure");
        cleanup();
        if (originalAppEdition === undefined) {
            delete process.env.APP_EDITION;
        } else {
            process.env.APP_EDITION = originalAppEdition;
        }
    });

    afterAll(() => {
        if (originalAppEdition === undefined) {
            delete process.env.APP_EDITION;
        } else {
            process.env.APP_EDITION = originalAppEdition;
        }
    });

    it("hides Custom Events nav in AppLayout and hides Customize, Subscribe, and Countries view in ActionButtons", async () => {
        const { render, screen } = await import("@testing-library/react/pure");
        const { AppLayout } = await import("../components/AppLayout/AppLayout.tsx");
        const { ActionButtons } = await import("../components/EventsList/EventsListActionButtons.tsx");
        const { TRANSLATIONS } = await import("../i18n/locales/index.ts");

        render(
            <AppLayout
                title="Public Holidays Calendar"
                subtitle="Subtitle"
                documentTitle="Doc Title"
                description="Description"
                keywords="keywords"
                activeRoute="Holidays"
            >
                <ActionButtons
                    selectedYearDays={[]}
                    viewMode="year"
                    toggleMode={jest.fn()}
                    onSetMode={jest.fn()}
                    selectedCountriesCount={1}
                />
            </AppLayout>
        );

        const en = TRANSLATIONS.en;
        expect(screen.queryByRole("navigation", { name: en.app.navAriaLabel })).not.toBeInTheDocument();
        expect(screen.queryByText(en.app.navCustomEvents)).not.toBeInTheDocument();

        expect(screen.queryByRole("button", { name: en.actionButtons.createCustomCalendar })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: en.actionButtons.subscribeAdd })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: en.actionButtons.monthCountriesView })).not.toBeInTheDocument();

        expect(screen.getByRole("button", { name: en.actionButtons.yearView })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: en.actionButtons.monthView })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: en.actionButtons.saveAsImage })).not.toBeInTheDocument();
    });

    it("shows only Europe in CountryFilter, allows up to 4 countries, disables unselected chips at 4, and blocks selecting a 5th", async () => {
        const { render, screen, fireEvent } = await import("@testing-library/react/pure");
        const { default: CountryFilter } = await import("../components/CountryFilter/CountryFilter.tsx");
        const { CONTINENTS } = await import("../components/CountryFilter/continents/index.ts");
        const { TRANSLATIONS } = await import("../i18n/locales/index.ts");

        expect(CONTINENTS.map((c) => c.id)).toEqual(["europe"]);

        const en = TRANSLATIONS.en;
        const onToggleCountry = jest.fn();

        const { rerender } = render(
            <CountryFilter
                selectedCountries={["LV", "EE", "LT"]}
                onToggleCountry={onToggleCountry}
                showAllCountries={true}
                setShowAllCountries={jest.fn()}
            />
        );

        expect(screen.getByText("(3/4)")).toBeInTheDocument();
        expect(screen.queryByText(en.continents.asia)).not.toBeInTheDocument();
        expect(screen.queryByText(en.continents.northAmerica)).not.toBeInTheDocument();
        expect(screen.queryByText(en.continents.southAmerica)).not.toBeInTheDocument();
        expect(screen.queryByText(en.continents.oceania)).not.toBeInTheDocument();

        const germanyChip = await screen.findByRole("button", { name: new RegExp(en.countries.DE) });
        expect(germanyChip).not.toHaveAttribute("aria-disabled", "true");
        fireEvent.click(germanyChip);
        expect(onToggleCountry).toHaveBeenCalledWith("DE");

        onToggleCountry.mockReset();

        rerender(
            <CountryFilter
                selectedCountries={["LV", "EE", "LT", "DE"]}
                onToggleCountry={onToggleCountry}
                showAllCountries={true}
                setShowAllCountries={jest.fn()}
            />
        );

        expect(screen.getByText("(4/4)")).toBeInTheDocument();

        const franceChip = await screen.findByRole("button", { name: new RegExp(en.countries.FR) });
        expect(franceChip).toHaveAttribute("aria-disabled", "true");
        expect(franceChip).toHaveAttribute("title", "Maximum 4 countries can be selected");
        fireEvent.click(franceChip);
        expect(onToggleCountry).not.toHaveBeenCalled();

        const latviaChip = screen.getByRole("button", { name: new RegExp(en.countries.LV) });
        expect(latviaChip).not.toHaveAttribute("aria-disabled", "true");
        fireEvent.click(latviaChip);
        expect(onToggleCountry).toHaveBeenCalledWith("LV");
    });

    it("sanitizes URL hash countries and disallows monthCountries mode in useCalendar", async () => {
        const { renderHook, act } = await import("@testing-library/react/pure");
        const { useCalendar } = await import("../hooks/useCalendar.ts");

        window.location.hash = "#countries=US,JP,LV,EE,LT,DE,FR&mode=monthCountries";

        const { result } = renderHook(() => useCalendar([]));

        expect(result.current.selectedCountries).toEqual(["LV", "EE", "LT", "DE"]);
        expect(result.current.mode).toBe("year");

        act(() => {
            result.current.toggleCountry("FR");
        });
        expect(result.current.selectedCountries).toEqual(["LV", "EE", "LT", "DE"]);

        act(() => {
            result.current.toggleCountry("US");
        });
        expect(result.current.selectedCountries).toEqual(["LV", "EE", "LT", "DE"]);

        act(() => {
            result.current.handleModeChange("monthCountries", 0);
        });
        expect(result.current.mode).toBe("year");

        act(() => {
            result.current.toggleCountry("DE");
        });
        expect(result.current.selectedCountries).toEqual(["LV", "EE", "LT"]);
    });

    it("omits custom builder, non-European presets, caps presets to 4 countries, and uses free copy in SeoLandingSection", async () => {
        const { render, screen } = await import("@testing-library/react/pure");
        const { SeoLandingSection } = await import("../components/SeoLandingSection/SeoLandingSection.tsx");
        const { TRANSLATIONS } = await import("../i18n/locales/index.ts");
        const { isAllowedCountry } = await import("../data/holidays_v2/continents/index.ts");

        const { container } = render(<SeoLandingSection activeRoute="Holidays" />);
        const seo = TRANSLATIONS.en.seoLanding;

        expect(screen.queryByRole("heading", { level: 3, name: seo.features.customBuilderTitle })).not.toBeInTheDocument();
        expect(screen.queryByText(seo.faqs.customCalendarQuestion)).not.toBeInTheDocument();

        expect(screen.getByText(seo.features.multiCountryDescFree)).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 3, name: seo.features.printableExportTitleFree })).toBeInTheDocument();
        expect(screen.queryByRole("heading", { level: 3, name: seo.features.printableExportTitle })).not.toBeInTheDocument();
        expect(screen.getByText(seo.features.printableExportDescFree)).toBeInTheDocument();
        expect(screen.getByText(seo.faqs.compareAnswerFree)).toBeInTheDocument();
        expect(screen.getByText(seo.faqs.exportPrintQuestionFree)).toBeInTheDocument();
        expect(screen.getByText(seo.faqs.exportPrintAnswerFree)).toBeInTheDocument();

        const fullText = container.textContent ?? "";
        expect(fullText).not.toContain("PNG");
        expect(fullText).not.toContain("Save as Image");
        expect(fullText).not.toContain(".ics");
        expect(fullText).not.toContain("Google");
        expect(fullText).not.toContain("Apple");
        expect(fullText).not.toContain("Outlook");

        expect(screen.queryByRole("link", { name: new RegExp(seo.presets.ukUsCa) })).not.toBeInTheDocument();
        expect(screen.queryByRole("link", { name: new RegExp(seo.presets.asiaPacific) })).not.toBeInTheDocument();

        const expectedEuropeanPresets = [
            { label: seo.presets.baltic, codes: "LV,EE,LT" },
            { label: seo.presets.dach, codes: "DE,AT,CH" },
            { label: seo.presets.nordic, codes: "SE,NO,FI,DK" },
            { label: seo.presets.westernEurope, codes: "FR,DE,NL,BE" },
            { label: seo.presets.southernEurope, codes: "ES,IT,PT,GR" },
        ];

        for (const preset of expectedEuropeanPresets) {
            const link = screen.getByRole("link", { name: new RegExp(preset.label) });
            expect(link).toHaveAttribute("href", `/PublicHolidays/Holidays#countries=${preset.codes}`);
            const codes = preset.codes.split(",");
            expect(codes.length).toBeLessThanOrEqual(4);
            codes.forEach((code) => expect(isAllowedCountry(code as never)).toBe(true));
        }
    });

    it("hides Planner mode in Breakaway DesktopShell and normalizes #mode=planner to Year view in free edition", async () => {
        const { render, screen } = await import("@testing-library/react/pure");
        const { Holidays } = await import("../Holidays.tsx");

        window.location.hash = "date=2026-05-01&countries=LV&mode=planner";
        render(<Holidays />);

        await screen.findByRole("button", { name: /Remove Latvia/i });
        expect(screen.queryByRole("button", { name: "Planner" })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Year" })).toHaveAttribute("aria-current", "page");
    });

    it("disables ALLOW_PNG_EXPORT in free edition, enables it in extended edition, and hides Save PNG in DesktopShell and MobileShell", async () => {
        const { ALLOW_PNG_EXPORT: freeAllowPng } = await import("../config/edition.ts");
        expect(freeAllowPng).toBe(false);

        const { render, screen, fireEvent } = await import("@testing-library/react/pure");
        const { DesktopShell } = await import("../components/Breakaway/desktop/DesktopShell.tsx");
        const { MobileShell } = await import("../components/Breakaway/mobile/MobileShell.tsx");
        const { useBreakawaySettings } = await import("../hooks/useBreakawaySettings.ts");
        const { LanguageProvider } = await import("../i18n/LanguageContext.tsx");
        const { UTCDate } = await import("../utils/UTCDate.ts");
        const React = await import("react");

        const DesktopFreeHarness = () => {
            const [mode, setMode] = React.useState<"year" | "month">("year");
            const settings = useBreakawaySettings(["LV"]);
            return (
                <LanguageProvider>
                    <DesktopShell
                        currentDate={new UTCDate("2026-05-01")}
                        viewMode={mode}
                        onViewModeChange={(nextMode) => {
                            if (nextMode === "year" || nextMode === "month") {
                                setMode(nextMode);
                            }
                        }}
                        onDateChange={jest.fn()}
                        holidaysData={[]}
                        selectedCountries={["LV"]}
                        onToggleCountry={jest.fn()}
                        settings={settings}
                    />
                </LanguageProvider>
            );
        };

        const { unmount: unmountDesktop } = render(<DesktopFreeHarness />);
        expect(screen.queryByRole("button", { name: "Save PNG" })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Print" })).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Month" }));
        expect(screen.queryByRole("button", { name: "Save PNG" })).not.toBeInTheDocument();
        unmountDesktop();

        const MobileFreeHarness = () => {
            const [mode, setMode] = React.useState<"year" | "month">("year");
            const settings = useBreakawaySettings(["LV"]);
            return (
                <LanguageProvider>
                    <MobileShell
                        currentDate={new UTCDate("2026-05-01")}
                        holidaysData={[]}
                        selectedCountries={["LV"]}
                        mode={mode}
                        settings={settings}
                        onDateChange={jest.fn()}
                        onNavigateMonth={jest.fn()}
                        onModeChange={(nextMode) => {
                            if (nextMode === "year" || nextMode === "month") {
                                setMode(nextMode);
                            }
                        }}
                        onToggleCountry={jest.fn()}
                    />
                </LanguageProvider>
            );
        };

        render(<MobileFreeHarness />);
        expect(screen.queryByRole("button", { name: "Save PNG" })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("tab", { name: "Month" }));
        expect(screen.queryByRole("button", { name: "Save PNG" })).not.toBeInTheDocument();

        jest.resetModules();
        process.env.APP_EDITION = "extended";
        const { ALLOW_PNG_EXPORT: extendedAllowPng } = await import("../config/edition.ts");
        expect(extendedAllowPng).toBe(true);
    });
});
