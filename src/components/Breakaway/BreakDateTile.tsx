import React from "react";
import type { DateTileParts } from "./breaksListUtils.ts";

export interface BreakDateTileStyles {
    readonly dateTile: string;
    readonly dateTileRange: string;
    readonly dateTileMonth: string;
    readonly dateTileDay: string;
    readonly dateTileDayRange: string;
    readonly dateTileEnd: string;
    readonly dateTileDow: string;
}

export interface BreakDateTileProps {
    tile: DateTileParts;
    variantClass: string;
    styles: Readonly<Record<string, string>>;
}

/**
 * Renders a calendar date tile for a single-day, same-month range, or cross-month range holiday.
 */
export const BreakDateTile: React.FC<BreakDateTileProps> = ({ tile, variantClass, styles }) => {
    const showCrossMonthEnd =
        tile.isCrossMonthRange && Boolean(tile.endMonthShort) && tile.endDay !== undefined;

    return (
        <div
            className={`${styles.dateTile} ${variantClass}${tile.isRange ? ` ${styles.dateTileRange}` : ""}`}
            aria-hidden="true"
        >
            <span className={styles.dateTileMonth}>{tile.monthShort}</span>
            <span
                className={`${styles.dateTileDay}${tile.dayLabel.includes("–") ? ` ${styles.dateTileDayRange}` : ""}`}
            >
                {tile.dayLabel}
            </span>
            {showCrossMonthEnd ? (
                <span className={styles.dateTileEnd}>
                    {`– ${tile.endMonthShort} ${tile.endDay}`}
                </span>
            ) : (
                <span className={styles.dateTileDow}>{tile.weekdayShort}</span>
            )}
        </div>
    );
};
