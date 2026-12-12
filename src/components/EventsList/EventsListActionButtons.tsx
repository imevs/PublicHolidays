import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "../../i18n/useTranslation.ts";
import { captureElementAsPng } from "../../utils/saveCalendarImage.ts";
import { useNavigate } from "react-router";
import { formatDateString } from "../../utils/dateUtils.ts";
import { getFlagEmoji } from "../../utils/countryFlags.ts";
import { exportCalendarToFile } from "../../utils/generateICS.ts";
import { APP_BASE_NAME, STORAGE_KEY } from "../../consts.ts";
import type { CalendarDay as CalendarDayType, CalendarEvent, CalendarMode } from "../../types/index.ts";
import styles from "./EventsListActionButtons.module.css";
import { UTCDate } from "../../utils/UTCDate.ts";
import { EventListInputButtons } from "../EventListInput/EventListInputButtons.tsx";
import { useToolbarRovingTabIndex } from "../../hooks/useToolbarRovingTabIndex.ts";
import { useIsMobileViewport } from "../../hooks/useIsMobileViewport.ts";
import { SubscribeModal } from "./SubscribeModal.tsx";
import {
    ALLOW_COUNTRY_VIEW,
    ALLOW_CUSTOMIZATION,
    ALLOW_ICS_DOWNLOAD,
    ALLOW_PNG_EXPORT,
    ALLOW_SUBSCRIBE,
} from "../../config/edition.ts";

interface ActionButtonsProps {
    selectedYearDays: CalendarDayType[];
    viewMode: CalendarMode;
    toggleMode(): void;
    onSetMode?: (mode: CalendarMode) => void;
    isCustomEditor?: boolean;
    selectedCountriesCount?: number;
    setDataText?: (text: string) => void;
    setHolidaysData?: (data: CalendarEvent[]) => void;
}

function getCountriesNames(selectedYearDays: CalendarDayType[]) {
    return Array.from(new Set(
        (selectedYearDays ?? [])
            .flatMap(d => d.events
                .filter(event => event.kind === "publicHoliday")
                .map(ev => ev.country)
                .filter(Boolean)
            )
    ));
}



export const ActionButtons: React.FC<ActionButtonsProps> = ({
    selectedYearDays,
    viewMode,
    toggleMode,
    onSetMode,
    isCustomEditor = false,
    selectedCountriesCount,
    setDataText,
    setHolidaysData,
}) => {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const [subscribeModalOpen, setSubscribeModalOpen] = useState(false);
    const [includeAlarm, setIncludeAlarm] = useState(true);
    const [statusMessage, setStatusMessage] = useState("");
    const [modeMenuOpen, setModeMenuOpen] = useState(false);
    const [modeMenuPos, setModeMenuPos] = useState<{ top: number; left: number } | null>(null);

    const toolbarRef = useRef<HTMLDivElement | null>(null);
    const subscribeDialogRef = useRef<HTMLDivElement | null>(null);
    const modeTriggerRef = useRef<HTMLButtonElement | null>(null);
    const modeMenuRef = useRef<HTMLDivElement | null>(null);
    const modeDropdownWrapperRef = useRef<HTMLDivElement | null>(null);

    const isPlannerAvailable = isCustomEditor || selectedCountriesCount === undefined || selectedCountriesCount <= 1;
    const isMobile = useIsMobileViewport();

    const modeOptions = useMemo(() => {
        const options: {
            id: CalendarMode;
            icon: string;
            label: string;
            shortLabel: string;
            disabled?: boolean;
            tooltip: string;
        }[] = [
            {
                id: "planner",
                icon: "📋",
                label: t.actionButtons.plannerView,
                shortLabel: t.actionButtons.plannerShort,
                disabled: !isPlannerAvailable,
                tooltip: isPlannerAvailable
                    ? t.actionButtons.plannerView
                    : t.actionButtons.plannerSingleCountryOnly,
            },
            {
                id: "year",
                icon: "🗓️",
                label: t.actionButtons.yearView,
                shortLabel: t.actionButtons.yearShort,
                tooltip: t.actionButtons.yearView,
            },
            ...(isMobile || viewMode === "compactYear"
                ? [
                    {
                        id: "compactYear" as const,
                        icon: "📆",
                        label: t.actionButtons.compactYearView,
                        shortLabel: t.actionButtons.compactYearShort,
                        tooltip: t.actionButtons.compactYearView,
                    },
                ]
                : []),
            {
                id: "month",
                icon: "📅",
                label: t.actionButtons.monthView,
                shortLabel: t.actionButtons.monthShort,
                tooltip: t.actionButtons.monthView,
            },
            ...(ALLOW_COUNTRY_VIEW
                ? [
                    {
                        id: "monthCountries" as const,
                        icon: "🌍",
                        label: t.actionButtons.monthCountriesView,
                        shortLabel: t.actionButtons.monthCountriesShort,
                        tooltip: t.actionButtons.monthCountriesView,
                    },
                ]
                : []),
        ];
        return options;
    }, [isPlannerAvailable, isMobile, viewMode, t.actionButtons]);

    const activeModeOption =
        modeOptions.find(m => m.id === viewMode) ??
        modeOptions.find(m => !m.disabled) ??
        modeOptions[0];

    useLayoutEffect(() => {
        if (!modeMenuOpen) {
            setModeMenuPos(null);
            return;
        }
        const updatePos = () => {
            if (!modeTriggerRef.current) return;
            const rect = modeTriggerRef.current.getBoundingClientRect();
            const menuWidth = modeMenuRef.current?.offsetWidth || 240;
            const menuHeight = modeMenuRef.current?.offsetHeight || 180;
            const vw = document.documentElement.clientWidth;
            const vh = window.innerHeight;

            let left = rect.left;
            left = Math.max(10, Math.min(left, vw - menuWidth - 10));

            let top = rect.bottom + 6;
            if (top + menuHeight > vh - 10 && rect.top - menuHeight - 6 >= 10) {
                top = rect.top - menuHeight - 6;
            }
            top = Math.max(10, Math.min(top, vh - menuHeight - 10));

            setModeMenuPos({ top, left });
        };
        updatePos();

        const onMouseDown = (e: MouseEvent) => {
            const target = e.target as Node;
            if (
                !(modeMenuRef.current && modeMenuRef.current.contains(target)) &&
                !(modeDropdownWrapperRef.current && modeDropdownWrapperRef.current.contains(target))
            ) {
                setModeMenuOpen(false);
            }
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                setModeMenuOpen(false);
            }
        };
        const closeMenu = () => setModeMenuOpen(false);

        window.addEventListener("resize", closeMenu);
        window.addEventListener("scroll", closeMenu, true);
        document.addEventListener("mousedown", onMouseDown);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            window.removeEventListener("resize", closeMenu);
            window.removeEventListener("scroll", closeMenu, true);
            document.removeEventListener("mousedown", onMouseDown);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [modeMenuOpen]);

    const allEvents = useMemo((): CalendarEvent[] => {
        return (selectedYearDays ?? []).flatMap(d => d.events);
    }, [selectedYearDays]);

    const upcomingEvents = useMemo((): CalendarEvent[] => {
        const todayStr = formatDateString(new UTCDate());
        const future = allEvents.filter(e => e.date >= todayStr);
        return (future.length > 0 ? future : allEvents).slice(0, 5);
    }, [allEvents]);

    useToolbarRovingTabIndex(toolbarRef);

    const handleSelectMode = (targetMode: CalendarMode) => {
        if (onSetMode) {
            onSetMode(targetMode);
        } else if (viewMode !== targetMode) {
            toggleMode();
        }
    };

    const editEvents = () => {
        sessionStorage.setItem("skipMonthScroll", "1");
        const holidayLines = (selectedYearDays ?? [])
            .flatMap(day => day.events
                .filter(event => event.kind === "publicHoliday")
                .map(ev => `${formatDateString(day.date)} ${getFlagEmoji(ev.countryCode)} ${ev.country}: ${ev.name}`))
            .filter(Boolean);

        const existingRaw = localStorage.getItem(STORAGE_KEY) ?? "";
        const existingLines = existingRaw
            .split("\n")
            .map(l => l.trim())
            .filter(Boolean);

        const mergedSet = new Set([...existingLines, ...holidayLines]);
        localStorage.setItem(STORAGE_KEY, Array.from(mergedSet).join("\n"));
        navigate(`/${APP_BASE_NAME}/EditEvents${window.location.hash}`);
    };

    const exportCalendar = useCallback((withAlarm = false) => {
        if (!ALLOW_ICS_DOWNLOAD) return;
        const countries = getCountriesNames(selectedYearDays);
        const fileName = countries.length > 0 ? `${countries.join("_")}_calendar` : "custom_calendar";
        exportCalendarToFile(allEvents, fileName, { includeAlarm: withAlarm });
        setStatusMessage(t.actionButtons.combinedIcsDownloaded);
    }, [selectedYearDays, allEvents, t.actionButtons.combinedIcsDownloaded]);

    const exportAllCalendars = useCallback((withAlarm = false) => {
        if (!ALLOW_ICS_DOWNLOAD) return;
        const publicEvents = (selectedYearDays ?? [])
            .flatMap(d => d.events.filter(event => event.kind === "publicHoliday"));
        const countries = getCountriesNames(selectedYearDays);
        countries.forEach(country => {
            const countryEvents = publicEvents.filter(e => e.country === country);
            if (countryEvents.length) {
                exportCalendarToFile(countryEvents, `${country}_calendar`, { includeAlarm: withAlarm });
            }
        });
        setStatusMessage(t.actionButtons.separateIcsDownloaded);
    }, [selectedYearDays, t.actionButtons.separateIcsDownloaded]);

    const saveAsImage = async () => {
        if (!ALLOW_PNG_EXPORT) return;
        const element = document.getElementById("calendar-grid-capture-container");
        if (!element) return;

        try {
            const timestamp = new Date().toISOString().split("T")[0];
            await captureElementAsPng(element, `calendar-${viewMode}-${timestamp}.png`);
            setStatusMessage(t.actionButtons.calendarImageSaved);
        } catch (error) {
            console.error("Failed to capture calendar image:", error);
            alert(t.actionButtons.saveImageFailedAlert);
        }
    };

    const copyShareLink = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            setStatusMessage(t.actionButtons.linkCopied);
        } catch {
            setStatusMessage(t.actionButtons.copyFailed);
        }
    };

    const countries = getCountriesNames(selectedYearDays);

    return (
        <>
            <div className={styles.stickyToolbarWrapper}>
                <div
                    ref={toolbarRef}
                    role="toolbar"
                    {...({ focusgroup: "toolbar wrap" } as React.HTMLAttributes<HTMLDivElement>)}
                    aria-label={t.actionButtons.calendarActionsAria}
                    className={styles.actionButtonContainer}
                >
                    <div role="group" aria-label={t.actionButtons.viewModeAria} className={styles.viewModeGroup}>
                        {modeOptions.map((opt) => (
                            <button
                                key={opt.id}
                                type="button"
                                className={styles.modeButton}
                                aria-pressed={viewMode === opt.id}
                                aria-label={opt.label}
                                title={opt.tooltip}
                                disabled={Boolean(opt.disabled)}
                                onClick={() => {
                                    if (opt.disabled) return;
                                    handleSelectMode(opt.id);
                                }}
                            >
                                <span className={styles.buttonIcon} aria-hidden="true">{opt.icon}</span>
                                <span className={styles.modeLabel}>
                                    <span className={styles.mobileLabel}>{opt.shortLabel}</span>
                                    <span className={styles.desktopLabel}>{opt.label}</span>
                                </span>
                            </button>
                        ))}
                    </div>

                    <div ref={modeDropdownWrapperRef} className={styles.viewModeDropdownWrapper}>
                        <button
                            ref={modeTriggerRef}
                            type="button"
                            className={`${styles.modeButton} ${styles.modeDropdownTrigger}`}
                            aria-haspopup="menu"
                            aria-expanded={modeMenuOpen}
                            aria-label={`${t.actionButtons.viewModeAria}: ${activeModeOption.label}`}
                            title={activeModeOption.label}
                            onClick={() => setModeMenuOpen(prev => !prev)}
                        >
                            <span className={styles.buttonIcon} aria-hidden="true">{activeModeOption.icon}</span>
                            <span className={styles.modeLabel}>
                                <span className={styles.mobileLabel}>{activeModeOption.shortLabel}</span>
                                <span className={styles.desktopLabel}>{activeModeOption.label}</span>
                            </span>
                            <span className={styles.dropdownCaret} aria-hidden="true">▾</span>
                        </button>
                        {modeMenuOpen && typeof document !== "undefined" && createPortal(
                            <div
                                ref={modeMenuRef}
                                role="menu"
                                aria-label={t.actionButtons.viewModeAria}
                                className={styles.dropdownMenu}
                                style={modeMenuPos ? { top: modeMenuPos.top, left: modeMenuPos.left } : { visibility: "hidden" }}
                            >
                                {modeOptions.map((opt) => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        role="menuitemradio"
                                        aria-checked={viewMode === opt.id}
                                        className={`${styles.dropdownItem} ${viewMode === opt.id ? styles.dropdownItemActive : ""}`}
                                        title={opt.tooltip}
                                        disabled={Boolean(opt.disabled)}
                                        onClick={() => {
                                            if (opt.disabled) return;
                                            handleSelectMode(opt.id);
                                            setModeMenuOpen(false);
                                        }}
                                    >
                                        <span className={styles.buttonIcon} aria-hidden="true">{opt.icon}</span>
                                        <span>{opt.label}</span>
                                        {viewMode === opt.id && <span className={styles.dropdownCheck} aria-hidden="true">✓</span>}
                                    </button>
                                ))}
                            </div>,
                            document.body
                        )}
                    </div>

                    {isMobile && viewMode === "year" && (
                        <button
                            type="button"
                            className={`${styles.modeButton} ${styles.compactQuickBtn}`}
                            aria-label={t.actionButtons.compactYearView}
                            title={t.actionButtons.compactYearView}
                            onClick={() => handleSelectMode("compactYear")}
                        >
                            <span className={styles.buttonIcon} aria-hidden="true">📆</span>
                            <span className={styles.mobileLabel}>{t.actionButtons.compactYearShort}</span>
                        </button>
                    )}

                    <span role="separator" aria-orientation="vertical" className={styles.separator} />

                    <div role="group" aria-label={t.actionButtons.exportAndSubscribeAria} className={styles.actionsGroup}>
                        {(ALLOW_SUBSCRIBE || ALLOW_ICS_DOWNLOAD) && (
                            <button
                                type="button"
                                className={styles.actionButton}
                                aria-label={t.actionButtons.subscribeAdd}
                                onClick={() => setSubscribeModalOpen(true)}
                            >
                                <span className={styles.buttonIcon} aria-hidden="true">🔔</span>
                                <span className={styles.mobileLabel}>{t.actionButtons.subscribeShort}</span>
                                <span className={styles.desktopLabel}>{t.actionButtons.subscribeAdd}</span>
                            </button>
                        )}

                        {ALLOW_PNG_EXPORT && (
                            <button
                                type="button"
                                className={styles.actionButton}
                                aria-label={t.actionButtons.saveAsImage}
                                onClick={saveAsImage}
                            >
                                <span className={styles.buttonIcon} aria-hidden="true">📷</span>
                                <span className={styles.mobileLabel}>{t.actionButtons.saveShort}</span>
                                <span className={styles.desktopLabel}>{t.actionButtons.saveAsImage}</span>
                            </button>
                        )}

                        {ALLOW_CUSTOMIZATION && isCustomEditor && setDataText && setHolidaysData && (
                            <EventListInputButtons
                                setDataText={setDataText}
                                setHolidaysData={setHolidaysData}
                                buttonClassName={styles.actionButton}
                            />
                        )}

                        {ALLOW_CUSTOMIZATION && !isCustomEditor && (
                            <button
                                type="button"
                                className={`${styles.actionButton} ${styles.iconOnlyOnMobile}`}
                                aria-label={t.actionButtons.createCustomCalendar}
                                title={t.actionButtons.createCustomCalendar}
                                onClick={editEvents}
                            >
                                <span className={styles.buttonIcon} aria-hidden="true">✏️</span>
                                <span className={`${styles.customizeLabel} ${styles.mobileLabel}`}>{t.actionButtons.customizeShort}</span>
                                <span className={`${styles.customizeLabel} ${styles.desktopLabel}`}>{t.actionButtons.customizeCalendar}</span>
                            </button>
                        )}
                    </div>
                </div>
            </div>

            <p role="status" className={styles.srStatus}>{statusMessage}</p>

            {(ALLOW_SUBSCRIBE || ALLOW_ICS_DOWNLOAD) && (
                <SubscribeModal
                    isOpen={subscribeModalOpen}
                    onClose={() => setSubscribeModalOpen(false)}
                    subscribeDialogRef={subscribeDialogRef}
                    includeAlarm={includeAlarm}
                    setIncludeAlarm={setIncludeAlarm}
                    onExportICS={exportCalendar}
                    onExportSeparateICS={exportAllCalendars}
                    onCopyShareLink={copyShareLink}
                    upcomingEvents={upcomingEvents}
                    isCustomEditor={isCustomEditor}
                    countriesCount={countries.length}
                />
            )}
        </>
    );
};
