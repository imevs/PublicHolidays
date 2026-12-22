import React, { useMemo, useState } from "react";
import { EUROPE_ONLY, MAX_COUNTRIES } from "../../../config/edition.ts";
import { countryNames, type CountryCode } from "../../../data/countryNames.ts";
import {
    type ContinentId,
    COUNTRY_TO_CONTINENT,
    isAllowedCountry,
} from "../../../data/holidays_v2/continents/index.ts";
import { getSubregionName } from "../../../data/subregionNames.ts";
import { getAvailableSubregions, type SubregionOption } from "../../../hooks/useBreakawaySettings.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import { useLiveClock } from "../../../hooks/useLiveClock.ts";
import {
    countryTimeZones,
    formatCountryLocalClock,
    formatCountryUtcOffset,
} from "../../../utils/timeZones.ts";
import type { CalendarEvent } from "../../../types/index.ts";
import { CountryFlag } from "../CountryFlag.tsx";
import { CountryDetailsLink } from "../CountryDetailsLink.tsx";
import styles from "./MobileCountriesView.module.css";
import { getSelectedCountryAccent } from "./mobileUtils.ts";

export interface MobileCountriesViewProps {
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
    onDone?: () => void;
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

export const MobileCountriesView: React.FC<MobileCountriesViewProps> = ({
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
    onDone,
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

        const matchesContinent = (cc: CountryCode): boolean =>
            selectedContinent === "all" || getFilterContinent(cc) === selectedContinent;

        const selectedList = selectedCountries.filter(
            (cc) => isAllowedCountry(cc) && matchesContinent(cc) && matchesQuery(cc),
        );
        const unselectedList = allowedCountries
            .filter((cc) => !selectedSet.has(cc) && matchesContinent(cc) && matchesQuery(cc))
            .sort((a, b) => getCountryName(a).localeCompare(getCountryName(b)));

        return [...selectedList, ...unselectedList];
    }, [query, selectedContinent, selectedCountries, allowedCountries, getCountryName, subregionsByCountry]);

    const isAtMax = MAX_COUNTRIES !== null && selectedCountries.length >= MAX_COUNTRIES;

    return (
        <div className={styles.root}>
            <div className={styles.stickyTop}>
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

            {availableContinents.length > 1 && (
                <div
                    className={styles.continentBar}
                    role="group"
                    aria-label={t.breakaway.filterByContinentAria}
                >
                    <button
                        type="button"
                        className={`${styles.continentChip} ${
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
                            className={`${styles.continentChip} ${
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
                        const utcOffset = formatCountryUtcOffset(cc, now);
                        const localClock = formatCountryLocalClock(cc, intlLocale, now);
                        const tzLabel = [utcOffset, localClock].filter(Boolean).join(" · ");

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
                                            <CountryDetailsLink
                                                countryCode={cc}
                                                countryName={countryLabel}
                                                ariaLabel={format(t.calendarGrid.viewCountryHolidays, { country: countryLabel })}
                                                className={styles.cNameLink}
                                                year={year}
                                                onSelectCountry={onOpenCountryBreaks}
                                            />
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

                                        {(tzLabel || availableSubs.length > 0) && (
                                            <div className={styles.cMetaRow}>
                                                {tzLabel && (
                                                    <span
                                                        className={styles.cTimeMeta}
                                                        title={countryTimeZones[cc]}
                                                    >
                                                        {tzLabel}
                                                    </span>
                                                )}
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

            {onDone && (
                <div className={styles.footerBar}>
                    <button
                        type="button"
                        className={styles.doneBtn}
                        onClick={onDone}
                    >
                        {t.breakaway.done}
                    </button>
                </div>
            )}
        </div>
    );
};

export default MobileCountriesView;
