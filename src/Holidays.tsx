import React, { useEffect, useState, useRef } from "react";
import { useCalendar } from "./hooks/useCalendar.ts";
import Controls from "./components/Controls/Controls.tsx";
import CalendarGrid from "./components/CalendarGrid/CalendarGrid.tsx";
import { CalendarEvent } from "./types/index.ts";
import { convertEvents } from "./utils/convertEvents.ts";
import { EventsList } from "./components/EventsList/EventsList.tsx";
import CountryFilter from "./components/CountryFilter/CountryFilter.tsx";
import { ActionButtons } from "./components/EventsList/EventsListActionButtons.tsx";
import { useTranslation } from "./i18n/useTranslation.ts";
import { AppLayout } from "./components/AppLayout/AppLayout.tsx";
import { loadContinentHolidays, getMissingContinents, getContinentCacheKey } from "./data/holidays_v2/continents";

export const Holidays: React.FC = () => {
    const { t, format } = useTranslation();
    const [holidaysData, setHolidaysData] = useState<CalendarEvent[]>([]);
    const [highlightLongHolidays, setHighlightLongHolidays] = useState(() => {
        const fromSession = sessionStorage.getItem("enableLongHolidays") === "1";
        if (fromSession) {
            sessionStorage.removeItem("enableLongHolidays");
            return true;
        }
        return false;
    });
    const loadedContinentsRef = useRef<Set<string>>(new Set());

    const {
        currentDate,
        selectedCountries,
        selectedMonthDays,
        selectedYearDays,
        mode,
        navigateMonth,
        toggleCountry,
        resetCountries,
        handleDateChange,
        handleModeChange,
        showAllCountries,
        setShowAllCountries,
        showSchoolHolidays,
        setShowSchoolHolidays,
        shouldScrollToMonth,
        clearShouldScrollToMonth,
    } = useCalendar(holidaysData);
    const [countryData, setCountryData] = useState({});

    const year = currentDate.getFullYear();
    const documentTitle = format(t.app.holidaysDocumentTitle, { year });
    const description = format(t.app.holidaysMetaDescription, { year });
    const keywords = format(t.app.holidaysMetaKeywords, { year });

    useEffect(() => {
        let isMounted = true;
        const missing = getMissingContinents(selectedCountries, loadedContinentsRef.current, year);
        if (missing.length > 0) {
            Promise.all(missing.map(c => loadContinentHolidays(c, year))).then(results => {
                if (!isMounted) return;
                for (const m of missing) {
                    loadedContinentsRef.current.add(getContinentCacheKey(m, year));
                }
                const newCountryHolidays = results.flat();
                const converted = convertEvents(newCountryHolidays);
                const getHolidayKey = (e: CalendarEvent) =>
                    `${"countryCode" in e ? e.countryCode : ""}-${"subregion" in e && e.subregion ? e.subregion : ""}-${e.date}-${e.name}`;
                setHolidaysData(prev => {
                    const existingKeys = new Set(prev.map(getHolidayKey));
                    const uniqueNew = converted.filter(e => !existingKeys.has(getHolidayKey(e)));
                    return [...prev, ...uniqueNew];
                });
            });
        }
        return () => {
            isMounted = false;
        };
    }, [selectedCountries, year]);

    useEffect(() => {
        import("./data/holidays_descriptions/all.ts").then(data => {
            setCountryData(data.descriptions);
        });
    }, []);

    useEffect(() => {
        if (mode === "planner" && selectedCountries.length > 1) {
            handleModeChange("year", currentDate.getMonth());
        }
    }, [mode, selectedCountries.length, handleModeChange, currentDate]);

    const handleHighlightLongHolidays = () => {
        setHighlightLongHolidays(true);
        document.getElementById("calendar-grid-print-container")?.scrollIntoView?.({ behavior: "smooth" });
    };

    return (
        <AppLayout
            title={t.app.holidaysTitle}
            subtitle={t.app.holidaysSubtitle}
            documentTitle={documentTitle}
            description={description}
            keywords={keywords}
            activeRoute="Holidays"
            onHighlightLongHolidays={handleHighlightLongHolidays}
        >
            <Controls
                selectedDate={currentDate}
                onDateChange={handleDateChange}
                onNavigateMonth={navigateMonth}
                mode={mode}
                extraControls={<CountryFilter
                    showAllCountries={showAllCountries}
                    setShowAllCountries={setShowAllCountries}
                    selectedCountries={selectedCountries}
                    onToggleCountry={toggleCountry}
                    onResetCountries={resetCountries}
                    highlightLongHolidays={highlightLongHolidays}
                    setHighlightLongHolidays={setHighlightLongHolidays}
                    showSchoolHolidays={mode === "planner" ? showSchoolHolidays : false}
                    year={year}
                />}
            />
            <ActionButtons
                selectedYearDays={selectedYearDays}
                viewMode={mode}
                toggleMode={() => handleModeChange(mode === "month" ? "year" : "month", currentDate.getMonth())}
                onSetMode={(newMode) => handleModeChange(newMode, currentDate.getMonth())}
                selectedCountriesCount={selectedCountries.length}
            />

            <div id="calendar-grid-print-container">
                <CalendarGrid
                    selectedYearDays={selectedYearDays}
                    selectedMonthDays={selectedMonthDays}
                    currentDate={currentDate}
                    mode={mode}
                    onModeChange={handleModeChange}
                    countryData={countryData}
                    shouldScrollToMonth={shouldScrollToMonth}
                    onScrolledToMonth={clearShouldScrollToMonth}
                    highlightLongHolidays={highlightLongHolidays}
                    showSchoolHolidays={mode === "planner" ? showSchoolHolidays : false}
                    setShowSchoolHolidays={mode === "planner" ? setShowSchoolHolidays : undefined}
                    selectedCountries={selectedCountries}
                />

                <EventsList
                    selectedYearDays={selectedYearDays}
                    currentDate={currentDate}
                    mode={mode}
                    countryData={countryData}
                    selectedCountriesCount={selectedCountries.length}
                />
            </div>
        </AppLayout>
    );
};
