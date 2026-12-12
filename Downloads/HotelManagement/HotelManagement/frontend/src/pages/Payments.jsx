import { useEffect, useState } from "react";

import {
    Wallet,
    Banknote,
    Receipt,
    Undo2,
    Search,
    RefreshCw,
    Eye,
    Download,
    Plus,
    ChevronLeft,
    ChevronRight,
    AlertTriangle,
} from "lucide-react";

import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend } from "recharts";
import PaymentMethod from "../components/PaymentMethod";
import TransactionStatus from "../components/TransactionStatus";

import api from "../api/axios";

import Modal from "../components/Modal";

import { useAuth } from "../context/AuthContext";

import "../styles/management.css";
import "../styles/payments.css";


// ==========================================
// CONSTANTS
// ==========================================

const PAYMENT_METHODS = [
    "Cash",
    "UPI",
    "Card",
    "Bank Transfer",
    "Other",
    "Unknown",
];

const EMPTY_FILTERS = {
    search: "",
    payment_method: "",
    transaction_type: "",
    start_date: "",
    end_date: "",
    ordering: "-created_at",
    is_legacy: "",
};

const EMPTY_PAYMENT = {
    booking: "",
    amount: "",
    payment_method: "Cash",
    external_reference: "",
    notes: "",
};

const EMPTY_REFUND = {
    amount: "",
    reason: "",
    payment_method: "Cash",
    external_reference: "",
};


// ==========================================
// HELPER FUNCTIONS
// ==========================================

const money = (value) =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
    }).format(Number(value || 0));


const formatDate = (value) => {
    if (!value) return "Not available";

    return new Date(value).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
    });
};


const getError = (error) => {
    const data = error.response?.data;

    if (!data) {
        return error.message || "Something went wrong.";
    }

    if (typeof data === "string") {
        return data;
    }

    return Object.entries(data)
        .map(([key, value]) => {
            const message = Array.isArray(value)
                ? value.join(", ")
                : typeof value === "object"
                    ? JSON.stringify(value)
                    : value;

            return `${key}: ${message}`;
        })
        .join(" | ");
};


const fetchAll = async (endpoint) => {
    let url = endpoint;
    let records = [];

    while (url) {
        const response = await api.get(url);

        if (Array.isArray(response.data)) {
            return [...records, ...response.data];
        }

        records = [
            ...records,
            ...(response.data.results || []),
        ];

        url = response.data.next;
    }

    return records;
};


// ==========================================
// STAT CARD
// ==========================================

function PaymentStatCard({
    title,
    value,
    icon: Icon,
    color,
}) {
    return (
        <div className="payment-stat-card">
            <div className="payment-stat-content">
                <span>{title}</span>
                <h2>{value}</h2>
            </div>

            <div className={`payment-stat-icon ${color}`}>
                <Icon size={23} />
            </div>
        </div>
    );
}


// ==========================================
// DETAIL FIELD
// ==========================================

function DetailField({ label, value }) {
    return (
        <div className="payment-detail-field">
            <span>{label}</span>
            <strong>{value ?? "Not available"}</strong>
        </div>
    );
}


// ==========================================
// PAYMENTS PAGE
// ==========================================

function PaymentAnalytics({ summary }) {
    const methods = (summary.payment_methods || []).map(method => ({
        name: method.payment_method,
        value: Number(method.total_payments),
    })).filter(method => Number.isFinite(method.value) && method.value > 0);
    const colors = ["#c9a66b", "#2563eb", "#059669", "#7c3aed", "#64748b", "#d97706"];
    const totals = [{ name: "Selected filters", Payments: Number(summary.total_payments || 0), Refunds: Number(summary.total_refunds || 0) }];
    const tooltipStyle = { background: "var(--surface, #fff)", color: "var(--text-primary, #0f172a)", border: "1px solid var(--border, #e2e8f0)", borderRadius: 10 };
    return (
        <div className="payment-method-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", marginTop: 0 }}>
            <section className="payment-method-card">
                <h3>Collections by Method</h3>
                {methods.length ? <div style={{ width: "100%", height: 280, minWidth: 0 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie data={methods} dataKey="value" nameKey="name" innerRadius="48%" outerRadius="75%" paddingAngle={2}>
                                {methods.map((method, index) => <Cell key={method.name} fill={colors[index % colors.length]} />)}
                            </Pie>
                            <Tooltip formatter={value => money(value)} contentStyle={tooltipStyle} />
                            <Legend />
                        </PieChart>
                    </ResponsiveContainer>
                </div> : <p className="payment-muted">No positive collections for these filters.</p>}
            </section>
            <section className="payment-method-card">
                <h3>Payments vs Refunds</h3>
                <div style={{ width: "100%", height: 280, minWidth: 0 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={totals} margin={{ top: 10, right: 10, left: 10, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border, #e2e8f0)" />
                            <XAxis dataKey="name" tick={{ fill: "var(--text-secondary, #64748b)", fontSize: 11 }} />
                            <YAxis width={85} tickFormatter={value => `₹${new Intl.NumberFormat("en-IN", { notation: "compact" }).format(value)}`} tick={{ fill: "var(--text-secondary, #64748b)", fontSize: 11 }} />
                            <Tooltip formatter={value => money(value)} contentStyle={tooltipStyle} />
                            <Legend />
                            <Bar dataKey="Payments" fill="#059669" radius={[6, 6, 0, 0]} />
                            <Bar dataKey="Refunds" fill="#dc2626" radius={[6, 6, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </section>
        </div>
    );
}

export default function Payments() {

    const { can } = useAuth();

    const isAdmin = can("viewFinancialSummary");

    const [transactions, setTransactions] = useState([]);

    const [summary, setSummary] = useState(null);

    const [filters, setFilters] = useState({
        ...EMPTY_FILTERS,
        booking:
            new URLSearchParams(window.location.search)
                .get("booking") || "",
    });

    const [page, setPage] = useState(1);

    const [pageSize, setPageSize] = useState(20);

    const [count, setCount] = useState(0);

    const [loading, setLoading] = useState(true);

    const [busy, setBusy] = useState(false);

    const [refreshKey, setRefreshKey] = useState(0);

    const [error, setError] = useState("");

    const [summaryError, setSummaryError] = useState("");

    const [success, setSuccess] = useState("");

    const [modal, setModal] = useState(null);

    const [modalError, setModalError] = useState("");

    const [selected, setSelected] = useState(null);

    const [bookings, setBookings] = useState([]);

    const [bookingSummary, setBookingSummary] = useState(null);

    const [bookingHistory, setBookingHistory] = useState([]);

    const [refundInfo, setRefundInfo] = useState(null);

    const [paymentForm, setPaymentForm] =
        useState(EMPTY_PAYMENT);

    const [refundForm, setRefundForm] =
        useState(EMPTY_REFUND);


    // ======================================
    // LOAD TRANSACTIONS
    // ======================================

    useEffect(() => {
        let active = true;

        const controller = new AbortController();

        const timer = setTimeout(async () => {

            setLoading(true);
            setError("");
            setSummaryError("");

            const params = Object.fromEntries(
                Object.entries(filters)
                    .filter(([, value]) => value !== "")
            );

            try {
                const response = await api.get(
                    "payments/",
                    {
                        params: {
                            ...params,
                            page,
                            page_size: pageSize,
                        },
                        signal: controller.signal,
                    }
                );

                if (!active) return;

                setTransactions(
                    response.data.results || []
                );

                setCount(response.data.count || 0);

            } catch (err) {
                if (!active) return;

                if (
                    err.response?.status === 404 &&
                    page > 1
                ) {
                    setPage(1);
                    return;
                }

                setTransactions([]);
                setCount(0);
                setError(getError(err));

            } finally {
                if (active) setLoading(false);
            }

            if (isAdmin && active) {
                try {
                    const response = await api.get(
                        "payments/summary/",
                        {
                            params,
                            signal: controller.signal,
                        }
                    );

                    if (active) {
                        setSummary(response.data);
                    }

                } catch (err) {
                    if (active) {
                        setSummary(null);
                        setSummaryError(getError(err));
                    }
                }
            }

        }, 300);

        return () => {
            active = false;
            clearTimeout(timer);
            controller.abort();
        };

    }, [
        filters,
        page,
        pageSize,
        refreshKey,
        isAdmin,
    ]);


    // ======================================
    // FILTERS
    // ======================================

    const updateFilter = (name, value) => {
        setPage(1);

        setSummary(null);

        setFilters((previous) => ({
            ...previous,
            [name]: value,
        }));
    };


    const resetFilters = () => {
        setPage(1);
        setSummary(null);

        setFilters({
            ...EMPTY_FILTERS,
            booking: "",
        });
    };


    const refresh = () => {
        setRefreshKey((previous) => previous + 1);
    };


    const totalPages = Math.max(
        1,
        Math.ceil(count / pageSize)
    );


    // ======================================
    // MODAL MANAGEMENT
    // ======================================

    const closeModal = () => {
        if (busy) return;

        setModal(null);
        setModalError("");
        setSelected(null);
        setRefundInfo(null);
        setBookingSummary(null);
        setBookingHistory([]);
    };


    // ======================================
    // VIEW TRANSACTION DETAILS
    // ======================================

    const openDetails = async (payment) => {
        setSelected(payment);
        setModal("details");
        setModalError("");
        setBusy(true);

        try {
            const response = await api.get(
                `payments/${payment.id}/`
            );

            setSelected(response.data);

        } catch (err) {
            setModalError(getError(err));

        } finally {
            setBusy(false);
        }
    };


    // ======================================
    // BOOKING PAYMENT HISTORY
    // ======================================

    const openBookingHistory = async (bookingId) => {
        setModal("history");
        setModalError("");
        setBookingSummary(null);
        setBookingHistory([]);
        setBusy(true);

        try {
            const [summaryResponse, history] =
                await Promise.all([
                    api.get(
                        `bookings/${bookingId}/payment-summary/`
                    ),
                    fetchAll(
                        `bookings/${bookingId}/payments/`
                    ),
                ]);

            setBookingSummary(summaryResponse.data);

            setBookingHistory(history);

        } catch (err) {
            setModalError(getError(err));

        } finally {
            setBusy(false);
        }
    };


    // ======================================
    // DOWNLOAD RECEIPT
    // ======================================

    const downloadReceipt = async (payment) => {
        setError("");

        try {
            const response = await api.get(
                `payments/${payment.id}/receipt/`,
                {
                    responseType: "blob",
                }
            );

            const blob = new Blob(
                [response.data],
                { type: "application/pdf" }
            );

            const url = URL.createObjectURL(blob);

            const link = document.createElement("a");

            link.href = url;

            link.download =
                `GrandStay_${payment.transaction_type}_` +
                `${String(payment.id).padStart(6, "0")}.pdf`;

            document.body.appendChild(link);

            link.click();

            link.remove();

            setTimeout(
                () => URL.revokeObjectURL(url),
                1000
            );

        } catch (err) {
            setError(
                "Unable to download receipt. " +
                (err.response?.status || "")
            );
        }
    };


    // ======================================
    // OPEN RECORD PAYMENT MODAL
    // ======================================

    const openPaymentModal = async () => {
        setModal("payment");
        setModalError("");
        setPaymentForm(EMPTY_PAYMENT);
        setBookings([]);
        setBusy(true);

        try {
            const records = await fetchAll("bookings/");

            setBookings(
                records.filter(
                    (booking) =>
                        ["Reserved", "Checked In"]
                            .includes(booking.status) &&
                        Number(booking.balance) > 0
                )
            );

        } catch (err) {
            setModalError(getError(err));

        } finally {
            setBusy(false);
        }
    };


    const selectedBooking = bookings.find(
        (booking) =>
            String(booking.id) ===
            String(paymentForm.booking)
    );


    const submitPayment = async (event) => {
        event.preventDefault();

        setModalError("");

        if (!selectedBooking) {
            setModalError("Please select a booking.");
            return;
        }

        const amount = Number(paymentForm.amount);

        if (
            !Number.isFinite(amount) ||
            amount <= 0 ||
            amount > Number(selectedBooking.balance)
        ) {
            setModalError(
                "Enter a valid amount within the outstanding balance."
            );
            return;
        }

        if (!window.confirm(
            `Confirm recorded payment of ${money(amount)}?`
        )) {
            return;
        }

        setBusy(true);

        try {
            await api.post(
                `bookings/${paymentForm.booking}/payment/`,
                {
                    amount: paymentForm.amount,
                    payment_method:
                        paymentForm.payment_method,
                    external_reference:
                        paymentForm.external_reference,
                    notes: paymentForm.notes,
                }
            );

            setSuccess("Payment recorded successfully.");

            setModal(null);

            setPage(1);

            refresh();

        } catch (err) {
            setModalError(getError(err));

        } finally {
            setBusy(false);
        }
    };


    // ======================================
    // OPEN REFUND MODAL
    // ======================================

    const openRefundModal = async (payment) => {
        setSelected(payment);
        setModal("refund");
        setModalError("");
        setRefundInfo(null);
        setBusy(true);

        setRefundForm({
            ...EMPTY_REFUND,
            payment_method: payment.payment_method,
        });

        try {
            const response = await api.get(
                `payments/${payment.id}/refundable/`
            );

            setRefundInfo(response.data);

            if (!response.data.can_refund) {
                setModalError(
                    "This transaction is not eligible for a refund."
                );
            }

        } catch (err) {
            setModalError(getError(err));

        } finally {
            setBusy(false);
        }
    };


    // ======================================
    // SUBMIT REFUND
    // ======================================

    const submitRefund = async (event) => {
        event.preventDefault();

        setModalError("");

        const amount = Number(refundForm.amount);

        if (!refundInfo?.can_refund) {
            setModalError("Refund is not permitted.");
            return;
        }

        if (
            !Number.isFinite(amount) ||
            amount <= 0 ||
            amount > Number(refundInfo.maximum_refund)
        ) {
            setModalError(
                "Enter a valid refundable amount."
            );
            return;
        }

        if (!refundForm.reason.trim()) {
            setModalError("Refund reason is required.");
            return;
        }

        if (!window.confirm(
            `Confirm recorded refund of ${money(amount)}?`
        )) {
            return;
        }

        setBusy(true);

        try {
            const response = await api.post(
                `payments/${selected.id}/refund/`,
                {
                    amount: refundForm.amount,
                    reason: refundForm.reason.trim(),
                    payment_method:
                        refundForm.payment_method,
                    external_reference:
                        refundForm.external_reference,
                }
            );

            setSuccess(
                response.data.can_cancel_booking
                    ? "Refund recorded. The booking can now be cancelled."
                    : "Refund recorded successfully."
            );

            setModal(null);

            setPage(1);

            refresh();

        } catch (err) {
            setModalError(getError(err));

        } finally {
            setBusy(false);
        }
    };


    // ======================================
    // PAGE UI
    // ======================================

    return (
        <div className="management-page payment-page">

            <div className="page-heading">

                <div>
                    <h1>Payments &amp; Transactions</h1>
                    <p>
                        Manage payments, refunds and
                        financial transactions.
                    </p>
                </div>

                <div className="payment-heading-actions">

                    <button
                        className="secondary-button"
                        onClick={refresh}
                        disabled={loading || busy}
                    >
                        <RefreshCw size={17} />
                        Refresh
                    </button>

                    {can("recordPayments") && (
                        <button
                            className="primary-button"
                            onClick={openPaymentModal}
                            disabled={busy}
                        >
                            <Plus size={18} />
                            Record Payment
                        </button>
                    )}

                </div>

            </div>


            {success && (
                <div className="success-message">
                    {success}

                    <button
                        className="payment-dismiss"
                        onClick={() => setSuccess("")}
                    >
                        ×
                    </button>
                </div>
            )}

            {error && (
                <div className="error-message">
                    {error}
                </div>
            )}


            {/* FINANCIAL SUMMARY */}

            {isAdmin && (
                <>
                    <div className="payment-stats-grid">

                        <PaymentStatCard
                            title="Total Payments"
                            value={
                                summary
                                    ? money(summary.total_payments)
                                    : "—"
                            }
                            icon={Banknote}
                            color="green"
                        />

                        <PaymentStatCard
                            title="Total Refunds"
                            value={
                                summary
                                    ? money(summary.total_refunds)
                                    : "—"
                            }
                            icon={Undo2}
                            color="red"
                        />

                        <PaymentStatCard
                            title="Net Collections"
                            value={
                                summary
                                    ? money(summary.net_collections)
                                    : "—"
                            }
                            icon={Wallet}
                            color="navy"
                        />

                        <PaymentStatCard
                            title="Transactions"
                            value={
                                summary
                                    ? summary.transaction_count
                                    : "—"
                            }
                            icon={Receipt}
                            color="blue"
                        />

                    </div>

                    <p className="payment-muted">
                        Financial totals reflect the selected filters.
                        Historical imports are included unless excluded.
                    </p>

                    {summaryError && (
                        <div className="error-message">
                            {summaryError}
                        </div>
                    )}
                </>
            )}


            {isAdmin && summary && <PaymentAnalytics summary={summary} />}

            {/* PAYMENT METHOD BREAKDOWN */}

            {isAdmin && summary?.payment_methods?.length > 0 && (
                <div className="dashboard-panel payment-breakdown">

                    <h3>Payment Method Breakdown</h3>

                    <div className="payment-method-grid">

                        {summary.payment_methods.map((method) => (

                            <div
                                className="payment-method-card"
                                key={method.payment_method}
                            >

                                <div className="payment-method-heading">
                                    <PaymentMethod method={method.payment_method} />
                                </div>

                                <div className="payment-method-row">
                                    <span>Payments</span>
                                    <strong>
                                        {money(method.total_payments)}
                                    </strong>
                                </div>

                                <div className="payment-method-row">
                                    <span>Refunds</span>
                                    <strong className="payment-negative">
                                        {money(method.total_refunds)}
                                    </strong>
                                </div>

                                <div className="payment-method-row">
                                    <span>Net</span>
                                    <strong>
                                        {money(method.net_collections)}
                                    </strong>
                                </div>

                            </div>

                        ))}

                    </div>

                </div>
            )}


            {/* TRANSACTION FILTERS */}

            <div className="dashboard-panel">

                <div className="payment-panel-heading">
                    <h3>Transaction History</h3>

                    <span>{count} transactions</span>
                </div>

                <div className="payment-filters">

                    <div className="search-box">
                        <Search size={18} />

                        <input
                            placeholder="Customer, room or reference..."
                            value={filters.search}
                            onChange={(event) =>
                                updateFilter(
                                    "search",
                                    event.target.value
                                )
                            }
                        />
                    </div>

                    <select
                        className="filter-select"
                        value={filters.payment_method}
                        onChange={(event) =>
                            updateFilter(
                                "payment_method",
                                event.target.value
                            )
                        }
                    >
                        <option value="">All Methods</option>

                        {PAYMENT_METHODS.map((method) => (
                            <option key={method} value={method}>
                                {method}
                            </option>
                        ))}
                    </select>

                    <select
                        className="filter-select"
                        value={filters.transaction_type}
                        onChange={(event) =>
                            updateFilter(
                                "transaction_type",
                                event.target.value
                            )
                        }
                    >
                        <option value="">All Transactions</option>
                        <option value="Payment">Payment</option>
                        <option value="Refund">Refund</option>
                    </select>

                    <select
                        className="filter-select"
                        value={filters.ordering}
                        onChange={(event) =>
                            updateFilter(
                                "ordering",
                                event.target.value
                            )
                        }
                    >
                        <option value="-created_at">
                            Newest First
                        </option>

                        <option value="created_at">
                            Oldest First
                        </option>

                        <option value="-amount">
                            Highest Amount
                        </option>

                        <option value="amount">
                            Lowest Amount
                        </option>
                    </select>

                    <label className="payment-filter-date">
                        <span>From</span>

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

                    <label className="payment-filter-date">
                        <span>To</span>

                        <input
                            type="date"
                            min={filters.start_date || undefined}
                            value={filters.end_date}
                            onChange={(event) =>
                                updateFilter(
                                    "end_date",
                                    event.target.value
                                )
                            }
                        />
                    </label>

                    <select
                        className="filter-select"
                        value={filters.is_legacy}
                        onChange={(event) =>
                            updateFilter(
                                "is_legacy",
                                event.target.value
                            )
                        }
                    >
                        <option value="">All Records</option>
                        <option value="false">New Transactions</option>
                        <option value="true">Historical Imports</option>
                    </select>

                    <button
                        className="secondary-button"
                        onClick={resetFilters}
                    >
                        Clear Filters
                    </button>

                </div>

                {filters.booking && (
                    <div className="payment-notice">
                        Showing transactions for booking #
                        {filters.booking}
                    </div>
                )}


                {/* TRANSACTION TABLE */}

                {loading ? (

                    <div className="loading-state">
                        Loading transactions...
                    </div>

                ) : (

                    <div className="table-container">

                        <table className="data-table payment-table">

                            <thead>
                                <tr>
                                    <th>Transaction</th>
                                    <th>Customer</th>
                                    <th>Booking</th>
                                    <th>Method</th>
                                    <th>Type</th>
                                    <th>Amount</th>
                                    <th>Recorded On</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>

                            <tbody>

                                {transactions.map((payment) => (

                                    <tr key={payment.id}>

                                        <td>
                                            <div className="payment-reference">

                                                <strong>
                                                    #{String(payment.id)
                                                        .padStart(6, "0")}
                                                </strong>

                                                <span
                                                    title={
                                                        payment.transaction_reference
                                                    }
                                                >
                                                    {payment.transaction_reference}
                                                </span>

                                                {payment.is_legacy && (
                                                    <small className="legacy-badge">
                                                        Historical
                                                    </small>
                                                )}

                                            </div>
                                        </td>

                                        <td>
                                            <strong>
                                                {payment.customer_name}
                                            </strong>

                                            <div className="payment-muted">
                                                Room {payment.room_number}
                                            </div>
                                        </td>

                                        <td>
                                            <button
                                                className="payment-link"
                                                onClick={() =>
                                                    openBookingHistory(
                                                        payment.booking
                                                    )
                                                }
                                                disabled={busy}
                                            >
                                                #{payment.booking}
                                            </button>
                                        </td>

                                        <td><PaymentMethod method={payment.payment_method} /></td>

                                        <td>
                                            <TransactionStatus type={payment.transaction_type} />
                                        </td>

                                        <td>
                                            <strong
                                                className={
                                                    payment.transaction_type ===
                                                    "Refund"
                                                        ? "payment-negative"
                                                        : "payment-positive"
                                                }
                                            >
                                                {payment.transaction_type ===
                                                "Refund"
                                                    ? "−"
                                                    : "+"}

                                                {money(payment.amount)}
                                            </strong>
                                        </td>

                                        <td>
                                            {formatDate(payment.created_at)}
                                        </td>

                                        <td>
                                            <div className="action-buttons">

                                                <button
                                                    className="view-button"
                                                    title="View transaction"
                                                    aria-label="View transaction"
                                                    disabled={busy}
                                                    onClick={() =>
                                                        openDetails(payment)
                                                    }
                                                >
                                                    <Eye size={17} />
                                                </button>

                                                {can("downloadReceipts") && (
                                                    <button
                                                        className="payment-download-button"
                                                        title="Download receipt"
                                                        aria-label="Download receipt"
                                                        onClick={() =>
                                                            downloadReceipt(payment)
                                                        }
                                                    >
                                                        <Download size={17} />
                                                    </button>
                                                )}

                                                {can("processRefunds") &&
                                                    payment.transaction_type ===
                                                        "Payment" && (

                                                    <button
                                                        className="payment-refund-button"
                                                        title="Process refund"
                                                        aria-label="Process refund"
                                                        disabled={busy}
                                                        onClick={() =>
                                                            openRefundModal(payment)
                                                        }
                                                    >
                                                        <Undo2 size={17} />
                                                    </button>
                                                )}

                                            </div>
                                        </td>

                                    </tr>

                                ))}

                                {transactions.length === 0 && (
                                    <tr>
                                        <td colSpan="8">
                                            <div className="empty-state">
                                                No transactions found.
                                            </div>
                                        </td>
                                    </tr>
                                )}

                            </tbody>

                        </table>

                    </div>

                )}


                {/* PAGINATION */}

                <div className="payment-pagination">

                    <span>
                        Showing {count === 0
                            ? 0
                            : (page - 1) * pageSize + 1}
                        {"–"}
                        {Math.min(page * pageSize, count)}
                        {" of "}
                        {count}
                    </span>

                    <div className="payment-pagination-controls">

                        <select
                            value={pageSize}
                            onChange={(event) => {
                                setPageSize(Number(event.target.value));
                                setPage(1);
                            }}
                        >
                            <option value={10}>10 / page</option>
                            <option value={20}>20 / page</option>
                            <option value={50}>50 / page</option>
                            <option value={100}>100 / page</option>
                        </select>

                        <button
                            disabled={page <= 1 || loading}
                            onClick={() =>
                                setPage((previous) => previous - 1)
                            }
                            aria-label="Previous page"
                        >
                            <ChevronLeft size={18} />
                        </button>

                        <span>{page} / {totalPages}</span>

                        <button
                            disabled={page >= totalPages || loading}
                            onClick={() =>
                                setPage((previous) => previous + 1)
                            }
                            aria-label="Next page"
                        >
                            <ChevronRight size={18} />
                        </button>

                    </div>

                </div>

            </div>


            {/* TRANSACTION DETAILS MODAL */}

            {modal === "details" && selected && (

                <Modal
                    title="Transaction Details"
                    onClose={closeModal}
                >

                    {modalError && (
                        <div className="error-message">
                            {modalError}
                        </div>
                    )}

                    <div
                        className={
                            "payment-amount-banner " +
                            (selected.transaction_type === "Refund"
                                ? "refund"
                                : "")
                        }
                    >
                        <span>{selected.transaction_type} Amount</span>
                        <h2>{money(selected.amount)}</h2>
                    </div>

                    <div className="payment-detail-grid">

                        <DetailField
                            label="Transaction Reference"
                            value={selected.transaction_reference}
                        />

                        <DetailField
                            label="Customer"
                            value={selected.customer_name}
                        />

                        <DetailField
                            label="Booking"
                            value={`#${selected.booking}`}
                        />

                        <DetailField
                            label="Room"
                            value={selected.room_number}
                        />

                        <DetailField
                            label="Payment Method"
                            value={selected.payment_method}
                        />

                        <DetailField
                            label="Transaction Type"
                            value={selected.transaction_type}
                        />

                        <DetailField
                            label="External Reference"
                            value={
                                selected.external_reference ||
                                "Not provided"
                            }
                        />

                        <DetailField
                            label="Recorded By"
                            value={selected.recorded_by_name}
                        />

                        <DetailField
                            label={
                                selected.is_legacy
                                    ? "Imported On"
                                    : "Recorded On"
                            }
                            value={formatDate(selected.created_at)}
                        />

                        {selected.original_transaction_reference && (
                            <DetailField
                                label="Original Payment"
                                value={
                                    selected.original_transaction_reference
                                }
                            />
                        )}

                    </div>

                    {selected.notes && (
                        <div className="payment-notice">
                            <strong>
                                {selected.transaction_type === "Refund"
                                    ? "Refund Reason"
                                    : "Notes"}
                            </strong>

                            <p>{selected.notes}</p>
                        </div>
                    )}

                    {selected.is_legacy && (
                        <div className="payment-warning">
                            <AlertTriangle size={18} />

                            <span>
                                Imported historical deposit.
                                Original payment details may be unavailable.
                            </span>
                        </div>
                    )}

                    <div className="modal-actions">

                        <button
                            className="secondary-button"
                            onClick={closeModal}
                            disabled={busy}
                        >
                            Close
                        </button>

                        {can("downloadReceipts") && (
                            <button
                                className="primary-button"
                                onClick={() =>
                                    downloadReceipt(selected)
                                }
                            >
                                <Download size={17} />
                                Download Receipt
                            </button>
                        )}

                    </div>

                </Modal>

            )}


            {/* BOOKING HISTORY MODAL */}

            {modal === "history" && (

                <Modal
                    title="Booking Payment History"
                    onClose={closeModal}
                >

                    {modalError && (
                        <div className="error-message">
                            {modalError}
                        </div>
                    )}

                    {busy ? (

                        <div className="loading-state">
                            Loading payment history...
                        </div>

                    ) : bookingSummary && (

                        <>

                            <div className="payment-detail-grid">

                                <DetailField
                                    label="Booking ID"
                                    value={`#${bookingSummary.booking_id}`}
                                />

                                <DetailField
                                    label="Booking Amount"
                                    value={money(
                                        bookingSummary.total_amount
                                    )}
                                />

                                <DetailField
                                    label="Total Payments"
                                    value={money(
                                        bookingSummary.total_payments
                                    )}
                                />

                                <DetailField
                                    label="Total Refunds"
                                    value={money(
                                        bookingSummary.total_refunds
                                    )}
                                />

                                <DetailField
                                    label="Net Paid"
                                    value={money(
                                        bookingSummary.net_paid
                                    )}
                                />

                                <DetailField
                                    label="Calculated Balance"
                                    value={money(
                                        bookingSummary.outstanding_balance
                                    )}
                                />

                            </div>

                            <p className="payment-muted">
                                Cancelled reservations are not collectible,
                                even if a calculated balance is displayed.
                            </p>

                            {!bookingSummary.ledger_consistent && (
                                <div className="payment-warning">
                                    <AlertTriangle size={18} />
                                    Payment ledger mismatch detected.
                                </div>
                            )}

                            <h3 className="payment-history-title">
                                Transactions
                            </h3>

                            <div className="payment-history-list">

                                {bookingHistory.map((payment) => (

                                    <div
                                        className="payment-history-item"
                                        key={payment.id}
                                    >

                                        <div>
                                            <strong>
                                                {payment.transaction_type}
                                                {" · "}
                                                {payment.payment_method}
                                            </strong>

                                            <span>
                                                {formatDate(payment.created_at)}
                                            </span>
                                        </div>

                                        <strong
                                            className={
                                                payment.transaction_type ===
                                                "Refund"
                                                    ? "payment-negative"
                                                    : "payment-positive"
                                            }
                                        >
                                            {payment.transaction_type ===
                                            "Refund"
                                                ? "−"
                                                : "+"}

                                            {money(payment.amount)}
                                        </strong>

                                        {can("downloadReceipts") && (
                                            <button
                                                className="payment-download-button"
                                                onClick={() =>
                                                    downloadReceipt(payment)
                                                }
                                                aria-label="Download receipt"
                                            >
                                                <Download size={17} />
                                            </button>
                                        )}

                                    </div>

                                ))}

                                {bookingHistory.length === 0 && (
                                    <p>No transactions recorded.</p>
                                )}

                            </div>

                        </>

                    )}

                    <div className="modal-actions">
                        <button
                            className="secondary-button"
                            onClick={closeModal}
                            disabled={busy}
                        >
                            Close
                        </button>
                    </div>

                </Modal>

            )}


            {/* RECORD PAYMENT MODAL */}

            {modal === "payment" && (

                <Modal
                    title="Record Payment"
                    onClose={closeModal}
                >

                    {modalError && (
                        <div className="error-message">
                            {modalError}
                        </div>
                    )}

                    <form
                        className="management-form"
                        onSubmit={submitPayment}
                    >

                        <fieldset
                            className="payment-fieldset"
                            disabled={busy}
                        >

                            <div className="form-field">

                                <label>Select Booking *</label>

                                <select
                                    required
                                    value={paymentForm.booking}
                                    onChange={(event) =>
                                        setPaymentForm({
                                            ...paymentForm,
                                            booking: event.target.value,
                                            amount: "",
                                        })
                                    }
                                >

                                    <option value="">
                                        Select a booking
                                    </option>

                                    {bookings.map((booking) => (

                                        <option
                                            key={booking.id}
                                            value={booking.id}
                                        >
                                            #{booking.id}
                                            {" — "}
                                            {booking.customer_name}
                                            {" — Room "}
                                            {booking.room_number}
                                            {" — "}
                                            {money(booking.balance)}
                                        </option>

                                    ))}

                                </select>

                            </div>

                            {!busy && bookings.length === 0 && (
                                <div className="payment-notice">
                                    No active bookings with
                                    outstanding payments.
                                </div>
                            )}

                            {selectedBooking && (
                                <div className="payment-detail-grid">

                                    <DetailField
                                        label="Total Amount"
                                        value={money(
                                            selectedBooking.total_amount
                                        )}
                                    />

                                    <DetailField
                                        label="Outstanding Balance"
                                        value={money(
                                            selectedBooking.balance
                                        )}
                                    />

                                </div>
                            )}

                            <div className="form-field">
                                <label>Payment Amount *</label>

                                <div className="payment-amount-input">

                                    <input
                                        type="number"
                                        min="0.01"
                                        step="0.01"
                                        required
                                        max={
                                            selectedBooking?.balance ||
                                            undefined
                                        }
                                        value={paymentForm.amount}
                                        onChange={(event) =>
                                            setPaymentForm({
                                                ...paymentForm,
                                                amount: event.target.value,
                                            })
                                        }
                                    />

                                    <button
                                        type="button"
                                        className="secondary-button"
                                        disabled={!selectedBooking}
                                        onClick={() =>
                                            setPaymentForm({
                                                ...paymentForm,
                                                amount: String(
                                                    selectedBooking.balance
                                                ),
                                            })
                                        }
                                    >
                                        Full Balance
                                    </button>

                                </div>
                            </div>

                            <div className="form-field">
                                <label>Payment Method *</label>

                                <select
                                    value={paymentForm.payment_method}
                                    onChange={(event) =>
                                        setPaymentForm({
                                            ...paymentForm,
                                            payment_method:
                                                event.target.value,
                                        })
                                    }
                                >
                                    {PAYMENT_METHODS.map((method) => (
                                        <option key={method} value={method}>
                                            {method}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="form-field">
                                <label>External Reference</label>

                                <input
                                    maxLength={100}
                                    placeholder="UPI ID or transaction reference"
                                    value={paymentForm.external_reference}
                                    onChange={(event) =>
                                        setPaymentForm({
                                            ...paymentForm,
                                            external_reference:
                                                event.target.value,
                                        })
                                    }
                                />
                            </div>

                            <div className="form-field">
                                <label>Payment Notes</label>

                                <textarea
                                    rows={3}
                                    maxLength={2000}
                                    value={paymentForm.notes}
                                    onChange={(event) =>
                                        setPaymentForm({
                                            ...paymentForm,
                                            notes: event.target.value,
                                        })
                                    }
                                />
                            </div>

                            <div className="payment-notice">
                                Record only money that has actually been
                                received. This application does not
                                initiate payment transfers.
                            </div>

                            <div className="modal-actions">

                                <button
                                    type="button"
                                    className="secondary-button"
                                    onClick={closeModal}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className="primary-button"
                                    disabled={!selectedBooking || busy}
                                >
                                    {busy
                                        ? "Processing..."
                                        : "Confirm Payment"}
                                </button>

                            </div>

                        </fieldset>

                    </form>

                </Modal>

            )}


            {/* REFUND MODAL */}

            {modal === "refund" && selected && (

                <Modal
                    title="Process Refund"
                    onClose={closeModal}
                >

                    {modalError && (
                        <div className="error-message">
                            {modalError}
                        </div>
                    )}

                    {!refundInfo && busy && (
                        <div className="loading-state">
                            Checking refundable amount...
                        </div>
                    )}

                    {refundInfo && (

                        <form
                            className="management-form"
                            onSubmit={submitRefund}
                        >

                            <fieldset
                                className="payment-fieldset"
                                disabled={busy || !refundInfo.can_refund}
                            >

                                <div className="payment-detail-grid">

                                    <DetailField
                                        label="Original Payment"
                                        value={money(
                                            refundInfo.original_amount
                                        )}
                                    />

                                    <DetailField
                                        label="Previously Refunded"
                                        value={money(
                                            refundInfo.refunded_amount
                                        )}
                                    />

                                    <DetailField
                                        label="Booking Status"
                                        value={refundInfo.booking_status}
                                    />

                                    <DetailField
                                        label="Booking ID"
                                        value={`#${refundInfo.booking_id}`}
                                    />

                                </div>

                                <div className="refund-limit">
                                    <span>Maximum Refundable Amount</span>

                                    <h2>
                                        {money(refundInfo.maximum_refund)}
                                    </h2>
                                </div>

                                <div className="form-field">

                                    <label>Refund Amount *</label>

                                    <div className="payment-amount-input">

                                        <input
                                            type="number"
                                            required
                                            min="0.01"
                                            step="0.01"
                                            max={refundInfo.maximum_refund}
                                            value={refundForm.amount}
                                            onChange={(event) =>
                                                setRefundForm({
                                                    ...refundForm,
                                                    amount: event.target.value,
                                                })
                                            }
                                        />

                                        <button
                                            type="button"
                                            className="secondary-button"
                                            onClick={() =>
                                                setRefundForm({
                                                    ...refundForm,
                                                    amount:
                                                        refundInfo.maximum_refund,
                                                })
                                            }
                                        >
                                            Full Refund
                                        </button>

                                    </div>

                                </div>

                                <div className="form-field">

                                    <label>Refund Method *</label>

                                    <select
                                        value={refundForm.payment_method}
                                        onChange={(event) =>
                                            setRefundForm({
                                                ...refundForm,
                                                payment_method:
                                                    event.target.value,
                                            })
                                        }
                                    >
                                        {PAYMENT_METHODS.map((method) => (
                                            <option key={method} value={method}>
                                                {method}
                                            </option>
                                        ))}
                                    </select>

                                </div>

                                <div className="form-field">

                                    <label>External Reference</label>

                                    <input
                                        maxLength={100}
                                        value={refundForm.external_reference}
                                        onChange={(event) =>
                                            setRefundForm({
                                                ...refundForm,
                                                external_reference:
                                                    event.target.value,
                                            })
                                        }
                                    />

                                </div>

                                <div className="form-field">

                                    <label>Refund Reason *</label>

                                    <textarea
                                        required
                                        rows={4}
                                        maxLength={2000}
                                        placeholder="Enter the reason for this refund"
                                        value={refundForm.reason}
                                        onChange={(event) =>
                                            setRefundForm({
                                                ...refundForm,
                                                reason: event.target.value,
                                            })
                                        }
                                    />

                                </div>

                                <div className="payment-warning">
                                    <AlertTriangle size={20} />

                                    <span>
                                        This records a refund in the ledger.
                                        It does not transfer money to the
                                        customer's bank account.
                                    </span>
                                </div>

                                <div className="modal-actions">

                                    <button
                                        type="submit"
                                        className="refund-confirm-button"
                                        disabled={
                                            busy || !refundInfo.can_refund
                                        }
                                    >
                                        {busy
                                            ? "Processing..."
                                            : "Confirm Refund"}
                                    </button>

                                </div>

                            </fieldset>

                        </form>

                    )}

                    <div className="modal-actions">
                        <button
                            className="secondary-button"
                            disabled={busy}
                            onClick={closeModal}
                        >
                            Close
                        </button>
                    </div>

                </Modal>

            )}

        </div>
    );
}