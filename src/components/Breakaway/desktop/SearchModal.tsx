import React, { useEffect, useMemo, useRef, useState } from "react";
import type { CountryCode } from "../../../data/countryNames.ts";
import type { BreakawaySettingsResult } from "../../../hooks/useBreakawaySettings.ts";
import { getLocalizedHolidayName } from "../../../i18n/holidayNames.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent, HolidayWithCountry } from "../../../types/index.ts";
import { filterHolidaysBySubregion } from "../../../utils/breakPlanner.ts";
import type { DateString } from "../../../utils/UTCDate.ts";
import { FlagStack } from "../CountryFlag.tsx";
import styles from "./Modals.module.css";
import {
    formatCountryCodeLabel,
    formatDateRangeLabel,
    formatShortMonthDay,
    groupPublicHolidays,
} from "./utils.ts";

export interface SearchModalProps {
    isOpen: boolean;
    year: number;
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    settings: BreakawaySettingsResult;
    onSelectResult: (dateStr: DateString) => void;
    onClose: () => void;
}

interface SearchItem {
    id: string;
    dateStr: DateString;
    endDateStr?: DateString;
    title: string;
    subtitle: string;
    dateLabel: string;
    kind: "public" | "school" | "custom";
    countries: CountryCode[];
    searchText: string;
}

export const SearchModal: React.FC<SearchModalProps> = ({
    isOpen,
    year,
    holidaysData,
    selectedCountries,
    settings,
    onSelectResult,
    onClose,
}) => {
    const { t, format, language, intlLocale, getCountryName } = useTranslation();
    const [query, setQuery] = useState("");
    const [activeIndex, setActiveIndex] = useState(0);
    const inputRef = useRef<HTMLInputElement | null>(null);

    const allItems = useMemo<SearchItem[]>(() => {
        const yearPrefix = `${year}-`;
        const filtered = filterHolidaysBySubregion(
            holidaysData,
            selectedCountries,
            settings.countrySubregions,
        ).filter((ev) => ev.date.startsWith(yearPrefix));

        const publicByDate = new Map<DateString, HolidayWithCountry[]>();
        const schoolRaw: HolidayWithCountry[] = [];
        const customItems: SearchItem[] = [];

        for (const ev of filtered) {
            if (ev.kind === "other") {
                customItems.push({
                    id: `custom-${ev.date}-${ev.name}`,
                    dateStr: ev.date,
                    title: ev.name,
                    subtitle: ev.localName || t.breakaway.customEventFallback,
                    dateLabel: formatShortMonthDay(ev.date, intlLocale),
                    kind: "custom",
                    countries: [],
                    searchText: `${ev.name} ${ev.localName} ${ev.date}`.toLowerCase(),
                });
            } else if (ev.type?.includes("School Holiday") === true) {
                schoolRaw.push(ev);
            } else {
                let list = publicByDate.get(ev.date);
                if (!list) {
                    list = [];
                    publicByDate.set(ev.date, list);
                }
                list.push(ev);
            }
        }

        const publicItems: SearchItem[] = [];
        for (const [dateStr, dayList] of publicByDate.entries()) {
            const groups = groupPublicHolidays(
                dayList,
                selectedCountries,
                settings.primaryCountry,
                language,
            );
            for (const g of groups) {
                const countryNamesJoined = g.countryCodes
                    .map((cc) => `${getCountryName(cc)} ${formatCountryCodeLabel(cc)}`)
                    .join(" ");
                const localText = g.localNames.join(" / ");
                publicItems.push({
                    id: `pub-${dateStr}-${g.key}`,
                    dateStr,
                    title: g.displayName,
                    subtitle:
                        localText && localText !== g.displayName
                            ? `${localText} · ${g.countryCodes.map(formatCountryCodeLabel).join(", ")}`
                            : g.countryCodes.map((cc) => getCountryName(cc)).join(", "),
                    dateLabel: formatShortMonthDay(dateStr, intlLocale),
                    kind: "public",
                    countries: g.countryCodes,
                    searchText:
                        `${g.displayName} ${g.name} ${localText} ${countryNamesJoined} ${dateStr}`.toLowerCase(),
                });
            }
        }

        // Group contiguous school holiday spans by (countryCode, name)
        const schoolBuckets = new Map<string, HolidayWithCountry[]>();
        for (const ev of schoolRaw) {
            const key = `${ev.countryCode}::${ev.name}`;
            let list = schoolBuckets.get(key);
            if (!list) {
                list = [];
                schoolBuckets.set(key, list);
            }
            list.push(ev);
        }

        const schoolItems: SearchItem[] = [];
        for (const [, list] of schoolBuckets.entries()) {
            const sortedDates = Array.from(new Set(list.map((e) => e.date))).sort();
            const sample = list[0];
            let spanStart = sortedDates[0];
            let spanEnd = sortedDates[0];

            const pushSpan = (start: DateString, end: DateString) => {
                const localized = getLocalizedHolidayName(
                    sample.name,
                    sample.countryCode,
                    language,
                );
                const countryLabel = getCountryName(sample.countryCode);
                schoolItems.push({
                    id: `sch-${sample.countryCode}-${sample.name}-${start}`,
                    dateStr: start,
                    endDateStr: end,
                    title: localized,
                    subtitle: `${countryLabel} (${formatCountryCodeLabel(sample.countryCode)})`,
                    dateLabel: formatDateRangeLabel(start, end, intlLocale),
                    kind: "school",
                    countries: [sample.countryCode],
                    searchText:
                        `${localized} ${sample.name} ${countryLabel} ${sample.countryCode} ${start} ${end}`.toLowerCase(),
                });
            };

            for (let i = 1; i < sortedDates.length; i++) {
                const prevMs = Date.parse(`${spanEnd}T12:00:00Z`);
                const currMs = Date.parse(`${sortedDates[i]}T12:00:00Z`);
                if (Math.round((currMs - prevMs) / 86400000) <= 1) {
                    spanEnd = sortedDates[i];
                } else {
                    pushSpan(spanStart, spanEnd);
                    spanStart = sortedDates[i];
                    spanEnd = sortedDates[i];
                }
            }
            pushSpan(spanStart, spanEnd);
        }

        return [...publicItems, ...schoolItems, ...customItems].sort((a, b) =>
            a.dateStr.localeCompare(b.dateStr),
        );
    }, [
        year,
        holidaysData,
        selectedCountries,
        settings.countrySubregions,
        settings.primaryCountry,
        language,
        intlLocale,
        getCountryName,
        t.breakaway.customEventFallback,
    ]);

    const results = useMemo(() => {
        const trimmed = query.trim().toLowerCase();
        if (!trimmed) return allItems.slice(0, 40);
        return allItems.filter((item) => item.searchText.includes(trimmed)).slice(0, 60);
    }, [allItems, query]);

    useEffect(() => {
        setActiveIndex(0);
    }, [query, isOpen]);

    useEffect(() => {
        if (!isOpen) {
            setQuery("");
            return;
        }
        const timer = window.setTimeout(() => {
            inputRef.current?.focus();
        }, 10);
        return () => window.clearTimeout(timer);
    }, [isOpen]);

    if (!isOpen) return null;

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Escape") {
            e.preventDefault();
            onClose();
        } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setActiveIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActiveIndex((prev) =>
                results.length > 0 ? (prev - 1 + results.length) % results.length : 0,
            );
        } else if (e.key === "Enter") {
            const chosen = results[activeIndex];
            if (chosen) {
                e.preventDefault();
                onSelectResult(chosen.dateStr);
                onClose();
            }
        }
    };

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
                aria-labelledby="searchModalTitle"
                onKeyDown={handleKeyDown}
            >
                <div className={styles.modalHeader}>
                    <div className={styles.modalTitleWrap}>
                        <h3 id="searchModalTitle">
                            {format(t.breakaway.searchModalTitle, { year })}
                        </h3>
                        <p>{t.breakaway.searchModalSubtitle}</p>
                    </div>
                    <button
                        type="button"
                        className={styles.closeBtn}
                        onClick={onClose}
                        aria-label={t.breakaway.closeSearchAria}
                    >
                        ✕
                    </button>
                </div>

                <div className={styles.searchBarWrap}>
                    <input
                        ref={inputRef}
                        type="search"
                        className={styles.searchInput}
                        placeholder={t.breakaway.searchModalPlaceholder}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        aria-label={t.breakaway.searchModalInputAria}
                    />
                </div>

                <div className={styles.listBody} role="listbox" aria-label={t.breakaway.searchResultsAria}>
                    {results.length === 0 ? (
                        <div className={styles.emptyMsg}>
                            {query.trim()
                                ? format(t.breakaway.noSearchResults, { query, year })
                                : format(t.breakaway.noHolidaysLoaded, { year })}
                        </div>
                    ) : (
                        results.map((item, idx) => (
                            <button
                                key={item.id}
                                type="button"
                                role="option"
                                aria-selected={idx === activeIndex}
                                className={`${styles.searchResultRow} ${
                                    idx === activeIndex ? styles.activeResult : ""
                                }`}
                                onMouseEnter={() => setActiveIndex(idx)}
                                onClick={() => {
                                    onSelectResult(item.dateStr);
                                    onClose();
                                }}
                            >
                                <div className={styles.srLeft}>
                                    {item.countries.length > 0 && (
                                        <FlagStack
                                            countries={item.countries}
                                            size={16}
                                            max={3}
                                        />
                                    )}
                                    <div className={styles.srText}>
                                        <div className={styles.srTitle}>{item.title}</div>
                                        <div className={styles.srSub}>{item.subtitle}</div>
                                    </div>
                                </div>
                                <div className={styles.srRight}>
                                    <span
                                        className={`${styles.srKindPill} ${
                                            item.kind === "school" ? styles.school : ""
                                        }`}
                                    >
                                        {item.kind === "school"
                                            ? t.breakaway.schoolKind
                                            : item.kind === "custom"
                                                ? t.breakaway.custom
                                                : t.breakaway.publicKind}
                                    </span>
                                    <span className={styles.srDate}>{item.dateLabel}</span>
                                </div>
                            </button>
                        ))
                    )}
                </div>

                <div className={styles.modalFooter}>
                    <div className={styles.kbdHint}>
                        <span className={styles.kbdKey}>↑↓</span>
                        <span>{t.breakaway.kbdNavigate}</span>
                        <span className={styles.kbdKey}>↵</span>
                        <span>{t.breakaway.kbdJumpToDate}</span>
                        <span className={styles.kbdKey}>Esc</span>
                        <span>{t.breakaway.close}</span>
                    </div>
                    <span>
                        {format(
                            results.length === 1 ? t.breakaway.resultCount : t.breakaway.resultsCount,
                            { count: results.length },
                        )}
                    </span>
                </div>
            </div>
        </div>
    );
};
