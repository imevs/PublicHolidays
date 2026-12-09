import React, { useEffect, useMemo, useRef, useState } from "react";
import { EUROPE_ONLY, MAX_COUNTRIES } from "../../../config/edition.ts";
import { type CountryCode, countryNames } from "../../../data/countryNames.ts";
import {
    type ContinentId,
    COUNTRY_TO_CONTINENT,
    isAllowedCountry,
} from "../../../data/holidays_v2/continents/index.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import { useLiveClock } from "../../../hooks/useLiveClock.ts";
import {
    countryTimeZones,
    formatCountryLocalClock,
    formatCountryUtcOffset,
} from "../../../utils/timeZones.ts";
import { CountryFlag } from "../CountryFlag.tsx";
import styles from "./Modals.module.css";

export interface AddCountryModalProps {
    isOpen: boolean;
    selectedCountries: readonly CountryCode[];
    onToggleCountry: (countryCode: CountryCode) => void;
    onClose: () => void;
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

export const AddCountryModal: React.FC<AddCountryModalProps> = ({
    isOpen,
    selectedCountries,
    onToggleCountry,
    onClose,
}) => {
    const { t, format, intlLocale, getCountryName, getContinentName } = useTranslation();
    const now = useLiveClock();
    const [query, setQuery] = useState("");
    const [selectedContinent, setSelectedContinent] = useState<FilterContinentId | "all">("all");
    const inputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        if (!isOpen) {
            setQuery("");
            setSelectedContinent("all");
            return;
        }
        const timer = window.setTimeout(() => {
            inputRef.current?.focus();
        }, 10);

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                onClose();
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => {
            window.clearTimeout(timer);
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [isOpen, onClose]);

    const allowedCountries = useMemo(() => {
        const codes = (Object.keys(countryNames) as CountryCode[]).filter((code) =>
            isAllowedCountry(code),
        );
        return codes
            .map((code) => {
                const continentId = COUNTRY_TO_CONTINENT[code] ?? "europe";
                return {
                    code,
                    name: getCountryName(code, countryNames[code]),
                    englishName: countryNames[code],
                    filterContinentId: getFilterContinent(code),
                    continentName: getContinentName(continentId),
                };
            })
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [getCountryName, getContinentName]);

    const availableContinents = useMemo(
        () =>
            CONTINENT_ORDER.filter((continentId) =>
                allowedCountries.some((item) => item.filterContinentId === continentId),
            ),
        [allowedCountries],
    );

    const filteredCountries = useMemo(() => {
        const trimmed = query.trim().toLowerCase();
        return allowedCountries.filter((item) => {
            if (selectedContinent !== "all" && item.filterContinentId !== selectedContinent) {
                return false;
            }
            if (!trimmed) return true;
            return (
                item.name.toLowerCase().includes(trimmed) ||
                item.englishName.toLowerCase().includes(trimmed) ||
                item.code.toLowerCase().includes(trimmed) ||
                item.continentName.toLowerCase().includes(trimmed)
            );
        });
    }, [allowedCountries, query, selectedContinent]);

    if (!isOpen) return null;

    const atLimit = MAX_COUNTRIES !== null && selectedCountries.length >= MAX_COUNTRIES;

    return (
        <div
            className={styles.scrim}
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                className={styles.modalCard}
                role="dialog"
                aria-modal="true"
                aria-labelledby="addCountryModalTitle"
            >
                <div className={styles.modalHeader}>
                    <div className={styles.modalTitleWrap}>
                        <h3 id="addCountryModalTitle">{t.breakaway.addCountriesTitle}</h3>
                        <p>
                            {EUROPE_ONLY
                                ? t.breakaway.europeCountriesHint
                                : t.breakaway.selectCountriesHint}
                        </p>
                    </div>
                    <button
                        type="button"
                        className={styles.closeBtn}
                        onClick={onClose}
                        aria-label={t.breakaway.closeAddCountryAria}
                    >
                        ✕
                    </button>
                </div>

                <div className={styles.searchBarWrap}>
                    <input
                        ref={inputRef}
                        type="search"
                        className={styles.searchInput}
                        placeholder={t.breakaway.searchCountriesPlaceholder}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        aria-label={t.breakaway.searchCountriesAria}
                    />
                </div>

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

                {atLimit && MAX_COUNTRIES !== null && (
                    <div className={styles.limitBanner}>
                        {format(t.breakaway.maxCountriesHint, { max: MAX_COUNTRIES })}
                    </div>
                )}

                <div className={styles.listBody}>
                    {filteredCountries.length === 0 ? (
                        <div className={styles.emptyMsg}>
                            {format(t.breakaway.noCountriesMatch, { query })}
                        </div>
                    ) : (
                        filteredCountries.map((item) => {
                            const isSelected = selectedCountries.includes(item.code);
                            const isDisabled = atLimit && !isSelected;
                            const utcOffset = formatCountryUtcOffset(item.code, now);
                            const localClock = formatCountryLocalClock(item.code, intlLocale, now);
                            const metaText = [item.continentName, utcOffset, localClock]
                                .filter(Boolean)
                                .join(" · ");

                            return (
                                <button
                                    key={item.code}
                                    type="button"
                                    role="switch"
                                    aria-checked={isSelected}
                                    disabled={isDisabled}
                                    className={`${styles.countryRow} ${
                                        isSelected ? styles.selectedRow : ""
                                    }`}
                                    onClick={() => onToggleCountry(item.code)}
                                >
                                    <div className={styles.countryLeft}>
                                        <CountryFlag
                                            countryCode={item.code}
                                            size={22}
                                            decorative
                                        />
                                        <div>
                                            <div className={styles.countryName}>
                                                {item.name}
                                            </div>
                                            <div
                                                className={styles.countrySub}
                                                title={countryTimeZones[item.code]}
                                            >
                                                {metaText}
                                            </div>
                                        </div>
                                    </div>
                                    <span
                                        className={`${styles.miniSwitch} ${
                                            isSelected ? styles.on : ""
                                        }`}
                                        aria-hidden="true"
                                    >
                                        <i />
                                    </span>
                                </button>
                            );
                        })
                    )}
                </div>

                <div className={styles.modalFooter}>
                    <span>
                        {MAX_COUNTRIES !== null
                            ? format(t.breakaway.selectedRatioCount, {
                                count: selectedCountries.length,
                                max: MAX_COUNTRIES,
                            })
                            : format(t.breakaway.selectedCount, {
                                count: selectedCountries.length,
                            })}
                    </span>
                    <button type="button" className={styles.doneBtn} onClick={onClose}>
                        {t.breakaway.done}
                    </button>
                </div>
            </div>
        </div>
    );
};
