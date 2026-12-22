import React, { useCallback } from "react";
import { useInRouterContext, useNavigate } from "react-router";
import { APP_BASE_NAME } from "../../consts.ts";
import { useBreakawaySettings } from "../../hooks/useBreakawaySettings.ts";
import { useTranslation } from "../../i18n/useTranslation.ts";
import { SeoLandingSection } from "../SeoLandingSection/SeoLandingSection.tsx";
import { TopBarLanguageSelector } from "./TopBarLanguageSelector.tsx";
import styles from "./SeoInfoPage.module.css";

export interface SeoInfoPageProps {
    onBack?: () => void;
}

function useOptionalNavigate(): ((to: string) => void) | null {
    const inRouter = typeof useInRouterContext === "function" ? useInRouterContext() : false;
    try {
        const nav = useNavigate();
        return nav;
    } catch {
        return inRouter ? null : null;
    }
}

export const SeoInfoPage: React.FC<SeoInfoPageProps> = ({ onBack }) => {
    const settings = useBreakawaySettings();
    const { t } = useTranslation();
    const navigate = useOptionalNavigate();

    const isDark = settings.resolvedTheme === "dark" || settings.resolvedTheme === "ios-dark";
    const isIOSTheme = settings.resolvedTheme === "ios" || settings.resolvedTheme === "ios-dark";

    const navigateToHolidays = useCallback(
        (hash: string) => {
            const normalizedHash = hash ? (hash.startsWith("#") ? hash : `#${hash}`) : "";
            const target = `/${APP_BASE_NAME}/Holidays${normalizedHash}`;
            sessionStorage.setItem("skipMonthScroll", "1");
            if (navigate) {
                navigate(target);
            } else {
                window.location.assign(target);
            }
        },
        [navigate],
    );

    const handleBack = useCallback(() => {
        if (onBack) {
            onBack();
            return;
        }
        navigateToHolidays(typeof window !== "undefined" ? window.location.hash : "");
    }, [onBack, navigateToHolidays]);

    const handleHighlightLongHolidays = useCallback(() => {
        sessionStorage.setItem("enableLongHolidays", "1");
        if (onBack) {
            onBack();
            return;
        }
        navigateToHolidays(typeof window !== "undefined" ? window.location.hash : "");
    }, [onBack, navigateToHolidays]);

    const handlePresetClick = useCallback(
        (nextHash: string) => {
            if (onBack) {
                window.location.hash = nextHash;
                onBack();
                return;
            }
            navigateToHolidays(nextHash);
        },
        [onBack, navigateToHolidays],
    );

    const handleToggleTheme = () => {
        settings.setThemeMode(
            isIOSTheme ? (isDark ? "ios-light" : "ios-dark") : isDark ? "light" : "dark",
        );
    };

    return (
        <div className={styles.pageShell} data-theme={settings.resolvedTheme}>
            <header className={styles.topbar}>
                <div className={styles.tbLeft}>
                    <button
                        type="button"
                        className={styles.backBtn}
                        onClick={handleBack}
                    >
                        <span className={styles.backArrow} aria-hidden="true">←</span>
                        <span>{t.breakaway.backToCalendar}</span>
                    </button>
                </div>

                <div className={styles.tbCenter}>
                    <span className={styles.brandMark} aria-hidden="true">
                        <i style={{ background: "var(--de)" }} />
                        <i style={{ background: "var(--fr)" }} />
                        <i style={{ background: "var(--es)" }} />
                        <i style={{ background: "var(--uk)" }} />
                    </span>
                    <span className={styles.brandTitle}>Breakaway</span>
                    <span className={styles.aboutPill}>{t.breakaway.aboutFaq}</span>
                </div>

                <div className={styles.tbRight}>
                    <TopBarLanguageSelector variant="desktop" />

                    <button
                        type="button"
                        className={`${styles.tbIconBtn} ${isDark ? styles.active : ""}`}
                        title={isDark ? t.breakaway.switchToLightTheme : t.breakaway.switchToDarkTheme}
                        aria-label={t.breakaway.toggleTheme}
                        onClick={handleToggleTheme}
                    >
                        {isDark ? (
                            <svg
                                width="15"
                                height="15"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                aria-hidden="true"
                            >
                                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                            </svg>
                        ) : (
                            <svg
                                width="15"
                                height="15"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                aria-hidden="true"
                            >
                                <circle cx="12" cy="12" r="4" />
                                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                            </svg>
                        )}
                    </button>
                </div>
            </header>

            <main className={styles.mainContent}>
                <SeoLandingSection
                    activeRoute="Holidays"
                    onHighlightLongHolidays={handleHighlightLongHolidays}
                    onPresetClick={handlePresetClick}
                />
            </main>
        </div>
    );
};

export default SeoInfoPage;
