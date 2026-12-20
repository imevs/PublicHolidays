export type AppEdition = "free" | "premium";

const buildTimeEdition = typeof __APP_EDITION__ !== "undefined" ? __APP_EDITION__ : undefined;
const runtimeEnvEdition = (globalThis as { process?: { env?: { APP_EDITION?: string } } }).process?.env?.APP_EDITION;

export const APP_EDITION: AppEdition =
    buildTimeEdition ?? (runtimeEnvEdition === "premium" ? "premium" : "free");

export const IS_FREE = APP_EDITION === "free";
export const IS_PREMIUM = APP_EDITION === "premium";

export const ALLOW_CUSTOMIZATION = IS_PREMIUM;
export const MAX_COUNTRIES: number | null = IS_FREE ? 4 : null;
export const ALLOW_COUNTRY_VIEW = IS_PREMIUM;
export const EUROPE_ONLY = IS_FREE;
export const ALLOW_SUBSCRIBE = IS_PREMIUM;
export const ALLOW_ICS_DOWNLOAD = IS_PREMIUM;
export const ALLOW_PNG_EXPORT = IS_PREMIUM;
export const ALLOW_OTHER_COUNTRIES_ON_DAY = IS_PREMIUM;
