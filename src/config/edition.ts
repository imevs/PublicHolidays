export type AppEdition = "free" | "extended";

const buildTimeEdition = typeof __APP_EDITION__ !== "undefined" ? __APP_EDITION__ : undefined;
const runtimeEnvEdition = (globalThis as { process?: { env?: { APP_EDITION?: string } } }).process?.env?.APP_EDITION;

export const APP_EDITION: AppEdition =
    buildTimeEdition ?? (runtimeEnvEdition === "extended" ? "extended" : "free");

export const IS_FREE = APP_EDITION === "free";
export const IS_EXTENDED = APP_EDITION === "extended";

export const ALLOW_CUSTOMIZATION = IS_EXTENDED;
export const MAX_COUNTRIES: number | null = IS_FREE ? 4 : null;
export const ALLOW_COUNTRY_VIEW = IS_EXTENDED;
export const EUROPE_ONLY = IS_FREE;
export const ALLOW_SUBSCRIBE = IS_EXTENDED;
export const ALLOW_ICS_DOWNLOAD = IS_EXTENDED;
export const ALLOW_PNG_EXPORT = IS_EXTENDED;
