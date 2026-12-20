import React, { useEffect, useId } from "react";
import { ALLOW_OTHER_COUNTRIES_ON_DAY } from "../../../config/edition.ts";
import type { CountryCode } from "../../../data/countryNames.ts";
import { getSubregionName } from "../../../data/subregionNames.ts";
import type { CalendarLayers } from "../../../hooks/useBreakawaySettings.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import { CountryFlag, FlagStack } from "../CountryFlag.tsx";
import styles from "./LayersFilterSheet.module.css";
import { getSelectedCountryAccent } from "./mobileUtils.ts";

export interface LayersFilterSheetProps {
    isOpen: boolean;
    layers: CalendarLayers;
    selectedCountries: readonly CountryCode[];
    primaryCountry: CountryCode;
    countrySubregions: Readonly<Record<string, string>>;
    onToggleLayer: (key: keyof CalendarLayers) => void;
    onResetLayers: () => void;
    onToggleCountry: (countryCode: CountryCode) => void;
    onClose: () => void;
}

export const LayersFilterSheet: React.FC<LayersFilterSheetProps> = ({
    isOpen,
    layers,
    selectedCountries,
    primaryCountry,
    countrySubregions,
    onToggleLayer,
    onResetLayers,
    onToggleCountry,
    onClose,
}) => {
    const titleId = useId();
    const { t, format, getCountryName } = useTranslation();

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                onClose();
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen) {
        return null;
    }

    const isMultiCountry = selectedCountries.length > 1;
    const primarySub = countrySubregions[primaryCountry] ?? countrySubregions[primaryCountry.toUpperCase()];
    const primaryLabel = primarySub && primarySub !== "ALL"
        ? `${getCountryName(primaryCountry)} · ${getSubregionName(primarySub)}`
        : getCountryName(primaryCountry);

    const handleToggleCountry = (code: CountryCode) => {
        // Keep at least 1 country active so calendar views remain populated
        if (selectedCountries.includes(code) && selectedCountries.length <= 1) {
            return;
        }
        onToggleCountry(code);
    };

    return (
        <>
            <div className={styles.scrimOverlay} onClick={onClose} aria-hidden="true" />
            <div
                className={styles.filterSheet}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
            >
                <div>
                    <div className={styles.sheetHandle} aria-hidden="true" />
                    <div className={styles.fsHead}>
                        <h3 id={titleId}>{t.breakaway.layersAndFilters}</h3>
                        <div className={styles.fsHeadActions}>
                            <button type="button" className={styles.fsReset} onClick={onResetLayers}>
                                {t.breakaway.resetAll}
                            </button>
                            <button
                                type="button"
                                className={styles.closeBtn}
                                onClick={onClose}
                                aria-label={t.breakaway.closeLayersAria}
                            >
                                ✕
                            </button>
                        </div>
                    </div>
                </div>

                <div>
                    <div className={styles.fsGroupLabel}>{t.breakaway.calendarLayers}</div>
                    <div className={styles.layerRows}>
                        <div className={styles.layerRow}>
                            <div className={styles.lrLeft}>
                                <div className={styles.lrSwatch} aria-hidden="true">
                                    <FlagStack countries={selectedCountries} max={2} size={11} density="compact" />
                                </div>
                                <div>
                                    <div className={styles.lrTitle}>{t.breakaway.publicHolidays}</div>
                                    <div className={styles.lrSub}>{t.breakaway.publicHolidaysSub}</div>
                                </div>
                            </div>
                            <button
                                type="button"
                                className={`${styles.iosToggle} ${layers.publicHolidays ? styles.on : ""}`}
                                role="switch"
                                aria-checked={layers.publicHolidays}
                                aria-label={t.breakaway.publicHolidaysLayerAria}
                                onClick={() => onToggleLayer("publicHolidays")}
                            >
                                <span className={styles.knob} />
                            </button>
                        </div>

                        <div className={styles.layerRow}>
                            <div className={styles.lrLeft}>
                                <div className={styles.lrSwatch} aria-hidden="true">
                                    <span className={styles.swatchSch} />
                                </div>
                                <div>
                                    <div className={styles.lrTitle}>{t.breakaway.schoolHolidays}</div>
                                    <div className={styles.lrSub}>{t.breakaway.schoolHolidaysSub}</div>
                                </div>
                            </div>
                            <button
                                type="button"
                                className={`${styles.iosToggle} ${layers.schoolHolidays ? styles.on : ""}`}
                                role="switch"
                                aria-checked={layers.schoolHolidays}
                                aria-label={t.breakaway.schoolHolidaysLayerAria}
                                onClick={() => onToggleLayer("schoolHolidays")}
                            >
                                <span className={styles.knob} />
                            </button>
                        </div>

                        <div className={`${styles.layerRow} ${isMultiCountry ? styles.layerRowDisabled : ""}`}>
                            <div className={styles.lrLeft}>
                                <div className={styles.lrSwatch} aria-hidden="true">
                                    <span className={styles.swatchLw} />
                                </div>
                                <div>
                                    <div className={styles.lrTitle}>{t.breakaway.longWeekends}</div>
                                    <div className={styles.lrSub}>
                                        {isMultiCountry
                                            ? t.actionButtons.plannerSingleCountryOnly
                                            : format(t.breakaway.longWeekendsSub, { country: primaryLabel })}
                                    </div>
                                </div>
                            </div>
                            <button
                                type="button"
                                className={`${styles.iosToggle} ${layers.longWeekends ? styles.on : ""} ${isMultiCountry ? styles.disabled : ""}`}
                                role="switch"
                                aria-checked={layers.longWeekends}
                                aria-label={t.breakaway.longWeekendsLayerAria}
                                disabled={isMultiCountry}
                                title={isMultiCountry ? t.actionButtons.plannerSingleCountryOnly : undefined}
                                onClick={() => onToggleLayer("longWeekends")}
                            >
                                <span className={styles.knob} />
                            </button>
                        </div>

                        <div className={`${styles.layerRow} ${isMultiCountry ? styles.layerRowDisabled : ""}`}>
                            <div className={styles.lrLeft}>
                                <div className={styles.lrSwatch} aria-hidden="true">
                                    <span className={styles.swatchBridge} />
                                </div>
                                <div>
                                    <div className={styles.lrTitle}>{t.breakaway.bridgeDays}</div>
                                    <div className={styles.lrSub}>
                                        {isMultiCountry
                                            ? t.actionButtons.plannerSingleCountryOnly
                                            : t.breakaway.bridgeDaysSub}
                                    </div>
                                </div>
                            </div>
                            <button
                                type="button"
                                className={`${styles.iosToggle} ${layers.bridgeDays ? styles.on : ""} ${isMultiCountry ? styles.disabled : ""}`}
                                role="switch"
                                aria-checked={layers.bridgeDays}
                                aria-label={t.breakaway.bridgeDaysLayerAria}
                                disabled={isMultiCountry}
                                title={isMultiCountry ? t.actionButtons.plannerSingleCountryOnly : undefined}
                                onClick={() => onToggleLayer("bridgeDays")}
                            >
                                <span className={styles.knob} />
                            </button>
                        </div>

                        {ALLOW_OTHER_COUNTRIES_ON_DAY && (
                            <div className={styles.layerRow}>
                                <div className={styles.lrLeft}>
                                    <div className={styles.lrSwatch} aria-hidden="true">
                                        <svg
                                            className={styles.swatchOther}
                                            width="15"
                                            height="15"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="2"
                                        >
                                            <circle cx="12" cy="12" r="9" />
                                            <path d="M3.6 9h16.8M3.6 15h16.8M12 3a13 13 0 0 0 0 18M12 3a13 13 0 0 1 0 18" />
                                        </svg>
                                    </div>
                                    <div>
                                        <div className={styles.lrTitle}>{t.breakaway.otherCountriesLayer}</div>
                                        <div className={styles.lrSub}>{t.breakaway.otherCountriesLayerSub}</div>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    className={`${styles.iosToggle} ${layers.otherCountries ? styles.on : ""}`}
                                    role="switch"
                                    aria-checked={layers.otherCountries}
                                    aria-label={t.breakaway.otherCountriesLayerAria}
                                    onClick={() => onToggleLayer("otherCountries")}
                                >
                                    <span className={styles.knob} />
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {selectedCountries.length > 0 && (
                    <div>
                        <div className={styles.fsGroupLabel}>{t.breakaway.countriesMultiSelect}</div>
                        <div className={styles.multiChips}>
                            {selectedCountries.map((cc) => {
                                const accent = getSelectedCountryAccent(cc, selectedCountries);
                                const sub = countrySubregions[cc] ?? countrySubregions[cc.toUpperCase()];
                                const subName = sub && sub !== "ALL" ? getSubregionName(sub) : undefined;
                                return (
                                    <button
                                        key={cc}
                                        type="button"
                                        className={styles.mChip}
                                        aria-pressed={true}
                                        style={{
                                            background: accent.soft,
                                            borderColor: accent.main,
                                            color: accent.ink,
                                        }}
                                        onClick={() => handleToggleCountry(cc)}
                                    >
                                        <CountryFlag countryCode={cc} size={14} decorative />
                                        <span className={styles.mChipLabel}>
                                            {getCountryName(cc)}
                                            {subName ? ` · ${subName}` : ""}
                                        </span>
                                        {cc === primaryCountry && (
                                            <span className={styles.mChipStar} aria-label={t.breakaway.primaryAnchorAria}>
                                                ★
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                <div className={styles.fsFooter}>
                    <button
                        type="button"
                        className={styles.doneBtn}
                        onClick={onClose}
                    >
                        {t.breakaway.done}
                    </button>
                </div>
            </div>
        </>
    );
};

export default LayersFilterSheet;
