
import {
    useState,
    useEffect,
    useMemo,
} from "react";

import {
    Plus,
    Search,
    Pencil,
    Trash2,
    Eye,
    Building2,
    Wallet,
    Users,
    IndianRupee,
    RefreshCw,
    LayoutGrid,
    List,
    Info,
    AlertCircle,
    CheckCircle,
    ChevronLeft,
    ChevronRight,
    X,
    Loader2,
} from "lucide-react";

import {
    ResponsiveContainer,
    BarChart,
    Bar,
    CartesianGrid,
    XAxis,
    YAxis,
    Tooltip,
    Legend,
    PieChart,
    Pie,
    Cell,
} from "recharts";

import api from "../api/axios";
import Modal from "../components/Modal";
import { useAuth } from "../context/AuthContext";

import DepartmentCard, {
    DepartmentIcon,
    DepartmentBudgetProgress,
    formatDepartmentCurrency,
    calculateDepartmentBudget,
} from "../components/DepartmentCard";

import "../styles/theme.css";
import "../styles/management.css";
import "../styles/departments.css";


// ======================================================
// CONSTANTS
// ======================================================

const INITIAL_FORM = {
    name: "",
    budget: "",
    description: "",
};

const CHART_COLORS = [
    "#c9a66b",
    "#29435b",
    "#2563eb",
    "#16a34a",
    "#9333ea",
    "#ea580c",
    "#0891b2",
    "#db2777",
];


// ======================================================
// FETCH ALL PAGINATED RECORDS
// ======================================================

async function fetchAll(endpoint, signal) {
    const records = new Map();
    const visited = new Set();

    let next = endpoint;

    while (next) {
        if (visited.has(next)) {
            throw new Error("Repeated pagination URL.");
        }

        visited.add(next);

        const response = await api.get(next, {
            signal,
        });

        const data = response.data;

        if (Array.isArray(data)) {
            data.forEach((item) => {
                records.set(item.id, item);
            });

            break;
        }

        if (!Array.isArray(data.results)) {
            throw new Error("Unexpected API response.");
        }

        data.results.forEach((item) => {
            records.set(item.id, item);
        });

        next = data.next || null;
    }

    return Array.from(records.values());
}


// ======================================================
// FORMAT API ERRORS
// ======================================================

function getErrorMessage(error, fallback) {
    const data = error.response?.data;

    if (typeof data === "string") {
        return data;
    }

    if (data && typeof data === "object") {
        return Object.entries(data)
            .map(([field, messages]) => {
                const message = Array.isArray(messages)
                    ? messages.join(" ")
                    : typeof messages === "object"
                        ? JSON.stringify(messages)
                        : String(messages);

                return field === "detail" ||
                    field === "non_field_errors"
                    ? message
                    : `${field}: ${message}`;
            })
            .join(" | ");
    }

    return fallback;
}


// ======================================================
// EMPLOYEE INITIALS
// ======================================================

function getInitials(name) {
    return String(name || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0])
        .join("")
        .toUpperCase() || "?";
}


// ======================================================
// VALIDATE NUMERIC AMOUNT
// ======================================================

function isValidAmount(value) {
    return (
        value !== null &&
        value !== undefined &&
        value !== "" &&
        Number.isFinite(Number(value)) &&
        Number(value) >= 0
    );
}


// ======================================================
// COMPACT CURRENCY FOR CHART AXIS
// ======================================================

function compactCurrency(value) {
    const amount = Number(value);

    if (Math.abs(amount) >= 10000000) {
        return `₹${(amount / 10000000).toFixed(1)}Cr`;
    }

    if (Math.abs(amount) >= 100000) {
        return `₹${(amount / 100000).toFixed(1)}L`;
    }

    if (Math.abs(amount) >= 1000) {
        return `₹${(amount / 1000).toFixed(1)}K`;
    }

    return `₹${amount}`;
}


// ======================================================
// STAT CARD
// ======================================================

function DepartmentStatCard({
    title,
    value,
    description,
    icon: Icon,
    color,
}) {
    return (
        <article className="gs-department-stat-card">

            <div className="gs-department-stat-content">

                <p>{title}</p>

                <h2>{value}</h2>

                {description && (
                    <small>{description}</small>
                )}

            </div>

            <div
                className={`gs-department-stat-icon ${color}`}
            >
                <Icon size={23} />
            </div>

        </article>
    );
}


// ======================================================
// NOTIFICATION COMPONENT
// ======================================================

function DepartmentAlert({
    type = "info",
    message,
    onClose,
}) {
    if (!message) return null;

    const Icon =
        type === "success"
            ? CheckCircle
            : type === "error" || type === "warning"
                ? AlertCircle
                : Info;

    return (
        <div
            className={`gs-department-alert gs-department-alert-${type}`}
            role={type === "error" ? "alert" : "status"}
        >

            <Icon size={18} />

            <span>{message}</span>

            {onClose && (
                <button
                    type="button"
                    aria-label="Dismiss notification"
                    onClick={onClose}
                >
                    <X size={17} />
                </button>
            )}

        </div>
    );
}


// ======================================================
// DETAIL ITEM
// ======================================================

function DetailItem({ label, value }) {
    return (
        <div className="gs-department-detail-item">

            <span>{label}</span>

            <strong>{value ?? "—"}</strong>

        </div>
    );
}


// ======================================================
// CUSTOM CHART TOOLTIP
// ======================================================

function BudgetTooltip({
    active,
    payload,
    label,
}) {
    if (!active || !payload?.length) {
        return null;
    }

    return (
        <div className="gs-department-chart-tooltip">

            <strong>{label}</strong>

            {payload.map((item) => (
                <p key={item.dataKey}>
                    {item.name}:{" "}
                    {formatDepartmentCurrency(item.value)}
                </p>
            ))}

        </div>
    );
}


// ======================================================
// MAIN DEPARTMENTS PAGE
// ======================================================

export default function Departments() {

    const { can } = useAuth();

    const canManage = can("manageDepartments");


    // ==================================================
    // API DATA
    // ==================================================

    const [departments, setDepartments] = useState([]);
    const [employees, setEmployees] = useState([]);

    const [employeeDataAvailable, setEmployeeDataAvailable] =
        useState(false);

    const [departmentDataAvailable, setDepartmentDataAvailable] =
        useState(false);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [refreshKey, setRefreshKey] = useState(0);


    // ==================================================
    // NOTIFICATIONS
    // ==================================================

    const [error, setError] = useState("");
    const [employeeError, setEmployeeError] = useState("");
    const [success, setSuccess] = useState("");
    const [formError, setFormError] = useState("");


    // ==================================================
    // SEARCH AND FILTERS
    // ==================================================

    const [search, setSearch] = useState("");
    const [ordering, setOrdering] = useState("name");

    const [view, setView] = useState(() => {
        return localStorage.getItem(
            "grandstay-department-view"
        ) === "table"
            ? "table"
            : "cards";
    });

    const [budgetPeriod, setBudgetPeriod] = useState("");

    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(9);


    // ==================================================
    // MODALS
    // ==================================================

    const [showModal, setShowModal] = useState(false);

    const [editingDepartment, setEditingDepartment] =
        useState(null);

    const [viewDepartment, setViewDepartment] =
        useState(null);

    const [form, setForm] = useState({
        ...INITIAL_FORM,
    });


    // ==================================================
    // SAVE VIEW PREFERENCE
    // ==================================================

    useEffect(() => {
        localStorage.setItem(
            "grandstay-department-view",
            view
        );
    }, [view]);


    // ==================================================
    // FETCH DEPARTMENTS AND EMPLOYEES
    // ==================================================

    useEffect(() => {

        const controller = new AbortController();

        async function loadData() {
            setLoading(true);
            setError("");
            setEmployeeError("");

            const results = await Promise.allSettled([
                fetchAll(
                    "departments/",
                    controller.signal
                ),

                fetchAll(
                    "employees/",
                    controller.signal
                ),
            ]);

            if (controller.signal.aborted) {
                return;
            }

            const departmentResult = results[0];
            const employeeResult = results[1];

            if (departmentResult.status === "fulfilled") {
                setDepartments(departmentResult.value);
                setDepartmentDataAvailable(true);
            } else {
                setDepartments([]);
                setDepartmentDataAvailable(false);

                setError(
                    getErrorMessage(
                        departmentResult.reason,
                        "Unable to load departments."
                    )
                );
            }

            if (employeeResult.status === "fulfilled") {
                setEmployees(employeeResult.value);
                setEmployeeDataAvailable(true);
            } else {
                setEmployees([]);
                setEmployeeDataAvailable(false);

                setEmployeeError(
                    "Employee data could not be loaded. " +
                    "Staff counts and salary analytics are unavailable."
                );
            }

            setLoading(false);
        }

        loadData();

        return () => controller.abort();

    }, [refreshKey]);


    // ==================================================
    // AUTO DISMISS SUCCESS MESSAGE
    // ==================================================

    useEffect(() => {
        if (!success) return;

        const timer = setTimeout(() => {
            setSuccess("");
        }, 5000);

        return () => clearTimeout(timer);

    }, [success]);


    // ==================================================
    // GROUP EMPLOYEES BY DEPARTMENT
    // ==================================================

    const employeesByDepartment = useMemo(() => {

        const grouped = new Map();

        employees.forEach((employee) => {

            const departmentId = String(
                employee.department?.id ??
                employee.department
            );

            if (!grouped.has(departmentId)) {
                grouped.set(departmentId, []);
            }

            grouped.get(departmentId).push(employee);

        });

        return grouped;

    }, [employees]);


    // ==================================================
    // DEPARTMENT ANALYTICS
    // ==================================================

    const departmentAnalytics = useMemo(() => {

        return departments.map((department) => {

            const departmentEmployees =
                employeesByDepartment.get(
                    String(department.id)
                ) || [];

            const validSalaryData =
                employeeDataAvailable &&
                departmentEmployees.every((employee) =>
                    isValidAmount(employee.salary)
                );

            const salaryExpenses = validSalaryData
                ? departmentEmployees.reduce(
                    (total, employee) =>
                        total + Number(employee.salary),
                    0
                )
                : null;

            const employeeCount = employeeDataAvailable
                ? departmentEmployees.length
                : null;

            const financials = calculateDepartmentBudget(
                department.budget,
                salaryExpenses,
                budgetPeriod
            );

            return {
                ...department,
                employeeCount,
                salaryExpenses,
                employees: departmentEmployees,
                financials,
            };

        });

    }, [
        departments,
        employeesByDepartment,
        employeeDataAvailable,
        budgetPeriod,
    ]);


    // ==================================================
    // SUMMARY STATISTICS
    // ==================================================

    const statistics = useMemo(() => {

        const totalDepartments = departments.length;

        const validBudgets =
            departmentDataAvailable &&
            departments.every((department) =>
                isValidAmount(department.budget)
            );

        const totalBudget = validBudgets
            ? departments.reduce(
                (total, department) =>
                    total + Number(department.budget),
                0
            )
            : null;

        const averageBudget =
            totalBudget !== null && totalDepartments > 0
                ? totalBudget / totalDepartments
                : null;

        const totalEmployees = employeeDataAvailable
            ? employees.length
            : null;

        const totalSalary =
            employeeDataAvailable &&
            employees.every((employee) =>
                isValidAmount(employee.salary)
            )
                ? employees.reduce(
                    (total, employee) =>
                        total + Number(employee.salary),
                    0
                )
                : null;

        return {
            totalDepartments,
            totalBudget,
            averageBudget,
            totalEmployees,
            totalSalary,
        };

    }, [
        departments,
        employees,
        employeeDataAvailable,
        departmentDataAvailable,
    ]);


    // ==================================================
    // BUDGET CHART DATA
    // ==================================================

    const budgetChartData = useMemo(() => {

        return departmentAnalytics.map((department) => ({
            name: department.name,

            budget: isValidAmount(department.budget)
                ? Number(department.budget)
                : null,

            salaries:
                department.financials.estimatedExpenses,
        }));

    }, [departmentAnalytics]);


    // ==================================================
    // WORKFORCE CHART DATA
    // ==================================================

    const workforceChartData = useMemo(() => {

        if (
            !employeeDataAvailable ||
            !departmentDataAvailable
        ) {
            return [];
        }

        const data = departmentAnalytics
            .filter((department) =>
                department.employeeCount > 0
            )
            .map((department) => ({
                name: department.name,
                value: department.employeeCount,
            }));

        const knownIds = new Set(
            departments.map((department) =>
                String(department.id)
            )
        );

        const unallocated = employees.filter(
            (employee) =>
                !knownIds.has(
                    String(
                        employee.department?.id ??
                        employee.department
                    )
                )
        ).length;

        if (unallocated > 0) {
            data.push({
                name: "Other / Unknown",
                value: unallocated,
            });
        }

        return data;

    }, [
        departmentAnalytics,
        departments,
        employees,
        employeeDataAvailable,
        departmentDataAvailable,
    ]);


    // ==================================================
    // SEARCH AND SORTING
    // ==================================================

    const filteredDepartments = useMemo(() => {

        const query = search.trim().toLowerCase();

        return departmentAnalytics
            .filter((department) => {

                return (
                    String(department.name || "")
                        .toLowerCase()
                        .includes(query) ||

                    String(department.description || "")
                        .toLowerCase()
                        .includes(query)
                );

            })
            .sort((a, b) => {

                switch (ordering) {

                    case "-name":
                        return b.name.localeCompare(a.name);

                    case "budget":
                        return (
                            Number(a.budget) -
                            Number(b.budget)
                        );

                    case "-budget":
                        return (
                            Number(b.budget) -
                            Number(a.budget)
                        );

                    case "employees":
                        return (
                            (a.employeeCount ?? 0) -
                            (b.employeeCount ?? 0)
                        );

                    case "-employees":
                        return (
                            (b.employeeCount ?? 0) -
                            (a.employeeCount ?? 0)
                        );

                    default:
                        return a.name.localeCompare(b.name);
                }

            });

    }, [
        departmentAnalytics,
        search,
        ordering,
    ]);


    // ==================================================
    // PAGINATION
    // ==================================================

    const totalPages = Math.max(
        1,
        Math.ceil(
            filteredDepartments.length / pageSize
        )
    );

    const currentPage = Math.min(page, totalPages);

    const startIndex = (currentPage - 1) * pageSize;

    const paginatedDepartments = filteredDepartments.slice(
        startIndex,
        startIndex + pageSize
    );

    useEffect(() => {
        setPage(1);
    }, [search, ordering, pageSize]);

    useEffect(() => {
        setPage((previous) =>
            Math.min(previous, totalPages)
        );
    }, [totalPages]);


    // ==================================================
    // REFRESH
    // ==================================================

    function refreshData() {
        setRefreshKey((previous) => previous + 1);
    }


    // ==================================================
    // RESET FILTERS
    // ==================================================

    function resetFilters() {
        setSearch("");
        setOrdering("name");
        setPage(1);
    }


    // ==================================================
    // OPEN ADD MODAL
    // ==================================================

    function openAddModal() {

        if (!canManage || saving) return;

        setEditingDepartment(null);

        setForm({
            ...INITIAL_FORM,
        });

        setFormError("");
        setShowModal(true);
    }


    // ==================================================
    // OPEN EDIT MODAL
    // ==================================================

    function openEditModal(department) {

        if (!canManage || saving) return;

        setViewDepartment(null);

        setEditingDepartment(department);

        setForm({
            name: department.name,
            budget: String(department.budget),
            description: department.description || "",
        });

        setFormError("");
        setShowModal(true);
    }


    // ==================================================
    // CLOSE FORM MODAL
    // ==================================================

    function closeModal() {

        if (saving) return;

        setShowModal(false);
        setEditingDepartment(null);
        setFormError("");
    }


    // ==================================================
    // HANDLE FORM INPUT
    // ==================================================

    function handleChange(event) {

        const { name, value } = event.target;

        setForm((previous) => ({
            ...previous,
            [name]: value,
        }));
    }


    // ==================================================
    // SAVE DEPARTMENT
    // ==================================================

    async function handleSubmit(event) {

        event.preventDefault();

        if (!canManage || saving) return;

        setFormError("");

        const name = form.name.trim();

        const budget = String(form.budget).trim();

        if (!name) {
            setFormError(
                "Department name is required."
            );

            return;
        }

        if (name.length > 100) {
            setFormError(
                "Department name cannot exceed 100 characters."
            );

            return;
        }

        if (
            !/^\d+(?:\.\d{1,2})?$/.test(budget) ||
            !isValidAmount(budget) ||
            Number(budget) > 9999999999.99
        ) {
            setFormError(
                "Enter a valid non-negative budget " +
                "with up to two decimal places."
            );

            return;
        }

        setSaving(true);
        setSuccess("");

        const payload = {
            name,
            budget,
            description: form.description.trim(),
        };

        try {

            if (editingDepartment) {

                await api.put(
                    `departments/${editingDepartment.id}/`,
                    payload
                );

                setSuccess(
                    "Department updated successfully."
                );

            } else {

                await api.post(
                    "departments/",
                    payload
                );

                setSuccess(
                    "Department added successfully."
                );
            }

            setShowModal(false);
            setEditingDepartment(null);

            setForm({
                ...INITIAL_FORM,
            });

            refreshData();

        } catch (error) {

            setFormError(
                getErrorMessage(
                    error,
                    "Unable to save department."
                )
            );

        } finally {
            setSaving(false);
        }
    }


    // ==================================================
    // DELETE DEPARTMENT
    // ==================================================

    async function handleDelete(department) {

        if (!canManage || saving) return;

        const linkedEmployees =
            employeesByDepartment.get(
                String(department.id)
            ) || [];

        if (
            employeeDataAvailable &&
            linkedEmployees.length > 0
        ) {
            setError(
                "This department has assigned employees. " +
                "Reassign them before deleting the department."
            );

            return;
        }

        const confirmed = window.confirm(
            `Are you sure you want to delete ${department.name}?`
        );

        if (!confirmed) return;

        setSaving(true);
        setError("");
        setSuccess("");

        try {

            await api.delete(
                `departments/${department.id}/`
            );

            setSuccess(
                "Department deleted successfully."
            );

            setViewDepartment(null);

            refreshData();

        } catch (error) {

            setError(
                getErrorMessage(
                    error,
                    "Unable to delete department. " +
                    "It may be linked to existing employees."
                )
            );

        } finally {
            setSaving(false);
        }
    }


    // ==================================================
    // SELECTED DEPARTMENT DETAILS
    // ==================================================

    const selectedDepartment = viewDepartment
        ? departmentAnalytics.find(
            (department) =>
                department.id === viewDepartment.id
        ) || null
        : null;


    // ==================================================
    // PAGE RENDER
    // ==================================================

    return (

        <div className="gs-departments-page">

            {/* ==========================================
                PAGE HEADER
            ========================================== */}

            <header className="gs-departments-header">

                <div>

                    <div className="gs-departments-eyebrow">
                        GrandStay Administration
                    </div>

                    <h1>Departments</h1>

                    <p>
                        Manage hotel departments, budgets
                        and workforce allocation.
                    </p>

                </div>

                <div className="gs-departments-header-actions">

                    <button
                        type="button"
                        className="gs-department-btn gs-department-btn-secondary"
                        onClick={refreshData}
                        disabled={loading || saving}
                    >
                        <RefreshCw
                            size={17}
                            className={
                                loading
                                    ? "gs-department-spin"
                                    : ""
                            }
                        />

                        Refresh

                    </button>

                    {canManage && (
                        <button
                            type="button"
                            className="gs-department-btn gs-department-btn-primary"
                            onClick={openAddModal}
                            disabled={loading || saving}
                        >
                            <Plus size={19} />

                            Add Department

                        </button>
                    )}

                </div>

            </header>


            {/* ==========================================
                NOTIFICATIONS
            ========================================== */}

            <DepartmentAlert
                type="success"
                message={success}
                onClose={() => setSuccess("")}
            />

            <DepartmentAlert
                type="error"
                message={error}
                onClose={() => setError("")}
            />

            <DepartmentAlert
                type="warning"
                message={employeeError}
            />


            {/* ==========================================
                STATISTICS
            ========================================== */}

            <div className="gs-department-stats-grid">

                <DepartmentStatCard
                    title="Total Departments"
                    value={
                        loading || !departmentDataAvailable
                            ? "—"
                            : statistics.totalDepartments
                    }
                    description="Registered hotel departments"
                    icon={Building2}
                    color="blue"
                />

                <DepartmentStatCard
                    title="Total Budget"
                    value={
                        loading
                            ? "—"
                            : formatDepartmentCurrency(
                                statistics.totalBudget
                            )
                    }
                    description={
                        budgetPeriod === "monthly"
                            ? "Monthly allocation"
                            : budgetPeriod === "annual"
                                ? "Annual allocation"
                                : "Combined allocated budgets"
                    }
                    icon={Wallet}
                    color="gold"
                />

                <DepartmentStatCard
                    title="Total Employees"
                    value={
                        loading
                            ? "—"
                            : statistics.totalEmployees ?? "—"
                    }
                    description="Registered hotel staff"
                    icon={Users}
                    color="green"
                />

                <DepartmentStatCard
                    title="Combined Salaries"
                    value={
                        loading
                            ? "—"
                            : formatDepartmentCurrency(
                                statistics.totalSalary
                            )
                    }
                    description="Sum of recorded employee salaries"
                    icon={IndianRupee}
                    color="purple"
                />

            </div>


            {/* ==========================================
                BUDGET PERIOD SETTINGS
            ========================================== */}

            <section className="gs-department-budget-settings">

                <div className="gs-department-budget-settings-info">

                    <Info size={21} />

                    <div>

                        <h3>
                            Budget Comparison Period
                        </h3>

                        <p>
                            Select a period only if all department
                            budgets use that period and recorded
                            employee salaries are monthly.
                        </p>

                    </div>

                </div>

                <div
                    className="gs-department-budget-period"
                    role="group"
                    aria-label="Budget comparison period"
                >

                    <button
                        type="button"
                        aria-pressed={budgetPeriod === ""}
                        onClick={() => setBudgetPeriod("")}
                    >
                        Unspecified
                    </button>

                    <button
                        type="button"
                        aria-pressed={
                            budgetPeriod === "monthly"
                        }
                        onClick={() =>
                            setBudgetPeriod("monthly")
                        }
                    >
                        Monthly
                    </button>

                    <button
                        type="button"
                        aria-pressed={
                            budgetPeriod === "annual"
                        }
                        onClick={() =>
                            setBudgetPeriod("annual")
                        }
                    >
                        Annual
                    </button>

                </div>

            </section>


            {/* ==========================================
                ANALYTICS DASHBOARD
            ========================================== */}

            <div className="gs-department-analytics-grid">

                {/* Budget chart */}

                <section className="gs-department-chart-panel">

                    <div className="gs-department-chart-header">

                        <div>

                            <h2>
                                Department Budget Overview
                            </h2>

                            <p>
                                {budgetPeriod
                                    ? "Allocated budgets versus estimated salaries"
                                    : "Allocated budgets across departments"}
                            </p>

                        </div>

                    </div>

                    {loading ? (

                        <div className="gs-department-chart-empty">

                            <Loader2
                                size={28}
                                className="gs-department-spin"
                            />

                            Loading budget analytics...

                        </div>

                    ) : budgetChartData.length === 0 ? (

                        <div className="gs-department-chart-empty">

                            <Wallet size={35} />

                            No department budget data available.

                        </div>

                    ) : (

                        <div className="gs-department-chart-wrapper">

                            <div className="gs-department-chart">

                                <ResponsiveContainer
                                    width="100%"
                                    height="100%"
                                >

                                    <BarChart
                                        data={budgetChartData}
                                        margin={{
                                            top: 10,
                                            right: 10,
                                            left: 5,
                                            bottom: 45,
                                        }}
                                    >

                                        <CartesianGrid
                                            strokeDasharray="3 3"
                                            vertical={false}
                                        />

                                        <XAxis
                                            dataKey="name"
                                            angle={-25}
                                            textAnchor="end"
                                            interval={0}
                                            height={65}
                                            tick={{
                                                fontSize: 10,
                                            }}
                                        />

                                        <YAxis
                                            tickFormatter={
                                                compactCurrency
                                            }
                                            width={70}
                                            tick={{
                                                fontSize: 11,
                                            }}
                                        />

                                        <Tooltip
                                            content={
                                                <BudgetTooltip />
                                            }
                                            cursor={{
                                                fill: "#c9a66b12",
                                            }}
                                        />

                                        <Legend />

                                        <Bar
                                            dataKey="budget"
                                            name="Allocated Budget"
                                            fill="#c9a66b"
                                            radius={[5, 5, 0, 0]}
                                            maxBarSize={42}
                                        />

                                        {budgetPeriod &&
                                            employeeDataAvailable && (

                                            <Bar
                                                dataKey="salaries"
                                                name="Estimated Salaries"
                                                fill="#29435b"
                                                radius={[5, 5, 0, 0]}
                                                maxBarSize={42}
                                            />

                                        )}

                                    </BarChart>

                                </ResponsiveContainer>

                            </div>

                        </div>

                    )}

                </section>


                {/* Workforce chart */}

                <section className="gs-department-chart-panel">

                    <div className="gs-department-chart-header">

                        <div>

                            <h2>
                                Workforce Distribution
                            </h2>

                            <p>
                                Employees allocated by department
                            </p>

                        </div>

                    </div>

                    {loading ? (

                        <div className="gs-department-chart-empty">

                            <Loader2
                                size={28}
                                className="gs-department-spin"
                            />

                            Loading workforce data...

                        </div>

                    ) : workforceChartData.length === 0 ? (

                        <div className="gs-department-chart-empty">

                            <Users size={36} />

                            {employeeDataAvailable &&
                            departmentDataAvailable
                                ? "No employees allocated yet."
                                : "Workforce data unavailable."}

                        </div>

                    ) : (

                        <div className="gs-department-chart">

                            <ResponsiveContainer
                                width="100%"
                                height="100%"
                            >

                                <PieChart>

                                    <Pie
                                        data={workforceChartData}
                                        dataKey="value"
                                        nameKey="name"
                                        cx="50%"
                                        cy="45%"
                                        innerRadius="42%"
                                        outerRadius="70%"
                                        paddingAngle={3}
                                        stroke="none"
                                    >

                                        {workforceChartData.map(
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
                                        formatter={(value) => [
                                            value,
                                            "Employees",
                                        ]}
                                        contentStyle={{
                                            background:
                                                "var(--surface)",
                                            border:
                                                "1px solid var(--border)",
                                            borderRadius: "10px",
                                            color:
                                                "var(--text-primary)",
                                        }}
                                        itemStyle={{
                                            color:
                                                "var(--text-primary)",
                                        }}
                                    />

                                    <Legend
                                        verticalAlign="bottom"
                                        iconType="circle"
                                        iconSize={9}
                                    />

                                </PieChart>

                            </ResponsiveContainer>

                        </div>

                    )}

                </section>

            </div>


            {/* ==========================================
                FINANCIAL DISCLAIMER
            ========================================== */}

            <div className="gs-department-financial-note">

                <Info size={17} />

                <p>
                    Budget utilization compares allocated budgets
                    with estimated salary costs only. It does not
                    represent actual expenditure or available cash.
                    Annual estimates assume recorded monthly
                    salaries remain unchanged for twelve months.
                </p>

            </div>


            {/* ==========================================
                DEPARTMENT DIRECTORY
            ========================================== */}

            <section className="gs-department-directory">

                <div className="gs-department-directory-header">

                    <div>

                        <h2>
                            Department Directory
                        </h2>

                        <p>
                            View and manage all hotel departments.
                        </p>

                    </div>

                    <div className="gs-department-directory-actions">

                        <div
                            className="gs-department-view-switch"
                            role="group"
                            aria-label="Department view"
                        >

                            <button
                                type="button"
                                aria-pressed={view === "cards"}
                                onClick={() => setView("cards")}
                            >
                                <LayoutGrid size={16} />

                                Cards

                            </button>

                            <button
                                type="button"
                                aria-pressed={view === "table"}
                                onClick={() => setView("table")}
                            >
                                <List size={17} />

                                Table

                            </button>

                        </div>

                    </div>

                </div>


                {/* ======================================
                    SEARCH AND SORTING
                ====================================== */}

                <div className="gs-department-filters">

                    <div className="gs-department-search">

                        <Search size={18} />

                        <input
                            type="search"
                            placeholder="Search departments..."
                            aria-label="Search departments"
                            value={search}
                            onChange={(event) =>
                                setSearch(event.target.value)
                            }
                        />

                    </div>

                    <select
                        className="gs-department-filter-select"
                        aria-label="Sort departments"
                        value={ordering}
                        onChange={(event) =>
                            setOrdering(event.target.value)
                        }
                    >

                        <option value="name">
                            Name: A to Z
                        </option>

                        <option value="-name">
                            Name: Z to A
                        </option>

                        <option value="budget">
                            Budget: Low to High
                        </option>

                        <option value="-budget">
                            Budget: High to Low
                        </option>

                        <option
                            value="employees"
                            disabled={!employeeDataAvailable}
                        >
                            Employees: Low to High
                        </option>

                        <option
                            value="-employees"
                            disabled={!employeeDataAvailable}
                        >
                            Employees: High to Low
                        </option>

                    </select>

                    <button
                        type="button"
                        className="gs-department-btn gs-department-btn-secondary"
                        onClick={resetFilters}
                    >
                        <RefreshCw size={16} />

                        Reset

                    </button>

                </div>


                {/* ======================================
                    RESULTS COUNT
                ====================================== */}

                <div className="gs-department-results-count">

                    <span>
                        <strong>
                            {loading
                                ? "—"
                                : filteredDepartments.length}
                        </strong>
                        {" "}department(s) found
                    </span>

                    <span>
                        Average budget:{" "}

                        <strong>
                            {loading
                                ? "—"
                                : formatDepartmentCurrency(
                                    statistics.averageBudget
                                )}
                        </strong>

                    </span>

                </div>


                {/* ======================================
                    LOADING STATE
                ====================================== */}

                {loading ? (

                    <div className="gs-department-loading">

                        <Loader2
                            size={32}
                            className="gs-department-spin"
                        />

                        Loading departments...

                    </div>

                ) : !departmentDataAvailable ? (

                    <div className="gs-department-empty">

                        <AlertCircle size={36} />

                        <h3>
                            Unable to load departments
                        </h3>

                        <button
                            type="button"
                            className="gs-department-btn gs-department-btn-secondary"
                            onClick={refreshData}
                        >
                            Retry
                        </button>

                    </div>

                ) : filteredDepartments.length === 0 ? (

                    /* Empty state */

                    <div className="gs-department-empty">

                        <div className="gs-department-empty-icon">

                            <Building2 size={36} />

                        </div>

                        <h3>
                            No departments found
                        </h3>

                        <p>
                            {search
                                ? "Try changing your search criteria."
                                : "Create a department to start organizing your hotel workforce."}
                        </p>

                        {search ? (

                            <button
                                type="button"
                                className="gs-department-btn gs-department-btn-secondary"
                                onClick={resetFilters}
                            >
                                Clear Filters
                            </button>

                        ) : canManage && (

                            <button
                                type="button"
                                className="gs-department-btn gs-department-btn-primary"
                                onClick={openAddModal}
                                disabled={saving}
                            >
                                <Plus size={18} />

                                Add Department

                            </button>

                        )}

                    </div>

                ) : view === "cards" ? (

                    /* ==================================
                       CARD VIEW
                    ================================== */

                    <div className="gs-department-grid">

                        {paginatedDepartments.map(
                            (department) => (

                                <DepartmentCard
                                    key={department.id}
                                    department={department}
                                    employeeCount={
                                        department.employeeCount
                                    }
                                    salaryExpenses={
                                        department.salaryExpenses
                                    }
                                    budgetPeriod={budgetPeriod}
                                    canManage={canManage}
                                    disabled={saving}
                                    onView={setViewDepartment}
                                    onEdit={openEditModal}
                                    onDelete={handleDelete}
                                />

                            )
                        )}

                    </div>

                ) : (

                    /* ==================================
                       TABLE VIEW
                    ================================== */

                    <div className="gs-department-table-wrapper">

                        <table className="gs-department-table">

                            <thead>

                                <tr>

                                    <th>Department</th>

                                    <th>Employees</th>

                                    <th>Allocated Budget</th>

                                    <th>Combined Salaries</th>

                                    <th>Budget Utilization</th>

                                    <th>Description</th>

                                    <th>Actions</th>

                                </tr>

                            </thead>

                            <tbody>

                                {paginatedDepartments.map(
                                    (department) => (

                                        <tr key={department.id}>

                                            <td>

                                                <div className="gs-department-table-profile">

                                                    <DepartmentIcon
                                                        name={
                                                            department.name
                                                        }
                                                    />

                                                    <div className="gs-department-table-profile-info">

                                                        <strong>
                                                            {department.name}
                                                        </strong>

                                                        <span>
                                                            DEPT #{department.id}
                                                        </span>

                                                    </div>

                                                </div>

                                            </td>

                                            <td>
                                                {department.employeeCount ??
                                                    "—"}
                                            </td>

                                            <td>

                                                <span className="gs-department-table-budget">

                                                    {formatDepartmentCurrency(
                                                        department.budget
                                                    )}

                                                </span>

                                            </td>

                                            <td>

                                                {formatDepartmentCurrency(
                                                    department.salaryExpenses
                                                )}

                                            </td>

                                            <td>

                                                {department.financials
                                                    .utilization !== null ? (

                                                    <div className="gs-department-table-utilization">

                                                        <strong
                                                            className={
                                                                `gs-department-budget-text-${department.financials.status}`
                                                            }
                                                        >
                                                            {department.financials
                                                                .utilization
                                                                .toFixed(1)}%
                                                        </strong>

                                                        <div className="gs-department-progress">

                                                            <div
                                                                className={
                                                                    `gs-department-progress-fill gs-department-progress-${department.financials.status}`
                                                                }
                                                                style={{
                                                                    width:
                                                                        `${department.financials.progress}%`,
                                                                }}
                                                            />

                                                        </div>

                                                    </div>

                                                ) : (

                                                    <span
                                                        className={
                                                            department.financials.overBudget
                                                                ? "gs-department-negative"
                                                                : "gs-department-muted"
                                                        }
                                                    >
                                                        {department.financials.overBudget
                                                            ? "Over budget"
                                                            : "N/A"}
                                                    </span>

                                                )}

                                            </td>

                                            <td>

                                                <span
                                                    className="gs-department-table-description"
                                                    title={
                                                        department.description ||
                                                        ""
                                                    }
                                                >
                                                    {department.description ||
                                                        "No description"}
                                                </span>

                                            </td>

                                            <td>

                                                <div className="gs-department-table-actions">

                                                    <button
                                                        type="button"
                                                        className="gs-department-action-button"
                                                        title="View department"
                                                        aria-label={
                                                            `View ${department.name}`
                                                        }
                                                        onClick={() =>
                                                            setViewDepartment(
                                                                department
                                                            )
                                                        }
                                                    >
                                                        <Eye size={17} />
                                                    </button>

                                                    {canManage && (
                                                        <>

                                                            <button
                                                                type="button"
                                                                className="gs-department-action-button gs-department-edit-button"
                                                                title="Edit department"
                                                                aria-label={
                                                                    `Edit ${department.name}`
                                                                }
                                                                disabled={saving}
                                                                onClick={() =>
                                                                    openEditModal(
                                                                        department
                                                                    )
                                                                }
                                                            >
                                                                <Pencil size={17} />
                                                            </button>

                                                            <button
                                                                type="button"
                                                                className="gs-department-action-button gs-department-delete-button"
                                                                title="Delete department"
                                                                aria-label={
                                                                    `Delete ${department.name}`
                                                                }
                                                                disabled={saving}
                                                                onClick={() =>
                                                                    handleDelete(
                                                                        department
                                                                    )
                                                                }
                                                            >
                                                                <Trash2 size={17} />
                                                            </button>

                                                        </>
                                                    )}

                                                </div>

                                            </td>

                                        </tr>

                                    )
                                )}

                            </tbody>

                        </table>

                    </div>

                )}


                {/* ======================================
                    PAGINATION
                ====================================== */}

                {!loading &&
                    filteredDepartments.length > 0 && (

                    <div className="gs-department-pagination">

                        <span>

                            Showing {startIndex + 1}–

                            {Math.min(
                                startIndex + pageSize,
                                filteredDepartments.length
                            )}

                            {" "}of {filteredDepartments.length}
                            {" "}departments

                        </span>

                        <div className="gs-department-pagination-controls">

                            <select
                                aria-label="Departments per page"
                                value={pageSize}
                                onChange={(event) =>
                                    setPageSize(
                                        Number(event.target.value)
                                    )
                                }
                            >

                                <option value={6}>
                                    6 per page
                                </option>

                                <option value={9}>
                                    9 per page
                                </option>

                                <option value={12}>
                                    12 per page
                                </option>

                                <option value={24}>
                                    24 per page
                                </option>

                            </select>

                            <button
                                type="button"
                                className="gs-department-action-button"
                                aria-label="Previous page"
                                disabled={currentPage <= 1}
                                onClick={() =>
                                    setPage(currentPage - 1)
                                }
                            >
                                <ChevronLeft size={18} />
                            </button>

                            <span>
                                {currentPage} / {totalPages}
                            </span>

                            <button
                                type="button"
                                className="gs-department-action-button"
                                aria-label="Next page"
                                disabled={
                                    currentPage >= totalPages
                                }
                                onClick={() =>
                                    setPage(currentPage + 1)
                                }
                            >
                                <ChevronRight size={18} />
                            </button>

                        </div>

                    </div>

                )}

            </section>


            {/* ==========================================
                ADD / EDIT DEPARTMENT MODAL
            ========================================== */}

            {showModal && canManage && (

                <Modal
                    title={
                        editingDepartment
                            ? "Edit Department"
                            : "Add New Department"
                    }
                    onClose={closeModal}
                >

                    <form
                        className="gs-department-form"
                        onSubmit={handleSubmit}
                    >

                        <div className="gs-department-form-heading">

                            <Building2 size={30} />

                            <div>

                                <h3>
                                    {editingDepartment
                                        ? "Update department information"
                                        : "Create a hotel department"}
                                </h3>

                                <p>
                                    Configure department details
                                    and allocated budget.
                                </p>

                            </div>

                        </div>

                        <DepartmentAlert
                            type="error"
                            message={formError}
                        />

                        <fieldset
                            className="gs-department-fieldset"
                            disabled={saving}
                        >

                            <div className="gs-department-form-grid">

                                <div className="gs-department-form-field full-width">

                                    <label htmlFor="department-name">

                                        Department Name <span>*</span>

                                    </label>

                                    <input
                                        id="department-name"
                                        type="text"
                                        name="name"
                                        value={form.name}
                                        onChange={handleChange}
                                        placeholder="e.g. Housekeeping"
                                        maxLength={100}
                                        required
                                    />

                                </div>

                                <div className="gs-department-form-field full-width">

                                    <label htmlFor="department-budget">

                                        Allocated Budget (₹) <span>*</span>

                                    </label>

                                    <input
                                        id="department-budget"
                                        type="number"
                                        name="budget"
                                        value={form.budget}
                                        onChange={handleChange}
                                        placeholder="150000"
                                        min="0"
                                        max="9999999999.99"
                                        step="0.01"
                                        required
                                    />

                                    <small>
                                        Enter the allocated budget
                                        according to your hotel's
                                        budgeting policy.
                                    </small>

                                </div>

                                <div className="gs-department-form-field full-width">

                                    <label htmlFor="department-description">
                                        Description
                                    </label>

                                    <textarea
                                        id="department-description"
                                        name="description"
                                        value={form.description}
                                        onChange={handleChange}
                                        placeholder="Enter department responsibilities..."
                                        rows={4}
                                    />

                                </div>

                            </div>

                        </fieldset>

                        <div className="gs-department-form-actions">

                            <button
                                type="button"
                                className="gs-department-btn gs-department-btn-secondary"
                                onClick={closeModal}
                                disabled={saving}
                            >
                                Cancel
                            </button>

                            <button
                                type="submit"
                                className="gs-department-btn gs-department-btn-primary"
                                disabled={saving}
                            >

                                {saving && (
                                    <Loader2
                                        size={17}
                                        className="gs-department-spin"
                                    />
                                )}

                                {saving
                                    ? "Saving..."
                                    : editingDepartment
                                        ? "Update Department"
                                        : "Add Department"}

                            </button>

                        </div>

                    </form>

                </Modal>

            )}


            {/* ==========================================
                DEPARTMENT DETAILS MODAL
            ========================================== */}

            {selectedDepartment && (

                <Modal
                    title="Department Details"
                    onClose={() =>
                        setViewDepartment(null)
                    }
                >

                    <div className="gs-department-details">

                        <div className="gs-department-detail-banner">

                            <DepartmentIcon
                                name={selectedDepartment.name}
                                large
                            />

                            <div className="gs-department-detail-banner-info">

                                <span className="gs-department-reference">
                                    DEPT #{selectedDepartment.id}
                                </span>

                                <h2>
                                    {selectedDepartment.name}
                                </h2>

                                <p>
                                    {selectedDepartment.employeeCount === null
                                        ? "Staff data unavailable"
                                        : `${selectedDepartment.employeeCount} assigned employee(s)`}
                                </p>

                            </div>

                        </div>


                        {/* Financial details */}

                        <h3 className="gs-department-detail-heading">
                            Financial Overview
                        </h3>

                        <div className="gs-department-detail-grid">

                            <DetailItem
                                label="Allocated Budget"
                                value={formatDepartmentCurrency(
                                    selectedDepartment.budget
                                )}
                            />

                            <DetailItem
                                label="Combined Staff Salaries"
                                value={formatDepartmentCurrency(
                                    selectedDepartment.salaryExpenses
                                )}
                            />

                            <DetailItem
                                label="Total Employees"
                                value={
                                    selectedDepartment.employeeCount
                                }
                            />

                            <DetailItem
                                label="Budget Period"
                                value={
                                    budgetPeriod === "monthly"
                                        ? "Monthly"
                                        : budgetPeriod === "annual"
                                            ? "Annual"
                                            : "Unspecified"
                                }
                            />

                            {selectedDepartment.financials.comparable && (
                                <>

                                    <DetailItem
                                        label="Estimated Salary Costs"
                                        value={formatDepartmentCurrency(
                                            selectedDepartment.financials
                                                .estimatedExpenses
                                        )}
                                    />

                                    <DetailItem
                                        label="Budget After Salaries"
                                        value={formatDepartmentCurrency(
                                            selectedDepartment.financials
                                                .remainingBudget
                                        )}
                                    />

                                </>
                            )}

                        </div>

                        <DepartmentBudgetProgress
                            budget={selectedDepartment.budget}
                            salaryExpenses={
                                selectedDepartment.salaryExpenses
                            }
                            budgetPeriod={budgetPeriod}
                        />


                        {/* Description */}

                        <h3 className="gs-department-detail-heading">
                            Department Description
                        </h3>

                        <p className="gs-department-detail-description">

                            {selectedDepartment.description ||
                                "No description provided."}

                        </p>


                        {/* Assigned employees */}

                        <h3 className="gs-department-detail-heading">
                            Assigned Employees
                        </h3>

                        {!employeeDataAvailable ? (

                            <div className="gs-department-no-employees">
                                Employee data unavailable.
                            </div>

                        ) : selectedDepartment.employees.length === 0 ? (

                            <div className="gs-department-no-employees">
                                No employees assigned to this department.
                            </div>

                        ) : (

                            <div className="gs-department-employee-list">

                                {selectedDepartment.employees.map(
                                    (employee) => (

                                        <div
                                            key={employee.id}
                                            className="gs-department-employee-item"
                                        >

                                            <div className="gs-department-employee-avatar">

                                                {getInitials(
                                                    employee.name
                                                )}

                                            </div>

                                            <div className="gs-department-employee-info">

                                                <strong>
                                                    {employee.name}
                                                </strong>

                                                <span>
                                                    {employee.job_title ||
                                                        "Employee"}
                                                </span>

                                            </div>

                                            <div className="gs-department-employee-salary">

                                                {formatDepartmentCurrency(
                                                    employee.salary
                                                )}

                                            </div>

                                        </div>

                                    )
                                )}

                            </div>

                        )}


                        {/* Financial note */}

                        <div className="gs-department-financial-note">

                            <Info size={17} />

                            <p>
                                Salary estimates exclude non-salary
                                operating expenses, benefits and
                                other employer costs.
                            </p>

                        </div>


                        {/* Modal actions */}

                        <div className="gs-department-form-actions">

                            <button
                                type="button"
                                className="gs-department-btn gs-department-btn-secondary"
                                onClick={() =>
                                    setViewDepartment(null)
                                }
                            >
                                Close
                            </button>

                            {canManage && (

                                <button
                                    type="button"
                                    className="gs-department-btn gs-department-btn-primary"
                                    disabled={saving || loading}
                                    onClick={() =>
                                        openEditModal(
                                            selectedDepartment
                                        )
                                    }
                                >
                                    <Pencil size={16} />

                                    Edit Department

                                </button>

                            )}

                        </div>

                    </div>

                </Modal>

            )}

        </div>

    );
}
