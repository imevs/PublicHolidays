import React, { useMemo } from "react";
import { ALLOW_OTHER_COUNTRIES_ON_DAY, MAX_COUNTRIES } from "../../../config/edition.ts";
import type { CountryCode } from "../../../data/countryNames.ts";
import {
    type BreakawaySettingsResult,
    getAvailableSubregions,
} from "../../../hooks/useBreakawaySettings.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent } from "../../../types/index.ts";
import {
    type BreakPlanResult,
    buildMonthGridDates,
    filterHolidaysBySubregion,
} from "../../../utils/breakPlanner.ts";
import { formatDateString, isWeekend } from "../../../utils/dateUtils.ts";
import {
    countryTimeZones,
    formatCountryLocalClock,
    formatCountryUtcOffset,
} from "../../../utils/timeZones.ts";
import { useLiveClock } from "../../../hooks/useLiveClock.ts";
import { type DateString, UTCDate } from "../../../utils/UTCDate.ts";
import { CountryFlag, FlagStack } from "../CountryFlag.tsx";
import { CountryDetailsLink } from "../CountryDetailsLink.tsx";
import styles from "./LeftSidebar.module.css";
import type { DesktopViewMode } from "./types.ts";
import {
    formatShortMonthDay,
    getSelectedCountryAccent,
    getWeekdayHeaders,
    isSchoolHolidayEvent,
} from "./utils.ts";

export interface LeftSidebarProps {
    currentDate: UTCDate;
    viewMode: DesktopViewMode;
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    sidebarCountries?: readonly CountryCode[];
    settings: BreakawaySettingsResult;
    breakPlan: BreakPlanResult;
    selectedDateStr: DateString;
    onSelectDate: (dateStr: DateString) => void;
    onDateChange: (date: UTCDate) => void;
    onToggleCountry: (countryCode: CountryCode) => void;
    onOpenAddCountry: () => void;
    onOpenCountryBreaks?: (countryCode: CountryCode) => void;
    onCloseDrawer?: () => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
    currentDate,
    viewMode,
    holidaysData,
    selectedCountries,
    sidebarCountries,
    settings,
    breakPlan,
    selectedDateStr,
    onSelectDate,
    onDateChange,
    onToggleCountry,
    onOpenAddCountry,
    onOpenCountryBreaks,
    onCloseDrawer,
}) => {
    const { t, format, intlLocale, getCountryName, getMonthName } = useTranslation();
    const now = useLiveClock();
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const displayedCountries = sidebarCountries ?? selectedCountries;
    const isMultiCountry = selectedCountries.length > 1;
    const isMaxCountriesReached =
        MAX_COUNTRIES !== null && selectedCountries.length >= MAX_COUNTRIES;

    const weekdayHeaders = useMemo(
        () => getWeekdayHeaders(settings.weekStart, t.dates.weekdaysShort),
        [settings.weekStart, t.dates.weekdaysShort],
    );

    const miniWeeks = useMemo(
        () => buildMonthGridDates(year, month, settings.weekStart),
        [year, month, settings.weekStart],
    );

    const yearHighlights = useMemo(() => {
        const filtered = filterHolidaysBySubregion(
            holidaysData,
            selectedCountries,
            settings.countrySubregions,
        );
        const yearPrefix = `${year}-`;
        const uniqueDates = new Set<DateString>();
        const countriesByDate = new Map<DateString, Set<CountryCode>>();
        const monthCounts = Array.from({ length: 12 }, () => 0);

        for (const ev of filtered) {
            if (!ev.date.startsWith(yearPrefix)) continue;
            if (ev.kind !== "publicHoliday" || isSchoolHolidayEvent(ev)) continue;
            uniqueDates.add(ev.date);
            const m = Number(ev.date.slice(5, 7)) - 1;
            if (m >= 0 && m < 12) {
                monthCounts[m]++;
            }
            let set = countriesByDate.get(ev.date);
            if (!set) {
                set = new Set();
                countriesByDate.set(ev.date, set);
            }
            set.add(ev.countryCode);
        }

        const sharedDates: DateString[] = [];
        if (selectedCountries.length >= 2) {
            for (const [d, set] of countriesByDate.entries()) {
                if (selectedCountries.every((cc) => set.has(cc))) {
                    sharedDates.push(d);
                }
            }
            sharedDates.sort();
        }

        const peakIdx = breakPlan.kpis.peakMonthIndex;
        const peakDays = breakPlan.kpis.peakMonthDays;
        const peakMonthShort = new Intl.DateTimeFormat(intlLocale, {
            month: "short",
            timeZone: "UTC",
        }).format(new UTCDate(`${year}-${String(peakIdx + 1).padStart(2, "0")}-15`).valueOf());

        const sharedSummary =
            selectedCountries.length < 2
                ? "—"
                : sharedDates.length === 0
                    ? t.breakaway.zeroDays
                    : sharedDates
                        .slice(0, 2)
                        .map((d) => formatShortMonthDay(d, intlLocale))
                        .join(", ") + (sharedDates.length > 2 ? ` +${sharedDates.length - 2}` : "");

        return {
            peakLabel: peakDays > 0 ? `${peakMonthShort} (${format(t.breakaway.daysShort, { count: peakDays })})` : "—",
            publicDaysCount: uniqueDates.size,
            sharedSummary,
        };
    }, [
        holidaysData,
        selectedCountries,
        settings.countrySubregions,
        year,
        breakPlan.kpis.peakMonthIndex,
        breakPlan.kpis.peakMonthDays,
        intlLocale,
        t.breakaway.zeroDays,
        t.breakaway.daysShort,
        format,
    ]);

    const handleMiniMonthStep = (delta: number) => {
        const next = new UTCDate(currentDate);
        next.setDate(1);
        next.setMonth(month + delta);
        onDateChange(next);
    };

    const handleMiniDayClick = (d: UTCDate) => {
        const dateStr = formatDateString(d);
        if (d.getFullYear() !== year || d.getMonth() !== month) {
            onDateChange(new UTCDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`));
        }
        onSelectDate(dateStr);
    };

    const previewCountries = selectedCountries.slice(0, 2);

    return (
        <aside className={styles.leftSidebar} aria-label={t.breakaway.countriesAndLayersAria}>
            <div className={styles.sbBrandRow}>
                <div className={styles.sbLogo}>
                    <span className={styles.logoMark} aria-hidden="true">
                        <i style={{ background: "var(--de)" }} />
                        <i style={{ background: "var(--fr)" }} />
                        <i style={{ background: "var(--es)" }} />
                        <i style={{ background: "var(--uk)" }} />
                    </span>
                    <span>Breakaway</span>
                </div>
                <div className={styles.brandRight}>
                    <span className={styles.yearPillTag}>{year}</span>
                    {onCloseDrawer && (
                        <button
                            type="button"
                            className={styles.drawerCloseBtn}
                            onClick={onCloseDrawer}
                            aria-label={t.breakaway.closeSidebarAria}
                        >
                            ✕
                        </button>
                    )}
                </div>
            </div>

            <div className={styles.addCountryWrap}>
                <button
                    type="button"
                    className={styles.addCountryBtn}
                    onClick={onOpenAddCountry}
                    disabled={isMaxCountriesReached}
                    title={
                        isMaxCountriesReached && MAX_COUNTRIES !== null
                            ? format(t.breakaway.maxCountriesReachedTitle, { max: MAX_COUNTRIES })
                            : t.breakaway.addOrManageCountries
                    }
                >
                    <span>{t.breakaway.addCountry}</span>
                </button>
                {isMaxCountriesReached && MAX_COUNTRIES !== null && (
                    <span className={styles.limitHint}>
                        {format(t.breakaway.countriesLimitReached, {
                            count: selectedCountries.length,
                            max: MAX_COUNTRIES,
                        })}
                    </span>
                )}
            </div>

            {viewMode === "month" ? (
                <div className={styles.sbMiniCal}>
                    <div className={styles.smcHead}>
                        <span>
                            {getMonthName(month)} {year}
                        </span>
                        <span className={styles.smcArrows}>
                            <button
                                type="button"
                                className={styles.smcArrowBtn}
                                aria-label={t.controls.previousMonthAria}
                                onClick={() => handleMiniMonthStep(-1)}
                            >
                                ‹
                            </button>
                            <button
                                type="button"
                                className={styles.smcArrowBtn}
                                aria-label={t.controls.nextMonthAria}
                                onClick={() => handleMiniMonthStep(1)}
                            >
                                ›
                            </button>
                        </span>
                    </div>
                    <div className={styles.smcDow} aria-hidden="true">
                        {weekdayHeaders.map((label, idx) => (
                            <span key={idx}>{label.slice(0, 1).toUpperCase()}</span>
                        ))}
                    </div>
                    <div className={styles.smcDays}>
                        {miniWeeks.flat().map((d) => {
                            const dateStr = formatDateString(d);
                            const isOut = d.getMonth() !== month || d.getFullYear() !== year;
                            const isWk = isWeekend(d.getDay());
                            const isLw =
                                settings.layers.longWeekends &&
                                breakPlan.longWeekendDateMap.has(dateStr);
                            const isToday = d.isToday();
                            const isSel = dateStr === selectedDateStr;

                            const className = [
                                styles.smcDay,
                                isOut && styles.out,
                                isWk && styles.wk,
                                isLw && styles.lw,
                                isToday && styles.today,
                                isSel && styles.sel,
                            ]
                                .filter(Boolean)
                                .join(" ");

                            return (
                                <button
                                    key={dateStr}
                                    type="button"
                                    className={className}
                                    onClick={() => handleMiniDayClick(d)}
                                    aria-label={dateStr}
                                    aria-pressed={isSel}
                                >
                                    {d.getDate()}
                                </button>
                            );
                        })}
                    </div>
                </div>
            ) : (
                <div className={styles.sbMiniCal}>
                    <div className={styles.smcHead}>
                        <span>{format(t.breakaway.highlightsTitle, { year })}</span>
                        <span className={styles.highlightsBadge}>
                            {format(t.breakaway.breaksCount, { count: breakPlan.kpis.totalBreaksCount })}
                        </span>
                    </div>
                    <div className={styles.highlightsRows}>
                        <div className={styles.highlightRow}>
                            <span>{t.breakaway.peakMonth}</span>
                            <strong>{yearHighlights.peakLabel}</strong>
                        </div>
                        <div className={styles.highlightRow}>
                            <span>{t.breakaway.publicHolidays}</span>
                            <strong>{format(t.breakaway.daysCount, { count: yearHighlights.publicDaysCount })}</strong>
                        </div>
                        <div className={styles.highlightRow}>
                            <span>
                                {selectedCountries.length >= 2
                                    ? format(t.breakaway.sharedAll, { count: selectedCountries.length })
                                    : t.breakaway.sharedDays}
                            </span>
                            <strong>{yearHighlights.sharedSummary}</strong>
                        </div>
                    </div>
                </div>
            )}

            <div>
                <div className={styles.sbSectionLabel}>
                    <span>{t.breakaway.myCountries}</span>
                    <span>
                        {MAX_COUNTRIES !== null
                            ? format(t.breakaway.activeRatioCount, {
                                count: selectedCountries.length,
                                max: MAX_COUNTRIES,
                            })
                            : format(t.breakaway.activeCount, { count: selectedCountries.length })}
                    </span>
                </div>
                <div className={styles.sbCountries}>
                    {displayedCountries.map((code) => {
                        const isActive = selectedCountries.includes(code);
                        const isPrimary = isActive && code === settings.primaryCountry;
                        const accent = getSelectedCountryAccent(code, selectedCountries);
                        const availableSubregions = isActive
                            ? getAvailableSubregions(code, holidaysData)
                            : [];
                        const activeSubregion = settings.countrySubregions[code] ?? "";
                        const countryLabel = getCountryName(code);
                        const toggleAria = isActive
                            ? format(t.breakaway.removeCountryAria, { country: countryLabel })
                            : format(t.breakaway.toggleCountryAria, { country: countryLabel });
                        const utcOffset = formatCountryUtcOffset(code, now);
                        const localClock = formatCountryLocalClock(code, intlLocale, now);
                        const tzLabel = [utcOffset, localClock].filter(Boolean).join(" · ");

                        return (
                            <div
                                key={code}
                                className={`${styles.sbCountryItem} ${
                                    !isActive ? styles.sbCountryItemInactive : ""
                                }`}
                            >
                                <div className={styles.sbCountryLeft}>
                                    <CountryFlag countryCode={code} size={18} decorative />
                                    <div className={styles.sbCountryInfo}>
                                        <div className={styles.sbCountryTitleRow}>
                                            <CountryDetailsLink
                                                countryCode={code}
                                                countryName={countryLabel}
                                                ariaLabel={format(t.calendarGrid.viewCountryHolidays, { country: countryLabel })}
                                                className={styles.sbCountryName}
                                                year={year}
                                                onSelectCountry={onOpenCountryBreaks}
                                            />
                                            {isActive &&
                                                (isPrimary ? (
                                                    <span className={styles.primaryBadge}>{t.breakaway.primary}</span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        className={styles.setPrimaryBtn}
                                                        onClick={() => settings.setPrimaryCountry(code)}
                                                        title={format(t.breakaway.setAsPrimaryTitle, { country: countryLabel })}
                                                        aria-label={format(t.breakaway.setAsPrimary, { country: countryLabel })}
                                                    >
                                                        ★
                                                    </button>
                                                ))}
                                        </div>
                                        {tzLabel && (
                                            <div
                                                className={styles.sbCountryTime}
                                                title={countryTimeZones[code]}
                                            >
                                                {tzLabel}
                                            </div>
                                        )}
                                        {isActive && availableSubregions.length > 0 && (
                                            <div className={styles.subregionSelectWrap}>
                                                <select
                                                    className={styles.subregionSelect}
                                                    value={activeSubregion}
                                                    aria-label={format(t.breakaway.countryRegionAria, { country: countryLabel })}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        if (val) {
                                                            settings.setCountrySubregion(code, val);
                                                        } else {
                                                            settings.clearCountrySubregion(code);
                                                        }
                                                    }}
                                                >
                                                    <option value="">{t.breakaway.allRegions}</option>
                                                    {availableSubregions.map((sub) => (
                                                        <option key={sub.code} value={sub.code}>
                                                            {sub.name}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <div className={styles.sbCountryRight}>
                                    <i
                                        className={styles.colorChip}
                                        style={{
                                            background: isActive ? accent.main : "var(--unselected-bar)",
                                        }}
                                        aria-hidden="true"
                                    />
                                    <button
                                        type="button"
                                        className={`${styles.chkBtn} ${
                                            !isActive ? styles.chkBtnUnchecked : ""
                                        }`}
                                        aria-pressed={isActive}
                                        disabled={!isActive && isMaxCountriesReached}
                                        onClick={() => onToggleCountry(code)}
                                        aria-label={toggleAria}
                                        title={toggleAria}
                                    >
                                        {isActive ? "✓" : ""}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            <div>
                <div className={styles.sbSectionLabel}>
                    <span>{t.breakaway.layers}</span>
                </div>
                <div className={styles.sbLayers}>
                    <button
                        type="button"
                        className={styles.sbLayerRow}
                        role="switch"
                        aria-checked={settings.layers.publicHolidays}
                        onClick={() => settings.toggleLayer("publicHolidays")}
                    >
                        <span className={styles.sbLayerLeft}>
                            {previewCountries.length > 0 ? (
                                <FlagStack
                                    countries={previewCountries}
                                    size={12}
                                    max={2}
                                    density="compact"
                                />
                            ) : (
                                <span aria-hidden="true">📅</span>
                            )}
                            <span>{t.breakaway.publicHolidays}</span>
                        </span>
                        <span
                            className={`${styles.miniSwitch} ${settings.layers.publicHolidays ? styles.on : ""}`}
                            aria-hidden="true"
                        >
                            <i />
                        </span>
                    </button>

                    <button
                        type="button"
                        className={styles.sbLayerRow}
                        role="switch"
                        aria-checked={settings.layers.schoolHolidays}
                        onClick={() => settings.toggleLayer("schoolHolidays")}
                    >
                        <span className={styles.sbLayerLeft}>
                            <span className={styles.layerSchSwatch} aria-hidden="true" />
                            <span>{t.breakaway.schoolHolidays}</span>
                        </span>
                        <span
                            className={`${styles.miniSwitch} ${settings.layers.schoolHolidays ? styles.on : ""}`}
                            aria-hidden="true"
                        >
                            <i />
                        </span>
                    </button>

                    <button
                        type="button"
                        className={`${styles.sbLayerRow} ${isMultiCountry ? styles.sbLayerRowDisabled : ""}`}
                        role="switch"
                        aria-checked={settings.layers.longWeekends}
                        disabled={isMultiCountry}
                        title={isMultiCountry ? t.actionButtons.plannerSingleCountryOnly : undefined}
                        onClick={() => settings.toggleLayer("longWeekends")}
                    >
                        <span className={styles.sbLayerLeft}>
                            <span className={styles.layerLwSwatch} aria-hidden="true" />
                            <span>{t.breakaway.longWeekends}</span>
                        </span>
                        <span
                            className={`${styles.miniSwitch} ${settings.layers.longWeekends ? styles.on : ""}`}
                            aria-hidden="true"
                        >
                            <i />
                        </span>
                    </button>

                    <button
                        type="button"
                        className={`${styles.sbLayerRow} ${isMultiCountry ? styles.sbLayerRowDisabled : ""}`}
                        role="switch"
                        aria-checked={settings.layers.bridgeDays}
                        disabled={isMultiCountry}
                        title={isMultiCountry ? t.actionButtons.plannerSingleCountryOnly : undefined}
                        onClick={() => settings.toggleLayer("bridgeDays")}
                    >
                        <span className={styles.sbLayerLeft}>
                            <span className={styles.layerBridgeSwatch} aria-hidden="true" />
                            <span>{t.breakaway.bridgeDays}</span>
                        </span>
                        <span
                            className={`${styles.miniSwitch} ${settings.layers.bridgeDays ? styles.on : ""}`}
                            aria-hidden="true"
                        >
                            <i />
                        </span>
                    </button>

                    {ALLOW_OTHER_COUNTRIES_ON_DAY && (
                        <button
                            type="button"
                            className={styles.sbLayerRow}
                            role="switch"
                            aria-checked={settings.layers.otherCountries}
                            onClick={() => settings.toggleLayer("otherCountries")}
                        >
                            <span className={styles.sbLayerLeft}>
                                <svg
                                    className={styles.layerOtherSwatch}
                                    width="14"
                                    height="14"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    aria-hidden="true"
                                >
                                    <circle cx="12" cy="12" r="9" />
                                    <path d="M3.6 9h16.8M3.6 15h16.8M12 3a13 13 0 0 0 0 18M12 3a13 13 0 0 1 0 18" />
                                </svg>
                                <span>{t.breakaway.otherCountriesLayer}</span>
                            </span>
                            <span
                                className={`${styles.miniSwitch} ${settings.layers.otherCountries ? styles.on : ""}`}
                                aria-hidden="true"
                            >
                                <i />
                            </span>
                        </button>
                    )}
                </div>
            </div>
        </aside>
    );
};
