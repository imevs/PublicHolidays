import React from "react";
import { SUPPORTED_LANGUAGES } from "../../i18n/locales/index.ts";
import type { LanguageCode } from "../../i18n/types.ts";
import { useTranslation } from "../../i18n/useTranslation.ts";
import styles from "./TopBarLanguageSelector.module.css";

export interface TopBarLanguageSelectorProps {
    variant?: "desktop" | "mobile";
}

export const TopBarLanguageSelector: React.FC<TopBarLanguageSelectorProps> = ({
    variant = "desktop",
}) => {
    const { language, setLanguage, t } = useTranslation();
    const currentLang =
        SUPPORTED_LANGUAGES.find((lang) => lang.code === language) ?? SUPPORTED_LANGUAGES[0];

    const isMobile = variant === "mobile";

    return (
        <div
            className={`${styles.wrapper} ${isMobile ? styles.mobile : styles.desktop}`}
            title={currentLang.nativeName}
        >
            <span className={styles.label} aria-hidden="true">
                <span className={styles.flag}>{currentLang.flag}</span>
                {!isMobile && (
                    <span className={styles.code}>{currentLang.code.toUpperCase()}</span>
                )}
                <span className={styles.caret}>▾</span>
            </span>
            <select
                className={styles.select}
                value={language}
                aria-label={t.languageSelector.ariaLabel}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
            >
                {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code} lang={lang.code}>
                        {lang.flag} {lang.nativeName}
                    </option>
                ))}
            </select>
        </div>
    );
};

export default TopBarLanguageSelector;
