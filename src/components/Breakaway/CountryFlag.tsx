import React, { useId } from "react";
import { countryNames, type CountryCode } from "../../data/countryNames.ts";
import { getFlagEmoji } from "../../utils/countryFlags.ts";
import styles from "./CountryFlag.module.css";

export interface CountryFlagProps {
    countryCode: CountryCode | string;
    size?: number;
    className?: string;
    title?: string;
    decorative?: boolean;
}

type SvgFlagRenderer = () => React.ReactNode;

const SVG_FLAGS: Record<string, SvgFlagRenderer> = {
    DE: () => (
        <>
            <rect width="24" height="8" y="0" fill="#111111" />
            <rect width="24" height="8" y="8" fill="#DD0000" />
            <rect width="24" height="8" y="16" fill="#FFCE00" />
        </>
    ),
    FR: () => (
        <>
            <rect width="8" height="24" x="0" fill="#0055A4" />
            <rect width="8" height="24" x="8" fill="#FFFFFF" />
            <rect width="8" height="24" x="16" fill="#EF4135" />
        </>
    ),
    ES: () => (
        <>
            <rect width="24" height="6" y="0" fill="#AA151B" />
            <rect width="24" height="12" y="6" fill="#F1BF00" />
            <rect width="24" height="6" y="18" fill="#AA151B" />
        </>
    ),
    GB: () => (
        <>
            <rect width="24" height="24" fill="#012169" />
            <path d="M0 0 L24 24 M24 0 L0 24" stroke="#FFFFFF" strokeWidth="4.6" />
            <path d="M0 0 L24 24 M24 0 L0 24" stroke="#C8102E" strokeWidth="2.2" />
            <path d="M12 0 V24 M0 12 H24" stroke="#FFFFFF" strokeWidth="6.8" />
            <path d="M12 0 V24 M0 12 H24" stroke="#C8102E" strokeWidth="4" />
        </>
    ),
    IT: () => (
        <>
            <rect width="8" height="24" x="0" fill="#009246" />
            <rect width="8" height="24" x="8" fill="#FFFFFF" />
            <rect width="8" height="24" x="16" fill="#CE2B37" />
        </>
    ),
    NL: () => (
        <>
            <rect width="24" height="8" y="0" fill="#AE1C28" />
            <rect width="24" height="8" y="8" fill="#FFFFFF" />
            <rect width="24" height="8" y="16" fill="#21468B" />
        </>
    ),
    CH: () => (
        <>
            <rect width="24" height="24" fill="#D52B1E" />
            <rect x="9.5" y="5" width="5" height="14" fill="#FFFFFF" />
            <rect x="5" y="9.5" width="14" height="5" fill="#FFFFFF" />
        </>
    ),
    LV: () => (
        <>
            <rect width="24" height="24" fill="#9E3039" />
            <rect width="24" height="4.8" y="9.6" fill="#FFFFFF" />
        </>
    ),
    AT: () => (
        <>
            <rect width="24" height="8" y="0" fill="#ED2939" />
            <rect width="24" height="8" y="8" fill="#FFFFFF" />
            <rect width="24" height="8" y="16" fill="#ED2939" />
        </>
    ),
    PL: () => (
        <>
            <rect width="24" height="12" y="0" fill="#FFFFFF" />
            <rect width="24" height="12" y="12" fill="#DC143C" />
        </>
    ),
    SE: () => (
        <>
            <rect width="24" height="24" fill="#006AA7" />
            <rect x="7" y="0" width="4" height="24" fill="#FECC02" />
            <rect x="0" y="10" width="24" height="4" fill="#FECC02" />
        </>
    ),
    NO: () => (
        <>
            <rect width="24" height="24" fill="#BA0C2F" />
            <rect x="6.5" y="0" width="5" height="24" fill="#FFFFFF" />
            <rect x="0" y="9.5" width="24" height="5" fill="#FFFFFF" />
            <rect x="7.75" y="0" width="2.5" height="24" fill="#00205B" />
            <rect x="0" y="10.75" width="24" height="2.5" fill="#00205B" />
        </>
    ),
    DK: () => (
        <>
            <rect width="24" height="24" fill="#C60C30" />
            <rect x="7" y="0" width="3.5" height="24" fill="#FFFFFF" />
            <rect x="0" y="10.25" width="24" height="3.5" fill="#FFFFFF" />
        </>
    ),
    FI: () => (
        <>
            <rect width="24" height="24" fill="#FFFFFF" />
            <rect x="6.8" y="0" width="4.4" height="24" fill="#003580" />
            <rect x="0" y="9.8" width="24" height="4.4" fill="#003580" />
        </>
    ),
    BE: () => (
        <>
            <rect width="8" height="24" x="0" fill="#111111" />
            <rect width="8" height="24" x="8" fill="#FDDA24" />
            <rect width="8" height="24" x="16" fill="#EF3340" />
        </>
    ),
    PT: () => (
        <>
            <rect width="9.6" height="24" x="0" fill="#006600" />
            <rect width="14.4" height="24" x="9.6" fill="#FF0000" />
            <circle cx="9.6" cy="12" r="3.6" fill="#FFCC00" />
            <circle cx="9.6" cy="12" r="2.1" fill="#003399" />
        </>
    ),
    IE: () => (
        <>
            <rect width="8" height="24" x="0" fill="#169B62" />
            <rect width="8" height="24" x="8" fill="#FFFFFF" />
            <rect width="8" height="24" x="16" fill="#FF883E" />
        </>
    ),
    CZ: () => (
        <>
            <rect width="24" height="12" y="0" fill="#FFFFFF" />
            <rect width="24" height="12" y="12" fill="#D7141A" />
            <polygon points="0,0 12,12 0,24" fill="#11457E" />
        </>
    ),
    UA: () => (
        <>
            <rect width="24" height="12" y="0" fill="#005BBB" />
            <rect width="24" height="12" y="12" fill="#FFD500" />
        </>
    ),
    US: () => (
        <>
            <rect width="24" height="24" fill="#FFFFFF" />
            <rect width="24" height="2.6" y="0" fill="#B22234" />
            <rect width="24" height="2.6" y="5.2" fill="#B22234" />
            <rect width="24" height="2.6" y="10.4" fill="#B22234" />
            <rect width="24" height="2.6" y="15.6" fill="#B22234" />
            <rect width="24" height="3.2" y="20.8" fill="#B22234" />
            <rect width="11.5" height="13" x="0" y="0" fill="#3C3B6E" />
            <circle cx="3.5" cy="3.5" r="0.9" fill="#FFFFFF" />
            <circle cx="7.5" cy="3.5" r="0.9" fill="#FFFFFF" />
            <circle cx="5.5" cy="6.5" r="0.9" fill="#FFFFFF" />
            <circle cx="3.5" cy="9.5" r="0.9" fill="#FFFFFF" />
            <circle cx="7.5" cy="9.5" r="0.9" fill="#FFFFFF" />
        </>
    ),
    LT: () => (
        <>
            <rect width="24" height="8" y="0" fill="#FDB913" />
            <rect width="24" height="8" y="8" fill="#006A44" />
            <rect width="24" height="8" y="16" fill="#C1272D" />
        </>
    ),
    EE: () => (
        <>
            <rect width="24" height="8" y="0" fill="#0072CE" />
            <rect width="24" height="8" y="8" fill="#111111" />
            <rect width="24" height="8" y="16" fill="#FFFFFF" />
        </>
    ),
    LU: () => (
        <>
            <rect width="24" height="8" y="0" fill="#EA141D" />
            <rect width="24" height="8" y="8" fill="#FFFFFF" />
            <rect width="24" height="8" y="16" fill="#51ADDA" />
        </>
    ),
    HU: () => (
        <>
            <rect width="24" height="8" y="0" fill="#CE2939" />
            <rect width="24" height="8" y="8" fill="#FFFFFF" />
            <rect width="24" height="8" y="16" fill="#477050" />
        </>
    ),
    RO: () => (
        <>
            <rect width="8" height="24" x="0" fill="#002B7F" />
            <rect width="8" height="24" x="8" fill="#FCD116" />
            <rect width="8" height="24" x="16" fill="#CE1126" />
        </>
    ),
    BG: () => (
        <>
            <rect width="24" height="8" y="0" fill="#FFFFFF" />
            <rect width="24" height="8" y="8" fill="#00966E" />
            <rect width="24" height="8" y="16" fill="#D62612" />
        </>
    ),
    IS: () => (
        <>
            <rect width="24" height="24" fill="#02529C" />
            <rect x="6.5" y="0" width="5" height="24" fill="#FFFFFF" />
            <rect x="0" y="9.5" width="24" height="5" fill="#FFFFFF" />
            <rect x="7.75" y="0" width="2.5" height="24" fill="#DC1E35" />
            <rect x="0" y="10.75" width="24" height="2.5" fill="#DC1E35" />
        </>
    ),
    GR: () => (
        <>
            <rect width="24" height="24" fill="#0D5EAF" />
            <rect width="24" height="2.6" y="2.7" fill="#FFFFFF" />
            <rect width="24" height="2.6" y="8.1" fill="#FFFFFF" />
            <rect width="24" height="2.6" y="13.5" fill="#FFFFFF" />
            <rect width="24" height="2.6" y="18.9" fill="#FFFFFF" />
            <rect width="11.5" height="11.5" x="0" y="0" fill="#0D5EAF" />
            <rect width="2.6" height="11.5" x="4.45" y="0" fill="#FFFFFF" />
            <rect width="11.5" height="2.6" x="0" y="4.45" fill="#FFFFFF" />
        </>
    ),
    JP: () => (
        <>
            <rect width="24" height="24" fill="#FFFFFF" />
            <circle cx="12" cy="12" r="5.5" fill="#BC002D" />
        </>
    ),
    CA: () => (
        <>
            <rect width="6" height="24" x="0" fill="#D80621" />
            <rect width="12" height="24" x="6" fill="#FFFFFF" />
            <rect width="6" height="24" x="18" fill="#D80621" />
            <path d="M12 6.2 L13.4 9.5 L16.2 8.7 L14.8 11.7 L16.6 12.8 L13.6 13.7 L12.7 15.8 L12.5 18 L11.5 18 L11.3 15.8 L10.4 13.7 L7.4 12.8 L9.2 11.7 L7.8 8.7 L10.6 9.5 Z" fill="#D80621" />
        </>
    ),
    RU: () => (
        <>
            <rect width="24" height="8" y="0" fill="#FFFFFF" />
            <rect width="24" height="8" y="8" fill="#0039A6" />
            <rect width="24" height="8" y="16" fill="#D52B1E" />
        </>
    ),
    TR: () => (
        <>
            <rect width="24" height="24" fill="#E30A17" />
            <circle cx="10.2" cy="12" r="5.2" fill="#FFFFFF" />
            <circle cx="11.6" cy="12" r="4.1" fill="#E30A17" />
            <polygon points="15.8,9.8 16.5,11.6 18.4,11.6 16.9,12.7 17.5,14.5 15.8,13.4 14.2,14.5 14.8,12.7 13.3,11.6 15.2,11.6" fill="#FFFFFF" />
        </>
    ),
};

export const CountryFlag: React.FC<CountryFlagProps> = ({
    countryCode,
    size = 16,
    className,
    title,
    decorative = false,
}) => {
    const clipId = useId();
    const upper = countryCode.toUpperCase();
    const countryLabel = title ?? (countryNames[upper as CountryCode] || upper);
    const renderer = SVG_FLAGS[upper];

    if (renderer) {
        return (
            <svg
                viewBox="0 0 24 24"
                width={size}
                height={size}
                className={[styles.flagSvg, className].filter(Boolean).join(" ")}
                style={{ width: size, height: size }}
                role={decorative ? undefined : "img"}
                aria-hidden={decorative ? true : undefined}
                aria-label={decorative ? undefined : countryLabel}
                data-country={upper}
            >
                {!decorative && <title>{countryLabel}</title>}
                <defs>
                    <clipPath id={clipId}>
                        <circle cx="12" cy="12" r="12" />
                    </clipPath>
                </defs>
                <g clipPath={`url(#${clipId})`}>{renderer()}</g>
            </svg>
        );
    }

    const emoji = getFlagEmoji(upper as CountryCode);
    const fontSize = Math.max(8, Math.round(size * 0.7));

    return (
        <span
            className={[styles.flagFallback, className].filter(Boolean).join(" ")}
            style={{ width: size, height: size, fontSize }}
            role={decorative ? undefined : "img"}
            aria-hidden={decorative ? true : undefined}
            aria-label={decorative ? undefined : countryLabel}
            title={decorative ? undefined : countryLabel}
            data-country={upper}
        >
            {emoji || upper}
        </span>
    );
};

export interface FlagStackProps {
    countries: readonly (CountryCode | string)[];
    max?: number;
    size?: number;
    density?: "default" | "compact" | "year";
    className?: string;
}

export const FlagStack: React.FC<FlagStackProps> = ({
    countries,
    max = 2,
    size = 15,
    density = "default",
    className,
}) => {
    if (countries.length === 0) {
        return null;
    }

    const limit = Math.max(1, max);
    const visible = countries.slice(0, limit);
    const overflow = countries.length - visible.length;

    const densityClass =
        density === "compact"
            ? styles.compact
            : density === "year"
                ? styles.yearFlags
                : undefined;

    return (
        <span className={[styles.flagStack, densityClass, className].filter(Boolean).join(" ")}>
            <span className={styles.flagItems}>
                {visible.map((code) => (
                    <CountryFlag
                        key={code}
                        countryCode={code}
                        size={size}
                        decorative
                    />
                ))}
            </span>
            {overflow > 0 && (
                <span className={styles.flagMore} aria-hidden="true">
                    +{overflow}
                </span>
            )}
        </span>
    );
};

export default CountryFlag;
