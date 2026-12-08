import React, { useMemo, useState } from "react";
import { EUROPE_ONLY, MAX_COUNTRIES } from "../../../config/edition.ts";
import { countryNames, type CountryCode } from "../../../data/countryNames.ts";
import { isAllowedCountry } from "../../../data/holidays_v2/continents/index.ts";
import { getSubregionName } from "../../../data/subregionNames.ts";
import { getAvailableSubregions, type SubregionOption } from "../../../hooks/useBreakawaySettings.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent } from "../../../types/index.ts";
import { CountryFlag } from "../CountryFlag.tsx";
import styles from "./MobileCountriesView.module.css";
import { getSelectedCountryAccent } from "./mobileUtils.ts";

export interface MobileCountriesViewProps {
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    primaryCountry: CountryCode;
    countrySubregions: Readonly<Record<string, string>>;
    onToggleCountry: (countryCode: CountryCode) => void;
    onSetPrimaryCountry: (countryCode: CountryCode) => void;
    onSetCountrySubregion: (countryCode: CountryCode, subregion: string) => void;
    onClearCountrySubregion: (countryCode: CountryCode) => void;
}

export const MobileCountriesView: React.FC<MobileCountriesViewProps> = ({
    holidaysData,
    selectedCountries,
    primaryCountry,
    countrySubregions,
    onToggleCountry,
    onSetPrimaryCountry,
    onSetCountrySubregion,
    onClearCountrySubregion,
}) => {
    const { t, format, getCountryName } = useTranslation();
    const [query, setQuery] = useState("");

    const allowedCountries = useMemo(
        () => (Object.keys(countryNames) as CountryCode[]).filter(isAllowedCountry),
        [],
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
        const selectedSet = new Set<CountryCode>(selectedCountries);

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

        const selectedList = selectedCountries.filter((cc) => isAllowedCountry(cc) && matchesQuery(cc));
        const unselectedList = allowedCountries
            .filter((cc) => !selectedSet.has(cc) && matchesQuery(cc))
            .sort((a, b) => getCountryName(a).localeCompare(getCountryName(b)));

        return [...selectedList, ...unselectedList];
    }, [query, selectedCountries, allowedCountries, getCountryName, subregionsByCountry]);

    const isAtMax = MAX_COUNTRIES !== null && selectedCountries.length >= MAX_COUNTRIES;

    return (
        <div className={styles.root}>
            <div className={styles.s1Header}>
                <h2>{t.breakaway.myCountries}</h2>
                <p>{t.breakaway.manageCountriesSubtitle}</p>
            </div>

            <label className={styles.searchBox}>
                <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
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

            <div className={styles.s1Meta}>
                <span className={styles.s1Count}>
                    {t.breakaway.activeCalendars}{" "}
                    <span className={styles.s1CountPill}>
                        {format(t.breakaway.selectedCount, {
                            count:
                                MAX_COUNTRIES !== null
                                    ? `${selectedCountries.length}/${MAX_COUNTRIES}`
                                    : selectedCountries.length,
                        })}
                    </span>
                </span>
                <span className={styles.metaRight}>
                    {isAtMax && MAX_COUNTRIES !== null
                        ? format(t.countryFilter.maxCountriesReached, { max: MAX_COUNTRIES })
                        : EUROPE_ONLY
                            ? t.breakaway.regionEurope
                            : t.breakaway.regionAll}
                </span>
            </div>

            <div className={styles.s1List}>
                {sortedFilteredCountries.length === 0 ? (
                    <div className={styles.emptyState}>
                        {format(t.breakaway.noCountriesMatch, { query })}
                    </div>
                ) : (
                    sortedFilteredCountries.map((cc) => {
                        const isSelected = selectedCountries.includes(cc);
                        const isPrimary = isSelected && cc === primaryCountry;
                        const accent = isSelected
                            ? getSelectedCountryAccent(cc, selectedCountries)
                            : null;
                        const availableSubs = subregionsByCountry.get(cc) ?? [];
                        const activeSubCode = countrySubregions[cc] ?? countrySubregions[cc.toUpperCase()] ?? "";
                        const activeSubLabel = activeSubCode && activeSubCode !== "ALL"
                            ? getSubregionName(activeSubCode)
                            : t.breakaway.allRegions;
                        const countryLabel = getCountryName(cc);
                        const disableToggle = !isSelected && isAtMax;

                        return (
                            <div
                                key={cc}
                                className={`${styles.countryRow} ${isSelected ? styles.selected : styles.unselected}`}
                            >
                                <div className={styles.cLeft}>
                                    <div
                                        className={styles.cColorBar}
                                        style={accent ? { background: accent.main } : undefined}
                                        aria-hidden="true"
                                    />
                                    <CountryFlag countryCode={cc} size={28} decorative />
                                    <div className={styles.cInfo}>
                                        <div className={styles.cName}>
                                            <span>{countryLabel}</span>
                                            {accent && (
                                                <i
                                                    className={styles.cChip}
                                                    style={{ background: accent.main }}
                                                    aria-hidden="true"
                                                />
                                            )}
                                            {isPrimary && (
                                                <span className={styles.primaryPill}>{t.breakaway.primaryStar}</span>
                                            )}
                                            {isSelected && !isPrimary && (
                                                <button
                                                    type="button"
                                                    className={styles.setPrimaryBtn}
                                                    onClick={() => onSetPrimaryCountry(cc)}
                                                    aria-label={format(t.breakaway.setAsPrimary, {
                                                        country: countryLabel,
                                                    })}
                                                >
                                                    {t.breakaway.primaryStarEmpty}
                                                </button>
                                            )}
                                        </div>

                                        {availableSubs.length > 0 && (
                                            <div className={styles.cRegionWrap}>
                                                <span className={styles.cRegionLabel}>
                                                    {activeSubLabel} ▾
                                                </span>
                                                <select
                                                    className={styles.cRegionSelect}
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
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    className={`${styles.iosToggle} ${isSelected ? styles.on : ""}`}
                                    role="switch"
                                    aria-checked={isSelected}
                                    aria-label={format(t.breakaway.toggleCountryCalAria, {
                                        country: countryLabel,
                                    })}
                                    disabled={disableToggle}
                                    onClick={() => onToggleCountry(cc)}
                                >
                                    <span className={styles.knob} />
                                </button>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
};

export default MobileCountriesView;
