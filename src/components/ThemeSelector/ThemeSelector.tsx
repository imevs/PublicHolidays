import React, { useEffect, useState } from "react";
import {
    BREAKAWAY_THEME_KEY,
    LEGACY_THEME_KEY,
} from "../../hooks/useBreakawaySettings.ts";
import type { ThemeId } from "../../i18n/types.ts";
import { useTranslation } from "../../i18n/useTranslation.ts";
import { isIOSDevice } from "../../utils/isIOSDevice.ts";
import styles from "./ThemeSelector.module.css";

export interface Theme {
    id: ThemeId;
    icon: string;
}

const themes: Theme[] = [
    { id: "light", icon: "☀️" },
    { id: "dark", icon: "🌙" },
    { id: "system", icon: "💻" },
    { id: "neutral", icon: "⚪" },
    { id: "ocean", icon: "🌊" },
    { id: "sunset", icon: "🌅" },
    { id: "ios", icon: "🍎" },
    { id: "ios-light", icon: "☀️" },
    { id: "ios-dark", icon: "🌙" },
    { id: "material", icon: "🔷" },
    { id: "creme", icon: "☕" },
    { id: "pencil", icon: "✏️" },
    { id: "seasonal", icon: "🌍" },
    { id: "lightblue", icon: "❄️" },
    { id: "brightblue", icon: "❅" },
    { id: "book", icon: "📖" },
];

const DEFAULT_THEME: ThemeId = "light";

function getSystemResolvedTheme(): "light" | "dark" {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return "light";
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function isBreakawayThemeMode(
    theme: string,
): theme is "light" | "dark" | "system" | "ios" | "ios-light" | "ios-dark" {
    return (
        theme === "light" ||
        theme === "dark" ||
        theme === "system" ||
        theme === "ios" ||
        theme === "ios-light" ||
        theme === "ios-dark"
    );
}

function resolveBreakawayTheme(
    mode: "light" | "dark" | "system" | "ios" | "ios-light" | "ios-dark",
    systemTheme: "light" | "dark",
): "light" | "dark" | "ios" | "ios-dark" {
    if (mode === "system") return systemTheme;
    if (mode === "ios") return systemTheme === "dark" ? "ios-dark" : "ios";
    if (mode === "ios-light") return "ios";
    if (mode === "ios-dark") return "ios-dark";
    return mode;
}

function readInitialTheme(): ThemeId {
    try {
        const savedLegacy = localStorage.getItem(LEGACY_THEME_KEY);
        if (
            savedLegacy &&
            !isBreakawayThemeMode(savedLegacy) &&
            themes.some((item) => item.id === savedLegacy)
        ) {
            return savedLegacy as ThemeId;
        }
        const savedBreakaway = localStorage.getItem(BREAKAWAY_THEME_KEY);
        if (savedBreakaway && isBreakawayThemeMode(savedBreakaway)) {
            return savedBreakaway;
        }
        if (
            savedLegacy === "light" ||
            savedLegacy === "dark" ||
            savedLegacy === "ios" ||
            savedLegacy === "ios-light" ||
            savedLegacy === "ios-dark"
        ) {
            return savedLegacy;
        }
        return isIOSDevice() ? "ios" : DEFAULT_THEME;
    } catch (error) {
        console.error("Failed to read theme from localStorage:", error);
        return isIOSDevice() ? "ios" : DEFAULT_THEME;
    }
}

/**
 * Self-contained theme selector component that manages theme state,
 * localStorage persistence (aligned with breakaway_theme), and DOM updates.
 */
export const ThemeSelector: React.FC = () => {
    const { t } = useTranslation();
    const [currentTheme, setCurrentTheme] = useState<ThemeId>(readInitialTheme);
    const [systemTheme, setSystemTheme] = useState<"light" | "dark">(getSystemResolvedTheme);

    useEffect(() => {
        if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
            return;
        }
        const media = window.matchMedia("(prefers-color-scheme: dark)");
        const handleChange = () => {
            setSystemTheme(media.matches ? "dark" : "light");
        };
        handleChange();

        if (typeof media.addEventListener === "function") {
            media.addEventListener("change", handleChange);
            return () => media.removeEventListener("change", handleChange);
        }
        if (typeof media.addListener === "function") {
            media.addListener(handleChange);
            return () => media.removeListener(handleChange);
        }
    }, []);

    const resolvedDataTheme = isBreakawayThemeMode(currentTheme)
        ? resolveBreakawayTheme(currentTheme, systemTheme)
        : currentTheme;

    useEffect(() => {
        document.documentElement.setAttribute("data-theme", resolvedDataTheme);
    }, [resolvedDataTheme]);

    const handleThemeChange = (newTheme: string) => {
        if (!themes.some((item) => item.id === newTheme)) return;
        const typedTheme = newTheme as ThemeId;
        setCurrentTheme(typedTheme);

        try {
            if (isBreakawayThemeMode(typedTheme)) {
                localStorage.setItem(BREAKAWAY_THEME_KEY, typedTheme);
                const resolved = resolveBreakawayTheme(typedTheme, getSystemResolvedTheme());
                localStorage.setItem(LEGACY_THEME_KEY, resolved);
            } else {
                localStorage.setItem(LEGACY_THEME_KEY, typedTheme);
            }
        } catch (error) {
            console.error("Failed to save theme to localStorage:", error);
        }
    };

    return (
        <div className={styles.themeSelector}>
            <label htmlFor="theme-select" className={styles.label}>
                <span className={styles.labelText}>{t.themeSelector.label}</span>
            </label>
            <select
                id="theme-select"
                value={currentTheme}
                onChange={(e) => handleThemeChange(e.target.value)}
                className={styles.select}
                aria-label={t.themeSelector.ariaLabel}
            >
                {themes.map((theme) => (
                    <option key={theme.id} value={theme.id}>
                        {theme.icon} {t.themeSelector.themes[theme.id]}
                    </option>
                ))}
            </select>
        </div>
    );
};

export default ThemeSelector;
