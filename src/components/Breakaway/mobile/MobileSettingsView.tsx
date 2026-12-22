import React, { useState } from "react";
import { ALLOW_CUSTOMIZATION } from "../../../config/edition.ts";
import { APP_BASE_NAME } from "../../../consts.ts";
import type { DefaultView, ThemeMode, WeekStart } from "../../../hooks/useBreakawaySettings.ts";
import { SUPPORTED_LANGUAGES } from "../../../i18n/locales/index.ts";
import type { LanguageCode } from "../../../i18n/types.ts";
import { useTranslation } from "../../../i18n/useTranslation.ts";
import styles from "./MobileSettingsView.module.css";

export interface MobileSettingsViewProps {
    themeMode: ThemeMode;
    weekStart: WeekStart;
    defaultView: DefaultView;
    onSetThemeMode: (mode: ThemeMode) => void;
    onSetWeekStart: (weekStart: WeekStart) => void;
    onSetDefaultView: (view: DefaultView) => void;
    onOpenCustomEvents?: () => void;
}

const ENGLISH_LANGUAGE_NAMES: Record<LanguageCode, string> = {
    en: "English",
    de: "German",
    fr: "French",
    es: "Spanish",
    lv: "Latvian",
    ru: "Russian",
};

export const MobileSettingsView: React.FC<MobileSettingsViewProps> = ({
    themeMode,
    weekStart,
    defaultView,
    onSetThemeMode,
    onSetWeekStart,
    onSetDefaultView,
    onOpenCustomEvents,
}) => {
    const { language, setLanguage, t } = useTranslation();
    const [langExpanded, setLangExpanded] = useState(true);

    const defaultViewLabels: Record<DefaultView, string> = {
        year: t.breakaway.year,
        month: t.breakaway.month,
        breaks: t.breakaway.breaks,
    };

    const activeLangOption = SUPPORTED_LANGUAGES.find((l) => l.code === language) ?? SUPPORTED_LANGUAGES[0];
    const customEventsHref = `/${APP_BASE_NAME}/EditEvents${typeof window !== "undefined" ? window.location.hash : ""}`;

    return (
        <div className={styles.root}>
            <h2 className={styles.settingsHeader}>
                <span className={styles.settingsTitlePill}>{t.breakaway.settings}</span>
            </h2>

            <div className={styles.settingsScroll}>
                {/* Appearance */}
                <div>
                    <div className={styles.setSecLabel}>{t.breakaway.appearance}</div>
                    <div className={styles.setGroup}>
                        <div className={styles.themeGrid} role="radiogroup" aria-label={t.breakaway.themePreferenceAria}>
                            <button
                                type="button"
                                className={`${styles.themeOpt} ${themeMode === "light" ? styles.active : ""}`}
                                role="radio"
                                aria-checked={themeMode === "light"}
                                onClick={() => onSetThemeMode("light")}
                            >
                                <div className={`${styles.themeThumb} ${styles.light}`} aria-hidden="true">
                                    <div className={styles.ttBar} />
                                    <div className={styles.ttMint} />
                                    <div className={styles.ttDots}>
                                        <i style={{ background: "#5B5BD6" }} />
                                        <i style={{ background: "#F2555A" }} />
                                        <i style={{ background: "#12A594" }} />
                                    </div>
                                </div>
                                <span className={styles.themeLabel}>{t.breakaway.light}</span>
                            </button>

                            <button
                                type="button"
                                className={`${styles.themeOpt} ${themeMode === "dark" ? styles.active : ""}`}
                                role="radio"
                                aria-checked={themeMode === "dark"}
                                onClick={() => onSetThemeMode("dark")}
                            >
                                <div className={`${styles.themeThumb} ${styles.dark}`} aria-hidden="true">
                                    <div className={styles.ttBar} />
                                    <div className={styles.ttMint} />
                                    <div className={styles.ttDots}>
                                        <i style={{ background: "#7B7BF2" }} />
                                        <i style={{ background: "#FF6B70" }} />
                                        <i style={{ background: "#2DD4BF" }} />
                                    </div>
                                </div>
                                <span className={styles.themeLabel}>{t.breakaway.dark}</span>
                            </button>

                            <button
                                type="button"
                                className={`${styles.themeOpt} ${themeMode === "system" ? styles.active : ""}`}
                                role="radio"
                                aria-checked={themeMode === "system"}
                                onClick={() => onSetThemeMode("system")}
                            >
                                <div className={`${styles.themeThumb} ${styles.system}`} aria-hidden="true">
                                    <div className={styles.ttBar} />
                                    <div className={styles.ttMint} style={{ opacity: 0.85 }} />
                                    <div className={styles.ttDots}>
                                        <i style={{ background: "#5B5BD6" }} />
                                        <i style={{ background: "#F5A524" }} />
                                        <i style={{ background: "#12A594" }} />
                                    </div>
                                </div>
                                <span className={styles.themeLabel}>{t.breakaway.system}</span>
                            </button>

                            <button
                                type="button"
                                className={`${styles.themeOpt} ${themeMode === "ios-light" ? styles.active : ""}`}
                                role="radio"
                                aria-checked={themeMode === "ios-light"}
                                onClick={() => onSetThemeMode("ios-light")}
                            >
                                <div className={`${styles.themeThumb} ${styles.iosLight}`} aria-hidden="true">
                                    <div className={styles.ttBar} />
                                    <div className={styles.ttMint} />
                                    <div className={styles.ttDots}>
                                        <i style={{ background: "#007AFF" }} />
                                        <i style={{ background: "#FF3B30" }} />
                                        <i style={{ background: "#34C759" }} />
                                    </div>
                                </div>
                                <span className={styles.themeLabel}>{t.themeSelector.themes["ios-light"]}</span>
                            </button>

                            <button
                                type="button"
                                className={`${styles.themeOpt} ${themeMode === "ios-dark" ? styles.active : ""}`}
                                role="radio"
                                aria-checked={themeMode === "ios-dark"}
                                onClick={() => onSetThemeMode("ios-dark")}
                            >
                                <div className={`${styles.themeThumb} ${styles.iosDark}`} aria-hidden="true">
                                    <div className={styles.ttBar} />
                                    <div className={styles.ttMint} />
                                    <div className={styles.ttDots}>
                                        <i style={{ background: "#0A84FF" }} />
                                        <i style={{ background: "#FF453A" }} />
                                        <i style={{ background: "#30D158" }} />
                                    </div>
                                </div>
                                <span className={styles.themeLabel}>{t.themeSelector.themes["ios-dark"]}</span>
                            </button>

                            <button
                                type="button"
                                className={`${styles.themeOpt} ${themeMode === "ios" ? styles.active : ""}`}
                                role="radio"
                                aria-checked={themeMode === "ios"}
                                onClick={() => onSetThemeMode("ios")}
                            >
                                <div className={`${styles.themeThumb} ${styles.ios}`} aria-hidden="true">
                                    <div className={styles.ttBar} />
                                    <div className={styles.ttMint} />
                                    <div className={styles.ttDots}>
                                        <i style={{ background: "#007AFF" }} />
                                        <i style={{ background: "#FF3B30" }} />
                                        <i style={{ background: "#30D158" }} />
                                    </div>
                                </div>
                                <span className={styles.themeLabel}>{t.themeSelector.themes.ios}</span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* Language (flag-free, 6 supported languages) */}
                <div>
                    <div className={styles.setSecLabel}>{t.languageSelector.label}</div>
                    <div className={styles.setGroup}>
                        <button
                            type="button"
                            className={styles.setRow}
                            aria-expanded={langExpanded}
                            onClick={() => setLangExpanded((prev) => !prev)}
                        >
                            <span className={styles.setRowTitle}>{t.languageSelector.label}</span>
                            <span className={styles.setRowVal}>
                                {activeLangOption.nativeName} {langExpanded ? "▾" : "›"}
                            </span>
                        </button>
                        {langExpanded && (
                            <div className={styles.langList} role="radiogroup" aria-label={t.languageSelector.ariaLabel}>
                                {SUPPORTED_LANGUAGES.map((opt) => {
                                    const isActive = opt.code === language;
                                    const englishName = ENGLISH_LANGUAGE_NAMES[opt.code];
                                    return (
                                        <button
                                            key={opt.code}
                                            type="button"
                                            className={`${styles.langRow} ${isActive ? styles.active : ""}`}
                                            role="radio"
                                            aria-checked={isActive}
                                            onClick={() => setLanguage(opt.code)}
                                        >
                                            <span className={styles.langLeft}>
                                                <span className={styles.langNative}>{opt.nativeName}</span>
                                                {opt.code !== "en" && (
                                                    <span className={styles.langEn}>· {englishName}</span>
                                                )}
                                            </span>
                                            {isActive && (
                                                <span className={styles.langCheck} aria-hidden="true">
                                                    ✓
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* Calendar */}
                <div>
                    <div className={styles.setSecLabel}>{t.breakaway.calendar}</div>
                    <div className={styles.setGroup}>
                        <button
                            type="button"
                            className={styles.setRow}
                            onClick={() => onSetWeekStart(weekStart === "mon" ? "sun" : "mon")}
                        >
                            <span className={styles.setRowTitle}>{t.breakaway.weekStartsOn}</span>
                            <span className={styles.setRowVal}>
                                {weekStart === "mon" ? t.breakaway.mon : t.breakaway.sun} ›
                            </span>
                        </button>

                        <div className={styles.setRow}>
                            <span className={styles.setRowTitle}>{t.breakaway.defaultView}</span>
                            <span className={styles.setRowVal}>
                                {defaultViewLabels[defaultView]} ›
                            </span>
                            <select
                                className={styles.setSelect}
                                value={defaultView}
                                aria-label={t.breakaway.defaultView}
                                onChange={(e) => onSetDefaultView(e.target.value as DefaultView)}
                            >
                                <option value="year">{t.breakaway.year}</option>
                                <option value="month">{t.breakaway.month}</option>
                                <option value="breaks">{t.breakaway.breaks}</option>
                            </select>
                        </div>

                        {ALLOW_CUSTOMIZATION && (
                            <a
                                href={customEventsHref}
                                className={styles.setRow}
                                onClick={(e) => {
                                    if (onOpenCustomEvents) {
                                        e.preventDefault();
                                        onOpenCustomEvents();
                                    }
                                }}
                            >
                                <span className={styles.setRowTitle}>{t.app.navCustomEvents}</span>
                                <span className={styles.setRowVal}>{t.breakaway.open} ›</span>
                            </a>
                        )}

                        <div className={styles.setRow}>
                            <span className={styles.setRowTitle}>{t.breakaway.aboutBreakaway}</span>
                            <span className={styles.setRowVal}>v2.0</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default MobileSettingsView;
