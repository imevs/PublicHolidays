import React from "react";
import { useInRouterContext, useNavigate } from "react-router";
import { APP_BASE_NAME } from "../../consts.ts";
import type { CountryCode } from "../../data/countryNames.ts";

export interface CountryDetailsLinkProps {
    countryCode: CountryCode;
    countryName: string;
    ariaLabel: string;
    className?: string;
    year?: number;
    onSelectCountry?: (countryCode: CountryCode) => void;
}

/**
 * Builds a Breaks view URL preserving existing hash parameters while setting `mode=breaks`,
 * `country=<countryCode>`, and `date=<year>-01-01` when `year` is specified and differs from any existing date.
 */
export function buildCountryBreaksHref(
    countryCode: CountryCode,
    year?: number,
    currentHash = "",
): string {
    const params = new URLSearchParams(currentHash.replace(/^#/, ""));
    params.set("mode", "breaks");
    params.set("country", countryCode);
    if (typeof year === "number" && Number.isInteger(year)) {
        const existingDate = params.get("date") ?? "";
        if (!existingDate.startsWith(`${year}-`)) {
            params.set("date", `${year}-01-01`);
        }
    }
    return `/${APP_BASE_NAME}/Holidays#${decodeURIComponent(params.toString())}`;
}

function handleCountryLinkClick(
    e: React.MouseEvent<HTMLAnchorElement>,
    countryCode: CountryCode,
    year: number | undefined,
    onSelectCountry: ((countryCode: CountryCode) => void) | undefined,
    navigate: ((to: string) => void) | null,
): void {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
        return;
    }
    e.preventDefault();
    sessionStorage.setItem("skipMonthScroll", "1");
    if (onSelectCountry) {
        onSelectCountry(countryCode);
        return;
    }
    const currentHash = typeof window !== "undefined" ? window.location.hash : "";
    const nextHref = buildCountryBreaksHref(countryCode, year, currentHash);
    const hashIdx = nextHref.indexOf("#");
    if (hashIdx >= 0 && typeof window !== "undefined") {
        window.location.hash = nextHref.slice(hashIdx);
    }
    if (navigate) {
        navigate(nextHref);
    }
}

const RouterCountryDetailsLink: React.FC<CountryDetailsLinkProps> = ({
    countryCode,
    countryName,
    ariaLabel,
    className,
    year,
    onSelectCountry,
}) => {
    const navigate = useNavigate();
    const hash = typeof window !== "undefined" ? window.location.hash : "";
    const target = buildCountryBreaksHref(countryCode, year, hash);

    return (
        <a
            href={target}
            className={className}
            aria-label={ariaLabel}
            title={ariaLabel}
            onClick={(e) => handleCountryLinkClick(e, countryCode, year, onSelectCountry, navigate)}
        >
            {countryName}
        </a>
    );
};

/**
 * Link to open a country's Breaks view using the provided callback or Breaks URL hash navigation.
 */
export const CountryDetailsLink: React.FC<CountryDetailsLinkProps> = (props) => {
    const inRouter = typeof useInRouterContext === "function" ? useInRouterContext() : false;
    if (inRouter) {
        return <RouterCountryDetailsLink {...props} />;
    }
    const hash = typeof window !== "undefined" ? window.location.hash : "";
    const target = buildCountryBreaksHref(props.countryCode, props.year, hash);
    return (
        <a
            href={target}
            className={props.className}
            aria-label={props.ariaLabel}
            title={props.ariaLabel}
            onClick={(e) =>
                handleCountryLinkClick(e, props.countryCode, props.year, props.onSelectCountry, null)
            }
        >
            {props.countryName}
        </a>
    );
};
