import React, { useMemo, useState } from "react";
import { ALLOW_ICS_DOWNLOAD, ALLOW_OTHER_COUNTRIES_ON_DAY } from "../../../config/edition.ts";
import type { CountryCode } from "../../../data/countryNames.ts";
import type { ContinentId } from "../../../data/holidays_v2/continents/index.ts";
import { getSubregionName } from "../../../data/subregionNames.ts";
import type { BreakawaySettingsResult } from "../../../hooks/useBreakawaySettings.ts";
import { getLocalizedHolidayName } from "../../../i18n/holidayNames.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent, HolidayWithCountry } from "../../../types/index.ts";
import {
    type BreakPlanResult,
    filterHolidaysBySubregion,
} from "../../../utils/breakPlanner.ts";
import { isWeekend } from "../../../utils/dateUtils.ts";
import { exportCalendarToFile } from "../../../utils/generateICS.ts";
import { type DateString, UTCDate } from "../../../utils/UTCDate.ts";
import { CountryFlag, FlagStack } from "../CountryFlag.tsx";
import { OtherCountriesOnDay } from "../OtherCountriesOnDay.tsx";
import styles from "./RightDetailPanel.module.css";
import {
    buildBreakICSEvents,
    buildFilteredEventsIndex,
    formatDateRangeLabel,
    formatFullDateLabel,
    formatShortMonthDay,
    formatWeekdayShort,
    getDayEventsSummary,
    getSelectedCountryAccent,
    isSchoolHolidayEvent,
} from "./utils.ts";

export interface RightDetailPanelProps {
    currentDate: UTCDate;
    selectedDateStr: DateString;
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    settings: BreakawaySettingsResult;
    breakPlan: BreakPlanResult;
    isMonthView?: boolean;
    onSelectDate: (dateStr: DateString) => void;
    onToggleCountry?: (countryCode: CountryCode) => void;
    loadedContinents?: ReadonlySet<string>;
    loadingContinents?: ReadonlySet<ContinentId>;
    onLoadContinent?: (continentId: ContinentId) => void;
    onCloseDrawer?: () => void;
}

interface UpcomingItem {
    id: string;
    dateStr: DateString;
    dateLabel: string;
    title: string;
    countries: CountryCode[];
}

export const RightDetailPanel: React.FC<RightDetailPanelProps> = ({
    currentDate,
    selectedDateStr,
    holidaysData,
    selectedCountries,
    settings,
    breakPlan,
    isMonthView,
    onSelectDate,
    onToggleCountry,
    loadedContinents,
    loadingContinents,
    onLoadContinent,
    onCloseDrawer,
}) => {
    const { t, format, language, intlLocale, getCountryName, getMonthName } = useTranslation();
    const [copied, setCopied] = useState(false);

    const viewedYear = currentDate.getFullYear();
    const viewedMonth = currentDate.getMonth();

    const filteredEvents = useMemo(
        () =>
            filterHolidaysBySubregion(
                holidaysData,
                selectedCountries,
                settings.countrySubregions,
            ),
        [holidaysData, selectedCountries, settings.countrySubregions],
    );

    const eventsByDate = useMemo(
        () =>
            buildFilteredEventsIndex(
                holidaysData,
                selectedCountries,
                settings.countrySubregions,
            ),
        [holidaysData, selectedCountries, settings.countrySubregions],
    );

    const summary = useMemo(
        () =>
            getDayEventsSummary(
                selectedDateStr,
                eventsByDate,
                breakPlan,
                selectedCountries,
                settings.primaryCountry,
                language,
            ),
        [
            selectedDateStr,
            eventsByDate,
            breakPlan,
            selectedCountries,
            settings.primaryCountry,
            language,
        ],
    );

    const primaryHoliday = summary.publicHolidays[0] ?? null;
    const isBridgeDay = Boolean(
        summary.activeBreak?.bridgeDates.includes(selectedDateStr),
    );

    const eyebrowText = useMemo(() => {
        if (primaryHoliday && settings.layers.longWeekends && summary.activeBreak) {
            return t.breakaway.eyebrowPublicLongWeekend;
        }
        if (primaryHoliday) return t.breakaway.publicHoliday;
        if (settings.layers.longWeekends && isBridgeDay) return t.breakaway.eyebrowBridgeOpportunity;
        if (summary.otherEvents.length > 0) return t.breakaway.eyebrowCustomEvent;
        if (settings.layers.schoolHolidays && summary.schoolHolidays.length > 0) {
            return t.breakaway.eyebrowSchoolHoliday;
        }
        if (settings.layers.longWeekends && summary.activeBreak) return t.breakaway.longWeekend;
        return t.breakaway.eyebrowSelectedDate;
    }, [
        primaryHoliday,
        summary,
        isBridgeDay,
        settings.layers.longWeekends,
        settings.layers.schoolHolidays,
        t.breakaway,
    ]);

    const mainTitle = useMemo(() => {
        if (primaryHoliday) return primaryHoliday.displayName;
        if (summary.otherEvents.length > 0) return summary.otherEvents[0].name;
        if (settings.layers.longWeekends && isBridgeDay && summary.activeBreak) {
            return format(t.breakaway.breakBridgeTitle, { title: summary.activeBreak.title });
        }
        if (settings.layers.schoolHolidays && summary.schoolHolidays.length > 0) {
            const first = summary.schoolHolidays[0];
            return getLocalizedHolidayName(first.name, first.countryCode, language);
        }
        return formatFullDateLabel(selectedDateStr, intlLocale);
    }, [
        primaryHoliday,
        summary,
        isBridgeDay,
        settings.layers.longWeekends,
        settings.layers.schoolHolidays,
        selectedDateStr,
        intlLocale,
        language,
        format,
        t.breakaway.breakBridgeTitle,
    ]);

    const subTitle = useMemo(() => {
        const formattedDate = formatFullDateLabel(selectedDateStr, intlLocale);
        if (primaryHoliday) {
            const distinctLocals = primaryHoliday.localNames.filter(
                (ln) => ln.toLowerCase() !== primaryHoliday.displayName.toLowerCase(),
            );
            if (distinctLocals.length > 0) {
                return `${formattedDate} · ${distinctLocals.slice(0, 2).join(" / ")}`;
            }
        }
        if (summary.otherEvents.length > 0 && summary.otherEvents[0].localName) {
            return `${formattedDate} · ${summary.otherEvents[0].localName}`;
        }
        return formattedDate;
    }, [selectedDateStr, intlLocale, primaryHoliday, summary.otherEvents]);

    const observingEntries = useMemo(() => {
        if (!primaryHoliday) return [];
        const byCountry = new Map<CountryCode, HolidayWithCountry[]>();
        for (const ev of primaryHoliday.events) {
            let list = byCountry.get(ev.countryCode);
            if (!list) {
                list = [];
                byCountry.set(ev.countryCode, list);
            }
            list.push(ev);
        }
        return primaryHoliday.countryCodes.map((cc) => {
            const activeSub = settings.countrySubregions[cc];
            const evSub = byCountry.get(cc)?.[0]?.subregion;
            const subCode = activeSub && activeSub !== "ALL" ? activeSub : evSub;
            const subName = subCode ? getSubregionName(subCode) : undefined;
            const countryName = getCountryName(cc);
            return {
                countryCode: cc,
                label: subName ? `${countryName} · ${subName}` : countryName,
                accent: getSelectedCountryAccent(cc, selectedCountries),
            };
        });
    }, [primaryHoliday, settings.countrySubregions, selectedCountries, getCountryName]);

    const schoolStatusList = useMemo(() => {
        const selectedUtc = new UTCDate(selectedDateStr);
        const horizonUtc = new UTCDate(selectedDateStr);
        horizonUtc.setDate(horizonUtc.getDate() + 30);
        const horizonStr = horizonUtc.toISOString().split("T")[0] as DateString;

        return selectedCountries.map((cc) => {
            const countrySchoolEvents = filteredEvents.filter(
                (ev): ev is HolidayWithCountry =>
                    ev.kind === "publicHoliday" &&
                    isSchoolHolidayEvent(ev) &&
                    ev.countryCode === cc,
            );
            const subCode = settings.countrySubregions[cc];
            const label =
                subCode && subCode !== "ALL"
                    ? `${getCountryName(cc)} · ${getSubregionName(subCode)}`
                    : getCountryName(cc);

            if (countrySchoolEvents.length === 0) {
                return {
                    countryCode: cc,
                    label,
                    statusKind: "in" as const,
                    pillText: t.breakaway.noData,
                };
            }

            const onSelected = countrySchoolEvents.filter(
                (ev) => ev.date === selectedDateStr,
            );
            if (onSelected.length > 0) {
                const first = onSelected[0];
                const matchingDates = countrySchoolEvents
                    .filter((ev) => ev.name === first.name)
                    .map((ev) => ev.date)
                    .sort();
                // Find contiguous span around selectedDateStr
                let startD = selectedDateStr;
                let endD = selectedDateStr;
                const idx = matchingDates.indexOf(selectedDateStr);
                if (idx >= 0) {
                    let i = idx;
                    while (i > 0) {
                        const prev = new UTCDate(matchingDates[i - 1]);
                        const curr = new UTCDate(matchingDates[i]);
                        if (Math.round((curr.valueOf() - prev.valueOf()) / 86400000) <= 1) {
                            startD = matchingDates[i - 1];
                            i--;
                        } else {
                            break;
                        }
                    }
                    let j = idx;
                    while (j < matchingDates.length - 1) {
                        const curr = new UTCDate(matchingDates[j]);
                        const next = new UTCDate(matchingDates[j + 1]);
                        if (Math.round((next.valueOf() - curr.valueOf()) / 86400000) <= 1) {
                            endD = matchingDates[j + 1];
                            j++;
                        } else {
                            break;
                        }
                    }
                }
                const shortName = getLocalizedHolidayName(first.name, cc, language);
                const rangeStr = formatDateRangeLabel(startD, endD, intlLocale);
                return {
                    countryCode: cc,
                    label,
                    statusKind: "off" as const,
                    pillText: `${shortName.split(" ")[0]} (${rangeStr})`,
                };
            }

            const upcoming = countrySchoolEvents
                .filter((ev) => ev.date > selectedDateStr && ev.date <= horizonStr)
                .sort((a, b) => a.date.localeCompare(b.date))[0];
            if (upcoming) {
                const diffDays = Math.round(
                    (new UTCDate(upcoming.date).valueOf() - selectedUtc.valueOf()) / 86400000,
                );
                if (diffDays > 0) {
                    return {
                        countryCode: cc,
                        label,
                        statusKind: "soon" as const,
                        pillText: format(t.breakaway.startsOn, { date: formatShortMonthDay(upcoming.date, intlLocale) }),
                    };
                }
            }

            return {
                countryCode: cc,
                label,
                statusKind: "in" as const,
                pillText: t.breakaway.inSession,
            };
        });
    }, [
        selectedCountries,
        filteredEvents,
        selectedDateStr,
        settings.countrySubregions,
        getCountryName,
        language,
        intlLocale,
        format,
        t.breakaway.noData,
        t.breakaway.startsOn,
        t.breakaway.inSession,
    ]);

    const upcomingInMonth = useMemo(() => {
        const monthPrefix = `${viewedYear}-${String(viewedMonth + 1).padStart(2, "0")}-`;
        const items: UpcomingItem[] = [];
        const seenBreakIds = new Set<string>();

        // Include breaks starting or overlapping in this month
        for (const brk of breakPlan.breaks) {
            if (
                brk.startDate.startsWith(monthPrefix) ||
                brk.endDate.startsWith(monthPrefix)
            ) {
                seenBreakIds.add(brk.id);
                const firstHol = brk.days.find((d) => d.holidayNames.length > 0);
                const titleBase = firstHol
                    ? getLocalizedHolidayName(
                        firstHol.holidayNames[0],
                        brk.countryCodes[0] ?? settings.primaryCountry,
                        language,
                    )
                    : brk.title;
                items.push({
                    id: `brk-${brk.id}`,
                    dateStr: brk.startDate,
                    dateLabel: formatDateRangeLabel(brk.startDate, brk.endDate, intlLocale),
                    title: brk.isBridge
                        ? `${titleBase} (+${format(t.breakaway.bridgeCount, { count: brk.bridgeDaysCount })})`
                        : `${titleBase} (${format(t.breakaway.daysShort, { count: brk.totalDays })})`,
                    countries: brk.countryCodes,
                });
            }
        }

        // Add public holidays in this month not already represented by a break
        const datesInMonth = Array.from(eventsByDate.keys())
            .filter((d) => d.startsWith(monthPrefix))
            .sort();

        for (const dStr of datesInMonth) {
            const lwMeta = breakPlan.longWeekendDateMap.get(dStr);
            if (lwMeta && seenBreakIds.has(lwMeta.breakId)) continue;
            const daySum = getDayEventsSummary(
                dStr,
                eventsByDate,
                breakPlan,
                selectedCountries,
                settings.primaryCountry,
                language,
            );
            for (const g of daySum.publicHolidays) {
                items.push({
                    id: `hol-${dStr}-${g.key}`,
                    dateStr: dStr,
                    dateLabel: formatShortMonthDay(dStr, intlLocale),
                    title: g.displayName,
                    countries: g.countryCodes,
                });
            }
        }

        return items.sort((a, b) => a.dateStr.localeCompare(b.dateStr));
    }, [
        viewedYear,
        viewedMonth,
        breakPlan,
        eventsByDate,
        selectedCountries,
        settings.primaryCountry,
        language,
        intlLocale,
        format,
        t.breakaway.bridgeCount,
        t.breakaway.daysShort,
    ]);

    const handleAddToCalendar = () => {
        let eventsToExport: CalendarEvent[] = [];
        if (summary.activeBreak) {
            eventsToExport = buildBreakICSEvents(
                summary.activeBreak,
                holidaysData,
                selectedCountries,
                settings.countrySubregions,
            );
        } else {
            eventsToExport = [
                ...summary.rawPublicHolidays,
                ...summary.otherEvents,
            ];
        }

        if (eventsToExport.length === 0) return;
        const fileName = summary.activeBreak
            ? `breakaway-${summary.activeBreak.startDate}`
            : `breakaway-${selectedDateStr}`;
        exportCalendarToFile(eventsToExport, fileName);
    };

    const handleShare = async () => {
        try {
            const url = new URL(window.location.href);
            const hashParams = new URLSearchParams(url.hash.replace(/^#/, ""));
            hashParams.set("date", selectedDateStr);
            url.hash = decodeURIComponent(hashParams.toString());
            await navigator.clipboard.writeText(url.toString());
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
        } catch {
            setCopied(false);
        }
    };

    const canExportIcs =
        ALLOW_ICS_DOWNLOAD &&
        (Boolean(summary.activeBreak) ||
            summary.rawPublicHolidays.length > 0 ||
            summary.otherEvents.length > 0);

    return (
        <aside className={styles.rightPanel} aria-label={t.breakaway.selectedHolidayDetailsAria}>
            <div className={styles.rpTopRow}>
                <span className={styles.rpEyebrow}>{eyebrowText}</span>
                {onCloseDrawer && (
                    <button
                        type="button"
                        className={styles.drawerCloseBtn}
                        onClick={onCloseDrawer}
                        aria-label={t.breakaway.closeDetailsPanelAria}
                    >
                        ✕
                    </button>
                )}
            </div>

            <div>
                <div className={styles.rpTitle}>{mainTitle}</div>
                <div className={styles.rpSub}>{subTitle}</div>
            </div>

            <div>
                <div className={styles.rpSecLabel}>
                    <span>
                        {format(t.breakaway.observingCountries, {
                            count: observingEntries.length,
                            total: selectedCountries.length,
                        })}
                    </span>
                </div>
                {observingEntries.length > 0 ? (
                    <div className={styles.obsList}>
                        {observingEntries.map((entry) => (
                            <span
                                key={entry.countryCode}
                                className={styles.obsChip}
                                style={{
                                    background: entry.accent.soft,
                                    color: entry.accent.ink,
                                }}
                            >
                                <CountryFlag
                                    countryCode={entry.countryCode}
                                    size={15}
                                    decorative
                                />
                                {entry.label}
                            </span>
                        ))}
                    </div>
                ) : (
                    <div className={styles.mutedHint}>{t.breakaway.noEventsOnDate}</div>
                )}
            </div>

            {settings.layers.longWeekends && summary.activeBreak && (
                <div className={styles.lwOppCard}>
                    <div className={styles.lwOppHead}>{t.breakaway.longWeekendOpportunity}</div>
                    <div className={styles.lwOppTitle}>
                        {summary.activeBreak.isBridge
                            ? format(t.breakaway.takeDayOff, {
                                date: summary.activeBreak.bridgeDates
                                    .map((d) => formatShortMonthDay(d, intlLocale))
                                    .join(", "),
                                days: summary.activeBreak.totalDays,
                            })
                            : format(t.breakaway.dayBreakRange, {
                                days: summary.activeBreak.totalDays,
                                range: formatDateRangeLabel(
                                    summary.activeBreak.startDate,
                                    summary.activeBreak.endDate,
                                    intlLocale,
                                ),
                            })}
                    </div>
                    <div className={styles.miniStrip}>
                        {summary.activeBreak.days.map((d) => {
                            const utc = new UTCDate(d.date);
                            const wkShort = formatWeekdayShort(d.date, intlLocale);
                            const dayLabel = `${wkShort} ${utc.getDate()}`;
                            const isBr = d.kind === "bridge";
                            const isWknd = isWeekend(utc.getDay());
                            let typeText = t.breakaway.weekend;
                            if (isBr) {
                                typeText = t.breakaway.bridgePlusOne;
                            } else if (d.kind === "holiday") {
                                typeText = isWknd
                                    ? `${t.breakaway.wkndAbbr} · ${d.countryCodes.map((cc) => getCountryName(cc)).join(", ")}`
                                    : t.breakaway.publicKind;
                            }
                            return (
                                <div
                                    key={d.date}
                                    className={`${styles.msDay} ${isBr ? styles.bridge : ""}`}
                                >
                                    <div className={styles.msD}>{dayLabel}</div>
                                    <div className={styles.msT}>{typeText}</div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {settings.layers.schoolHolidays && (
                <div>
                    <div className={styles.rpSecLabel}>
                        <span>{t.breakaway.schoolHolidayStatus}</span>
                    </div>
                    <div className={styles.schStatusStack}>
                        {schoolStatusList.map((item) => (
                            <div key={item.countryCode} className={styles.schStatusItem}>
                                <span className={styles.schStatusLeft}>
                                    <CountryFlag
                                        countryCode={item.countryCode}
                                        size={14}
                                        decorative
                                    />
                                    <span title={item.label}>{item.label}</span>
                                </span>
                                <span
                                    className={[
                                        styles.schPill,
                                        item.statusKind === "off"
                                            ? styles.schPillOff
                                            : item.statusKind === "soon"
                                                ? styles.schPillSoon
                                                : styles.schPillIn,
                                    ].join(" ")}
                                >
                                    {item.pillText}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {ALLOW_OTHER_COUNTRIES_ON_DAY && isMonthView && settings.layers.otherCountries && onToggleCountry && (
                <OtherCountriesOnDay
                    dateStr={selectedDateStr}
                    year={viewedYear}
                    holidaysData={holidaysData}
                    selectedCountries={selectedCountries}
                    primaryCountry={settings.primaryCountry}
                    showSchoolHolidays={settings.layers.schoolHolidays}
                    loadedContinents={loadedContinents}
                    loadingContinents={loadingContinents}
                    onLoadContinent={onLoadContinent}
                    onAddCountry={onToggleCountry}
                />
            )}

            <div className={styles.upcomingSection}>
                <div className={styles.rpSecLabel}>
                    <span>
                        {format(t.breakaway.upcomingInMonth, {
                            month: `${getMonthName(viewedMonth)} ${viewedYear}`,
                        })}
                    </span>
                    <span>
                        {format(
                            upcomingInMonth.length === 1
                                ? t.breakaway.itemCount
                                : t.breakaway.itemsCount,
                            { count: upcomingInMonth.length },
                        )}
                    </span>
                </div>
                <div className={styles.upcomingList}>
                    {upcomingInMonth.length > 0 ? (
                        upcomingInMonth.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                className={`${styles.upRow} ${
                                    item.dateStr === selectedDateStr ? styles.activeUpRow : ""
                                }`}
                                onClick={() => onSelectDate(item.dateStr)}
                            >
                                <div className={styles.upLeft}>
                                    <span className={styles.upDate}>{item.dateLabel}</span>
                                    <span className={styles.upName} title={item.title}>
                                        {item.title}
                                    </span>
                                </div>
                                <FlagStack
                                    countries={item.countries}
                                    size={12}
                                    max={3}
                                    density="compact"
                                />
                            </button>
                        ))
                    ) : (
                        <div className={styles.mutedHint}>
                            {format(t.breakaway.noHolidaysInMonth, {
                                month: getMonthName(viewedMonth),
                            })}
                        </div>
                    )}
                </div>
            </div>

            <div
                className={`${styles.rpActions} ${
                    !ALLOW_ICS_DOWNLOAD ? styles.singleAction : ""
                }`}
            >
                {ALLOW_ICS_DOWNLOAD && (
                    <button
                        type="button"
                        className={styles.btnPrimary}
                        onClick={handleAddToCalendar}
                        disabled={!canExportIcs}
                    >
                        {t.breakaway.addToCalendarBtn}
                    </button>
                )}
                <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={handleShare}
                >
                    {copied ? t.breakaway.copied : t.breakaway.share}
                </button>
            </div>
        </aside>
    );
};
