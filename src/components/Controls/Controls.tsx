import React from "react";
import { generateYears } from "../../utils/dateUtils.ts";
import styles from "./Controls.module.css";
import { UTCDate } from "../../utils/UTCDate.ts";
import { useTranslation } from "../../i18n/useTranslation.ts";
import type { CalendarMode } from "../../types/index.ts";

interface ControlsProps {
    selectedDate: UTCDate;
    onDateChange: (date: UTCDate) => void;
    extraControls?: React.ReactElement;
    onNavigateMonth: (direction: number) => void;
    mode?: CalendarMode;
}

const Controls: React.FC<ControlsProps> = (props) => {
    const {
        selectedDate,
        onDateChange,
        onNavigateMonth,
        mode,
    } = props;
    const { t, getMonthName } = useTranslation();
    const selectedYear = selectedDate.getFullYear();
    const years = generateYears(selectedYear);
    const selectedMonth = selectedDate.getMonth();
    const months = Array.from({ length: 12 }, (_, i) => i); // Generate an array of months (0-11)
    const showMonthControl = !mode || mode === "month";

    return (
        <div className={styles.controls}>
            <div className={`${styles.controlsGrid} ${!showMonthControl ? styles.controlsGridCompact : ""}`}>
                {/* Year Selection */}
                <div className={styles.controlGroup}>
                    <label htmlFor="select-year" className={styles.controlGroupLabel}>{t.controls.selectYear}</label>
                    <div className={styles.controlGroupItem}>
                        <button
                            type="button"
                            className={styles.navButton}
                            aria-label={t.controls.previousYearAria}
                            onClick={() => onNavigateMonth(selectedDate.getMonth() - 12)}
                        >
                            ←<span className={styles.navButtonText}> {t.controls.previous}</span>
                        </button>
                        <select
                            id="select-year"
                            className={styles.select}
                            value={selectedYear}
                            onChange={(e) => {
                                const newYear = parseInt(e.target.value);
                                const updatedDate = new UTCDate(selectedDate);
                                updatedDate.setDate(1);
                                updatedDate.setFullYear(newYear);
                                onDateChange(updatedDate);
                            }}
                        >
                            {years.map(year => (
                                <option key={year} value={year}>{year}</option>
                            ))}
                        </select>
                        <button
                            type="button"
                            className={styles.navButton}
                            aria-label={t.controls.nextYearAria}
                            onClick={() => onNavigateMonth(selectedDate.getMonth() + 12)}
                        >
                            <span className={styles.navButtonText}>{t.controls.next} </span>→
                        </button>
                        <button
                            type="button"
                            className={styles.todayButton}
                            aria-label={t.controls.todayAria}
                            onClick={() => onDateChange(new UTCDate())}
                        >
                            {t.controls.today}
                        </button>
                    </div>
                </div>

                {/* Month Selection */}
                {showMonthControl && (
                    <div className={styles.controlGroup}>
                        <label htmlFor="select-month" className={styles.controlGroupLabel}>{t.controls.selectMonth}</label>
                        <div className={styles.controlGroupItem}>
                            <button
                                type="button"
                                className={styles.navButton}
                                aria-label={t.controls.previousMonthAria}
                                onClick={() => onNavigateMonth(selectedDate.getMonth() - 1)}
                            >
                                ←<span className={styles.navButtonText}> {t.controls.previous}</span>
                            </button>

                            <select
                                id="select-month"
                                className={styles.select}
                                value={selectedMonth}
                                onChange={(e) => {
                                    const newMonth = parseInt(e.target.value);
                                    const updatedDate = new UTCDate(selectedDate);
                                    updatedDate.setDate(1);
                                    updatedDate.setMonth(newMonth);
                                    onDateChange(updatedDate);
                                }}
                            >
                                {months.map(month => (
                                    <option key={month} value={month}>
                                        {getMonthName(month)}
                                    </option>
                                ))}
                            </select>
                            <button
                                type="button"
                                className={styles.navButton}
                                aria-label={t.controls.nextMonthAria}
                                onClick={() => onNavigateMonth(selectedDate.getMonth() + 1)}
                            >
                                <span className={styles.navButtonText}>{t.controls.next} </span>→
                            </button>
                        </div>
                    </div>
                )}

                {props.extraControls}
            </div>
        </div>
    );
};

export default Controls;
