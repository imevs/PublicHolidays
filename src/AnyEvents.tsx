import React, { useCallback, useEffect, useState } from "react";
import { CustomEventsWorkspace, type CustomEventsViewMode } from "./components/Breakaway/CustomEventsWorkspace.tsx";
import { STORAGE_KEY } from "./consts.ts";
import { useBreakawaySettings } from "./hooks/useBreakawaySettings.ts";
import { useCalendar } from "./hooks/useCalendar.ts";
import { useIsMobileViewport } from "./hooks/useIsMobileViewport.ts";
import { useTranslation } from "./i18n/useTranslation.ts";
import { CalendarEvent, type OtherEvent } from "./types/index.ts";
import { doesLineMatchEvent, formatEventLine } from "./utils/customEventDSL.ts";
import { updatePageMetadata } from "./utils/seo.ts";

const defaultData = `
2025-09-10 🎂 Birthday of Joe
2025-09-19 🎂 Birthday of Chuck
2025-09-27 🎂 Birthday of Dima
`;

export const AnyEvents: React.FC = () => {
    const { language, t, format } = useTranslation();
    const isMobile = useIsMobileViewport();
    const settings = useBreakawaySettings([]);
    const [holidaysData, setHolidaysData] = useState<CalendarEvent[]>([]);

    const {
        currentDate,
        mode,
        navigateMonth,
        handleModeChange,
        handleDateChange,
    } = useCalendar(holidaysData);

    const [dataText, setDataText] = useState<string>(() => {
        return localStorage.getItem(STORAGE_KEY) ?? defaultData.trim();
    });

    const year = currentDate.getFullYear();
    const documentTitle = format(t.app.eventsDocumentTitle, { year });
    const description = format(t.app.eventsMetaDescription, { year });
    const keywords = format(t.app.eventsMetaKeywords, { year });

    useEffect(() => {
        document.documentElement.lang = language;
    }, [language]);

    useEffect(() => {
        updatePageMetadata({
            title: documentTitle,
            description,
            keywords,
        });
    }, [documentTitle, description, keywords]);

    useEffect(() => {
        localStorage.setItem(STORAGE_KEY, dataText);
    }, [dataText]);

    const onNewEvent = useCallback((newEvent: OtherEvent) => {
        setDataText((prevState) => {
            const line = formatEventLine(newEvent);
            return prevState.trim() ? `${prevState}\n${line}` : line;
        });
    }, []);

    const onEditEvent = useCallback((originalEvent: OtherEvent, updatedEvent: OtherEvent) => {
        setDataText((prevState) => {
            const lines = prevState.split("\n");
            let replaced = false;
            const nextLines = lines.map((line) => {
                if (!replaced && doesLineMatchEvent(line, originalEvent)) {
                    replaced = true;
                    return formatEventLine(updatedEvent);
                }
                return line;
            });
            return replaced ? nextLines.join("\n") : `${prevState}\n${formatEventLine(updatedEvent)}`;
        });
    }, []);

    const onDeleteEvent = useCallback((eventToDelete: OtherEvent) => {
        setDataText((prevState) => {
            const lines = prevState.split("\n");
            let deleted = false;
            return lines
                .filter((line) => {
                    if (!deleted && doesLineMatchEvent(line, eventToDelete)) {
                        deleted = true;
                        return false;
                    }
                    return true;
                })
                .join("\n");
        });
    }, []);

    const handleNavigateMonthDelta = useCallback(
        (delta: number) => {
            navigateMonth(currentDate.getMonth() + delta);
        },
        [navigateMonth, currentDate],
    );

    const handleViewModeChange = useCallback(
        (nextMode: CustomEventsViewMode, monthIndex?: number) => {
            handleModeChange(nextMode, monthIndex ?? currentDate.getMonth());
        },
        [handleModeChange, currentDate],
    );

    return (
        <CustomEventsWorkspace
            currentDate={currentDate}
            mode={mode}
            isMobile={isMobile}
            holidaysData={holidaysData}
            dataText={dataText}
            setDataText={setDataText}
            setHolidaysData={setHolidaysData}
            settings={settings}
            onDateChange={handleDateChange}
            onNavigateMonth={handleNavigateMonthDelta}
            onModeChange={handleViewModeChange}
            onNewEvent={onNewEvent}
            onEditEvent={onEditEvent}
            onDeleteEvent={onDeleteEvent}
        />
    );
};
