
import { CalendarDays, RefreshCw } from "lucide-react";

import "../styles/reports.css";

function localDate(date) {
    const year = date.getFullYear();

    const month = String(
        date.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
        date.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

export function getReportRange(preset) {
    const today = new Date();
    const start = new Date(today);

    switch (preset) {
        case "today":
            break;

        case "last7":
            start.setDate(today.getDate() - 6);
            break;

        case "last30":
            start.setDate(today.getDate() - 29);
            break;

        case "thisMonth":
            start.setDate(1);
            break;

        case "lastMonth":
            return {
                start_date: localDate(
                    new Date(
                        today.getFullYear(),
                        today.getMonth() - 1,
                        1
                    )
                ),
                end_date: localDate(
                    new Date(
                        today.getFullYear(),
                        today.getMonth(),
                        0
                    )
                ),
            };

        case "thisYear":
            start.setMonth(0, 1);
            break;

        default:
            start.setDate(1);
    }

    return {
        start_date: localDate(start),
        end_date: localDate(today),
    };
}

const PRESETS = [
    ["today", "Today"],
    ["last7", "Last 7 Days"],
    ["last30", "Last 30 Days"],
    ["thisMonth", "This Month"],
    ["lastMonth", "Last Month"],
    ["thisYear", "This Year"],
    ["custom", "Custom Range"],
];

export default function ReportDateFilter({
    preset,
    startDate,
    endDate,
    onPresetChange,
    onDateChange,
    onApply,
    loading = false,
}) {
    const today = localDate(new Date());

    const start = Date.parse(startDate);
    const end = Date.parse(endDate);

    const days =
        (end - start) / 86400000 + 1;

    let validationError = "";

    if (!startDate || !endDate) {
        validationError =
            "Select both start and end dates.";
    } else if (
        !Number.isFinite(start) ||
        !Number.isFinite(end)
    ) {
        validationError = "Invalid date range.";
    } else if (startDate > endDate) {
        validationError =
            "Start date must be before or equal to end date.";
    } else if (endDate > today) {
        validationError =
            "Future dates are not allowed.";
    } else if (days > 366) {
        validationError =
            "Select a maximum range of 366 days.";
    }

    return (
        <form
            className="gs-report-date-filter"
            onSubmit={(event) => {
                event.preventDefault();

                if (!validationError && !loading) {
                    onApply();
                }
            }}
        >
            <div className="gs-report-date-heading">
                <CalendarDays size={21} />

                <div>
                    <strong>Report Period</strong>
                    <span>Select an analysis range</span>
                </div>
            </div>

            <div className="gs-report-date-fields">
                <label>
                    Period

                    <select
                        value={preset}
                        disabled={loading}
                        onChange={(event) =>
                            onPresetChange(
                                event.target.value
                            )
                        }
                    >
                        {PRESETS.map(([value, label]) => (
                            <option
                                key={value}
                                value={value}
                            >
                                {label}
                            </option>
                        ))}
                    </select>
                </label>

                <label>
                    Start Date

                    <input
                        type="date"
                        required
                        value={startDate}
                        max={endDate || today}
                        disabled={loading}
                        onChange={(event) =>
                            onDateChange(
                                "start_date",
                                event.target.value
                            )
                        }
                    />
                </label>

                <label>
                    End Date

                    <input
                        type="date"
                        required
                        value={endDate}
                        min={startDate}
                        max={today}
                        disabled={loading}
                        onChange={(event) =>
                            onDateChange(
                                "end_date",
                                event.target.value
                            )
                        }
                    />
                </label>

                <button
                    type="submit"
                    className="gs-report-primary-button"
                    disabled={
                        loading || Boolean(validationError)
                    }
                >
                    <RefreshCw
                        size={16}
                        className={
                            loading
                                ? "gs-report-spinning"
                                : ""
                        }
                    />

                    {loading
                        ? "Loading..."
                        : "Apply Filters"}
                </button>
            </div>

            {validationError && (
                <p
                    className="gs-report-filter-error"
                    role="alert"
                >
                    {validationError}
                </p>
            )}
        </form>
    );
}
