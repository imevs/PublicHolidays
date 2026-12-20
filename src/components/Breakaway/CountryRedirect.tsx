import React, { useEffect } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { APP_BASE_NAME } from "../../consts.ts";
import { countryNames, type CountryCode } from "../../data/countryNames.ts";
import { isAllowedCountry } from "../../data/holidays_v2/continents/index.ts";
import { buildCountryBreaksHref } from "./buildCountryBreaksHref.ts";

/**
 * Redirects legacy `/Country/:countryCode` URLs to the Breaks view with the corresponding country filter.
 */
export const CountryRedirect: React.FC = () => {
    const { countryCode } = useParams<{ countryCode: string }>();
    const [searchParams] = useSearchParams();
    const location = useLocation();
    const navigate = useNavigate();

    const normalized = (countryCode ?? "").trim().toUpperCase();
    const isValid =
        Boolean(normalized) &&
        Object.prototype.hasOwnProperty.call(countryNames, normalized) &&
        isAllowedCountry(normalized as CountryCode);

    const rawYear = searchParams.get("year");
    const parsedYear =
        rawYear && /^\d{4}$/.test(rawYear.trim()) ? Number(rawYear.trim()) : undefined;

    const currentHash =
        location.hash || (typeof window !== "undefined" ? window.location.hash : "");

    let target: string;
    if (isValid) {
        target = buildCountryBreaksHref(normalized as CountryCode, parsedYear, currentHash);
    } else {
        const params = new URLSearchParams(currentHash.replace(/^#/, ""));
        params.set("mode", "breaks");
        params.delete("country");
        if (typeof parsedYear === "number" && Number.isInteger(parsedYear)) {
            const existingDate = params.get("date") ?? "";
            if (!existingDate.startsWith(`${parsedYear}-`)) {
                params.set("date", `${parsedYear}-01-01`);
            }
        }
        target = `/${APP_BASE_NAME}/Holidays#${decodeURIComponent(params.toString())}`;
    }

    useEffect(() => {
        sessionStorage.setItem("skipMonthScroll", "1");
        const hashIdx = target.indexOf("#");
        if (hashIdx >= 0 && typeof window !== "undefined") {
            window.location.hash = target.slice(hashIdx);
        }
        navigate(target, { replace: true });
    }, [navigate, target]);

    return null;
};
