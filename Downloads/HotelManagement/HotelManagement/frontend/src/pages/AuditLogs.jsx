
import {
    useEffect,
    useState,
    useRef,
} from "react";

import {
    Activity,
    Shield,
    ShieldAlert,
    CheckCircle,
    XCircle,
    Wallet,
    RefreshCw,
    Search,
    Eye,
    ChevronLeft,
    ChevronRight,
    X,
    Clock,
    Filter,
    FileText,
    AlertTriangle,
    Users,
} from "lucide-react";

import {
    ResponsiveContainer,
    BarChart,
    Bar,
    PieChart,
    Pie,
    Cell,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
} from "recharts";

import api from "../api/axios";

import AuditSeverity from "../components/AuditSeverity";
import AuditStatus from "../components/AuditStatus";
import AuditTimeline from "../components/AuditTimeline";
import AuditChangeViewer from "../components/AuditChangeViewer";

import "../styles/audit.css";

// ======================================================
// CONSTANTS
// ======================================================

const INITIAL_FILTERS = {
    search: "",
    module: "",
    action: "",
    severity: "",
    status: "",
    actor_role: "",
    start_date: "",
    end_date: "",
    ordering: "-created_at",
};

const TABS = [
    {
        label: "All Events",
        value: "all",
        endpoint: "audit/",
        icon: Activity,
    },
    {
        label: "Security Events",
        value: "security",
        endpoint: "audit/security/",
        icon: Shield,
    },
    {
        label: "Financial Events",
        value: "financial",
        endpoint: "audit/financial/",
        icon: Wallet,
    },
];

const CHART_COLORS = [
    "#c9a66b",
    "#294e70",
    "#059669",
    "#7c3aed",
    "#2563eb",
    "#d97706",
    "#dc2626",
    "#64748b",
];

const STATISTICS = [
    {
        label: "Total Events",
        key: "total_events",
        icon: Activity,
        color: "navy",
    },
    {
        label: "Successful Events",
        key: "successful_events",
        icon: CheckCircle,
        color: "green",
    },
    {
        label: "Failed Events",
        key: "failed_events",
        icon: XCircle,
        color: "red",
    },
    {
        label: "Access Denied",
        key: "denied_events",
        icon: ShieldAlert,
        color: "orange",
    },
    {
        label: "Security Events",
        key: "security_events",
        icon: Shield,
        color: "blue",
    },
    {
        label: "Financial Events",
        key: "financial_events",
        icon: Wallet,
        color: "gold",
    },
    {
        label: "Critical Events",
        key: "critical_events",
        icon: AlertTriangle,
        color: "red",
    },
    {
        label: "Unique Actors",
        key: "unique_actors",
        icon: Users,
        color: "purple",
    },
];

// ======================================================
// HELPER FUNCTIONS
// ======================================================

function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return date.toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
    });
}

function formatNumber(value) {
    if (
        value === null ||
        value === undefined
    ) {
        return "—";
    }

    const number = Number(value);

    return Number.isFinite(number)
        ? number.toLocaleString("en-IN")
        : "—";
}

function formatFieldName(value) {
    return String(value)
        .replaceAll("_", " ")
        .replace(/\b\w/g, (character) =>
            character.toUpperCase()
        );
}

function getErrorMessage(error) {
    const data = error.response?.data;

    if (typeof data === "string") {
        return data;
    }

    if (typeof data?.detail === "string") {
        return data.detail;
    }

    if (data && typeof data === "object") {
        return Object.entries(data)
            .map(([key, value]) =>
                `${formatFieldName(key)}: ${
                    Array.isArray(value)
                        ? value.join(", ")
                        : typeof value === "object"
                            ? JSON.stringify(value)
                            : String(value)
                }`
            )
            .join(" | ");
    }

    return (
        "Unable to load audit records. " +
        "Please try again."
    );
}

function isCancelled(error) {
    return (
        error.code === "ERR_CANCELED" ||
        error.name === "CanceledError" ||
        error.name === "AbortError"
    );
}

function buildParams(filters) {
    return Object.fromEntries(
        Object.entries(filters).filter(
            ([, value]) => value !== ""
        )
    );
}

function normalizeRecords(data) {
    if (Array.isArray(data)) {
        return data;
    }

    if (Array.isArray(data?.results)) {
        return data.results;
    }

    return [];
}

// ======================================================
// STATISTICS CARD
// ======================================================

function StatCard({
    label,
    value,
    icon: Icon,
    color,
}) {
    return (
        <article className="audit-stat-card">
            <div
                className={
                    `audit-stat-icon audit-color-${color}`
                }
            >
                <Icon size={23} />
            </div>

            <div>
                <p>{label}</p>

                <h2>
                    {formatNumber(value)}
                </h2>
            </div>
        </article>
    );
}

// ======================================================
// FILTER SELECT
// ======================================================

function FilterSelect({
    label,
    value,
    options = [],
    onChange,
}) {
    const safeOptions = Array.isArray(options)
        ? options
        : [];

    return (
        <label className="audit-field">
            <span>{label}</span>

            <select
                value={value}
                onChange={(event) =>
                    onChange(event.target.value)
                }
            >
                <option value="">
                    All {label.toLowerCase()}
                </option>

                {safeOptions.map((option) => {
                    const optionValue =
                        typeof option === "string"
                            ? option
                            : option.value;

                    const optionLabel =
                        typeof option === "string"
                            ? option
                            : option.label;

                    return (
                        <option
                            key={optionValue}
                            value={optionValue}
                        >
                            {optionLabel}
                        </option>
                    );
                })}
            </select>
        </label>
    );
}

// ======================================================
// CHART TOOLTIP
// ======================================================

function AuditChartTooltip({
    active,
    payload,
    label,
}) {
    if (
        !active ||
        !payload ||
        payload.length === 0
    ) {
        return null;
    }

    return (
        <div
            style={{
                padding: "12px 16px",
                borderRadius: "10px",
                border: "1px solid var(--border, #e2e8f0)",
                background: "var(--surface, #ffffff)",
                color: "var(--text-primary, #0f172a)",
                boxShadow: "var(--shadow-md)",
                fontSize: "12px",
            }}
        >
            {label && (
                <strong>{label}</strong>
            )}

            {payload.map((item, index) => (
                <div
                    key={`${item.name}-${index}`}
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        marginTop: "8px",
                    }}
                >
                    <span
                        style={{
                            width: "9px",
                            height: "9px",
                            borderRadius: "3px",
                            background:
                                item.color ||
                                item.payload?.fill ||
                                "#c9a66b",
                        }}
                    />

                    <span>
                        {item.name}:{" "}
                        <strong>
                            {formatNumber(item.value)}
                        </strong>
                    </span>
                </div>
            ))}
        </div>
    );
}

// ======================================================
// DAILY ACTIVITY CHART
// ======================================================

function DailyActivityChart({
    data = [],
    loading = false,
}) {
    const records = [...data]
        .sort((first, second) =>
            String(first.date).localeCompare(
                String(second.date)
            )
        )
        .slice(-14)
        .map((item) => {
            const total = Number(item.count) || 0;

            const success =
                Number(item.success_count) || 0;

            const failed =
                Number(item.failed_count) || 0;

            const denied =
                Number(item.denied_count) || 0;

            return {
                date: String(item.date),
                label: String(item.date).slice(5),
                success,
                failed,
                denied,
                other: Math.max(
                    0,
                    total - success - failed - denied
                ),
            };
        });

    return (
        <section className="audit-chart-card">
            <div className="audit-section-heading">
                <div>
                    <h3>Daily Activity</h3>

                    <p>
                        Latest 14 dates containing
                        recorded audit events
                    </p>
                </div>

                <Activity size={22} />
            </div>

            {loading ? (
                <div className="audit-chart-empty">
                    Loading activity...
                </div>
            ) : records.length === 0 ? (
                <div className="audit-chart-empty">
                    No activity available.
                </div>
            ) : (
                <div className="audit-recharts">
                    <ResponsiveContainer
                        width="100%"
                        height="100%"
                    >
                        <BarChart
                            data={records}
                            margin={{
                                top: 10,
                                right: 10,
                                left: -15,
                                bottom: 5,
                            }}
                        >
                            <CartesianGrid
                                strokeDasharray="3 3"
                                vertical={false}
                            />

                            <XAxis
                                dataKey="label"
                                axisLine={false}
                                tickLine={false}
                                tickMargin={10}
                            />

                            <YAxis
                                allowDecimals={false}
                                axisLine={false}
                                tickLine={false}
                            />

                            <Tooltip
                                content={
                                    <AuditChartTooltip />
                                }
                                cursor={{
                                    fill: "#c9a66b15",
                                }}
                            />

                            <Legend
                                iconType="circle"
                                iconSize={9}
                            />

                            <Bar
                                dataKey="success"
                                name="Success"
                                stackId="events"
                                fill="#16a34a"
                                maxBarSize={35}
                                isAnimationActive={false}
                            />

                            <Bar
                                dataKey="failed"
                                name="Failed"
                                stackId="events"
                                fill="#ef4444"
                                maxBarSize={35}
                                isAnimationActive={false}
                            />

                            <Bar
                                dataKey="denied"
                                name="Denied"
                                stackId="events"
                                fill="#d97706"
                                maxBarSize={35}
                                isAnimationActive={false}
                            />

                            {records.some(
                                (item) => item.other > 0
                            ) && (
                                <Bar
                                    dataKey="other"
                                    name="Other"
                                    stackId="events"
                                    fill="#64748b"
                                    maxBarSize={35}
                                    isAnimationActive={false}
                                />
                            )}
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            )}
        </section>
    );
}

// ======================================================
// MODULE DISTRIBUTION CHART
// ======================================================

function ModuleChart({
    data = [],
    loading = false,
}) {
    const sortedRecords = [...data]
        .map((item) => ({
            name: item.module || "Unknown",
            value: Number(item.count) || 0,
        }))
        .filter((item) => item.value > 0)
        .sort(
            (first, second) =>
                second.value - first.value
        );

    const records = sortedRecords.slice(0, 7);

    const remaining = sortedRecords
        .slice(7)
        .reduce(
            (total, item) => total + item.value,
            0
        );

    if (remaining > 0) {
        records.push({
            name: "Other modules",
            value: remaining,
        });
    }

    const total = records.reduce(
        (sum, item) => sum + item.value,
        0
    );

    return (
        <section className="audit-chart-card">
            <div className="audit-section-heading">
                <div>
                    <h3>Activity by Module</h3>

                    <p>
                        Distribution of recorded events
                    </p>
                </div>

                <FileText size={22} />
            </div>

            {loading ? (
                <div className="audit-chart-empty">
                    Loading module activity...
                </div>
            ) : total === 0 ? (
                <div className="audit-chart-empty">
                    No module activity available.
                </div>
            ) : (
                <>
                    <div
                        className="audit-recharts"
                        style={{ height: "220px" }}
                    >
                        <ResponsiveContainer
                            width="100%"
                            height="100%"
                        >
                            <PieChart>
                                <Pie
                                    data={records}
                                    dataKey="value"
                                    nameKey="name"
                                    cx="50%"
                                    cy="50%"
                                    innerRadius="58%"
                                    outerRadius="85%"
                                    paddingAngle={3}
                                    stroke="none"
                                    isAnimationActive={false}
                                >
                                    {records.map(
                                        (item, index) => (
                                            <Cell
                                                key={item.name}
                                                fill={
                                                    CHART_COLORS[
                                                        index %
                                                        CHART_COLORS.length
                                                    ]
                                                }
                                            />
                                        )
                                    )}
                                </Pie>

                                <Tooltip
                                    content={
                                        <AuditChartTooltip />
                                    }
                                />

                                <text
                                    x="50%"
                                    y="47%"
                                    textAnchor="middle"
                                    dominantBaseline="middle"
                                    fill="var(--text-primary, #0f172a)"
                                    fontSize="24"
                                    fontWeight="700"
                                >
                                    {formatNumber(total)}
                                </text>

                                <text
                                    x="50%"
                                    y="59%"
                                    textAnchor="middle"
                                    fill="var(--text-secondary, #64748b)"
                                    fontSize="11"
                                >
                                    Events
                                </text>
                            </PieChart>
                        </ResponsiveContainer>
                    </div>

                    <div className="audit-module-chart">
                        {records.map((item, index) => (
                            <div
                                key={item.name}
                                className="audit-module-label"
                                style={{ marginBottom: 0 }}
                            >
                                <span
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "8px",
                                    }}
                                >
                                    <i
                                        style={{
                                            width: "10px",
                                            height: "10px",
                                            borderRadius: "3px",
                                            background:
                                                CHART_COLORS[
                                                    index %
                                                    CHART_COLORS.length
                                                ],
                                        }}
                                    />

                                    {item.name}
                                </span>

                                <strong>
                                    {formatNumber(item.value)}
                                    {" · "}
                                    {(
                                        (item.value / total) *
                                        100
                                    ).toFixed(1)}
                                    %
                                </strong>
                            </div>
                        ))}
                    </div>
                </>
            )}
        </section>
    );
}

// ======================================================
// AUDIT DETAIL MODAL
// ======================================================

function AuditDetailModal({
    eventId,
    onClose,
}) {
    const dialogRef = useRef(null);

    const [record, setRecord] =
        useState(null);

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState("");

    // Load complete event information.

    useEffect(() => {
        const controller =
            new AbortController();

        async function loadDetail() {
            setLoading(true);
            setError("");
            setRecord(null);

            try {
                const response = await api.get(
                    `audit/${eventId}/`,
                    {
                        signal: controller.signal,
                    }
                );

                if (!controller.signal.aborted) {
                    setRecord(response.data);
                }
            } catch (error) {
                if (
                    !controller.signal.aborted &&
                    !isCancelled(error)
                ) {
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

        loadDetail();

        return () => controller.abort();
    }, [eventId]);

    // Native dialog provides modal focus handling.

    useEffect(() => {
        const dialog = dialogRef.current;

        const previousFocus =
            document.activeElement;

        if (dialog && !dialog.open) {
            dialog.showModal();
        }

        return () => {
            if (dialog?.open) {
                dialog.close();
            }

            previousFocus?.focus();
        };
    }, []);

    return (
        <dialog
            ref={dialogRef}
            className="audit-modal"
            aria-labelledby="audit-modal-title"
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
            onClick={(event) => {
                if (
                    event.target ===
                    event.currentTarget
                ) {
                    const rect =
                        event.currentTarget
                            .getBoundingClientRect();

                    const outside =
                        event.clientX < rect.left ||
                        event.clientX > rect.right ||
                        event.clientY < rect.top ||
                        event.clientY > rect.bottom;

                    if (outside) {
                        onClose();
                    }
                }
            }}
            style={{
                position: "fixed",
                inset: 0,
                margin: "auto",
                padding: 0,
                width: "min(950px, calc(100% - 24px))",
            }}
        >
            <header className="audit-modal-header">
                <div>
                    <h2 id="audit-modal-title">
                        Audit Event Details
                    </h2>

                    <p>
                        Read-only activity record
                    </p>
                </div>

                <button
                    type="button"
                    className="audit-icon-button"
                    aria-label="Close audit details"
                    onClick={onClose}
                    autoFocus
                >
                    <X size={22} />
                </button>
            </header>

            <div className="audit-modal-body">
                {loading && (
                    <div className="audit-loading">
                        <RefreshCw
                            className="audit-spin"
                            size={24}
                        />

                        Loading event details...
                    </div>
                )}

                {error && (
                    <div
                        role="alert"
                        className="audit-error"
                    >
                        {error}
                    </div>
                )}

                {record && (
                    <>
                        {/* EVENT BANNER */}

                        <div className="audit-event-banner">
                            <div>
                                <h3>
                                    {record.action}
                                </h3>

                                <p>
                                    {record.description ||
                                        "No description recorded."}
                                </p>
                            </div>

                            <div className="audit-event-badges">
                                <AuditStatus
                                    status={record.status}
                                />

                                <AuditSeverity
                                    severity={record.severity}
                                />
                            </div>
                        </div>

                        {/* EVENT INFORMATION */}

                        <h3 className="audit-detail-heading">
                            Event Information
                        </h3>

                        <div className="audit-detail-grid">
                            {[
                                [
                                    "Event ID",
                                    record.event_id,
                                ],
                                [
                                    "Module",
                                    record.module,
                                ],
                                [
                                    "Actor",
                                    record.actor_display ||
                                    record.actor_username ||
                                    "Anonymous",
                                ],
                                [
                                    "Role",
                                    record.actor_role,
                                ],
                                [
                                    "Entity Type",
                                    record.entity_type,
                                ],
                                [
                                    "Entity ID",
                                    record.entity_id,
                                ],
                                [
                                    "Entity",
                                    record.entity_label,
                                ],
                                [
                                    "Timestamp",
                                    formatDate(
                                        record.created_at
                                    ),
                                ],
                                [
                                    "HTTP Method",
                                    record.request_method,
                                ],
                                [
                                    "Response Status",
                                    record.response_status,
                                ],
                                [
                                    "IP Address",
                                    record.ip_address,
                                ],
                                [
                                    "Request ID",
                                    record.request_id,
                                ],
                                [
                                    "Security Event",
                                    record.is_security_event
                                        == null
                                        ? "—"
                                        : record.is_security_event
                                            ? "Yes"
                                            : "No",
                                ],
                                [
                                    "Financial Event",
                                    record.is_financial_event
                                        == null
                                        ? "—"
                                        : record.is_financial_event
                                            ? "Yes"
                                            : "No",
                                ],
                            ].map(([label, value]) => (
                                <div
                                    key={label}
                                    className="audit-detail-item"
                                >
                                    <span>{label}</span>

                                    <strong>
                                        {value === null ||
                                        value === undefined ||
                                        value === ""
                                            ? "—"
                                            : String(value)}
                                    </strong>
                                </div>
                            ))}
                        </div>

                        {/* REQUEST INFORMATION */}

                        <h3 className="audit-detail-heading">
                            Request Information
                        </h3>

                        <div className="audit-request-info">
                            <span>Endpoint</span>

                            <code>
                                {record.request_path || "—"}
                            </code>

                            <span>User Agent</span>

                            <code>
                                {record.user_agent || "—"}
                            </code>
                        </div>

                        {/* BEFORE AND AFTER CHANGES */}

                        <AuditChangeViewer
                            oldValues={record.old_values}
                            newValues={record.new_values}
                            changedFields={record.changed_fields}
                        />

                        {/* METADATA */}

                        <h3 className="audit-detail-heading">
                            Additional Metadata
                        </h3>

                        <pre className="audit-json">
                            {JSON.stringify(
                                record.metadata || {},
                                null,
                                2
                            )}
                        </pre>
                    </>
                )}
            </div>

            <footer className="audit-modal-footer">
                <button
                    type="button"
                    className="audit-button audit-button-primary"
                    onClick={onClose}
                >
                    Close
                </button>
            </footer>
        </dialog>
    );
}

// ======================================================
// MAIN AUDIT DASHBOARD
// ======================================================

export default function AuditLogs() {
    const [tab, setTab] =
        useState("all");

    const [filters, setFilters] =
        useState({
            ...INITIAL_FILTERS,
        });

    const [appliedFilters, setAppliedFilters] =
        useState({
            ...INITIAL_FILTERS,
        });

    const [choices, setChoices] =
        useState({});

    const [records, setRecords] =
        useState([]);

    const [summary, setSummary] =
        useState(null);

    const [recentEvents, setRecentEvents] =
        useState([]);

    const [page, setPage] =
        useState(1);

    const [pageSize, setPageSize] =
        useState(20);

    const [count, setCount] =
        useState(0);

    const [loading, setLoading] =
        useState(true);

    const [summaryLoading, setSummaryLoading] =
        useState(true);

    const [recentLoading, setRecentLoading] =
        useState(true);

    const [error, setError] =
        useState("");

    const [summaryError, setSummaryError] =
        useState("");

    const [recentError, setRecentError] =
        useState("");

    const [choicesError, setChoicesError] =
        useState("");

    const [filterError, setFilterError] =
        useState("");

    const [refreshKey, setRefreshKey] =
        useState(0);

    const [lastUpdated, setLastUpdated] =
        useState(null);

    const [autoRefresh, setAutoRefresh] =
        useState(true);

    const [selectedEvent, setSelectedEvent] =
        useState(null);

    // ==================================================
    // LOAD FILTER OPTIONS
    // ==================================================

    useEffect(() => {
        const controller =
            new AbortController();

        async function loadChoices() {
            setChoicesError("");

            try {
                const response = await api.get(
                    "audit/choices/",
                    {
                        signal: controller.signal,
                    }
                );

                if (!controller.signal.aborted) {
                    setChoices(response.data || {});
                }
            } catch (error) {
                if (
                    !controller.signal.aborted &&
                    !isCancelled(error)
                ) {
                    setChoicesError(
                        getErrorMessage(error)
                    );
                }
            }
        }

        loadChoices();

        return () => controller.abort();
    }, [refreshKey]);

    // ==================================================
    // LOAD AUDIT RECORDS
    // ==================================================

    useEffect(() => {
        const controller =
            new AbortController();

        async function loadRecords() {
            setLoading(true);
            setError("");
            setRecords([]);

            const endpoint =
                TABS.find(
                    (item) => item.value === tab
                )?.endpoint || "audit/";

            try {
                const response = await api.get(
                    endpoint,
                    {
                        params: {
                            ...buildParams(
                                appliedFilters
                            ),
                            page,
                            page_size: pageSize,
                        },
                        signal: controller.signal,
                    }
                );

                if (!controller.signal.aborted) {
                    const items =
                        normalizeRecords(response.data);

                    const total = Number(
                        response.data?.count ??
                        items.length
                    );

                    setRecords(items);
                    setCount(total);

                    const maximumPage = Math.max(
                        1,
                        Math.ceil(total / pageSize)
                    );

                    if (page > maximumPage) {
                        setPage(maximumPage);
                    }

                    setLastUpdated(new Date());
                }
            } catch (error) {
                if (
                    controller.signal.aborted ||
                    isCancelled(error)
                ) {
                    return;
                }

                if (
                    error.response?.status === 404 &&
                    page > 1
                ) {
                    setPage(1);
                    return;
                }

                setError(getErrorMessage(error));
                setRecords([]);
                setCount(0);
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        loadRecords();

        return () => controller.abort();
    }, [
        tab,
        appliedFilters,
        page,
        pageSize,
        refreshKey,
    ]);

    // ==================================================
    // LOAD SUMMARY STATISTICS
    // ==================================================

    useEffect(() => {
        const controller =
            new AbortController();

        async function loadSummary() {
            setSummaryLoading(true);
            setSummaryError("");
            setSummary(null);

            const params =
                buildParams(appliedFilters);

            delete params.ordering;

            try {
                const response = await api.get(
                    "audit/summary/",
                    {
                        params,
                        signal: controller.signal,
                    }
                );

                if (!controller.signal.aborted) {
                    setSummary(response.data);
                }
            } catch (error) {
                if (
                    !controller.signal.aborted &&
                    !isCancelled(error)
                ) {
                    setSummaryError(
                        getErrorMessage(error)
                    );
                }
            } finally {
                if (!controller.signal.aborted) {
                    setSummaryLoading(false);
                }
            }
        }

        loadSummary();

        return () => controller.abort();
    }, [appliedFilters, refreshKey]);

    // ==================================================
    // LOAD RECENT SYSTEM ACTIVITY
    // ==================================================

    useEffect(() => {
        const controller =
            new AbortController();

        async function loadRecentEvents() {
            setRecentLoading(true);
            setRecentError("");
            setRecentEvents([]);

            try {
                const response = await api.get(
                    "audit/recent/",
                    {
                        signal: controller.signal,
                    }
                );

                if (!controller.signal.aborted) {
                    const items = normalizeRecords(
                        response.data
                    );

                    const sorted = [...items].sort(
                        (first, second) =>
                            new Date(second.created_at) -
                            new Date(first.created_at)
                    );

                    setRecentEvents(sorted);
                }
            } catch (error) {
                if (
                    !controller.signal.aborted &&
                    !isCancelled(error)
                ) {
                    setRecentError(
                        getErrorMessage(error)
                    );
                }
            } finally {
                if (!controller.signal.aborted) {
                    setRecentLoading(false);
                }
            }
        }

        loadRecentEvents();

        return () => controller.abort();
    }, [refreshKey]);

    // ==================================================
    // AUTOMATIC REFRESH
    // ==================================================

    useEffect(() => {
        if (
            !autoRefresh ||
            selectedEvent !== null
        ) {
            return;
        }

        const timer = setInterval(() => {
            if (
                document.visibilityState === "visible"
            ) {
                setRefreshKey(
                    (previous) => previous + 1
                );
            }
        }, 60000);

        return () => clearInterval(timer);
    }, [autoRefresh, selectedEvent]);

    // ==================================================
    // FILTER HANDLERS
    // ==================================================

    function updateFilter(key, value) {
        setFilters((previous) => ({
            ...previous,
            [key]: value,
        }));
    }

    function applyFilters(event) {
        event.preventDefault();

        if (
            filters.start_date &&
            filters.end_date &&
            filters.start_date > filters.end_date
        ) {
            setFilterError(
                "End date must be on or after start date."
            );

            return;
        }

        setFilterError("");
        setPage(1);

        setAppliedFilters({
            ...filters,
            search: filters.search.trim(),
        });
    }

    function resetFilters() {
        setFilters({
            ...INITIAL_FILTERS,
        });

        setAppliedFilters({
            ...INITIAL_FILTERS,
        });

        setFilterError("");
        setPage(1);
    }

    function changeTab(value) {
        setTab(value);
        setPage(1);
    }

    function refreshDashboard() {
        setRefreshKey(
            (previous) => previous + 1
        );
    }

    function viewEvent(event) {
        if (event?.id != null) {
            setSelectedEvent(event.id);
        }
    }

    const totalPages = Math.max(
        1,
        Math.ceil(count / pageSize)
    );

    const firstRecord = count
        ? (page - 1) * pageSize + 1
        : 0;

    const lastRecord = Math.min(
        page * pageSize,
        count
    );

    const activeFilterCount = Object.entries(
        appliedFilters
    ).filter(
        ([key, value]) =>
            key !== "ordering" &&
            value !== ""
    ).length;

    const refreshing =
        loading ||
        summaryLoading ||
        recentLoading;

    // ==================================================
    // RENDER DASHBOARD
    // ==================================================

    return (
        <main className="audit-page">

            {/* PAGE HEADER */}

            <header className="audit-page-header">
                <div>
                    <div className="audit-eyebrow">
                        GRANDSTAY SECURITY CENTER
                    </div>

                    <div className="audit-page-title">
                        <Shield size={30} />

                        <h1>Audit Logs</h1>
                    </div>

                    <p>
                        Monitor system activity,
                        security events and
                        operational changes.
                    </p>
                </div>

                <div className="audit-header-actions">
                    <label className="audit-auto-refresh">
                        <input
                            type="checkbox"
                            checked={autoRefresh}
                            onChange={(event) =>
                                setAutoRefresh(
                                    event.target.checked
                                )
                            }
                        />

                        Auto refresh
                    </label>

                    <button
                        type="button"
                        className="audit-button audit-button-primary"
                        onClick={refreshDashboard}
                        disabled={refreshing}
                    >
                        <RefreshCw
                            size={17}
                            className={
                                refreshing
                                    ? "audit-spin"
                                    : ""
                            }
                        />

                        Refresh
                    </button>
                </div>
            </header>

            <div className="audit-update-info">
                <Clock size={14} />

                {lastUpdated
                    ? `Activity history updated: ${
                        formatDate(lastUpdated)
                    }`
                    : "Waiting for audit data"}

                {autoRefresh && (
                    <span>
                        · Auto refresh every 60 seconds
                    </span>
                )}
            </div>

            {/* SUMMARY ERRORS */}

            {summaryError && (
                <div
                    role="alert"
                    className="audit-error"
                >
                    <AlertTriangle size={18} />

                    {summaryError}
                </div>
            )}

            {/* SUMMARY STATISTICS */}

            <div className="audit-summary-caption">
                Overview for applied filters
                across all event types

                {summaryLoading
                    ? " · Updating..."
                    : ""}
            </div>

            <div className="audit-stats-grid">
                {STATISTICS.map((item) => (
                    <StatCard
                        key={item.key}
                        label={item.label}
                        value={summary?.[item.key]}
                        icon={item.icon}
                        color={item.color}
                    />
                ))}
            </div>

            {/* SECURITY OVERVIEW */}

            <div className="audit-security-overview">
                {[
                    [
                        "Successful Logins",
                        summary?.login_events,
                    ],
                    [
                        "Failed Logins",
                        summary?.failed_login_events,
                    ],
                    [
                        "Permission Denied",
                        summary?.permission_denied_events,
                    ],
                    [
                        "Today's Events",
                        summary?.today_events,
                    ],
                ].map(([label, value]) => (
                    <div key={label}>
                        <span>{label}</span>

                        <strong>
                            {formatNumber(value)}
                        </strong>
                    </div>
                ))}
            </div>

            {/* ANALYTICS CHARTS */}

            <div className="audit-charts-grid">
                <DailyActivityChart
                    data={
                        summary?.daily_breakdown || []
                    }
                    loading={summaryLoading}
                />

                <ModuleChart
                    data={
                        summary?.module_breakdown || []
                    }
                    loading={summaryLoading}
                />
            </div>

            {/* RECENT ACTIVITY */}

            {recentError ? (
                <section className="audit-chart-card">
                    <div className="audit-section-heading">
                        <div>
                            <h3>Recent Activity</h3>

                            <p>
                                Latest recorded system events
                            </p>
                        </div>

                        <Activity size={22} />
                    </div>

                    <div
                        className="audit-error"
                        role="alert"
                    >
                        {recentError}

                        <button
                            type="button"
                            className="audit-button audit-button-secondary"
                            onClick={refreshDashboard}
                        >
                            Retry
                        </button>
                    </div>
                </section>
            ) : (
                <AuditTimeline
                    events={recentEvents}
                    loading={recentLoading}
                    onView={viewEvent}
                    limit={6}
                />
            )}

            {/* AUDIT EVENT REGISTRY */}

            <section className="audit-records-card">
                <div className="audit-records-heading">
                    <div>
                        <h2>Activity History</h2>

                        <p>
                            Search and inspect
                            recorded audit events.
                        </p>
                    </div>

                    <span className="audit-readonly">
                        <Shield size={14} />

                        Read only
                    </span>
                </div>

                {/* EVENT TABS */}

                <div
                    className="audit-tabs"
                    aria-label="Event categories"
                >
                    {TABS.map((item) => {
                        const Icon = item.icon;

                        return (
                            <button
                                type="button"
                                key={item.value}
                                className={
                                    tab === item.value
                                        ? "audit-tab audit-tab-active"
                                        : "audit-tab"
                                }
                                aria-pressed={
                                    tab === item.value
                                }
                                onClick={() =>
                                    changeTab(item.value)
                                }
                            >
                                <Icon size={17} />

                                {item.label}
                            </button>
                        );
                    })}
                </div>

                {/* ADVANCED FILTERS */}

                <form
                    className="audit-filter-panel"
                    onSubmit={applyFilters}
                >
                    <div className="audit-filter-heading">
                        <Filter size={17} />

                        <strong>Filters</strong>

                        {activeFilterCount > 0 && (
                            <span className="audit-filter-count">
                                {activeFilterCount} active
                            </span>
                        )}
                    </div>

                    {choicesError && (
                        <div
                            role="alert"
                            className="audit-error"
                        >
                            Filter options unavailable:{" "}
                            {choicesError}
                        </div>
                    )}

                    <label className="audit-search">
                        <Search size={19} />

                        <input
                            type="search"
                            aria-label="Search audit events"
                            placeholder="Search username, entity, event ID..."
                            value={filters.search}
                            onChange={(event) =>
                                updateFilter(
                                    "search",
                                    event.target.value
                                )
                            }
                        />
                    </label>

                    <div className="audit-filter-grid">
                        {[
                            [
                                "Modules",
                                "module",
                                choices.modules,
                            ],
                            [
                                "Actions",
                                "action",
                                choices.actions,
                            ],
                            [
                                "Severities",
                                "severity",
                                choices.severities,
                            ],
                            [
                                "Statuses",
                                "status",
                                choices.statuses,
                            ],
                            [
                                "Roles",
                                "actor_role",
                                choices.roles,
                            ],
                        ].map(
                            ([label, key, options]) => (
                                <FilterSelect
                                    key={key}
                                    label={label}
                                    value={filters[key]}
                                    options={options}
                                    onChange={(value) =>
                                        updateFilter(
                                            key,
                                            value
                                        )
                                    }
                                />
                            )
                        )}

                        <label className="audit-field">
                            <span>Start Date</span>

                            <input
                                type="date"
                                value={filters.start_date}
                                onChange={(event) =>
                                    updateFilter(
                                        "start_date",
                                        event.target.value
                                    )
                                }
                            />
                        </label>

                        <label className="audit-field">
                            <span>End Date</span>

                            <input
                                type="date"
                                value={filters.end_date}
                                onChange={(event) =>
                                    updateFilter(
                                        "end_date",
                                        event.target.value
                                    )
                                }
                            />
                        </label>

                        <label className="audit-field">
                            <span>Sort By</span>

                            <select
                                value={filters.ordering}
                                onChange={(event) =>
                                    updateFilter(
                                        "ordering",
                                        event.target.value
                                    )
                                }
                            >
                                <option value="-created_at">
                                    Newest first
                                </option>

                                <option value="created_at">
                                    Oldest first
                                </option>

                                <option value="module">
                                    Module A–Z
                                </option>

                                <option value="actor_username">
                                    Username A–Z
                                </option>
                            </select>
                        </label>
                    </div>

                    {filterError && (
                        <div
                            role="alert"
                            className="audit-error"
                        >
                            {filterError}
                        </div>
                    )}

                    <div className="audit-filter-actions">
                        <button
                            type="button"
                            className="audit-button audit-button-secondary"
                            onClick={resetFilters}
                        >
                            Reset Filters
                        </button>

                        <button
                            type="submit"
                            className="audit-button audit-button-primary"
                        >
                            <Search size={16} />

                            Apply Filters
                        </button>
                    </div>
                </form>

                {/* API ERROR */}

                {error && (
                    <div
                        role="alert"
                        className="audit-error"
                    >
                        <AlertTriangle size={18} />

                        {error}

                        <button
                            type="button"
                            className="audit-button audit-button-secondary"
                            onClick={() => {
                                setPage(1);
                                refreshDashboard();
                            }}
                        >
                            Retry
                        </button>
                    </div>
                )}

                {/* AUDIT TABLE */}

                <div
                    className="audit-table-wrapper"
                    aria-busy={loading}
                >
                    <table className="audit-table">
                        <thead>
                            <tr>
                                <th>Timestamp</th>
                                <th>Actor</th>
                                <th>Module</th>
                                <th>Action</th>
                                <th>Entity</th>
                                <th>Severity</th>
                                <th>Status</th>
                                <th>HTTP</th>
                                <th>Details</th>
                            </tr>
                        </thead>

                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan={9}>
                                        <div className="audit-loading">
                                            <RefreshCw
                                                className="audit-spin"
                                                size={24}
                                            />

                                            Loading audit records...
                                        </div>
                                    </td>
                                </tr>
                            ) : records.length === 0 ? (
                                <tr>
                                    <td colSpan={9}>
                                        <div className="audit-empty">
                                            <FileText size={34} />

                                            <h3>
                                                {error
                                                    ? "Unable to load records"
                                                    : "No audit records found"}
                                            </h3>

                                            <p>
                                                {error
                                                    ? "Retry the request."
                                                    : "Try changing the applied filters."}
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                records.map((record) => (
                                    <tr key={record.id}>
                                        {/* TIMESTAMP */}

                                        <td>
                                            <div className="audit-cell-primary">
                                                {formatDate(
                                                    record.created_at
                                                )}
                                            </div>
                                        </td>

                                        {/* ACTOR */}

                                        <td>
                                            <div className="audit-cell-primary">
                                                {record.actor_display ||
                                                    record.actor_username ||
                                                    "Anonymous"}
                                            </div>

                                            <div className="audit-cell-secondary">
                                                {record.actor_role || "—"}
                                            </div>
                                        </td>

                                        {/* MODULE */}

                                        <td>
                                            <span className="audit-module-tag">
                                                {record.module || "—"}
                                            </span>
                                        </td>

                                        {/* ACTION */}

                                        <td>
                                            <div className="audit-cell-primary">
                                                {record.action}
                                            </div>

                                            {record.changed_fields_count > 0 && (
                                                <div className="audit-cell-secondary">
                                                    {record.changed_fields_count}
                                                    {" changed fields"}
                                                </div>
                                            )}
                                        </td>

                                        {/* ENTITY */}

                                        <td>
                                            {record.entity_label ||
                                                (
                                                    record.entity_type &&
                                                    record.entity_id != null
                                                        ? `${record.entity_type} #${record.entity_id}`
                                                        : "—"
                                                )}
                                        </td>

                                        {/* SEVERITY */}

                                        <td>
                                            <AuditSeverity
                                                severity={
                                                    record.severity
                                                }
                                            />
                                        </td>

                                        {/* STATUS */}

                                        <td>
                                            <AuditStatus
                                                status={
                                                    record.status
                                                }
                                            />
                                        </td>

                                        {/* HTTP STATUS */}

                                        <td>
                                            {record.response_status ?? "—"}
                                        </td>

                                        {/* DETAILS */}

                                        <td>
                                            <button
                                                type="button"
                                                className="audit-view-button"
                                                aria-label={
                                                    `View audit event ${record.event_id}`
                                                }
                                                onClick={() =>
                                                    viewEvent(record)
                                                }
                                            >
                                                <Eye size={17} />

                                                View
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* PAGINATION */}

                <div className="audit-pagination">
                    <span>
                        Showing{" "}
                        {loading ? "—" : firstRecord}
                        –
                        {loading ? "—" : lastRecord}
                        {" of "}
                        {formatNumber(count)}
                        {" events"}
                    </span>

                    <div className="audit-pagination-controls">
                        <label>
                            Rows:

                            <select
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
                                            {size}
                                        </option>
                                    )
                                )}
                            </select>
                        </label>

                        <button
                            type="button"
                            className="audit-icon-button"
                            disabled={
                                page <= 1 ||
                                loading
                            }
                            onClick={() =>
                                setPage(
                                    (previous) =>
                                        previous - 1
                                )
                            }
                            aria-label="Previous page"
                        >
                            <ChevronLeft size={20} />
                        </button>

                        <span>
                            {page} / {totalPages}
                        </span>

                        <button
                            type="button"
                            className="audit-icon-button"
                            disabled={
                                page >= totalPages ||
                                loading
                            }
                            onClick={() =>
                                setPage(
                                    (previous) =>
                                        previous + 1
                                )
                            }
                            aria-label="Next page"
                        >
                            <ChevronRight size={20} />
                        </button>
                    </div>
                </div>
            </section>

            {/* AUDIT DETAIL MODAL */}

            {selectedEvent !== null && (
                <AuditDetailModal
                    eventId={selectedEvent}
                    onClose={() =>
                        setSelectedEvent(null)
                    }
                />
            )}
        </main>
    );
}
