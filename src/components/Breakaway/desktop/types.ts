import type { CountryCode } from "../../../data/countryNames.ts";
import type { BreakawaySettingsResult } from "../../../hooks/useBreakawaySettings.ts";
import type { CalendarEvent, HolidayWithCountry, OtherEvent } from "../../../types/index.ts";
import type { BreakOpportunity, BreakPlanResult } from "../../../utils/breakPlanner.ts";
import type { DateString, UTCDate } from "../../../utils/UTCDate.ts";

export type DesktopViewMode = "year" | "month" | "breaks";

export interface GroupedDayHoliday {
    key: string;
    name: string;
    displayName: string;
    localNames: string[];
    countryCodes: CountryCode[];
    events: HolidayWithCountry[];
    isSharedByAll: boolean;
}

export interface DayEventsSummary {
    dateStr: DateString;
    publicHolidays: GroupedDayHoliday[];
    rawPublicHolidays: HolidayWithCountry[];
    schoolHolidays: HolidayWithCountry[];
    otherEvents: OtherEvent[];
    activeBreak: BreakOpportunity | null;
}

export interface DesktopWorkspaceProps {
    currentDate: UTCDate;
    viewMode: DesktopViewMode;
    onViewModeChange: (mode: DesktopViewMode, monthIndex?: number) => void;
    onDateChange: (date: UTCDate) => void;
    onNavigateMonth?: (delta: number) => void;
    holidaysData: readonly CalendarEvent[];
    selectedCountries: readonly CountryCode[];
    onToggleCountry: (countryCode: CountryCode) => void;
    settings: BreakawaySettingsResult;
    breakPlan: BreakPlanResult;
    selectedDateStr: DateString;
    onSelectDate: (dateStr: DateString) => void;
    onOpenAddCountry: () => void;
    onOpenSettings?: () => void;
    onOpenSearch: () => void;
}
