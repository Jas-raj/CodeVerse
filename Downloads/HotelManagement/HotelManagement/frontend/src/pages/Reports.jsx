
import { useEffect, useState } from "react";

import {
    Wallet,
    IndianRupee,
    TrendingUp,
    BedDouble,
    CalendarDays,
    Download,
    RefreshCw,
    AlertTriangle,
    Clock,
    Undo2,
    CheckCircle,
    Search,
    ChevronLeft,
    ChevronRight,
    BarChart3,
} from "lucide-react";

import api from "../api/axios";

import ReportStatCard from "../components/ReportStatCard";

import ReportChart, {
    formatCurrency,
    formatCompactNumber,
} from "../components/ReportChart";

import ReportDateFilter, {
    getReportRange,
} from "../components/ReportDateFilter";

import "../styles/reports.css";

// ==========================================
// CONSTANTS
// ==========================================

const COLORS = {
    gold: "#c9a66b",
    navy: "#527da5",
    green: "#16a34a",
    red: "#ef4444",
    purple: "#8b5cf6",
    blue: "#2563eb",
};

const TABS = [
    ["overview", "Overview"],
    ["financial", "Financial Analytics"],
    ["occupancy", "Occupancy Analytics"],
    ["outstanding", "Outstanding Payments"],
];

const ROOM_TYPES = [
    "Single",
    "Double",
    "Deluxe",
    "Suite",
];

const CURRENT_SNAPSHOT_METRICS = [
    "total_outstanding",
    "collection_rate",
    "current_occupancy_rate",
    "total_rooms",
    "occupied_rooms",
    "ready_rooms",
    "maintenance_rooms",
    "unpaid_booking_count",
];

// ==========================================
// UTILITY FUNCTIONS
// ==========================================

const currency = formatCurrency;

function number(value) {
    if (value == null || !Number.isFinite(Number(value))) {
        return "N/A";
    }

    return new Intl.NumberFormat("en-IN", {
        maximumFractionDigits: 2,
    }).format(Number(value));
}

function percentage(value) {
    if (value == null || !Number.isFinite(Number(value))) {
        return "N/A";
    }

    return `${Number(value).toFixed(2)}%`;
}

function chartNumber(value) {
    if (value == null || !Number.isFinite(Number(value))) {
        return null;
    }

    return Number(value);
}

function formatDate(value) {
    if (!value) return "—";

    const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
        ? new Date(`${value}T00:00:00`)
        : new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function getErrorMessage(error) {
    const data = error.response?.data;

    if (!data) {
        return "Unable to connect to the server.";
    }

    if (typeof data === "string") {
        return data;
    }

    if (data.detail) {
        return String(data.detail);
    }

    return JSON.stringify(data);
}

function periodLabel(item) {
    return item.date
        ? formatDate(item.date)
        : item.month_name || item.month;
}

function currencyAxis(value) {
    return `₹${formatCompactNumber(value)}`;
}

// ==========================================
// CSV EXPORT UTILITIES
// ==========================================

function escapeCSV(value) {
    let text = String(value ?? "");

    // Protect against spreadsheet formula injection.

    if (
        typeof value === "string" &&
        /^[\s]*[=+\-@\t\r]/.test(text) &&
        !/^-?\d+(\.\d+)?$/.test(text)
    ) {
        text = "'" + text;
    }

    return `"${text.replace(/"/g, '""')}"`;
}

function downloadCSV(filename, headers, rows) {
    const content = [
        headers.map(escapeCSV).join(","),
        ...rows.map((row) =>
            row.map(escapeCSV).join(",")
        ),
    ].join("\r\n");

    const blob = new Blob(
        ["\uFEFF", content],
        {
            type: "text/csv;charset=utf-8;",
        }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = filename;

    document.body.appendChild(link);

    link.click();
    link.remove();

    setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 1000);
}

// ==========================================
// REUSABLE UI COMPONENTS
// ==========================================

function EmptyState({
    message = "No data available.",
}) {
    return (
        <div className="report-empty">
            <BarChart3 size={32} />
            <p>{message}</p>
        </div>
    );
}

function LoadingState({
    message = "Loading report...",
}) {
    return (
        <div className="report-loading">
            <RefreshCw
                size={25}
                className="report-spin"
            />

            <p>{message}</p>
        </div>
    );
}

function ReportAlert({
    children,
    type = "warning",
}) {
    return (
        <div
            className={`report-alert ${type}`}
            role="alert"
        >
            <AlertTriangle size={18} />

            <span>{children}</span>
        </div>
    );
}

function ExportButton({
    onClick,
    disabled = false,
    children = "CSV",
}) {
    return (
        <button
            type="button"
            className="report-btn secondary"
            onClick={onClick}
            disabled={disabled}
        >
            <Download size={16} />

            {children}
        </button>
    );
}

function TablePanel({
    title,
    description,
    onExport,
    exportDisabled = false,
    children,
}) {
    return (
        <section className="report-panel">
            <div className="report-table-header">
                <div>
                    <h3>{title}</h3>
                    <p>{description}</p>
                </div>

                {onExport && (
                    <ExportButton
                        onClick={onExport}
                        disabled={exportDisabled}
                    />
                )}
            </div>

            {children}
        </section>
    );
}

function OccupancyProgress({ value }) {
    const width = Math.min(
        100,
        Math.max(0, Number(value) || 0)
    );

    return (
        <div className="report-progress-cell">
            <div
                className="report-progress"
                aria-hidden="true"
            >
                <div
                    style={{
                        width: `${width}%`,
                    }}
                />
            </div>

            <span>{percentage(value)}</span>
        </div>
    );
}

// ==========================================
// MAIN REPORTS COMPONENT
// ==========================================

export default function Reports() {
    const [preset, setPreset] =
        useState("thisMonth");

    const [dates, setDates] = useState(
        () => getReportRange("thisMonth")
    );

    const [appliedDates, setAppliedDates] =
        useState(
            () => getReportRange("thisMonth")
        );

    const [report, setReport] = useState(null);

    const [loading, setLoading] =
        useState(true);

    const [error, setError] = useState("");

    const [refreshKey, setRefreshKey] =
        useState(0);

    const [interval, setInterval] =
        useState("daily");

    const [activeTab, setActiveTab] =
        useState("overview");

    // Outstanding payment states

    const [outstanding, setOutstanding] =
        useState(null);

    const [
        outstandingLoading,
        setOutstandingLoading,
    ] = useState(true);

    const [
        outstandingError,
        setOutstandingError,
    ] = useState("");

    const [search, setSearch] = useState("");

    const [
        debouncedSearch,
        setDebouncedSearch,
    ] = useState("");

    const [status, setStatus] = useState("");

    const [roomType, setRoomType] =
        useState("");

    const [minBalance, setMinBalance] =
        useState("");

    const [ordering, setOrdering] = useState(
        "-outstanding_balance"
    );

    const [page, setPage] = useState(1);

    const [pageSize, setPageSize] =
        useState(10);

    const [exporting, setExporting] =
        useState(false);

    const [exportError, setExportError] =
        useState("");

    // ======================================
    // LOAD DASHBOARD REPORT
    // ======================================

    useEffect(() => {
        const controller =
            new AbortController();

        async function loadReport() {
            setLoading(true);
            setError("");
            setReport(null);

            try {
                const response = await api.get(
                    "reports/dashboard/",
                    {
                        params: appliedDates,
                        signal: controller.signal,
                    }
                );

                if (!controller.signal.aborted) {
                    setReport(response.data);
                }
            } catch (error) {
                if (!controller.signal.aborted) {
                    setError(
                        getErrorMessage(error)
                    );
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        loadReport();

        return () => controller.abort();

    }, [appliedDates, refreshKey]);

    // ======================================
    // SEARCH DEBOUNCE
    // ======================================

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(search.trim());
            setPage(1);
        }, 350);

        return () => clearTimeout(timer);

    }, [search]);

    // ======================================
    // LOAD OUTSTANDING PAYMENTS
    // ======================================

    useEffect(() => {
        const controller =
            new AbortController();

        async function loadOutstanding() {
            setOutstandingLoading(true);
            setOutstandingError("");
            setOutstanding(null);

            try {
                const response = await api.get(
                    "reports/outstanding/",
                    {
                        params: {
                            search:
                                debouncedSearch ||
                                undefined,

                            status:
                                status || undefined,

                            room_type:
                                roomType || undefined,

                            min_balance:
                                minBalance || undefined,

                            ordering,
                            page,
                            page_size: pageSize,
                        },

                        signal: controller.signal,
                    }
                );

                if (!controller.signal.aborted) {
                    setOutstanding(response.data);
                }
            } catch (error) {
                if (!controller.signal.aborted) {
                    if (
                        error.response?.status === 404 &&
                        page > 1
                    ) {
                        setPage(1);
                    } else {
                        setOutstandingError(
                            getErrorMessage(error)
                        );
                    }
                }
            } finally {
                if (!controller.signal.aborted) {
                    setOutstandingLoading(false);
                }
            }
        }

        loadOutstanding();

        return () => controller.abort();

    }, [
        debouncedSearch,
        status,
        roomType,
        minBalance,
        ordering,
        page,
        pageSize,
        refreshKey,
    ]);

    // ======================================
    // DATE FILTER HANDLERS
    // ======================================

    function handlePreset(value) {
        setPreset(value);

        if (value !== "custom") {
            const range = getReportRange(value);

            setDates(range);
            setAppliedDates(range);
            setError("");
        }
    }

    function handleDateChange(field, value) {
        setPreset("custom");

        setDates((previous) => ({
            ...previous,
            [field]: value,
        }));
    }

    function applyDateRange() {
        setError("");
        setAppliedDates({ ...dates });
    }

    function refreshReports() {
        setRefreshKey(
            (previous) => previous + 1
        );
    }

    function resetOutstandingFilters() {
        setSearch("");
        setDebouncedSearch("");
        setStatus("");
        setRoomType("");
        setMinBalance("");
        setOrdering("-outstanding_balance");
        setPage(1);
        setExportError("");
    }

    // ======================================
    // REPORT DATA
    // ======================================

    const kpis = report?.kpis || {};

    const financial = report?.financial || {};

    const occupancy = report?.occupancy || {};

    const inventory =
        occupancy.current_inventory || {};

    const historical =
        occupancy.historical_occupancy || {};

    const warnings = report?.warnings || {};

    const collections =
        interval === "daily"
            ? financial.daily_collections || []
            : financial.monthly_collections || [];

    const occupancyTrend =
        interval === "daily"
            ? occupancy.daily_occupancy || []
            : occupancy.monthly_occupancy || [];

    const revenueChartData = collections.map(
        (item) => ({
            ...item,

            label: periodLabel(item),

            gross_collections: chartNumber(
                item.gross_collections
            ),

            total_refunds: chartNumber(
                item.total_refunds
            ),

            net_collections: chartNumber(
                item.net_collections
            ),
        })
    );

    const occupancyChartData =
        occupancyTrend.map((item) => ({
            ...item,

            label: periodLabel(item),

            occupancy_rate: chartNumber(
                item.occupancy_rate
            ),

            adr: chartNumber(item.adr),

            revpar: chartNumber(item.revpar),
        }));

    const paymentMethods = (
        financial.payment_methods || []
    ).map((item) => ({
        ...item,

        name: item.payment_method,

        value: Number(
            item.gross_collections ?? 0
        ),

        color: {
            Cash: COLORS.green,
            UPI: COLORS.gold,
            Card: COLORS.blue,
            "Bank Transfer": COLORS.purple,
            Other: "#64748b",
            Unknown: "#94a3b8",
        }[item.payment_method],
    }));

    const roomPerformance = (
        occupancy.room_type_performance || []
    ).map((item) => ({
        ...item,

        occupancy_rate: chartNumber(
            item.occupancy_rate
        ),

        adr: chartNumber(item.adr),

        revpar: chartNumber(item.revpar),
    }));

    const bookingDistribution = (
        occupancy.booking_analytics
            ?.status_distribution || []
    ).map((item) => ({
        ...item,
        count: Number(item.count || 0),
    }));

    const inventoryData = [
        {
            name: "Occupied",
            value: Number(
                inventory.occupied_rooms || 0
            ),
            color: COLORS.navy,
        },
        {
            name: "Available",
            value: Number(
                inventory.available_rooms || 0
            ),
            color: COLORS.green,
        },
        {
            name: "Maintenance",
            value: Number(
                inventory.maintenance_rooms || 0
            ),
            color: COLORS.gold,
        },
    ];

    const outstandingRows =
        outstanding?.results || [];

    const outstandingSummary =
        outstanding?.filtered_summary || {};

    const outstandingCount =
        outstanding?.count || 0;

    const totalPages = Math.max(
        1,
        Math.ceil(outstandingCount / pageSize)
    );

    const showFinancial =
        activeTab === "overview" ||
        activeTab === "financial";

    const showOccupancy =
        activeTab === "overview" ||
        activeTab === "occupancy";

    const showOutstanding =
        activeTab === "overview" ||
        activeTab === "outstanding";

    const searchPending =
        search.trim() !== debouncedSearch;

    // ======================================
    // FINANCIAL KPI CARDS
    // ======================================

    const financialCards = [
        {
            title: "Gross Collections",
            value: currency(kpis.gross_collections),
            description: "Payments in selected period",
            icon: Wallet,
            color: "gold",
        },
        {
            title: "Total Refunds",
            value: currency(kpis.total_refunds),
            description: "Refunds in selected period",
            icon: Undo2,
            color: "red",
        },
        {
            title: "Net Collections",
            value: currency(kpis.net_collections),
            description: "Collections minus refunds",
            icon: IndianRupee,
            color: "green",
        },
        {
            title: "Outstanding Balance",
            value: currency(kpis.total_outstanding),
            description: "Current active booking balances",
            icon: Clock,
            color: "amber",
        },
        {
            title: "Completed Booking Value",
            value: currency(
                kpis.completed_booking_value
            ),
            description: "Completed stays in selected period",
            icon: CheckCircle,
            color: "blue",
        },
        {
            title: "Collection Rate",
            value: percentage(kpis.collection_rate),
            description: "Current active booking snapshot",
            icon: TrendingUp,
            color: "purple",
        },
    ];

    // ======================================
    // OCCUPANCY KPI CARDS
    // ======================================

    const occupancyCards = [
        {
            title: "Current Occupancy",
            value: percentage(
                kpis.current_occupancy_rate
            ),
            description: "Current operational rooms",
            icon: BedDouble,
            color: "blue",
        },
        {
            title: "Historical Occupancy",
            value: percentage(
                kpis.historical_occupancy_rate
            ),
            description: "Estimated for selected period",
            icon: BarChart3,
            color: "purple",
        },
        {
            title: "Estimated ADR",
            value: currency(kpis.adr),
            description: "Average daily rate",
            icon: IndianRupee,
            color: "gold",
        },
        {
            title: "Estimated RevPAR",
            value: currency(kpis.revpar),
            description: "Revenue per available room",
            icon: TrendingUp,
            color: "green",
        },
        {
            title: "Average Length of Stay",
            value:
                kpis.average_length_of_stay == null
                    ? "N/A"
                    : `${number(
                        kpis.average_length_of_stay
                    )} days`,
            description: "Completed guest stays",
            icon: CalendarDays,
            color: "navy",
        },
        {
            title: "Cancellation Rate",
            value: percentage(
                kpis.cancellation_rate
            ),
            description: "Bookings created in period",
            icon: Undo2,
            color: "red",
        },
    ];

    // ======================================
    // EXPORT REPORT SUMMARY
    // ======================================

    function exportSummary() {
        if (!report) return;

        downloadCSV(
            `GrandStay_Report_${report.period.start_date}_${report.period.end_date}.csv`,

            ["Metric", "Value", "Scope"],

            [
                [
                    "Start date",
                    report.period.start_date,
                    "Selected period",
                ],
                [
                    "End date",
                    report.period.end_date,
                    "Selected period",
                ],

                ...Object.entries(kpis).map(
                    ([key, value]) => [
                        key.replaceAll("_", " "),
                        value ?? "N/A",

                        CURRENT_SNAPSHOT_METRICS
                            .includes(key)
                            ? "Current snapshot"
                            : "Selected period",
                    ]
                ),

                [
                    "Historical metrics estimated",
                    "Yes",
                    "Occupancy, ADR and RevPAR",
                ],
            ]
        );
    }

    // ======================================
    // EXPORT COLLECTIONS
    // ======================================

    function exportCollections() {
        downloadCSV(
            `GrandStay_${interval}_collections.csv`,

            [
                "Period",
                "Gross collections",
                "Refunds",
                "Net collections",
            ],

            collections.map((item) => [
                item.date || item.month,
                item.gross_collections,
                item.total_refunds,
                item.net_collections,
            ])
        );
    }

    // ======================================
    // EXPORT ROOM PERFORMANCE
    // ======================================

    function exportRoomPerformance() {
        downloadCSV(
            "GrandStay_Room_Performance.csv",

            [
                "Room type",
                "Current total rooms",
                "Occupied room nights",
                "Estimated occupancy",
                "Estimated revenue",
                "Estimated ADR",
                "Estimated RevPAR",
            ],

            roomPerformance.map((item) => [
                item.room_type,
                item.current_total_rooms,
                item.occupied_room_nights,
                item.occupancy_rate,
                item.estimated_room_revenue,
                item.adr,
                item.revpar,
            ])
        );
    }

    // ======================================
    // EXPORT ALL MATCHING OUTSTANDING RECORDS
    // ======================================

    async function exportOutstanding() {
        if (
            exporting ||
            outstandingLoading ||
            searchPending
        ) {
            return;
        }

        setExporting(true);
        setExportError("");

        try {
            let currentPage = 1;

            const rows = [];

            const visitedPages = new Set();

            const filters = {
                search:
                    debouncedSearch || undefined,

                status:
                    status || undefined,

                room_type:
                    roomType || undefined,

                min_balance:
                    minBalance || undefined,

                ordering,
                page_size: 100,
            };

            while (true) {
                if (visitedPages.has(currentPage)) {
                    throw new Error(
                        "Repeated export page detected."
                    );
                }

                visitedPages.add(currentPage);

                const response = await api.get(
                    "reports/outstanding/",
                    {
                        params: {
                            ...filters,
                            page: currentPage,
                        },
                    }
                );

                const results =
                    response.data.results;

                if (!Array.isArray(results)) {
                    throw new Error(
                        "Invalid export response."
                    );
                }

                rows.push(...results);

                if (!response.data.next) {
                    break;
                }

                if (!results.length) {
                    throw new Error(
                        "Incomplete export response."
                    );
                }

                currentPage += 1;
            }

            downloadCSV(
                "GrandStay_Outstanding_Payments.csv",

                [
                    "Booking ID",
                    "Customer",
                    "Room",
                    "Room type",
                    "Status",
                    "Total amount",
                    "Paid amount",
                    "Outstanding balance",
                ],

                rows.map((item) => [
                    item.id,
                    item.customer_name,
                    item.room_number,
                    item.room_type,
                    item.status,
                    item.total_amount,
                    item.deposit,
                    item.outstanding_balance,
                ])
            );

        } catch (error) {
            setExportError(
                error.response
                    ? getErrorMessage(error)
                    : error.message ||
                      "Unable to export records."
            );
        } finally {
            setExporting(false);
        }
    }

    // ======================================
    // PAGE RENDER
    // ======================================

    return (
        <div className="reports-page">

            {/* PAGE HEADER */}

            <header className="reports-header">
                <div>
                    <div className="reports-eyebrow">
                        GRANDSTAY INTELLIGENCE
                    </div>

                    <h1>Reports & Analytics</h1>

                    <p>
                        Monitor hotel revenue,
                        occupancy and operational
                        performance.
                    </p>
                </div>

                <div className="report-header-actions">
                    <button
                        type="button"
                        className="report-btn secondary"
                        onClick={refreshReports}
                        disabled={loading}
                    >
                        <RefreshCw
                            size={17}
                            className={
                                loading
                                    ? "report-spin"
                                    : ""
                            }
                        />

                        Refresh
                    </button>

                    <button
                        type="button"
                        className="report-btn primary"
                        onClick={exportSummary}
                        disabled={!report || loading}
                    >
                        <Download size={17} />

                        Export Report
                    </button>
                </div>
            </header>

            {/* DATE FILTER */}

            <ReportDateFilter
                preset={preset}
                startDate={dates.start_date}
                endDate={dates.end_date}
                onPresetChange={handlePreset}
                onDateChange={handleDateChange}
                onApply={applyDateRange}
                loading={loading}
            />

            {/* ERROR STATE */}

            {error && (
                <ReportAlert type="danger">
                    {error}
                </ReportAlert>
            )}

            {/* LOADING STATE */}

            {loading && (
                <LoadingState
                    message="Generating hotel analytics..."
                />
            )}

            {report && !loading && (
                <>

                    {/* REPORT PERIOD */}

                    <div className="report-period-info">
                        <span>
                            <CalendarDays size={16} />

                            {formatDate(
                                report.period.start_date
                            )}

                            {" — "}

                            {formatDate(
                                report.period.end_date
                            )}
                        </span>

                        <span>
                            {report.period.total_days} days

                            {" · "}

                            {report.period.timezone}
                        </span>
                    </div>

                    {/* DATA QUALITY WARNINGS */}

                    {warnings.contains_legacy_payments && (
                        <ReportAlert>
                            This period contains migrated
                            legacy payments. Their original
                            transaction dates may be
                            unavailable.
                        </ReportAlert>
                    )}

                    {warnings.has_missing_stay_timestamps && (
                        <ReportAlert>
                            Some bookings have missing actual
                            stay timestamps. Historical
                            occupancy may be incomplete.
                        </ReportAlert>
                    )}

                    {warnings.capacity_exceeded && (
                        <ReportAlert type="danger">
                            Calculated occupancy exceeds
                            estimated capacity. Review
                            historical booking records.
                        </ReportAlert>
                    )}

                    {/* TAB NAVIGATION */}

                    <nav
                        className="report-tabs"
                        aria-label="Report sections"
                    >
                        {TABS.map(([key, label]) => (
                            <button
                                type="button"
                                key={key}
                                className={
                                    activeTab === key
                                        ? "active"
                                        : ""
                                }
                                aria-pressed={
                                    activeTab === key
                                }
                                onClick={() =>
                                    setActiveTab(key)
                                }
                            >
                                {label}
                            </button>
                        ))}
                    </nav>

                    {/* FINANCIAL KPI SECTION */}

                    {showFinancial && (
                        <>
                            <div className="report-section-toolbar">
                                <h2>
                                    Financial Overview
                                </h2>
                            </div>

                            <div className="report-kpi-grid">
                                {financialCards.map(
                                    (card, index) => (
                                        <ReportStatCard
                                            key={card.title}
                                            {...card}
                                            delay={
                                                index * 0.04
                                            }
                                        />
                                    )
                                )}
                            </div>
                        </>
                    )}

                    {/* OCCUPANCY KPI SECTION */}

                    {showOccupancy && (
                        <>
                            <div className="report-section-toolbar">
                                <h2>
                                    Operational Overview
                                </h2>
                            </div>

                            <div className="report-kpi-grid">
                                {occupancyCards.map(
                                    (card, index) => (
                                        <ReportStatCard
                                            key={card.title}
                                            {...card}
                                            delay={
                                                index * 0.04
                                            }
                                        />
                                    )
                                )}
                            </div>
                        </>
                    )}

                    {/* DAILY / MONTHLY TOGGLE */}

                    {activeTab !== "outstanding" && (
                        <div className="report-section-toolbar">
                            <h2>Performance Trends</h2>

                            <div className="report-segment">
                                {[
                                    ["daily", "Daily"],
                                    ["monthly", "Monthly"],
                                ].map(([key, label]) => (
                                    <button
                                        type="button"
                                        key={key}
                                        className={
                                            interval === key
                                                ? "active"
                                                : ""
                                        }
                                        aria-pressed={
                                            interval === key
                                        }
                                        onClick={() =>
                                            setInterval(key)
                                        }
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* FINANCIAL CHARTS */}

                    {showFinancial && (
                        <div className="report-chart-grid">

                            <ReportChart
                                title="Revenue Trend"
                                description="Gross collections, refunds and net collections"
                                type={
                                    interval === "daily"
                                        ? "area"
                                        : "bar"
                                }
                                data={revenueChartData}
                                xKey="label"
                                height={320}
                                formatter={currency}
                                axisFormatter={currencyAxis}
                                series={[
                                    {
                                        key: "gross_collections",
                                        label: "Gross Collections",
                                        color: COLORS.gold,
                                    },
                                    {
                                        key: "total_refunds",
                                        label: "Refunds",
                                        color: COLORS.red,
                                    },
                                    {
                                        key: "net_collections",
                                        label: "Net Collections",
                                        color: COLORS.navy,
                                    },
                                ]}
                            />

                            <ReportChart
                                title="Payment Methods"
                                description="Gross collections by payment method"
                                type="pie"
                                data={paymentMethods}
                                nameKey="name"
                                valueKey="value"
                                formatter={currency}
                                height={320}
                            />

                        </div>
                    )}

                    {/* OCCUPANCY CHARTS */}

                    {showOccupancy && (
                        <>
                            <div className="report-chart-grid">

                                <ReportChart
                                    title="Occupancy Trend"
                                    description="Estimated historical occupancy rate"
                                    type="line"
                                    data={occupancyChartData}
                                    xKey="label"
                                    height={320}
                                    formatter={percentage}
                                    axisFormatter={
                                        (value) => `${value}%`
                                    }
                                    series={[
                                        {
                                            key: "occupancy_rate",
                                            label: "Occupancy Rate",
                                            color: COLORS.navy,
                                        },
                                    ]}
                                />

                                <ReportChart
                                    title="Current Room Inventory"
                                    description="Current room availability"
                                    type="pie"
                                    data={inventoryData}
                                    nameKey="name"
                                    valueKey="value"
                                    formatter={number}
                                    height={320}
                                />

                            </div>

                            <div className="report-chart-grid">

                                <ReportChart
                                    title="ADR and RevPAR"
                                    description="Estimated room revenue efficiency"
                                    type="bar"
                                    data={occupancyChartData}
                                    xKey="label"
                                    formatter={currency}
                                    axisFormatter={currencyAxis}
                                    height={320}
                                    series={[
                                        {
                                            key: "adr",
                                            label: "ADR",
                                            color: COLORS.navy,
                                        },
                                        {
                                            key: "revpar",
                                            label: "RevPAR",
                                            color: COLORS.gold,
                                        },
                                    ]}
                                />

                                <ReportChart
                                    title="Booking Distribution"
                                    description="Current status of bookings created in period"
                                    type="horizontal-bar"
                                    data={
                                        bookingDistribution.some(
                                            (item) =>
                                                item.count > 0
                                        )
                                            ? bookingDistribution
                                            : []
                                    }
                                    xKey="status"
                                    formatter={number}
                                    height={320}
                                    showLegend={false}
                                    series={[
                                        {
                                            key: "count",
                                            label: "Bookings",
                                            color: COLORS.gold,
                                        },
                                    ]}
                                />

                            </div>

                            <ReportChart
                                title="Room Category Occupancy"
                                description="Estimated occupancy by room type"
                                type="horizontal-bar"
                                data={roomPerformance}
                                xKey="room_type"
                                formatter={percentage}
                                axisFormatter={
                                    (value) => `${value}%`
                                }
                                height={280}
                                showLegend={false}
                                series={[
                                    {
                                        key: "occupancy_rate",
                                        label: "Occupancy",
                                        color: COLORS.gold,
                                    },
                                ]}
                            />
                        </>
                    )}

                    {/* COLLECTION HISTORY */}

                    {showFinancial && (
                        <TablePanel
                            title="Collection History"
                            description={
                                `${
                                    interval === "daily"
                                        ? "Daily"
                                        : "Monthly"
                                } financial breakdown`
                            }
                            onExport={exportCollections}
                            exportDisabled={
                                !collections.length
                            }
                        >
                            <div className="report-table-wrapper">
                                <table className="report-table">
                                    <thead>
                                        <tr>
                                            <th>Period</th>
                                            <th>Payments</th>
                                            <th>Refunds</th>
                                            <th>Gross Collections</th>
                                            <th>Refund Amount</th>
                                            <th>Net Collections</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {collections.map(
                                            (item) => (
                                                <tr
                                                    key={
                                                        item.date ||
                                                        item.month
                                                    }
                                                >
                                                    <td>
                                                        {periodLabel(item)}
                                                    </td>

                                                    <td>
                                                        {item.payment_count}
                                                    </td>

                                                    <td>
                                                        {item.refund_count}
                                                    </td>

                                                    <td>
                                                        {currency(
                                                            item.gross_collections
                                                        )}
                                                    </td>

                                                    <td className="report-negative">
                                                        {currency(
                                                            item.total_refunds
                                                        )}
                                                    </td>

                                                    <td
                                                        className={
                                                            Number(
                                                                item.net_collections
                                                            ) < 0
                                                                ? "report-negative"
                                                                : "report-positive"
                                                        }
                                                    >
                                                        {currency(
                                                            item.net_collections
                                                        )}
                                                    </td>
                                                </tr>
                                            )
                                        )}
                                    </tbody>
                                </table>

                                {!collections.length && (
                                    <EmptyState />
                                )}
                            </div>
                        </TablePanel>
                    )}

                    {/* ROOM PERFORMANCE TABLE */}

                    {showOccupancy && (
                        <TablePanel
                            title="Room Type Performance"
                            description="Occupancy and estimated room revenue by category"
                            onExport={exportRoomPerformance}
                            exportDisabled={
                                !roomPerformance.length
                            }
                        >
                            <div className="report-table-wrapper">
                                <table className="report-table">
                                    <thead>
                                        <tr>
                                            <th>Room Type</th>
                                            <th>Current Rooms</th>
                                            <th>Occupied Nights</th>
                                            <th>Occupancy</th>
                                            <th>Est. Revenue</th>
                                            <th>ADR</th>
                                            <th>RevPAR</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {roomPerformance.map(
                                            (item) => (
                                                <tr
                                                    key={
                                                        item.room_type
                                                    }
                                                >
                                                    <td>
                                                        <strong>
                                                            {item.room_type}
                                                        </strong>
                                                    </td>

                                                    <td>
                                                        {item.current_total_rooms}
                                                    </td>

                                                    <td>
                                                        {number(
                                                            item.occupied_room_nights
                                                        )}
                                                    </td>

                                                    <td>
                                                        <OccupancyProgress
                                                            value={
                                                                item.occupancy_rate
                                                            }
                                                        />
                                                    </td>

                                                    <td>
                                                        {currency(
                                                            item.estimated_room_revenue
                                                        )}
                                                    </td>

                                                    <td>
                                                        {currency(item.adr)}
                                                    </td>

                                                    <td>
                                                        {currency(item.revpar)}
                                                    </td>
                                                </tr>
                                            )
                                        )}
                                    </tbody>
                                </table>

                                {!roomPerformance.length && (
                                    <EmptyState />
                                )}
                            </div>
                        </TablePanel>
                    )}

                    {/* OUTSTANDING PAYMENTS */}

                    {showOutstanding && (
                        <section className="report-panel">

                            <div className="report-table-header">
                                <div>
                                    <h3>
                                        Outstanding Payments
                                    </h3>

                                    <p>
                                        Current unpaid balances,
                                        independent of the
                                        selected reporting period.
                                    </p>
                                </div>

                                <ExportButton
                                    onClick={exportOutstanding}
                                    disabled={
                                        exporting ||
                                        outstandingLoading ||
                                        searchPending ||
                                        Boolean(outstandingError) ||
                                        !outstandingCount
                                    }
                                >
                                    {exporting
                                        ? "Exporting..."
                                        : "Export All Matching"}
                                </ExportButton>
                            </div>

                            {/* OUTSTANDING SUMMARY */}

                            <div className="report-outstanding-summary">
                                <div>
                                    <span>
                                        Matching Bookings
                                    </span>

                                    <strong>
                                        {number(
                                            outstandingSummary.booking_count
                                        )}
                                    </strong>
                                </div>

                                <div>
                                    <span>
                                        Booking Value
                                    </span>

                                    <strong>
                                        {currency(
                                            outstandingSummary.total_booking_value
                                        )}
                                    </strong>
                                </div>

                                <div>
                                    <span>
                                        Amount Paid
                                    </span>

                                    <strong className="report-positive">
                                        {currency(
                                            outstandingSummary.amount_paid
                                        )}
                                    </strong>
                                </div>

                                <div>
                                    <span>
                                        Outstanding
                                    </span>

                                    <strong className="report-negative">
                                        {currency(
                                            outstandingSummary.total_outstanding
                                        )}
                                    </strong>
                                </div>
                            </div>

                            {/* OUTSTANDING FILTERS */}

                            <div className="report-outstanding-filters">

                                <div className="report-search">
                                    <Search size={18} />

                                    <input
                                        aria-label="Search outstanding bookings"
                                        placeholder="Customer, room or booking..."
                                        value={search}
                                        onChange={(event) =>
                                            setSearch(
                                                event.target.value
                                            )
                                        }
                                    />
                                </div>

                                <select
                                    aria-label="Booking status"
                                    value={status}
                                    onChange={(event) => {
                                        setStatus(
                                            event.target.value
                                        );
                                        setPage(1);
                                    }}
                                >
                                    <option value="">
                                        All Statuses
                                    </option>

                                    <option value="Reserved">
                                        Reserved
                                    </option>

                                    <option value="Checked In">
                                        Checked In
                                    </option>
                                </select>

                                <select
                                    aria-label="Room type"
                                    value={roomType}
                                    onChange={(event) => {
                                        setRoomType(
                                            event.target.value
                                        );
                                        setPage(1);
                                    }}
                                >
                                    <option value="">
                                        All Room Types
                                    </option>

                                    {ROOM_TYPES.map((type) => (
                                        <option
                                            key={type}
                                            value={type}
                                        >
                                            {type}
                                        </option>
                                    ))}
                                </select>

                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    aria-label="Minimum outstanding balance"
                                    placeholder="Min. Balance"
                                    value={minBalance}
                                    onChange={(event) => {
                                        const value =
                                            event.target.value;

                                        if (
                                            value === "" ||
                                            Number(value) >= 0
                                        ) {
                                            setMinBalance(value);
                                            setPage(1);
                                        }
                                    }}
                                />

                                <select
                                    aria-label="Sort outstanding bookings"
                                    value={ordering}
                                    onChange={(event) => {
                                        setOrdering(
                                            event.target.value
                                        );
                                        setPage(1);
                                    }}
                                >
                                    <option value="-outstanding_balance">
                                        Highest Balance
                                    </option>

                                    <option value="outstanding_balance">
                                        Lowest Balance
                                    </option>

                                    <option value="check_out">
                                        Upcoming Checkout
                                    </option>

                                    <option value="-created_at">
                                        Newest Booking
                                    </option>
                                </select>

                                <button
                                    type="button"
                                    className="report-btn secondary"
                                    onClick={
                                        resetOutstandingFilters
                                    }
                                >
                                    Reset
                                </button>
                            </div>

                            {/* OUTSTANDING ERRORS */}

                            {outstandingError && (
                                <ReportAlert type="danger">
                                    {outstandingError}
                                </ReportAlert>
                            )}

                            {exportError && (
                                <ReportAlert type="danger">
                                    {exportError}
                                </ReportAlert>
                            )}

                            {/* OUTSTANDING TABLE */}

                            {outstandingLoading ? (
                                <LoadingState
                                    message="Loading outstanding payments..."
                                />
                            ) : (
                                <div className="report-table-wrapper">
                                    <table className="report-table">
                                        <thead>
                                            <tr>
                                                <th>Booking</th>
                                                <th>Customer</th>
                                                <th>Room</th>
                                                <th>Status</th>
                                                <th>Total Amount</th>
                                                <th>Paid</th>
                                                <th>Outstanding</th>
                                                <th>Checkout</th>
                                            </tr>
                                        </thead>

                                        <tbody>
                                            {outstandingRows.map(
                                                (item) => (
                                                    <tr key={item.id}>

                                                        <td>
                                                            <strong>
                                                                #{item.id}
                                                            </strong>
                                                        </td>

                                                        <td>
                                                            {item.customer_name}
                                                        </td>

                                                        <td>
                                                            {item.room_number}

                                                            <small className="report-muted">
                                                                {item.room_type}
                                                            </small>
                                                        </td>

                                                        <td>
                                                            <span
                                                                className={
                                                                    `report-status ${
                                                                        item.status === "Checked In"
                                                                            ? "checked-in"
                                                                            : "reserved"
                                                                    }`
                                                                }
                                                            >
                                                                {item.status}
                                                            </span>
                                                        </td>

                                                        <td>
                                                            {currency(
                                                                item.total_amount
                                                            )}
                                                        </td>

                                                        <td className="report-positive">
                                                            {currency(
                                                                item.deposit
                                                            )}
                                                        </td>

                                                        <td className="report-negative">
                                                            <strong>
                                                                {currency(
                                                                    item.outstanding_balance
                                                                )}
                                                            </strong>
                                                        </td>

                                                        <td>
                                                            {formatDate(
                                                                item.check_out
                                                            )}
                                                        </td>
                                                    </tr>
                                                )
                                            )}
                                        </tbody>
                                    </table>

                                    {!outstandingRows.length &&
                                        !outstandingError && (
                                            <EmptyState
                                                message="No matching outstanding bookings."
                                            />
                                        )}
                                </div>
                            )}

                            {/* PAGINATION */}

                            <div className="report-pagination">
                                <span>
                                    {outstandingLoading
                                        ? "Loading..."
                                        : outstandingCount > 0
                                            ? `Showing ${
                                                (page - 1) *
                                                    pageSize + 1
                                            } – ${
                                                Math.min(
                                                    page * pageSize,
                                                    outstandingCount
                                                )
                                            } of ${outstandingCount}`
                                            : "0 bookings"}
                                </span>

                                <div>
                                    <select
                                        aria-label="Rows per page"
                                        value={pageSize}
                                        onChange={(event) => {
                                            setPageSize(
                                                Number(
                                                    event.target.value
                                                )
                                            );
                                            setPage(1);
                                        }}
                                    >
                                        {[10, 20, 50, 100].map(
                                            (size) => (
                                                <option
                                                    key={size}
                                                    value={size}
                                                >
                                                    {size} per page
                                                </option>
                                            )
                                        )}
                                    </select>

                                    <button
                                        type="button"
                                        aria-label="Previous page"
                                        disabled={
                                            page <= 1 ||
                                            outstandingLoading
                                        }
                                        onClick={() =>
                                            setPage(
                                                (previous) =>
                                                    previous - 1
                                            )
                                        }
                                    >
                                        <ChevronLeft size={18} />
                                    </button>

                                    <span>
                                        {page} / {totalPages}
                                    </span>

                                    <button
                                        type="button"
                                        aria-label="Next page"
                                        disabled={
                                            page >= totalPages ||
                                            outstandingLoading
                                        }
                                        onClick={() =>
                                            setPage(
                                                (previous) =>
                                                    previous + 1
                                            )
                                        }
                                    >
                                        <ChevronRight size={18} />
                                    </button>
                                </div>
                            </div>

                        </section>
                    )}

                    {/* REPORT METHODOLOGY */}

                    <section className="report-panel report-notes">

                        <h3>Report Information</h3>

                        <p>
                            Financial collections are based on
                            recorded payment and refund
                            transactions. Estimated room revenue
                            is a separate operational metric.
                        </p>

                        <p>
                            Historical occupancy, ADR and RevPAR
                            use actual stay durations and current
                            room inventory as estimated
                            historical capacity.
                        </p>

                        <p>
                            Estimated available room nights:
                            {" "}

                            <strong>
                                {number(
                                    historical.available_room_nights
                                )}
                            </strong>
                        </p>

                        <p>
                            Occupied room-night equivalents:
                            {" "}

                            <strong>
                                {number(
                                    historical.occupied_room_nights
                                )}
                            </strong>
                        </p>

                        <details>
                            <summary>
                                View calculation methodology
                            </summary>

                            <ul>
                                {[
                                    ...new Set([
                                        ...(financial.report_notes || []),
                                        ...(occupancy.report_notes || []),
                                    ]),
                                ].map((note, index) => (
                                    <li key={index}>
                                        {note}
                                    </li>
                                ))}
                            </ul>
                        </details>

                        <small>
                            Generated at:{" "}

                            {report.generated_at
                                ? new Date(
                                    report.generated_at
                                ).toLocaleString("en-IN")
                                : "N/A"}
                        </small>

                    </section>
                </>
            )}
        </div>
    );
}
