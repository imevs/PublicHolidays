import { useEffect, useState } from "react";

const MOBILE_VIEWPORT_QUERY = "(max-width: 768px), (orientation: landscape) and (max-height: 540px)";

function getIsMobileViewport(): boolean {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return false;
    }
    return Boolean(window.matchMedia(MOBILE_VIEWPORT_QUERY)?.matches);
}

export function useIsMobileViewport(): boolean {
    const [isMobile, setIsMobile] = useState<boolean>(getIsMobileViewport);

    useEffect(() => {
        if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
            return;
        }
        const mql = window.matchMedia(MOBILE_VIEWPORT_QUERY);
        if (!mql) {
            return;
        }
        setIsMobile(Boolean(mql.matches));

        const handleChange = (event: MediaQueryListEvent) => {
            setIsMobile(event.matches);
        };

        if (typeof mql.addEventListener === "function") {
            mql.addEventListener("change", handleChange);
            return () => {
                mql.removeEventListener("change", handleChange);
            };
        }

        if (typeof mql.addListener === "function") {
            mql.addListener(handleChange);
            return () => {
                mql.removeListener(handleChange);
            };
        }
    }, []);

    return isMobile;
}
