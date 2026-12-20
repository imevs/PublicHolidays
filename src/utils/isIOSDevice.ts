/**
 * Detects whether the current environment is an iOS / iPadOS device.
 * Handles classic iPhone/iPad/iPod user agents (excluding Windows Phone)
 * as well as iPadOS desktop-mode Safari (`MacIntel` with touch points).
 */
export function isIOSDevice(): boolean {
    if (typeof navigator === "undefined") {
        return false;
    }

    const ua = navigator.userAgent || "";
    if (/iPad|iPhone|iPod/i.test(ua) && !/Windows Phone/i.test(ua)) {
        return true;
    }

    if (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) {
        return true;
    }

    return false;
}
