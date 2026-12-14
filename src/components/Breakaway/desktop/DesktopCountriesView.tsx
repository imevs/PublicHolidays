import React, { useMemo, useState } from "react";
import { EUROPE_ONLY, MAX_COUNTRIES } from "../../../config/edition.ts";
import { countryNames, type CountryCode } from "../../../data/countryNames.ts";
import {
    type ContinentId,
    COUNTRY_TO_CONTINENT,
    isAllowedCountry,
} from "../../../data/holidays_v2/continents/index.ts";
import { getSubregionName } from "../../../data/subregionNames.ts";
import {
    getAvailableSubregions,
    type SubregionOption,
} from "../../../hooks/useBreakawaySettings.ts";
import { useLiveClock } from "../../../hooks/useLiveClock.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent } from "../../../types/index.ts";
import {
    countryTimeZones,
    formatCountryLocalClock,
    formatCountryUtcOffset,
} from "../../../utils/timeZones.ts";
import { CountryDetailsLink } from "../CountryDetailsLink.tsx";
import { CountryFlag } from "../CountryFlag.tsx";
import styles from "./DesktopCountriesView.module.css";
import { getSelectedCountryAccent } from "./utils.ts";

export interface DesktopCountriesViewProps {
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    primaryCountry: CountryCode;
    countrySubregions: Readonly<Record<string, string>>;
    year?: number;
    onToggleCountry: (countryCode: CountryCode) => void;
    onSetPrimaryCountry: (countryCode: CountryCode) => void;
    onSetCountrySubregion: (countryCode: CountryCode, subregion: string) => void;
    onClearCountrySubregion: (countryCode: CountryCode) => void;
    onOpenCountryBreaks?: (countryCode: CountryCode) => void;
}

type FilterContinentId = Exclude<ContinentId, "oceania">;

const CONTINENT_ORDER: readonly FilterContinentId[] = [
    "europe",
    "asia",
    "northAmerica",
    "southAmerica",
];

const getFilterContinent = (cc: CountryCode): FilterContinentId => {
    const c = COUNTRY_TO_CONTINENT[cc] ?? "europe";
    return c === "oceania" ? "asia" : c;
};

export const DesktopCountriesView: React.FC<DesktopCountriesViewProps> = ({
    holidaysData,
    selectedCountries,
    primaryCountry,
    countrySubregions,
    year,
    onToggleCountry,
    onSetPrimaryCountry,
    onSetCountrySubregion,
    onClearCountrySubregion,
    onOpenCountryBreaks,
}) => {
    const { t, format, intlLocale, getCountryName, getContinentName } = useTranslation();
    const now = useLiveClock();
    const [query, setQuery] = useState("");
    const [selectedContinent, setSelectedContinent] = useState<FilterContinentId | "all">("all");

    const allowedCountries = useMemo(
        () => (Object.keys(countryNames) as CountryCode[]).filter(isAllowedCountry),
        [],
    );

    const availableContinents = useMemo(
        () =>
            CONTINENT_ORDER.filter((continentId) =>
                allowedCountries.some((cc) => getFilterContinent(cc) === continentId),
            ),
        [allowedCountries],
    );

    const subregionsByCountry = useMemo(() => {
        const map = new Map<CountryCode, SubregionOption[]>();
        for (const cc of allowedCountries) {
            map.set(cc, getAvailableSubregions(cc, holidaysData));
        }
        return map;
    }, [allowedCountries, holidaysData]);

    const sortedFilteredCountries = useMemo(() => {
        const q = query.trim().toLowerCase();

        const matchesQuery = (cc: CountryCode): boolean => {
            if (!q) return true;
            const localized = getCountryName(cc).toLowerCase();
            const english = countryNames[cc].toLowerCase();
            if (localized.includes(q) || english.includes(q) || cc.toLowerCase().includes(q)) {
                return true;
            }
            const subs = subregionsByCountry.get(cc) ?? [];
            return subs.some(
                (s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q),
            );
        };

        const matchesContinent = (cc: CountryCode): boolean =>
            EUROPE_ONLY || selectedContinent === "all" || getFilterContinent(cc) === selectedContinent;

        return allowedCountries
            .filter((cc) => matchesContinent(cc) && matchesQuery(cc))
            .sort((a, b) => getCountryName(a).localeCompare(getCountryName(b), intlLocale));
    }, [
        query,
        selectedContinent,
        allowedCountries,
        getCountryName,
        intlLocale,
        subregionsByCountry,
    ]);

    const isAtMax = MAX_COUNTRIES !== null && selectedCountries.length >= MAX_COUNTRIES;
    const selectedCountText = format(t.breakaway.selectedCount, {
        count:
            MAX_COUNTRIES !== null
                ? `${selectedCountries.length}/${MAX_COUNTRIES}`
                : selectedCountries.length,
    });

    return (
        <section className={styles.countriesMain} aria-label={t.breakaway.countries}>
            <header className={styles.header}>
                <div className={styles.headerText}>
                    <div className={styles.titleRow}>
                        <h2>{t.breakaway.countries}</h2>
                        <span className={styles.countPill}>{selectedCountText}</span>
                        {isAtMax && MAX_COUNTRIES !== null ? (
                            <span className={styles.limitBadge}>
                                {format(t.countryFilter.maxCountriesReached, { max: MAX_COUNTRIES })}
                            </span>
                        ) : (
                            <span className={styles.regionPill}>
                                {EUROPE_ONLY ? t.breakaway.regionEurope : t.breakaway.regionAll}
                            </span>
                        )}
                    </div>
                    <p className={styles.subtitle}>{t.breakaway.manageCountriesSubtitle}</p>
                </div>
            </header>

            <div className={styles.controlsBar}>
                <label className={styles.searchBox}>
                    <svg
                        width="15"
                        height="15"
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                    >
                        <circle cx="9" cy="9" r="6.5" />
                        <path d="M14 14l4 4" strokeLinecap="round" />
                    </svg>
                    <input
                        type="search"
                        className={styles.searchInput}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={t.breakaway.searchCountriesRegionsPlaceholder}
                        aria-label={t.breakaway.searchCountriesRegionsAria}
                    />
                </label>

                {!EUROPE_ONLY && availableContinents.length > 1 && (
                    <div
                        className={styles.continentBar}
                        role="group"
                        aria-label={t.breakaway.filterByContinentAria}
                    >
                        <button
                            type="button"
                            className={`${styles.fPill} ${
                                selectedContinent === "all" ? styles.active : ""
                            }`}
                            aria-pressed={selectedContinent === "all"}
                            onClick={() => setSelectedContinent("all")}
                        >
                            {t.breakaway.allContinents}
                        </button>
                        {availableContinents.map((continentId) => (
                            <button
                                key={continentId}
                                type="button"
                                className={`${styles.fPill} ${
                                    selectedContinent === continentId ? styles.active : ""
                                }`}
                                aria-pressed={selectedContinent === continentId}
                                onClick={() => setSelectedContinent(continentId)}
                            >
                                {getContinentName(continentId)}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {sortedFilteredCountries.length === 0 ? (
                <div className={styles.emptyState}>
                    <strong>{format(t.breakaway.noCountriesMatch, { query })}</strong>
                </div>
            ) : (
                <div className={styles.countriesGrid}>
                    {sortedFilteredCountries.map((cc) => {
                        const isSelected = selectedCountries.includes(cc);
                        const isPrimary = isSelected && cc === primaryCountry;
                        const accent = isSelected
                            ? getSelectedCountryAccent(cc, selectedCountries)
                            : null;
                        const availableSubs = subregionsByCountry.get(cc) ?? [];
                        const activeSubCode =
                            countrySubregions[cc] ?? countrySubregions[cc.toUpperCase()] ?? "";
                        const activeSubLabel =
                            activeSubCode && activeSubCode !== "ALL"
                                ? getSubregionName(activeSubCode)
                                : t.breakaway.allRegions;
                        const countryLabel = getCountryName(cc);
                        const disableToggle = !isSelected && isAtMax;
                        const utcOffset = formatCountryUtcOffset(cc, now);
                        const localClock = formatCountryLocalClock(cc, intlLocale, now);
                        const tzLabel = [utcOffset, localClock].filter(Boolean).join(" · ");
                        const toggleAria = format(t.breakaway.toggleCountryCalAria, {
                            country: countryLabel,
                        });
                        const toggleTitle =
                            disableToggle && MAX_COUNTRIES !== null
                                ? format(t.breakaway.maxCountriesHint, { max: MAX_COUNTRIES })
                                : toggleAria;

                        const cardStyle = accent
                            ? ({
                                "--country-accent": accent.main,
                                "--country-accent-soft": accent.soft,
                                "--country-accent-ink": accent.ink,
                            } as React.CSSProperties)
                            : undefined;

                        return (
                            <article
                                key={cc}
                                className={`${styles.card} ${isSelected ? styles.selected : styles.unselected}`}
                                style={cardStyle}
                            >
                                <div className={styles.cardTop}>
                                    <div className={styles.cardIdentity}>
                                        <CountryFlag countryCode={cc} size={28} decorative />
                                        <div className={styles.cardTitles}>
                                            <div className={styles.nameRow}>
                                                <CountryDetailsLink
                                                    countryCode={cc}
                                                    countryName={countryLabel}
                                                    ariaLabel={format(t.calendarGrid.viewCountryHolidays, {
                                                        country: countryLabel,
                                                    })}
                                                    className={styles.countryNameLink}
                                                    year={year}
                                                    onSelectCountry={onOpenCountryBreaks}
                                                />
                                            </div>
                                            {tzLabel && (
                                                <div
                                                    className={styles.clockMeta}
                                                    title={countryTimeZones[cc]}
                                                >
                                                    {tzLabel}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        className={`${styles.switchBtn} ${isSelected ? styles.on : ""}`}
                                        role="switch"
                                        aria-checked={isSelected}
                                        aria-label={toggleAria}
                                        title={toggleTitle}
                                        disabled={disableToggle}
                                        onClick={() => onToggleCountry(cc)}
                                    >
                                        <span className={styles.switchKnob} />
                                    </button>
                                </div>

                                {isSelected && (
                                    <div className={styles.cardFooter}>
                                        {isPrimary ? (
                                            <span className={styles.primaryBadge}>
                                                {t.breakaway.primaryStar}
                                            </span>
                                        ) : (
                                            <button
                                                type="button"
                                                className={styles.setPrimaryBtn}
                                                onClick={() => onSetPrimaryCountry(cc)}
                                                aria-label={format(t.breakaway.setAsPrimary, {
                                                    country: countryLabel,
                                                })}
                                                title={format(t.breakaway.setAsPrimaryTitle, {
                                                    country: countryLabel,
                                                })}
                                            >
                                                {t.breakaway.primaryStarEmpty}
                                            </button>
                                        )}

                                        {availableSubs.length > 0 && (
                                            <select
                                                className={styles.subregionSelect}
                                                value={activeSubCode}
                                                aria-label={format(t.breakaway.changeCountryRegionAria, {
                                                    country: countryLabel,
                                                    region: activeSubLabel,
                                                })}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    if (!val) {
                                                        onClearCountrySubregion(cc);
                                                    } else {
                                                        onSetCountrySubregion(cc, val);
                                                    }
                                                }}
                                            >
                                                <option value="">{t.breakaway.allRegions}</option>
                                                {availableSubs.map((sub) => (
                                                    <option key={sub.code} value={sub.code}>
                                                        {sub.name}
                                                    </option>
                                                ))}
                                            </select>
                                        )}
                                    </div>
                                )}
                            </article>
                        );
                    })}
                </div>
            )}
        </section>
    );
};

export default DesktopCountriesView;
