import React, { useEffect, useMemo, useState } from "react";
import type { CountryCode } from "../../data/countryNames.ts";
import type { ContinentId } from "../../data/holidays_v2/continents/index.ts";
import { getSubregionName } from "../../data/subregionNames.ts";
import { useTranslation } from "../../i18n/useTranslation.ts";
import type { CalendarEvent } from "../../types/index.ts";
import type { DateString } from "../../utils/UTCDate.ts";
import { CountryFlag } from "./CountryFlag.tsx";
import styles from "./OtherCountriesOnDay.module.css";
import {
    ALL_CONTINENTS,
    getOtherCountriesForContinentOnDate,
    getSelectedContinents,
    inferLoadedContinents,
    isContinentLoaded,
    type OtherCountriesOnDayResult,
    type OtherCountryHolidayEntry,
} from "./otherCountriesOnDayUtils.ts";

const INITIAL_VISIBLE_LIMIT = 6;

export interface OtherCountriesOnDayProps {
    dateStr: DateString;
    year: number;
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    primaryCountry: CountryCode;
    showSchoolHolidays: boolean;
    loadedContinents?: ReadonlySet<string>;
    loadingContinents?: ReadonlySet<ContinentId>;
    onLoadContinent?: (continentId: ContinentId) => void;
    onAddCountry: (countryCode: CountryCode) => void;
}

export const OtherCountriesOnDay: React.FC<OtherCountriesOnDayProps> = ({
    dateStr,
    year,
    holidaysData,
    selectedCountries,
    primaryCountry,
    showSchoolHolidays,
    loadedContinents,
    loadingContinents,
    onLoadContinent,
    onAddCountry,
}) => {
    const { t, format, language, getCountryName } = useTranslation();

    const effectiveLoadedContinents = useMemo(
        () => loadedContinents ?? inferLoadedContinents(holidaysData, selectedCountries, year),
        [loadedContinents, holidaysData, selectedCountries, year],
    );

    const selectedContinents = useMemo(
        () => getSelectedContinents(selectedCountries, primaryCountry),
        [selectedCountries, primaryCountry],
    );

    const remainingContinents = useMemo(
        () => ALL_CONTINENTS.filter((c) => !selectedContinents.includes(c)),
        [selectedContinents],
    );

    const primaryContinent: ContinentId = selectedContinents[0] ?? "europe";
    const [expandedContinents, setExpandedContinents] = useState<Set<ContinentId>>(
        () => new Set([primaryContinent]),
    );
    const [showAllMap, setShowAllMap] = useState<Record<string, boolean>>({});

    useEffect(() => {
        setShowAllMap({});
    }, [dateStr]);

    const continentDataMap = useMemo(() => {
        const map = new Map<ContinentId, OtherCountriesOnDayResult>();
        for (const continentId of ALL_CONTINENTS) {
            if (isContinentLoaded(continentId, effectiveLoadedContinents, year)) {
                map.set(
                    continentId,
                    getOtherCountriesForContinentOnDate(
                        dateStr,
                        continentId,
                        holidaysData,
                        selectedCountries,
                        showSchoolHolidays,
                        language,
                        getCountryName,
                    ),
                );
            }
        }
        return map;
    }, [
        effectiveLoadedContinents,
        year,
        dateStr,
        holidaysData,
        selectedCountries,
        showSchoolHolidays,
        language,
        getCountryName,
    ]);

    const handleToggleContinent = (continentId: ContinentId) => {
        setExpandedContinents((prev) => {
            const next = new Set(prev);
            if (next.has(continentId)) {
                next.delete(continentId);
            } else {
                next.add(continentId);
            }
            return next;
        });
    };

    const handleLoadOtherContinent = (continentId: ContinentId) => {
        setExpandedContinents((prev) => {
            const next = new Set(prev);
            next.add(continentId);
            return next;
        });
        onLoadContinent?.(continentId);
    };

    const renderSubsection = (
        continentId: ContinentId,
        kind: "public" | "school",
        title: string,
        entries: readonly OtherCountryHolidayEntry[],
    ) => {
        const showAllKey = `${continentId}:${kind}`;
        const isShowingAll = Boolean(showAllMap[showAllKey]);
        const visibleEntries = isShowingAll
            ? entries
            : entries.slice(0, INITIAL_VISIBLE_LIMIT);

        return (
            <div key={kind} className={styles.subsection}>
                <div className={styles.subsectionLabel}>{title}</div>
                <div className={styles.countryList}>
                    {visibleEntries.map((entry) => {
                        const countryName = getCountryName(entry.countryCode);
                        let regionSuffix = "";
                        if (entry.isRegionalOnly) {
                            if (entry.subregions.length === 1) {
                                regionSuffix = ` · ${getSubregionName(entry.subregions[0])}`;
                            } else if (entry.subregions.length > 1) {
                                regionSuffix = ` · ${format(t.breakaway.regionsCount, {
                                    count: entry.subregions.length,
                                })}`;
                            }
                        }
                        const countryLabel = `${countryName}${regionSuffix}`;
                        const holidayText = entry.holidayNames.join(" · ");

                        return (
                            <div
                                key={`${kind}-${entry.countryCode}`}
                                className={styles.countryRow}
                            >
                                <div className={styles.countryRowMain}>
                                    <CountryFlag
                                        countryCode={entry.countryCode}
                                        size={14}
                                        decorative
                                    />
                                    <div className={styles.countryText}>
                                        <div className={styles.countryName} title={countryLabel}>
                                            {countryLabel}
                                        </div>
                                        <div className={styles.holidayName} title={holidayText}>
                                            {holidayText}
                                        </div>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    className={styles.addBtn}
                                    aria-label={format(t.breakaway.addCountryToSelectedAria, {
                                        country: countryName,
                                    })}
                                    onClick={() => onAddCountry(entry.countryCode)}
                                >
                                    + {t.breakaway.addCountryShort}
                                </button>
                            </div>
                        );
                    })}
                </div>
                {entries.length > INITIAL_VISIBLE_LIMIT && (
                    <button
                        type="button"
                        className={styles.showAllBtn}
                        onClick={() =>
                            setShowAllMap((prev) => ({
                                ...prev,
                                [showAllKey]: !prev[showAllKey],
                            }))
                        }
                    >
                        {isShowingAll
                            ? t.breakaway.showLess
                            : format(t.breakaway.showAllCount, { count: entries.length })}
                    </button>
                )}
            </div>
        );
    };

    const renderContinentSection = (continentId: ContinentId) => {
        const isLoaded = isContinentLoaded(continentId, effectiveLoadedContinents, year);
        const isLoading = loadingContinents?.has(continentId) ?? false;
        const isExpanded = expandedContinents.has(continentId);
        const data = continentDataMap.get(continentId);
        const publicHolidays = data?.publicHolidays ?? [];
        const schoolHolidays = data?.schoolHolidays ?? [];
        const uniqueCountryCount = new Set([
            ...publicHolidays.map((e) => e.countryCode),
            ...schoolHolidays.map((e) => e.countryCode),
        ]).size;

        return (
            <div key={continentId} className={styles.continentCard}>
                <button
                    type="button"
                    className={styles.continentHeader}
                    aria-expanded={isExpanded}
                    onClick={() => handleToggleContinent(continentId)}
                >
                    <span className={styles.continentHeaderLeft}>
                        <span className={styles.chevron} aria-hidden="true">
                            {isExpanded ? "▾" : "▸"}
                        </span>
                        <span className={styles.continentName}>
                            {t.continents[continentId]}
                        </span>
                    </span>
                    <span className={styles.countBadge}>
                        {isLoading ? t.breakaway.loading : uniqueCountryCount}
                    </span>
                </button>
                {isExpanded && (
                    <div className={styles.continentBody}>
                        {isLoading && !isLoaded ? (
                            <div className={styles.emptyHint}>{t.breakaway.loading}</div>
                        ) : publicHolidays.length === 0 && schoolHolidays.length === 0 ? (
                            <div className={styles.emptyHint}>
                                {t.breakaway.noOtherCountriesOnDay}
                            </div>
                        ) : (
                            <>
                                {publicHolidays.length > 0 &&
                                    renderSubsection(
                                        continentId,
                                        "public",
                                        t.breakaway.publicHolidays,
                                        publicHolidays,
                                    )}
                                {showSchoolHolidays &&
                                    schoolHolidays.length > 0 &&
                                    renderSubsection(
                                        continentId,
                                        "school",
                                        t.breakaway.schoolHolidays,
                                        schoolHolidays,
                                    )}
                            </>
                        )}
                    </div>
                )}
            </div>
        );
    };

    const loadedRemainingContinents = remainingContinents.filter((c) =>
        isContinentLoaded(c, effectiveLoadedContinents, year),
    );
    const unloadedRemainingContinents = remainingContinents.filter(
        (c) => !isContinentLoaded(c, effectiveLoadedContinents, year),
    );

    return (
        <section className={styles.container} aria-label={t.breakaway.otherCountriesOffToday}>
            <div className={styles.sectionHeader}>{t.breakaway.otherCountriesOffToday}</div>

            <div className={styles.continentsStack}>
                {selectedContinents.map(renderContinentSection)}
            </div>

            {remainingContinents.length > 0 && (
                <div className={styles.otherContinentsBlock}>
                    <div className={styles.otherContinentsLabel}>{t.breakaway.otherContinents}</div>

                    {loadedRemainingContinents.length > 0 && (
                        <div className={styles.continentsStack}>
                            {loadedRemainingContinents.map(renderContinentSection)}
                        </div>
                    )}

                    {unloadedRemainingContinents.length > 0 && (
                        <div className={styles.continentChips}>
                            {unloadedRemainingContinents.map((continentId) => {
                                const isLoading = loadingContinents?.has(continentId) ?? false;
                                return (
                                    <button
                                        key={continentId}
                                        type="button"
                                        className={styles.continentChip}
                                        disabled={isLoading}
                                        onClick={() => handleLoadOtherContinent(continentId)}
                                    >
                                        <span>{t.continents[continentId]}</span>
                                        {isLoading && (
                                            <span className={styles.loadingText}>
                                                {t.breakaway.loading}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </section>
    );
};
