import React, { useEffect, useId, useMemo, useState } from "react";
import { ALLOW_ICS_DOWNLOAD, ALLOW_OTHER_COUNTRIES_ON_DAY } from "../../../config/edition.ts";
import type { CountryCode } from "../../../data/countryNames.ts";
import type { ContinentId } from "../../../data/holidays_v2/continents/index.ts";
import { getSubregionName } from "../../../data/subregionNames.ts";
import { getLocalizedHolidayName } from "../../../i18n/holidayNames.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent, HolidayWithCountry, OtherEvent } from "../../../types/index.ts";
import type { BreakOpportunity } from "../../../utils/breakPlanner.ts";
import { filterHolidaysBySubregion } from "../../../utils/breakPlanner.ts";
import { exportCalendarToFile } from "../../../utils/generateICS.ts";
import type { DateString } from "../../../utils/UTCDate.ts";
import { CountryFlag } from "../CountryFlag.tsx";
import { OtherCountriesOnDay } from "../OtherCountriesOnDay.tsx";
import styles from "./HolidayDetailSheet.module.css";
import {
    formatCompactDateRange,
    formatDateRangeTitle,
    formatDetailDate,
    formatShortWeekdayAndDay,
    getSelectedCountryAccent,
    isCustomEvent,
    isPublicHolidayEvent,
    isSchoolHolidayEvent,
} from "./mobileUtils.ts";

export interface HolidayDetailSheetProps {
    date: DateString | null;
    breakOpportunity?: BreakOpportunity | null;
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    countrySubregions: Readonly<Record<string, string>>;
    showSchoolHolidays: boolean;
    showLongWeekends: boolean;
    showOtherCountries?: boolean;
    isMonthView?: boolean;
    primaryCountry?: CountryCode;
    onToggleCountry?: (countryCode: CountryCode) => void;
    loadedContinents?: ReadonlySet<string>;
    loadingContinents?: ReadonlySet<ContinentId>;
    onLoadContinent?: (continentId: ContinentId) => void;
    onClose: () => void;
}

export const HolidayDetailSheet: React.FC<HolidayDetailSheetProps> = ({
    date,
    breakOpportunity,
    holidaysData,
    selectedCountries,
    countrySubregions,
    showSchoolHolidays,
    showLongWeekends,
    showOtherCountries = true,
    isMonthView,
    primaryCountry,
    onToggleCountry,
    loadedContinents,
    loadingContinents,
    onLoadContinent,
    onClose,
}) => {
    const titleId = useId();
    const { t, format, language, intlLocale, getCountryName } = useTranslation();
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!date) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                onClose();
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [date, onClose]);

    useEffect(() => {
        setCopied(false);
    }, [date]);

    const filteredEvents = useMemo(
        () => filterHolidaysBySubregion(holidaysData, selectedCountries, countrySubregions),
        [holidaysData, selectedCountries, countrySubregions],
    );

    const dayPublicHolidays = useMemo<HolidayWithCountry[]>(() => {
        if (!date) return [];
        return filteredEvents.filter(
            (ev): ev is HolidayWithCountry => isPublicHolidayEvent(ev) && ev.date === date,
        );
    }, [date, filteredEvents]);

    const daySchoolHolidays = useMemo<HolidayWithCountry[]>(() => {
        if (!date || !showSchoolHolidays) return [];
        return filteredEvents.filter(
            (ev): ev is HolidayWithCountry => isSchoolHolidayEvent(ev) && ev.date === date,
        );
    }, [date, showSchoolHolidays, filteredEvents]);

    const dayCustomEvents = useMemo<OtherEvent[]>(() => {
        if (!date) return [];
        return filteredEvents.filter(
            (ev): ev is OtherEvent => isCustomEvent(ev) && ev.date === date,
        );
    }, [date, filteredEvents]);

    const observingCountries = useMemo(() => {
        const byCountry = new Map<CountryCode, HolidayWithCountry[]>();
        for (const h of dayPublicHolidays) {
            const list = byCountry.get(h.countryCode) ?? [];
            list.push(h);
            byCountry.set(h.countryCode, list);
        }
        return selectedCountries
            .filter((cc) => byCountry.has(cc))
            .map((cc) => ({
                countryCode: cc,
                holidays: byCountry.get(cc)!,
            }));
    }, [dayPublicHolidays, selectedCountries]);

    const schoolStatusRows = useMemo(() => {
        if (!date || !showSchoolHolidays) return [];
        const byCountry = new Map<CountryCode, HolidayWithCountry[]>();
        for (const ev of daySchoolHolidays) {
            const list = byCountry.get(ev.countryCode) ?? [];
            list.push(ev);
            byCountry.set(ev.countryCode, list);
        }

        return selectedCountries.map((cc) => {
            const sub = countrySubregions[cc] ?? countrySubregions[cc.toUpperCase()];
            const activeSub = sub && sub !== "ALL" ? getSubregionName(sub) : undefined;
            const label = activeSub ? `${getCountryName(cc)} · ${activeSub}` : getCountryName(cc);
            const activeEvents = byCountry.get(cc) ?? [];
            if (activeEvents.length > 0) {
                const first = activeEvents[0];
                const rangeStart = first.rangeStart ?? first.date;
                const rangeEnd = first.endDate ?? first.date;
                const localized = getLocalizedHolidayName(first.name, cc, language);
                const rangeText = formatCompactDateRange(rangeStart, rangeEnd, intlLocale);
                return {
                    countryCode: cc,
                    label,
                    isOff: true,
                    statusText: `${localized} (${rangeText})`,
                };
            }
            return {
                countryCode: cc,
                label,
                isOff: false,
                statusText: t.breakaway.regularSchoolWeek,
            };
        });
    }, [date, showSchoolHolidays, daySchoolHolidays, selectedCountries, countrySubregions, getCountryName, language, intlLocale, t.breakaway.regularSchoolWeek]);

    if (!date) {
        return null;
    }

    const activeBreakOpportunity = showLongWeekends ? breakOpportunity : null;
    const primaryHoliday = dayPublicHolidays[0] ?? null;
    const primaryCustom = dayCustomEvents[0] ?? null;
    const primarySchool = daySchoolHolidays[0] ?? null;
    const isBridgeOnDate = Boolean(activeBreakOpportunity?.bridgeDates.includes(date));

    const eyebrowText = (() => {
        if (dayPublicHolidays.length > 0 && activeBreakOpportunity) {
            return t.breakaway.eyebrowPublicLongWeekend;
        }
        if (isBridgeOnDate) {
            return t.breakaway.eyebrowBridgeLongWeekend;
        }
        if (dayPublicHolidays.length > 0) {
            return t.breakaway.publicHoliday;
        }
        if (daySchoolHolidays.length > 0) {
            return t.breakaway.eyebrowSchoolHoliday;
        }
        if (dayCustomEvents.length > 0) {
            return t.breakaway.eyebrowCustomEvent;
        }
        if (activeBreakOpportunity) {
            return t.breakaway.longWeekend;
        }
        return t.breakaway.eyebrowDayDetails;
    })();

    const headlineTitle = (() => {
        if (primaryHoliday) {
            return getLocalizedHolidayName(primaryHoliday.name, primaryHoliday.countryCode, language);
        }
        if (primaryCustom) {
            return primaryCustom.icon ? `${primaryCustom.icon} ${primaryCustom.name}` : primaryCustom.name;
        }
        if (activeBreakOpportunity) {
            return activeBreakOpportunity.title;
        }
        if (primarySchool) {
            return getLocalizedHolidayName(primarySchool.name, primarySchool.countryCode, language);
        }
        return formatDetailDate(date, intlLocale);
    })();

    const localNames = Array.from(
        new Set(
            dayPublicHolidays
                .map((h) => h.localName)
                .filter((ln) => ln && ln !== headlineTitle),
        ),
    );
    const formattedDateLine = formatDetailDate(date, intlLocale);
    const dateSubline = localNames.length > 0
        ? `${formattedDateLine} · ${localNames.join(" / ")}`
        : formattedDateLine;

    const distinctOtherHolidays = dayPublicHolidays.filter(
        (h) => getLocalizedHolidayName(h.name, h.countryCode, language) !== headlineTitle,
    );

    const handleDownloadIcs = () => {
        const eventsToExport: CalendarEvent[] = [];
        if (dayPublicHolidays.length > 0 || dayCustomEvents.length > 0) {
            eventsToExport.push(...dayPublicHolidays, ...dayCustomEvents);
        } else if (breakOpportunity) {
            for (const d of breakOpportunity.days) {
                const matching = filteredEvents.filter(
                    (ev) => ev.date === d.date && (isPublicHolidayEvent(ev) || isCustomEvent(ev)),
                );
                eventsToExport.push(...matching);
            }
        } else if (daySchoolHolidays.length > 0) {
            eventsToExport.push(...daySchoolHolidays);
        }

        if (eventsToExport.length === 0) {
            eventsToExport.push({
                date,
                name: headlineTitle,
                localName: headlineTitle,
                kind: "other",
                icon: "",
            });
        }

        const slug = headlineTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || date;
        exportCalendarToFile(eventsToExport, `breakaway-${slug}`);
    };

    const handleShare = async () => {
        const shareText = `${headlineTitle} — ${formattedDateLine}`;
        const shareUrl = typeof window !== "undefined" ? window.location.href : "";
        try {
            if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
                await navigator.share({
                    title: headlineTitle,
                    text: shareText,
                    url: shareUrl,
                });
                return;
            }
            if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`.trim());
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1800);
            }
        } catch {
            // Ignore cancelled share sheets
        }
    };

    return (
        <>
            <div className={styles.scrimOverlay} onClick={onClose} aria-hidden="true" />
            <div
                className={styles.bottomSheet}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
            >
                <div className={styles.sheetHandle} aria-hidden="true" />
                <div className={styles.sheetTopRow}>
                    <span className={styles.eyebrowPill}>{eyebrowText}</span>
                    <button
                        type="button"
                        className={styles.closeBtn}
                        onClick={onClose}
                        aria-label={t.breakaway.closeDetailsAria}
                    >
                        ✕
                    </button>
                </div>

                <div>
                    <h2 className={styles.detailTitle} id={titleId}>
                        {headlineTitle}
                    </h2>
                    <div className={styles.detailDate}>{dateSubline}</div>
                </div>

                {observingCountries.length > 0 && (
                    <div>
                        <div className={styles.detailSecLabel}>
                            {format(t.breakaway.observedIn, {
                                count: observingCountries.length,
                                total: selectedCountries.length,
                            })}
                        </div>
                        <div className={styles.obsPills}>
                            {observingCountries.map(({ countryCode }) => {
                                const accent = getSelectedCountryAccent(countryCode, selectedCountries);
                                const sub = countrySubregions[countryCode] ?? countrySubregions[countryCode.toUpperCase()];
                                const subName = sub && sub !== "ALL" ? getSubregionName(sub) : undefined;
                                return (
                                    <span
                                        key={countryCode}
                                        className={styles.obsPill}
                                        style={{ background: accent.soft, color: accent.ink }}
                                    >
                                        <CountryFlag countryCode={countryCode} size={16} decorative />
                                        <span>
                                            {getCountryName(countryCode)}
                                            {subName ? ` · ${subName}` : ""}
                                        </span>
                                    </span>
                                );
                            })}
                        </div>
                        {distinctOtherHolidays.length > 0 && (
                            <div className={styles.otherHolidaysList}>
                                {distinctOtherHolidays.map((h, idx) => (
                                    <div key={`${h.countryCode}-${idx}`} className={styles.otherHolidayItem}>
                                        <CountryFlag countryCode={h.countryCode} size={12} decorative />
                                        <span>
                                            {getCountryName(h.countryCode)}:{" "}
                                            {getLocalizedHolidayName(h.name, h.countryCode, language)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {showLongWeekends && breakOpportunity && (
                    <div className={styles.lwOppCard}>
                        <div className={styles.lwOppHead}>{t.breakaway.longWeekendOpportunityMobile}</div>
                        <div className={styles.lwOppTitle}>
                            {breakOpportunity.bridgeDates.length > 0
                                ? format(t.breakaway.takeDayOffRange, {
                                    date: breakOpportunity.bridgeDates
                                        .map((bd) => formatShortWeekdayAndDay(bd, intlLocale))
                                        .join(", "),
                                    days: breakOpportunity.totalDays,
                                    range: formatDateRangeTitle(
                                        breakOpportunity.startDate,
                                        breakOpportunity.endDate,
                                        intlLocale,
                                    ),
                                })
                                : format(t.breakaway.naturalBreakRange, {
                                    days: breakOpportunity.totalDays,
                                    range: formatDateRangeTitle(
                                        breakOpportunity.startDate,
                                        breakOpportunity.endDate,
                                        intlLocale,
                                    ),
                                })}
                        </div>
                        <div className={styles.timelineRow}>
                            {breakOpportunity.days.slice(0, 7).map((d) => {
                                const tag = d.kind === "bridge"
                                    ? t.breakaway.bridgePlusOne
                                    : d.kind === "holiday"
                                        ? t.breakaway.publicKind
                                        : d.countryCodes.length > 0
                                            ? `${t.breakaway.wkndAbbr} · ${getCountryName(d.countryCodes[0])}`
                                            : t.breakaway.weekend;
                                return (
                                    <div
                                        key={d.date}
                                        className={`${styles.tlDay} ${d.kind === "bridge" ? styles.bridge : ""}`}
                                    >
                                        <div className={styles.tlD}>
                                            {formatShortWeekdayAndDay(d.date, intlLocale)}
                                        </div>
                                        <div className={styles.tlT}>{tag}</div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {schoolStatusRows.length > 0 && (
                    <div>
                        <div className={styles.detailSecLabel}>{t.breakaway.schoolHolidayStatus}</div>
                        <div className={styles.schStatusList}>
                            {schoolStatusRows.map((row) => (
                                <div key={row.countryCode} className={styles.schStatusRow}>
                                    <span className={styles.schStatusLeft}>
                                        <CountryFlag countryCode={row.countryCode} size={14} decorative />
                                        <strong>{row.label}</strong>
                                    </span>
                                    <span className={`${styles.schPill} ${row.isOff ? styles.off : styles.in}`}>
                                        {row.statusText}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {ALLOW_OTHER_COUNTRIES_ON_DAY && isMonthView && showOtherCountries && onToggleCountry && (
                    <OtherCountriesOnDay
                        dateStr={date}
                        year={Number(date.slice(0, 4))}
                        holidaysData={holidaysData}
                        selectedCountries={selectedCountries}
                        primaryCountry={primaryCountry ?? selectedCountries[0] ?? "LV"}
                        showSchoolHolidays={showSchoolHolidays}
                        loadedContinents={loadedContinents}
                        loadingContinents={loadingContinents}
                        onLoadContinent={onLoadContinent}
                        onAddCountry={onToggleCountry}
                    />
                )}

                <div className={ALLOW_ICS_DOWNLOAD ? styles.detailActions : styles.detailActionsSingle}>
                    {ALLOW_ICS_DOWNLOAD && (
                        <button type="button" className={styles.btnPrimary} onClick={handleDownloadIcs}>
                            {t.breakaway.addToMyCalendar}
                        </button>
                    )}
                    <button type="button" className={styles.btnSecondary} onClick={handleShare}>
                        {copied ? t.breakaway.copied : t.breakaway.share}
                    </button>
                </div>
            </div>
        </>
    );
};

export default HolidayDetailSheet;
