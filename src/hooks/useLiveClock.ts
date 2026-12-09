import { useEffect, useState } from "react";

export function useLiveClock(intervalMs = 30000): Date {
    const [now, setNow] = useState<Date>(() => new Date());

    useEffect(() => {
        const timerId = window.setInterval(() => {
            setNow(new Date());
        }, intervalMs);
        return () => window.clearInterval(timerId);
    }, [intervalMs]);

    return now;
}
