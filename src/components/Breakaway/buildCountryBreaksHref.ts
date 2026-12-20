import { APP_BASE_NAME } from "../../consts.ts";
import type { CountryCode } from "../../data/countryNames.ts";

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
