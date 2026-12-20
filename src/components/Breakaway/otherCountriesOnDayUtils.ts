import type { CountryCode } from "../../data/countryNames.ts";
import {
    COUNTRY_TO_CONTINENT,
    getContinentCacheKey,
    type ContinentId,
} from "../../data/holidays_v2/continents/index.ts";
import { getLocalizedHolidayName } from "../../i18n/holidayNames.ts";
import { getLocalizedCountryName } from "../../i18n/locales/index.ts";
import type { LanguageCode } from "../../i18n/types.ts";
import type { CalendarEvent, HolidayWithCountry } from "../../types/index.ts";
import type { DateString } from "../../utils/UTCDate.ts";

export const ALL_CONTINENTS: readonly ContinentId[] = [
    "europe",
    "northAmerica",
    "asia",
    "southAmerica",
    "oceania",
];

export interface OtherCountryHolidayEntry {
    countryCode: CountryCode;
    holidayNames: string[];
    isRegionalOnly: boolean;
    subregions: string[];
}

export interface OtherCountriesOnDayResult {
    publicHolidays: OtherCountryHolidayEntry[];
    schoolHolidays: OtherCountryHolidayEntry[];
}

export function isContinentLoaded(
    continentId: ContinentId,
    loadedContinents: ReadonlySet<string>,
    year: number,
): boolean {
    if (continentId === "europe" && loadedContinents.has("europe-all")) {
        return true;
    }
    return loadedContinents.has(getContinentCacheKey(continentId, year));
}

export function inferLoadedContinents(
    holidaysData: readonly CalendarEvent[],
    selectedCountries: readonly CountryCode[],
    year: number,
): Set<string> {
    const loaded = new Set<string>();
    for (const ev of holidaysData) {
        if (ev.kind !== "publicHoliday") continue;
        const continent = COUNTRY_TO_CONTINENT[ev.countryCode];
        if (continent) {
            loaded.add(getContinentCacheKey(continent, year));
        }
    }
    for (const cc of selectedCountries) {
        const continent = COUNTRY_TO_CONTINENT[cc];
        if (continent) {
            loaded.add(getContinentCacheKey(continent, year));
        }
    }
    return loaded;
}

export function getSelectedContinents(
    selectedCountries: readonly CountryCode[],
    primaryCountry: CountryCode,
): ContinentId[] {
    const result: ContinentId[] = [];
    const seen = new Set<ContinentId>();
    const primaryContinent = COUNTRY_TO_CONTINENT[primaryCountry];

    if (
        primaryContinent &&
        selectedCountries.some((cc) => COUNTRY_TO_CONTINENT[cc] === primaryContinent)
    ) {
        seen.add(primaryContinent);
        result.push(primaryContinent);
    }

    for (const cc of selectedCountries) {
        const continent = COUNTRY_TO_CONTINENT[cc];
        if (continent && !seen.has(continent)) {
            seen.add(continent);
            result.push(continent);
        }
    }

    return result;
}

function isSchoolEvent(ev: HolidayWithCountry): boolean {
    return ev.type?.some((tp) => tp.includes("School")) === true;
}

function groupBucketEvents(
    events: readonly HolidayWithCountry[],
    language: LanguageCode,
    resolveCountryName: (cc: CountryCode) => string,
): OtherCountryHolidayEntry[] {
    const byCountry = new Map<CountryCode, HolidayWithCountry[]>();

    for (const ev of events) {
        let list = byCountry.get(ev.countryCode);
        if (!list) {
            list = [];
            byCountry.set(ev.countryCode, list);
        }
        list.push(ev);
    }

    const entries: OtherCountryHolidayEntry[] = [];
    for (const [countryCode, countryEvents] of byCountry.entries()) {
        const holidayNames: string[] = [];
        const seenNames = new Set<string>();
        const subregionSet = new Set<string>();
        let allRegional = true;

        for (const ev of countryEvents) {
            const localized = getLocalizedHolidayName(ev.name, countryCode, language);
            if (!seenNames.has(localized)) {
                seenNames.add(localized);
                holidayNames.push(localized);
            }

            const sub = ev.subregion?.trim() ?? "";
            if (!sub || sub === "ALL") {
                allRegional = false;
            } else {
                subregionSet.add(sub);
            }
        }

        entries.push({
            countryCode,
            holidayNames,
            isRegionalOnly: allRegional,
            subregions: allRegional ? Array.from(subregionSet) : [],
        });
    }

    entries.sort((a, b) => {
        if (a.isRegionalOnly !== b.isRegionalOnly) {
            return a.isRegionalOnly ? 1 : -1;
        }
        return resolveCountryName(a.countryCode).localeCompare(
            resolveCountryName(b.countryCode),
        );
    });

    return entries;
}

export function getOtherCountriesForContinentOnDate(
    dateStr: DateString,
    continentId: ContinentId,
    holidaysData: readonly CalendarEvent[],
    selectedCountries: readonly CountryCode[],
    showSchoolHolidays: boolean,
    language: LanguageCode,
    getCountryName?: (code: CountryCode) => string,
): OtherCountriesOnDayResult {
    const selectedSet = new Set<CountryCode>(selectedCountries);
    const resolveCountryName =
        getCountryName ?? ((code: CountryCode) => getLocalizedCountryName(code, language));

    const publicEvents: HolidayWithCountry[] = [];
    const schoolEvents: HolidayWithCountry[] = [];

    for (const ev of holidaysData) {
        if (ev.kind !== "publicHoliday") continue;
        if (ev.date !== dateStr) continue;
        if (selectedSet.has(ev.countryCode)) continue;
        if (COUNTRY_TO_CONTINENT[ev.countryCode] !== continentId) continue;

        if (isSchoolEvent(ev)) {
            if (showSchoolHolidays) {
                schoolEvents.push(ev);
            }
        } else {
            publicEvents.push(ev);
        }
    }

    return {
        publicHolidays: groupBucketEvents(publicEvents, language, resolveCountryName),
        schoolHolidays: showSchoolHolidays
            ? groupBucketEvents(schoolEvents, language, resolveCountryName)
            : [],
    };
}
