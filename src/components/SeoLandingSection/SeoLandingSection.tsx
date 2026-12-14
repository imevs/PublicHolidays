import React from "react";
import { useInRouterContext, useNavigate } from "react-router";
import { APP_BASE_NAME } from "../../consts.ts";
import { useTranslation } from "../../i18n/useTranslation.ts";
import { ALLOW_CUSTOMIZATION, EUROPE_ONLY, IS_FREE, MAX_COUNTRIES } from "../../config/edition.ts";
import { isAllowedCountry } from "../../data/holidays_v2/continents/index.ts";
import type { CountryCode } from "../../data/countryNames.ts";
import styles from "./SeoLandingSection.module.css";

interface SeoLandingSectionProps {
    activeRoute: "Holidays" | "EditEvents" | "Country";
    onHighlightLongHolidays?: () => void;
    onPresetClick?: (nextHash: string) => void;
}

interface PresetConfig {
    key: "baltic" | "dach" | "ukUsCa" | "nordic" | "westernEurope" | "southernEurope" | "asiaPacific";
    countries: string;
}

const PRESETS: readonly PresetConfig[] = [
    { key: "baltic", countries: "LV,EE,LT" },
    { key: "dach", countries: "DE,AT,CH" },
    { key: "ukUsCa", countries: "GB,US,CA" },
    { key: "nordic", countries: "SE,NO,FI,DK,IS" },
    { key: "westernEurope", countries: "FR,DE,NL,BE,LU" },
    { key: "southernEurope", countries: "ES,IT,PT,GR" },
    { key: "asiaPacific", countries: "JP,KR,AU,NZ,IN" },
];

function useOptionalNavigate(): ((to: string) => void) | null {
    const inRouter = typeof useInRouterContext === "function" ? useInRouterContext() : false;
    try {
        const nav = useNavigate();
        return nav;
    } catch {
        return inRouter ? null : null;
    }
}

export const SeoLandingSection: React.FC<SeoLandingSectionProps> = ({
    activeRoute,
    onHighlightLongHolidays,
    onPresetClick,
}) => {
    const { t } = useTranslation();
    const navigate = useOptionalNavigate();
    const seo = t.seoLanding;

    const features = [
        {
            key: "multiCountry",
            title: seo.features.multiCountryTitle,
            desc: IS_FREE ? seo.features.multiCountryDescFree : seo.features.multiCountryDesc,
        },
        {
            key: "longWeekends",
            title: seo.features.longWeekendsTitle,
            desc: seo.features.longWeekendsDesc,
        },
        {
            key: "printableExport",
            title: IS_FREE ? seo.features.printableExportTitleFree : seo.features.printableExportTitle,
            desc: IS_FREE ? seo.features.printableExportDescFree : seo.features.printableExportDesc,
        },
        ...(ALLOW_CUSTOMIZATION
            ? [
                {
                    key: "customBuilder",
                    title: seo.features.customBuilderTitle,
                    desc: seo.features.customBuilderDesc,
                },
            ]
            : []),
    ];

    const presets = (
        EUROPE_ONLY
            ? PRESETS.filter((preset) =>
                preset.countries.split(",").every((code) => isAllowedCountry(code as CountryCode))
            )
            : PRESETS
    ).map((preset) => {
        if (MAX_COUNTRIES === null) return preset;
        const limited = preset.countries.split(",").slice(0, MAX_COUNTRIES).join(",");
        return { ...preset, countries: limited };
    });

    const faqs = [
        {
            question: seo.faqs.compareQuestion,
            answer: IS_FREE ? seo.faqs.compareAnswerFree : seo.faqs.compareAnswer,
        },
        {
            question: seo.faqs.longWeekendsQuestion,
            answer: seo.faqs.longWeekendsAnswer,
        },
        {
            question: IS_FREE ? seo.faqs.exportPrintQuestionFree : seo.faqs.exportPrintQuestion,
            answer: IS_FREE ? seo.faqs.exportPrintAnswerFree : seo.faqs.exportPrintAnswer,
        },
        ...(ALLOW_CUSTOMIZATION
            ? [
                {
                    question: seo.faqs.customCalendarQuestion,
                    answer: seo.faqs.customCalendarAnswer,
                },
            ]
            : []),
    ];

    const handlePresetClick = (e: React.MouseEvent<HTMLAnchorElement>, countries: string) => {
        e.preventDefault();
        const params = new URLSearchParams(window.location.hash.replace("#", ""));
        params.set("countries", countries);
        const nextHash = decodeURIComponent(params.toString());

        sessionStorage.setItem("skipMonthScroll", "1");
        if (onPresetClick) {
            onPresetClick(nextHash);
            return;
        }
        if (activeRoute !== "Holidays") {
            const target = `/${APP_BASE_NAME}/Holidays#${nextHash}`;
            if (navigate) {
                navigate(target);
            } else {
                window.location.assign(target);
            }
        } else {
            window.location.hash = nextHash;
        }
    };

    const handleLongWeekendsClick = () => {
        if (onHighlightLongHolidays) {
            onHighlightLongHolidays();
            return;
        }
        if (activeRoute !== "Holidays") {
            sessionStorage.setItem("enableLongHolidays", "1");
            const target = `/${APP_BASE_NAME}/Holidays${window.location.hash}`;
            if (navigate) {
                navigate(target);
            } else {
                window.location.assign(target);
            }
        }
    };

    if (activeRoute === "Country") {
        return null;
    }

    return (
        <section className={styles.seoSection} aria-label={seo.sectionAriaLabel}>
            <div className={styles.sectionInner}>
                <div>
                    <h2 className={styles.sectionHeading}>{seo.featuresHeading}</h2>
                    <div className={styles.featuresGrid}>
                        {features.map((feature) => (
                            <article key={feature.key} className={styles.featureCard}>
                                <h3 className={styles.featureTitle}>{feature.title}</h3>
                                <p className={styles.featureDesc}>{feature.desc}</p>
                                {feature.key === "longWeekends" && (
                                    <button
                                        type="button"
                                        className={styles.featureActionButton}
                                        onClick={handleLongWeekendsClick}
                                    >
                                        {t.countryFilter.highlightLongHolidays}
                                    </button>
                                )}
                            </article>
                        ))}
                    </div>
                </div>

                <div>
                    <h3 className={styles.subHeading}>{seo.presetsHeading}</h3>
                    <p className={styles.presetsDesc}>{seo.presetsDesc}</p>
                    <div className={styles.presetsList}>
                        {presets.map((preset) => (
                            <a
                                key={preset.key}
                                href={`/${APP_BASE_NAME}/Holidays#countries=${preset.countries}`}
                                className={styles.presetPill}
                                onClick={(e) => handlePresetClick(e, preset.countries)}
                            >
                                <span>{seo.presets[preset.key]}</span>
                                <span className={styles.presetCodes}>{preset.countries}</span>
                            </a>
                        ))}
                    </div>
                </div>

                <div>
                    <h3 className={styles.subHeading}>{seo.faqHeading}</h3>
                    <div className={styles.faqList}>
                        {faqs.map((faq) => (
                            <details key={faq.question} className={styles.faqItem}>
                                <summary className={styles.faqQuestion}>{faq.question}</summary>
                                <p className={styles.faqAnswer}>{faq.answer}</p>
                            </details>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
};
