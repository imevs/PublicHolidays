import type { CountryCode } from "./countryNames.ts";

export const SCHOOL_HOLIDAY_COUNTRIES_BY_YEAR: Readonly<Record<number, readonly CountryCode[]>> = {
    2025: [
        "AD", "AL", "BE", "BG", "BY", "CY", "DK", "EE", "FI", "GB", "GR",
        "HR", "HU", "IE", "IS", "LI", "LT", "LU", "LV", "MC", "MD", "ME",
        "MK", "MT", "NO", "PT", "RO", "RS", "RU", "SE", "UA",
    ],
    2026: [
        "AD", "AL", "BA", "BE", "BG", "BY", "CY", "DK", "EE", "FI", "GB",
        "GR", "HR", "HU", "IE", "IS", "LI", "LT", "LU", "LV", "MC", "MD",
        "ME", "MK", "MT", "NO", "PT", "RO", "RS", "RU", "SE", "UA",
    ],
    2027: [
        "AD", "AL", "BA", "BE", "CY", "DK", "EE", "FI", "GB", "GR", "HU",
        "IE", "IS", "LI", "LT", "LU", "LV", "ME", "MK", "NO", "PT", "RO",
        "RU", "SE", "UA",
    ],
    2028: ["BE", "GB"],
    2029: ["BE"],
};

const byYearSets = new Map<number, ReadonlySet<CountryCode>>();
const allYearsMutable = new Set<CountryCode>();

for (const [yearKey, codes] of Object.entries(SCHOOL_HOLIDAY_COUNTRIES_BY_YEAR)) {
    const yearNum = Number(yearKey);
    byYearSets.set(yearNum, new Set<CountryCode>(codes));
    for (const code of codes) {
        allYearsMutable.add(code);
    }
}

export const SCHOOL_HOLIDAY_COUNTRIES: ReadonlySet<CountryCode> = allYearsMutable;

export function hasSchoolHolidayData(code: CountryCode, year?: number): boolean {
    if (year !== undefined) {
        return byYearSets.get(year)?.has(code) ?? false;
    }
    return SCHOOL_HOLIDAY_COUNTRIES.has(code);
}
