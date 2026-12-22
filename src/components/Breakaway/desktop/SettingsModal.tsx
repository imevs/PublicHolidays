import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ALLOW_OTHER_COUNTRIES_ON_DAY, EUROPE_ONLY, MAX_COUNTRIES } from "../../../config/edition.ts";
import { countryNames, type CountryCode } from "../../../data/countryNames.ts";
import { COUNTRY_TO_CONTINENT, isAllowedCountry } from "../../../data/holidays_v2/continents/index.ts";
import {
    getAvailableSubregions,
    type BreakawaySettingsResult,
    type CalendarLayers,
    type DefaultView,
    type ThemeMode,
    type WeekStart,
} from "../../../hooks/useBreakawaySettings.ts";
import { SUPPORTED_LANGUAGES } from "../../../i18n/locales/index.ts";
import type { LanguageCode } from "../../../i18n/types.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import type { CalendarEvent } from "../../../types/index.ts";
import { CountryFlag } from "../CountryFlag.tsx";
import styles from "./SettingsModal.module.css";
import { getSelectedCountryAccent } from "./utils.ts";

export interface SettingsModalProps {
    isOpen: boolean;
    year: number;
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    onToggleCountry: (countryCode: CountryCode) => void;
    settings: BreakawaySettingsResult;
    onClose: () => void;
}

type SettingsTab = "general" | "appearance" | "countries";

const LANGUAGE_ORDER: readonly LanguageCode[] = ["en", "de", "fr", "es", "lv", "ru"];

const ThemeSelectorCards: React.FC<{
    themeMode: ThemeMode;
    onSelectTheme: (mode: ThemeMode) => void;
}> = ({ themeMode, onSelectTheme }) => {
    const { t } = useTranslation();
    const cards: readonly { id: ThemeMode; label: string; screenClass: string }[] = [
        { id: "light", label: t.breakaway.light, screenClass: styles.light },
        { id: "dark", label: t.breakaway.dark, screenClass: styles.dark },
        { id: "system", label: t.breakaway.system, screenClass: styles.sys },
        { id: "ios-light", label: t.themeSelector.themes["ios-light"], screenClass: styles.iosLight },
        { id: "ios-dark", label: t.themeSelector.themes["ios-dark"], screenClass: styles.iosDark },
        { id: "ios", label: t.themeSelector.themes.ios, screenClass: styles.ios },
    ];

    return (
        <div className={styles.themeCards3} role="radiogroup" aria-label={t.breakaway.theme}>
            {cards.map((card) => {
                const isSelected = themeMode === card.id;
                return (
                    <button
                        key={card.id}
                        type="button"
                        className={`${styles.themePreviewCard} ${isSelected ? styles.selected : ""}`}
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => onSelectTheme(card.id)}
                    >
                        <div className={`${styles.tpcScreen} ${card.screenClass}`} aria-hidden="true">
                            <div className={styles.tpcSb} />
                            <div className={styles.tpcMain}>
                                <div className={styles.tpcBar} />
                                <div className={styles.tpcMint} />
                            </div>
                        </div>
                        <div className={styles.tpcFoot}>
                            <span>{card.label}</span>
                            <span className={styles.tpcRadio} aria-hidden="true">
                                {isSelected ? "✓" : ""}
                            </span>
                        </div>
                    </button>
                );
            })}
        </div>
    );
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
    isOpen,
    year,
    holidaysData,
    selectedCountries,
    onToggleCountry,
    settings,
    onClose,
}) => {
    const { t, format, language, setLanguage, getCountryName, getContinentName, getMonthName } = useTranslation();

    const tabs: readonly { id: SettingsTab; label: string }[] = [
        { id: "general", label: t.breakaway.general },
        { id: "appearance", label: t.breakaway.appearance },
        { id: "countries", label: t.breakaway.countries },
    ];

    const layerItems: readonly {
        key: keyof CalendarLayers;
        label: string;
        swatchClass: string;
    }[] = [
        { key: "publicHolidays", label: t.breakaway.publicHolidays, swatchClass: styles.layerSwatchPub },
        { key: "schoolHolidays", label: t.breakaway.schoolHolidays, swatchClass: styles.layerSwatchSch },
        { key: "longWeekends", label: t.breakaway.longWeekends, swatchClass: styles.layerSwatchLw },
        { key: "bridgeDays", label: t.breakaway.bridgeDays, swatchClass: styles.layerSwatchBridge },
        ...(ALLOW_OTHER_COUNTRIES_ON_DAY
            ? [{ key: "otherCountries" as const, label: t.breakaway.otherCountriesLayer, swatchClass: styles.layerSwatchOther }]
            : []),
    ];
    const [activeTab, setActiveTab] = useState<SettingsTab>("general");
    const [langMenuOpen, setLangMenuOpen] = useState(false);
    const [countryQuery, setCountryQuery] = useState("");

    const titleId = useId();
    const tabsBaseId = useId();
    const closeBtnRef = useRef<HTMLButtonElement | null>(null);
    const langWrapRef = useRef<HTMLDivElement | null>(null);

    const orderedLanguages = useMemo(() => {
        const byCode = new Map(SUPPORTED_LANGUAGES.map((l) => [l.code, l]));
        return LANGUAGE_ORDER.map((code) => byCode.get(code)).filter(
            (opt): opt is (typeof SUPPORTED_LANGUAGES)[number] => Boolean(opt),
        );
    }, []);

    const activeLanguage =
        orderedLanguages.find((opt) => opt.code === language) ?? orderedLanguages[0];

    useEffect(() => {
        if (!isOpen) {
            setLangMenuOpen(false);
            setCountryQuery("");
            return;
        }
        const timer = window.setTimeout(() => {
            closeBtnRef.current?.focus();
        }, 10);

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                if (langMenuOpen) {
                    setLangMenuOpen(false);
                } else {
                    onClose();
                }
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => {
            window.clearTimeout(timer);
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [isOpen, langMenuOpen, onClose]);

    useEffect(() => {
        if (!langMenuOpen) return;
        const handlePointerDown = (e: MouseEvent) => {
            if (langWrapRef.current && !langWrapRef.current.contains(e.target as Node)) {
                setLangMenuOpen(false);
            }
        };
        document.addEventListener("mousedown", handlePointerDown);
        return () => document.removeEventListener("mousedown", handlePointerDown);
    }, [langMenuOpen]);

    const allowedCountries = useMemo(() => {
        const codes = (Object.keys(countryNames) as CountryCode[]).filter((code) =>
            isAllowedCountry(code),
        );
        return codes.map((code) => {
            const continentId = COUNTRY_TO_CONTINENT[code] ?? "europe";
            return {
                code,
                name: getCountryName(code, countryNames[code]),
                englishName: countryNames[code],
                continentName: getContinentName(continentId),
                subregions: getAvailableSubregions(code, holidaysData),
            };
        });
    }, [getCountryName, getContinentName, holidaysData]);

    const sortedFilteredCountries = useMemo(() => {
        const q = countryQuery.trim().toLowerCase();
        const selectedSet = new Set<CountryCode>(selectedCountries);
        const byCode = new Map(allowedCountries.map((item) => [item.code, item]));

        const matches = (item: (typeof allowedCountries)[number]): boolean => {
            if (!q) return true;
            if (
                item.name.toLowerCase().includes(q) ||
                item.englishName.toLowerCase().includes(q) ||
                item.code.toLowerCase().includes(q) ||
                item.continentName.toLowerCase().includes(q)
            ) {
                return true;
            }
            return item.subregions.some(
                (sub) =>
                    sub.name.toLowerCase().includes(q) || sub.code.toLowerCase().includes(q),
            );
        };

        const selectedItems = selectedCountries
            .map((code) => byCode.get(code))
            .filter((item): item is (typeof allowedCountries)[number] => Boolean(item) && matches(item!));

        const unselectedItems = allowedCountries
            .filter((item) => !selectedSet.has(item.code) && matches(item))
            .sort((a, b) => a.name.localeCompare(b.name));

        return [...selectedItems, ...unselectedItems];
    }, [allowedCountries, selectedCountries, countryQuery]);

    if (!isOpen) return null;

    const isMultiCountry = selectedCountries.length > 1;
    const atCountryLimit = MAX_COUNTRIES !== null && selectedCountries.length >= MAX_COUNTRIES;

    return (
        <div
            className={styles.scrim}
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                className={styles.settingsModal}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
            >
                <div className={styles.smHeader}>
                    <h3 id={titleId}>{t.breakaway.settings}</h3>
                    <button
                        ref={closeBtnRef}
                        type="button"
                        className={styles.smClose}
                        aria-label={t.breakaway.closeSettings}
                        onClick={onClose}
                    >
                        ✕
                    </button>
                </div>

                <div className={styles.smTabs} role="tablist" aria-label={t.breakaway.settingsSectionsAria}>
                    {tabs.map((tab) => {
                        const isActive = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                id={`${tabsBaseId}-tab-${tab.id}`}
                                type="button"
                                className={`${styles.smTab} ${isActive ? styles.active : ""}`}
                                role="tab"
                                aria-selected={isActive}
                                aria-controls={`${tabsBaseId}-panel-${tab.id}`}
                                onClick={() => {
                                    setActiveTab(tab.id);
                                    setLangMenuOpen(false);
                                }}
                            >
                                {tab.label}
                            </button>
                        );
                    })}
                </div>

                {activeTab === "general" && (
                    <div
                        id={`${tabsBaseId}-panel-general`}
                        className={styles.smBody}
                        role="tabpanel"
                        aria-labelledby={`${tabsBaseId}-tab-general`}
                    >
                        <div>
                            <div className={styles.smFieldLabel}>{t.breakaway.theme}</div>
                            <div className={styles.smFieldHint}>
                                {t.breakaway.themeHint}
                            </div>
                            <ThemeSelectorCards
                                themeMode={settings.themeMode}
                                onSelectTheme={settings.setThemeMode}
                            />
                        </div>

                        <div className={styles.smSplitRow}>
                            <div>
                                <div className={styles.smFieldLabel}>{t.breakaway.language}</div>
                                <div className={styles.smFieldHint}>
                                    {t.breakaway.languageHint}
                                </div>
                                <div ref={langWrapRef} className={styles.langDropdownWrap}>
                                    <button
                                        type="button"
                                        className={`${styles.langSelectBtn} ${langMenuOpen ? styles.open : ""}`}
                                        aria-haspopup="listbox"
                                        aria-expanded={langMenuOpen}
                                        aria-label={t.languageSelector.ariaLabel}
                                        onClick={() => setLangMenuOpen((prev) => !prev)}
                                    >
                                        <span>{activeLanguage?.nativeName ?? "English"}</span>
                                        <span className={styles.langChevron} aria-hidden="true">
                                            {langMenuOpen ? "▴" : "▾"}
                                        </span>
                                    </button>

                                    {langMenuOpen && (
                                        <div
                                            className={styles.langMenuOpen}
                                            role="listbox"
                                            aria-label={t.languageSelector.ariaLabel}
                                        >
                                            {orderedLanguages.map((opt) => {
                                                const isSelected = opt.code === language;
                                                return (
                                                    <button
                                                        key={opt.code}
                                                        type="button"
                                                        className={`${styles.langOption} ${isSelected ? styles.active : ""}`}
                                                        role="option"
                                                        aria-selected={isSelected}
                                                        onClick={() => {
                                                            setLanguage(opt.code);
                                                            setLangMenuOpen(false);
                                                        }}
                                                    >
                                                        <span>{opt.nativeName}</span>
                                                        {isSelected && <span aria-hidden="true">✓</span>}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className={styles.smPrefsStack}>
                                <div>
                                    <div className={styles.smFieldLabel}>{t.breakaway.calendarDefaults}</div>
                                    <div className={styles.smFieldHint}>{t.breakaway.calendarDefaultsHint}</div>
                                </div>

                                <div className={styles.smPrefRow}>
                                    <span className={styles.smPrefLabel}>{t.breakaway.weekStartsOn}</span>
                                    <div
                                        className={styles.segmented}
                                        role="group"
                                        aria-label={t.breakaway.weekStartDayAria}
                                    >
                                        {(["mon", "sun"] as const satisfies readonly WeekStart[]).map(
                                            (ws) => {
                                                const active = settings.weekStart === ws;
                                                return (
                                                    <button
                                                        key={ws}
                                                        type="button"
                                                        className={`${styles.segItem} ${active ? styles.active : ""}`}
                                                        aria-pressed={active}
                                                        onClick={() => settings.setWeekStart(ws)}
                                                    >
                                                        {ws === "mon" ? t.breakaway.mon : t.breakaway.sun}
                                                    </button>
                                                );
                                            },
                                        )}
                                    </div>
                                </div>

                                <div className={styles.smPrefRow}>
                                    <span className={styles.smPrefLabel}>{t.breakaway.defaultView}</span>
                                    <div
                                        className={styles.segmented}
                                        role="group"
                                        aria-label={t.breakaway.defaultCalendarViewAria}
                                    >
                                        {(
                                            [
                                                { id: "year", label: t.breakaway.year },
                                                { id: "month", label: t.breakaway.month },
                                                { id: "breaks", label: t.breakaway.breaks },
                                            ] as const satisfies readonly { id: DefaultView; label: string }[]
                                        ).map((viewOpt) => {
                                            const active = settings.defaultView === viewOpt.id;
                                            return (
                                                <button
                                                    key={viewOpt.id}
                                                    type="button"
                                                    className={`${styles.segItem} ${active ? styles.active : ""}`}
                                                    aria-pressed={active}
                                                    onClick={() => settings.setDefaultView(viewOpt.id)}
                                                >
                                                    {viewOpt.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === "appearance" && (
                    <div
                        id={`${tabsBaseId}-panel-appearance`}
                        className={`${styles.smBody} ${styles.smBodyScroll}`}
                        role="tabpanel"
                        aria-labelledby={`${tabsBaseId}-tab-appearance`}
                    >
                        <div>
                            <div className={styles.smFieldLabel}>{t.breakaway.theme}</div>
                            <div className={styles.smFieldHint}>
                                {t.breakaway.themeAppearanceHint}
                            </div>
                            <ThemeSelectorCards
                                themeMode={settings.themeMode}
                                onSelectTheme={settings.setThemeMode}
                            />
                        </div>

                        <div className={styles.appearanceGrid}>
                            <div>
                                <div className={styles.smFieldLabel}>{t.breakaway.calendarLayers}</div>
                                <div className={styles.smFieldHint}>
                                    {t.breakaway.calendarLayersHint}
                                </div>
                                <div className={styles.layerList}>
                                    {layerItems.map((item) => {
                                        const isOn = settings.layers[item.key];
                                        const isDisabled =
                                            isMultiCountry &&
                                            (item.key === "longWeekends" || item.key === "bridgeDays");
                                        return (
                                            <button
                                                key={item.key}
                                                type="button"
                                                className={`${styles.layerRow} ${isDisabled ? styles.layerRowDisabled : ""}`}
                                                role="switch"
                                                aria-checked={isOn}
                                                disabled={isDisabled}
                                                title={
                                                    isDisabled
                                                        ? t.actionButtons.plannerSingleCountryOnly
                                                        : undefined
                                                }
                                                onClick={() => settings.toggleLayer(item.key)}
                                            >
                                                <span className={styles.layerLeft}>
                                                    <span
                                                        className={item.swatchClass}
                                                        aria-hidden="true"
                                                    />
                                                    <span>{item.label}</span>
                                                </span>
                                                <span
                                                    className={`${styles.miniSwitch} ${isOn ? styles.on : ""}`}
                                                    aria-hidden="true"
                                                >
                                                    <i />
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div>
                                <div className={styles.smFieldLabel}>{t.breakaway.livePreview}</div>
                                <div className={styles.smFieldHint}>
                                    {format(t.breakaway.livePreviewHint, {
                                        mode:
                                            settings.resolvedTheme === "dark" ||
                                            settings.resolvedTheme === "ios-dark"
                                                ? t.breakaway.dark.toLowerCase()
                                                : t.breakaway.light.toLowerCase(),
                                    })}
                                </div>
                                <div className={styles.livePreviewCard} aria-label={t.breakaway.layerPreviewAria}>
                                    <div className={styles.previewHeader}>
                                        <span>{getMonthName(4)} {year}</span>
                                    </div>
                                    <div className={styles.previewWeekGrid}>
                                        <div
                                            className={`${styles.previewDay} ${
                                                settings.layers.longWeekends ? styles.isLw : ""
                                            }`}
                                        >
                                            <div className={styles.previewDayTop}>
                                                <span>6</span>
                                                {settings.layers.publicHolidays && (
                                                    <span
                                                        className={styles.previewPubDot}
                                                        title={t.breakaway.publicHoliday}
                                                    />
                                                )}
                                            </div>
                                            {settings.layers.schoolHolidays && (
                                                <div className={styles.previewSchoolBar}>
                                                    {t.breakaway.previewBreak}
                                                </div>
                                            )}
                                        </div>

                                        <div
                                            className={`${styles.previewDay} ${
                                                settings.layers.longWeekends ? styles.isLw : ""
                                            } ${settings.layers.bridgeDays ? styles.isBridge : ""}`}
                                        >
                                            <div className={styles.previewDayTop}>
                                                <span>7</span>
                                            </div>
                                            {settings.layers.bridgeDays && (
                                                <span className={styles.previewBridgePill}>
                                                    {t.breakaway.previewPto}
                                                </span>
                                            )}
                                        </div>

                                        <div
                                            className={`${styles.previewDay} ${
                                                settings.layers.longWeekends ? styles.isLw : ""
                                            }`}
                                        >
                                            <div className={styles.previewDayTop}>
                                                <span>8</span>
                                            </div>
                                        </div>

                                        <div
                                            className={`${styles.previewDay} ${
                                                settings.layers.longWeekends ? styles.isLw : ""
                                            }`}
                                        >
                                            <div className={styles.previewDayTop}>
                                                <span>9</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className={styles.previewMutedText}>
                                        {settings.layers.publicHolidays
                                            ? t.breakaway.publicHolidaysVisible
                                            : t.breakaway.publicHolidaysHidden}
                                        {" · "}
                                        {settings.layers.schoolHolidays
                                            ? t.breakaway.schoolBarsVisible
                                            : t.breakaway.schoolBarsHidden}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === "countries" && (
                    <div
                        id={`${tabsBaseId}-panel-countries`}
                        className={`${styles.smBody} ${styles.smBodyScroll}`}
                        role="tabpanel"
                        aria-labelledby={`${tabsBaseId}-tab-countries`}
                    >
                        <div className={styles.countriesTopBar}>
                            <div>
                                <div className={styles.smFieldLabel}>{t.breakaway.activeCountriesTitle}</div>
                                <div className={styles.smFieldHint} style={{ marginBottom: 0 }}>
                                    {t.breakaway.activeCountriesHint}
                                </div>
                            </div>
                            <div className={styles.countriesMeta}>
                                <span className={styles.countPill}>
                                    {MAX_COUNTRIES !== null
                                        ? format(t.breakaway.activeRatioCount, {
                                            count: selectedCountries.length,
                                            max: MAX_COUNTRIES,
                                        })
                                        : format(t.breakaway.activeCount, {
                                            count: selectedCountries.length,
                                        })}
                                </span>
                                <span>{EUROPE_ONLY ? t.continents.europe : t.breakaway.global}</span>
                            </div>
                        </div>

                        <input
                            type="search"
                            className={styles.searchInput}
                            value={countryQuery}
                            onChange={(e) => setCountryQuery(e.target.value)}
                            placeholder={t.breakaway.searchCountriesRegionsPlaceholder}
                            aria-label={t.breakaway.searchCountriesRegionsAria}
                        />

                        {atCountryLimit && MAX_COUNTRIES !== null && (
                            <div className={styles.limitBanner}>
                                {format(t.breakaway.maxCountriesRemoveHint, { max: MAX_COUNTRIES })}
                            </div>
                        )}

                        <div className={styles.countriesScrollList}>
                            {sortedFilteredCountries.length === 0 ? (
                                <div className={styles.emptyMsg}>
                                    {format(t.breakaway.noCountriesMatch, { query: countryQuery })}
                                </div>
                            ) : (
                                sortedFilteredCountries.map((item) => {
                                    const isSelected = selectedCountries.includes(item.code);
                                    const isPrimary = isSelected && item.code === settings.primaryCountry;
                                    const accent = isSelected
                                        ? getSelectedCountryAccent(item.code, selectedCountries)
                                        : null;
                                    const activeSub =
                                        settings.countrySubregions[item.code] ??
                                        settings.countrySubregions[item.code.toUpperCase()] ??
                                        "";
                                    const disableAdd = !isSelected && atCountryLimit;

                                    return (
                                        <div
                                            key={item.code}
                                            className={`${styles.countryRow} ${
                                                isSelected ? styles.selectedRow : ""
                                            }`}
                                        >
                                            <div className={styles.countryLeft}>
                                                <CountryFlag
                                                    countryCode={item.code}
                                                    size={22}
                                                    decorative
                                                />
                                                <div className={styles.countryInfo}>
                                                    <div className={styles.countryNameRow}>
                                                        <span className={styles.countryName}>
                                                            {item.name}
                                                        </span>
                                                        {accent && (
                                                            <i
                                                                className={styles.accentChip}
                                                                style={{ background: accent.main }}
                                                                aria-hidden="true"
                                                            />
                                                        )}
                                                        {isPrimary && (
                                                            <span className={styles.primaryBadge}>
                                                                {t.breakaway.primaryStar}
                                                            </span>
                                                        )}
                                                        {isSelected && !isPrimary && (
                                                            <button
                                                                type="button"
                                                                className={styles.setPrimaryBtn}
                                                                onClick={() =>
                                                                    settings.setPrimaryCountry(
                                                                        item.code,
                                                                    )
                                                                }
                                                                aria-label={format(t.breakaway.setAsPrimary, {
                                                                    country: item.name,
                                                                })}
                                                            >
                                                                {t.breakaway.setPrimaryBtn}
                                                            </button>
                                                        )}
                                                    </div>
                                                    {!isSelected && (
                                                        <span className={styles.countrySub}>
                                                            {item.continentName}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className={styles.countryActions}>
                                                {isSelected && item.subregions.length > 0 && (
                                                    <select
                                                        className={styles.subregionSelect}
                                                        value={activeSub}
                                                        aria-label={format(t.breakaway.countryRegionAria, {
                                                            country: item.name,
                                                        })}
                                                        onChange={(e) => {
                                                            const val = e.target.value;
                                                            if (val) {
                                                                settings.setCountrySubregion(
                                                                    item.code,
                                                                    val,
                                                                );
                                                            } else {
                                                                settings.clearCountrySubregion(
                                                                    item.code,
                                                                );
                                                            }
                                                        }}
                                                    >
                                                        <option value="">{t.breakaway.allRegions}</option>
                                                        {item.subregions.map((sub) => (
                                                            <option key={sub.code} value={sub.code}>
                                                                {sub.name}
                                                            </option>
                                                        ))}
                                                    </select>
                                                )}

                                                <button
                                                    type="button"
                                                    className={styles.toggleBtn}
                                                    role="switch"
                                                    aria-checked={isSelected}
                                                    aria-label={format(t.breakaway.toggleCountryAria, {
                                                        country: item.name,
                                                    })}
                                                    disabled={disableAdd}
                                                    onClick={() => onToggleCountry(item.code)}
                                                >
                                                    <span
                                                        className={`${styles.miniSwitch} ${
                                                            isSelected ? styles.on : ""
                                                        }`}
                                                        aria-hidden="true"
                                                    >
                                                        <i />
                                                    </span>
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                )}

                <div className={styles.smFooter}>
                    <div className={styles.smFooterMeta}>
                        <span>{t.breakaway.brandVersion}</span>
                        <span aria-hidden="true">·</span>
                        <span>{format(t.breakaway.officialDataYear, { year })}</span>
                    </div>
                    <button type="button" className={styles.doneBtn} onClick={onClose}>
                        {t.breakaway.done}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default SettingsModal;
