
import {
    useState,
    useEffect,
    useMemo,
    useCallback,
} from "react";

import {
    Plus,
    Search,
    Pencil,
    Trash2,
    Eye,
    Users,
    Wallet,
    IndianRupee,
    RefreshCw,
    Building2,
    UserPlus,
    LayoutGrid,
    List,
    ChevronLeft,
    ChevronRight,
    CheckCircle,
    AlertTriangle,
    X,
} from "lucide-react";

import api from "../api/axios";
import Modal from "../components/Modal";
import { useAuth } from "../context/AuthContext";

import EmployeeCard, {
    EmployeeAvatar,
    formatEmployeeCurrency,
    formatEmployeeDate,
} from "../components/EmployeeCard";

import "../styles/theme.css";
import "../styles/management.css";
import "../styles/employees.css";

// ======================================================
// INITIAL FORM
// ======================================================

const INITIAL_FORM = {
    name: "",
    age: "",
    gender: "Male",
    phone: "",
    email: "",
    job_title: "",
    department: "",
    salary: "",
    joining_date: "",
    address: "",
};

const VIEW_STORAGE_KEY =
    "grandstay-employee-view";

// ======================================================
// HELPER FUNCTIONS
// ======================================================

function getErrorMessage(
    error,
    fallback = "Something went wrong."
) {
    const data = error.response?.data;

    if (typeof data === "string") {
        return data;
    }

    if (typeof data?.detail === "string") {
        return data.detail;
    }

    if (data && typeof data === "object") {
        return Object.entries(data)
            .map(([field, messages]) => {
                const label = field.replaceAll("_", " ");

                const message = Array.isArray(messages)
                    ? messages.join(" ")
                    : typeof messages === "object"
                        ? JSON.stringify(messages)
                        : String(messages);

                return `${label}: ${message}`;
            })
            .join(" | ");
    }

    return fallback;
}

function isCancelled(error) {
    return (
        error.code === "ERR_CANCELED" ||
        error.name === "CanceledError" ||
        error.name === "AbortError"
    );
}

// Fetch every API page so that statistics,
// search and filters include all records.

async function fetchAll(endpoint, signal) {
    const records = new Map();
    const visited = new Set();

    let next = endpoint;

    while (next) {
        if (visited.has(next)) {
            throw new Error(
                "Repeated pagination URL detected."
            );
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

        if (!Array.isArray(data?.results)) {
            throw new Error(
                "Unexpected API response format."
            );
        }

        data.results.forEach((item) => {
            records.set(item.id, item);
        });

        next = data.next || null;
    }

    return Array.from(records.values());
}

function getSavedView() {
    try {
        return localStorage.getItem(
            VIEW_STORAGE_KEY
        ) === "table"
            ? "table"
            : "card";
    } catch {
        return "card";
    }
}

// ======================================================
// STATISTICS CARD
// ======================================================

function EmployeeStatCard({
    title,
    value,
    icon: Icon,
    color,
    description,
}) {
    return (
        <article className="gs-employee-stat-card">

            <div className="gs-employee-stat-content">

                <p>{title}</p>

                <h2>{value}</h2>

                {description && (
                    <small>{description}</small>
                )}

            </div>

            <div
                className={
                    `gs-employee-stat-icon ${color}`
                }
            >
                <Icon size={22} />
            </div>

        </article>
    );
}

// ======================================================
// ALERT COMPONENT
// ======================================================

function EmployeeAlert({
    type = "error",
    message,
    onClose,
}) {
    if (!message) {
        return null;
    }

    const Icon =
        type === "success"
            ? CheckCircle
            : AlertTriangle;

    return (
        <div
            className={
                `gs-employee-alert gs-employee-alert-${type}`
            }
            role={
                type === "error"
                    ? "alert"
                    : "status"
            }
        >
            <Icon size={19} />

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
// FORM FIELD
// ======================================================

function EmployeeFormField({
    label,
    name,
    value,
    onChange,
    type = "text",
    placeholder = "",
    required = false,
    fullWidth = false,
    options,
    ...inputProps
}) {
    return (
        <div
            className={
                `gs-employee-form-field ${
                    fullWidth ? "full-width" : ""
                }`
            }
        >
            <label htmlFor={`employee-${name}`}>
                {label}

                {required && <span> *</span>}
            </label>

            {options ? (
                <select
                    id={`employee-${name}`}
                    name={name}
                    value={value}
                    onChange={onChange}
                    required={required}
                >
                    {options.map((option) => (
                        <option
                            key={option.value}
                            value={option.value}
                        >
                            {option.label}
                        </option>
                    ))}
                </select>
            ) : type === "textarea" ? (
                <textarea
                    id={`employee-${name}`}
                    name={name}
                    value={value}
                    onChange={onChange}
                    placeholder={placeholder}
                    required={required}
                    rows={3}
                    {...inputProps}
                />
            ) : (
                <input
                    id={`employee-${name}`}
                    name={name}
                    type={type}
                    value={value}
                    onChange={onChange}
                    placeholder={placeholder}
                    required={required}
                    {...inputProps}
                />
            )}
        </div>
    );
}

// ======================================================
// MAIN EMPLOYEES PAGE
// ======================================================

export default function Employees() {

    const { can } = useAuth();

    const canManage =
        can("manageEmployees");

    // ==================================================
    // DATA STATES
    // ==================================================

    const [employees, setEmployees] =
        useState([]);

    const [departments, setDepartments] =
        useState([]);

    const [loading, setLoading] =
        useState(true);

    const [saving, setSaving] =
        useState(false);

    const [deleting, setDeleting] =
        useState(false);

    const [refreshKey, setRefreshKey] =
        useState(0);

    // ==================================================
    // NOTIFICATION STATES
    // ==================================================

    const [error, setError] =
        useState("");

    const [success, setSuccess] =
        useState("");

    const [formError, setFormError] =
        useState("");

    // ==================================================
    // SEARCH AND FILTER STATES
    // ==================================================

    const [search, setSearch] =
        useState("");

    const [departmentFilter, setDepartmentFilter] =
        useState("");

    const [genderFilter, setGenderFilter] =
        useState("");

    const [ordering, setOrdering] =
        useState("name");

    // ==================================================
    // VIEW AND PAGINATION STATES
    // ==================================================

    const [view, setView] =
        useState(getSavedView);

    const [page, setPage] =
        useState(1);

    const [pageSize, setPageSize] =
        useState(12);

    // ==================================================
    // MODAL AND FORM STATES
    // ==================================================

    const [showModal, setShowModal] =
        useState(false);

    const [editingEmployee, setEditingEmployee] =
        useState(null);

    const [viewEmployee, setViewEmployee] =
        useState(null);

    const [form, setForm] =
        useState({ ...INITIAL_FORM });

    const busy = saving || deleting;

    // ==================================================
    // LOAD EMPLOYEES AND DEPARTMENTS
    // ==================================================

    useEffect(() => {
        const controller =
            new AbortController();

        async function loadData() {
            setLoading(true);
            setError("");

            try {
                const [
                    employeeRecords,
                    departmentRecords,
                ] = await Promise.all([
                    fetchAll(
                        "employees/",
                        controller.signal
                    ),

                    fetchAll(
                        "departments/",
                        controller.signal
                    ),
                ]);

                if (!controller.signal.aborted) {
                    setEmployees(employeeRecords);
                    setDepartments(departmentRecords);
                }

            } catch (error) {
                if (
                    controller.signal.aborted ||
                    isCancelled(error)
                ) {
                    return;
                }

                setError(
                    getErrorMessage(
                        error,
                        "Unable to load employees or departments."
                    )
                );

            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        loadData();

        return () => controller.abort();

    }, [refreshKey]);

    // ==================================================
    // SAVE VIEW PREFERENCE
    // ==================================================

    useEffect(() => {
        try {
            localStorage.setItem(
                VIEW_STORAGE_KEY,
                view
            );
        } catch {
            // Storage may be unavailable.
        }
    }, [view]);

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
    // REFRESH DATA
    // ==================================================

    const refreshData = useCallback(() => {
        setRefreshKey(
            (previous) => previous + 1
        );
    }, []);

    // ==================================================
    // DEPARTMENT MAPPING
    // ==================================================

    const departmentMap = useMemo(() => {
        return new Map(
            departments.map((department) => [
                String(department.id),
                department.name,
            ])
        );
    }, [departments]);

    const getDepartmentName = useCallback(
        (employee) => {
            return (
                employee.department_name ||
                departmentMap.get(
                    String(employee.department)
                ) ||
                "Unknown Department"
            );
        },
        [departmentMap]
    );

    // ==================================================
    // EMPLOYEE STATISTICS
    // ==================================================

    const statistics = useMemo(() => {
        const totalEmployees =
            employees.length;

        const totalPayroll =
            employees.reduce(
                (total, employee) =>
                    total +
                    (Number(employee.salary) || 0),
                0
            );

        const averageSalary =
            totalEmployees > 0
                ? totalPayroll / totalEmployees
                : 0;

        const currentDate = new Date();

        const currentYear =
            currentDate.getFullYear();

        const currentMonth =
            currentDate.getMonth();

        const newEmployees = employees.filter(
            (employee) => {
                if (!employee.joining_date) {
                    return false;
                }

                const joiningDate = new Date(
                    `${employee.joining_date}T00:00:00`
                );

                return (
                    !Number.isNaN(
                        joiningDate.getTime()
                    ) &&
                    joiningDate.getFullYear() ===
                        currentYear &&
                    joiningDate.getMonth() ===
                        currentMonth &&
                    joiningDate <= currentDate
                );
            }
        ).length;

        return {
            totalEmployees,
            totalPayroll,
            averageSalary,
            totalDepartments: departments.length,
            newEmployees,
        };

    }, [employees, departments]);

    // ==================================================
    // SEARCH, FILTER AND SORT
    // ==================================================

    const filteredEmployees = useMemo(() => {
        const query =
            search.trim().toLowerCase();

        return employees
            .filter((employee) => {

                const searchableValues = [
                    employee.id,
                    employee.name,
                    employee.email,
                    employee.phone,
                    employee.job_title,
                    getDepartmentName(employee),
                ];

                const matchesSearch =
                    !query ||
                    searchableValues.some((value) =>
                        String(value ?? "")
                            .toLowerCase()
                            .includes(query)
                    );

                const matchesDepartment =
                    !departmentFilter ||
                    String(employee.department) ===
                        departmentFilter;

                const matchesGender =
                    !genderFilter ||
                    employee.gender === genderFilter;

                return (
                    matchesSearch &&
                    matchesDepartment &&
                    matchesGender
                );
            })
            .sort((first, second) => {

                switch (ordering) {

                    case "name":
                        return String(
                            first.name || ""
                        ).localeCompare(
                            String(second.name || "")
                        );

                    case "-name":
                        return String(
                            second.name || ""
                        ).localeCompare(
                            String(first.name || "")
                        );

                    case "salary":
                        return (
                            Number(first.salary) -
                            Number(second.salary)
                        );

                    case "-salary":
                        return (
                            Number(second.salary) -
                            Number(first.salary)
                        );

                    case "-joining_date":
                        return String(
                            second.joining_date || ""
                        ).localeCompare(
                            String(first.joining_date || "")
                        );

                    case "joining_date":
                        return String(
                            first.joining_date || ""
                        ).localeCompare(
                            String(second.joining_date || "")
                        );

                    default:
                        return 0;
                }
            });

    }, [
        employees,
        search,
        departmentFilter,
        genderFilter,
        ordering,
        getDepartmentName,
    ]);

    // ==================================================
    // CLIENT-SIDE PAGINATION
    // ==================================================

    const totalPages = Math.max(
        1,
        Math.ceil(
            filteredEmployees.length / pageSize
        )
    );

    const currentPage = Math.min(
        page,
        totalPages
    );

    const startIndex =
        (currentPage - 1) * pageSize;

    const paginatedEmployees =
        filteredEmployees.slice(
            startIndex,
            startIndex + pageSize
        );

    const firstRecord =
        filteredEmployees.length > 0
            ? startIndex + 1
            : 0;

    const lastRecord = Math.min(
        startIndex + pageSize,
        filteredEmployees.length
    );

    useEffect(() => {
        setPage(1);
    }, [
        search,
        departmentFilter,
        genderFilter,
        ordering,
        pageSize,
    ]);

    useEffect(() => {
        setPage((previous) =>
            Math.min(previous, totalPages)
        );
    }, [totalPages]);

    // ==================================================
    // RESET FILTERS
    // ==================================================

    function resetFilters() {
        setSearch("");
        setDepartmentFilter("");
        setGenderFilter("");
        setOrdering("name");
        setPage(1);
    }

    // ==================================================
    // OPEN ADD EMPLOYEE MODAL
    // ==================================================

    function openAddModal() {
        if (
            !canManage ||
            busy ||
            departments.length === 0
        ) {
            return;
        }

        setEditingEmployee(null);
        setForm({ ...INITIAL_FORM });
        setFormError("");
        setSuccess("");
        setShowModal(true);
    }

    // ==================================================
    // OPEN EDIT EMPLOYEE MODAL
    // ==================================================

    function openEditModal(employee) {
        if (!canManage || busy) {
            return;
        }

        setEditingEmployee(employee);

        setForm({
            name: employee.name ?? "",
            age: employee.age ?? "",
            gender: employee.gender ?? "Male",
            phone: employee.phone ?? "",
            email: employee.email ?? "",
            job_title: employee.job_title ?? "",
            department: String(
                employee.department ?? ""
            ),
            salary: employee.salary ?? "",
            joining_date:
                employee.joining_date ?? "",
            address: employee.address ?? "",
        });

        setFormError("");
        setSuccess("");
        setViewEmployee(null);
        setShowModal(true);
    }

    // ==================================================
    // CLOSE FORM MODAL
    // ==================================================

    function closeModal() {
        if (saving) return;

        setShowModal(false);
        setEditingEmployee(null);
        setFormError("");
        setForm({ ...INITIAL_FORM });
    }

    // ==================================================
    // FORM INPUT CHANGE
    // ==================================================

    function handleChange(event) {
        const { name, value } = event.target;

        setForm((previous) => ({
            ...previous,
            [name]: value,
        }));
    }

    // ==================================================
    // VALIDATE EMPLOYEE FORM
    // ==================================================

    function validateForm() {
        if (!form.name.trim()) {
            return "Employee name is required.";
        }

        if (
            form.age === "" ||
            !Number.isInteger(Number(form.age)) ||
            Number(form.age) < 18 ||
            Number(form.age) > 100
        ) {
            return (
                "Please enter a valid age " +
                "between 18 and 100."
            );
        }

        if (
            !["Male", "Female", "Other"]
                .includes(form.gender)
        ) {
            return "Please select a valid gender.";
        }

        if (!form.phone.trim()) {
            return "Phone number is required.";
        }

        if (!form.email.trim()) {
            return "Email address is required.";
        }

        if (!form.job_title.trim()) {
            return "Job title is required.";
        }

        if (
            !form.department ||
            !departmentMap.has(
                String(form.department)
            )
        ) {
            return "Please select a valid department.";
        }

        if (
            form.salary === "" ||
            !Number.isFinite(Number(form.salary)) ||
            Number(form.salary) < 0 ||
            Number(form.salary) > 99999999.99
        ) {
            return "Please enter a valid salary.";
        }

        if (!form.joining_date) {
            return "Joining date is required.";
        }

        return "";
    }

    // ==================================================
    // ADD OR UPDATE EMPLOYEE
    // ==================================================

    async function handleSubmit(event) {
        event.preventDefault();

        if (!canManage || busy) {
            return;
        }

        const validationError =
            validateForm();

        if (validationError) {
            setFormError(validationError);
            return;
        }

        setSaving(true);
        setFormError("");
        setError("");
        setSuccess("");

        try {
            const payload = {
                name: form.name.trim(),
                age: Number(form.age),
                gender: form.gender,
                phone: form.phone.trim(),
                email: form.email.trim(),
                job_title: form.job_title.trim(),
                department: Number(form.department),
                salary: Number(form.salary).toFixed(2),
                joining_date: form.joining_date,
                address: form.address.trim(),
            };

            if (editingEmployee) {
                await api.put(
                    `employees/${editingEmployee.id}/`,
                    payload
                );

                setSuccess(
                    "Employee updated successfully."
                );

            } else {
                await api.post(
                    "employees/",
                    payload
                );

                setSuccess(
                    "Employee registered successfully."
                );
            }

            setShowModal(false);
            setEditingEmployee(null);
            setForm({ ...INITIAL_FORM });

            refreshData();

        } catch (error) {
            setFormError(
                getErrorMessage(
                    error,
                    "Unable to save employee."
                )
            );

        } finally {
            setSaving(false);
        }
    }

    // ==================================================
    // DELETE EMPLOYEE
    // ==================================================

    async function handleDelete(employee) {
        if (!canManage || busy) {
            return;
        }

        const confirmed = window.confirm(
            `Are you sure you want to delete ${employee.name}?\n\n` +
            "This action cannot be undone."
        );

        if (!confirmed) {
            return;
        }

        setDeleting(true);
        setError("");
        setSuccess("");

        try {
            await api.delete(
                `employees/${employee.id}/`
            );

            setSuccess(
                "Employee deleted successfully."
            );

            setEmployees((previous) =>
                previous.filter(
                    (item) => item.id !== employee.id
                )
            );

            refreshData();

        } catch (error) {
            setError(
                getErrorMessage(
                    error,
                    "Unable to delete employee."
                )
            );

        } finally {
            setDeleting(false);
        }
    }

    // ==================================================
    // TABLE ACTIONS
    // ==================================================

    function renderTableActions(employee) {
        return (
            <div className="gs-employee-table-actions">

                <button
                    type="button"
                    className="gs-employee-icon-button"
                    title="View employee"
                    aria-label={`View ${employee.name}`}
                    onClick={() =>
                        setViewEmployee(employee)
                    }
                >
                    <Eye size={16} />
                </button>

                {canManage && (
                    <>
                        <button
                            type="button"
                            className="gs-employee-icon-button gs-employee-edit-button"
                            title="Edit employee"
                            aria-label={`Edit ${employee.name}`}
                            disabled={busy}
                            onClick={() =>
                                openEditModal(employee)
                            }
                        >
                            <Pencil size={16} />
                        </button>

                        <button
                            type="button"
                            className="gs-employee-icon-button gs-employee-delete-button"
                            title="Delete employee"
                            aria-label={`Delete ${employee.name}`}
                            disabled={busy}
                            onClick={() =>
                                handleDelete(employee)
                            }
                        >
                            <Trash2 size={16} />
                        </button>
                    </>
                )}

            </div>
        );
    }

    // ==================================================
    // RENDER PAGE
    // ==================================================

    return (
        <main className="gs-employees-page">

            {/* ==========================================
                PAGE HEADER
            ========================================== */}

            <header className="gs-employees-header">

                <div>
                    <div className="gs-employees-eyebrow">
                        GrandStay Staff Management
                    </div>

                    <h1>Employees</h1>

                    <p>
                        Manage your hotel workforce,
                        staff profiles, departments
                        and salaries.
                    </p>
                </div>

                <div className="gs-employees-header-actions">

                    <button
                        type="button"
                        className="gs-employee-btn gs-employee-btn-secondary"
                        disabled={loading || busy}
                        onClick={refreshData}
                    >
                        <RefreshCw
                            size={17}
                            className={
                                loading
                                    ? "gs-employee-spin"
                                    : ""
                            }
                        />

                        Refresh
                    </button>

                    {canManage && (
                        <button
                            type="button"
                            className="gs-employee-btn gs-employee-btn-primary"
                            onClick={openAddModal}
                            disabled={
                                loading ||
                                busy ||
                                departments.length === 0
                            }
                        >
                            <Plus size={19} />

                            Add Employee
                        </button>
                    )}

                </div>

            </header>

            {/* ==========================================
                STATISTICS
            ========================================== */}

            <section
                className="gs-employee-stats-grid"
                aria-label="Employee statistics"
            >

                <EmployeeStatCard
                    title="Total Employees"
                    value={
                        loading || error
                            ? "—"
                            : statistics.totalEmployees
                    }
                    icon={Users}
                    color="blue"
                    description="Registered staff"
                />

                <EmployeeStatCard
                    title="Total Payroll"
                    value={
                        loading || error
                            ? "—"
                            : formatEmployeeCurrency(
                                statistics.totalPayroll
                            )
                    }
                    icon={Wallet}
                    color="green"
                    description="Combined staff salaries"
                />

                <EmployeeStatCard
                    title="Average Salary"
                    value={
                        loading || error
                            ? "—"
                            : formatEmployeeCurrency(
                                statistics.averageSalary
                            )
                    }
                    icon={IndianRupee}
                    color="purple"
                    description="Average per employee"
                />

                <EmployeeStatCard
                    title="Departments"
                    value={
                        loading || error
                            ? "—"
                            : statistics.totalDepartments
                    }
                    icon={Building2}
                    color="gold"
                    description="Registered departments"
                />

                <EmployeeStatCard
                    title="New This Month"
                    value={
                        loading || error
                            ? "—"
                            : statistics.newEmployees
                    }
                    icon={UserPlus}
                    color="navy"
                    description="Recently joined staff"
                />

            </section>

            {/* ==========================================
                NOTIFICATIONS
            ========================================== */}

            <EmployeeAlert
                type="success"
                message={success}
                onClose={() => setSuccess("")}
            />

            <EmployeeAlert
                type="error"
                message={error}
            />

            {!loading &&
                !error &&
                departments.length === 0 && (
                    <EmployeeAlert
                        type="warning"
                        message={
                            "Please create a department " +
                            "before adding employees."
                        }
                    />
                )}

            {/* ==========================================
                STAFF DIRECTORY
            ========================================== */}

            <section className="gs-employee-directory">

                <div className="gs-employee-directory-header">

                    <div>
                        <h2>Staff Directory</h2>

                        <p>
                            Browse and manage employee
                            information.
                        </p>
                    </div>

                    <div className="gs-employee-directory-actions">

                        <div
                            className="gs-employee-view-switch"
                            aria-label="Employee display mode"
                        >

                            <button
                                type="button"
                                aria-pressed={view === "card"}
                                className={
                                    view === "card"
                                        ? "active"
                                        : ""
                                }
                                onClick={() =>
                                    setView("card")
                                }
                            >
                                <LayoutGrid size={16} />

                                Cards
                            </button>

                            <button
                                type="button"
                                aria-pressed={view === "table"}
                                className={
                                    view === "table"
                                        ? "active"
                                        : ""
                                }
                                onClick={() =>
                                    setView("table")
                                }
                            >
                                <List size={17} />

                                Table
                            </button>

                        </div>

                    </div>

                </div>

                {/* ======================================
                    SEARCH AND FILTERS
                ====================================== */}

                <div className="gs-employee-filters">

                    <div className="gs-employee-search">

                        <Search size={19} />

                        <input
                            type="search"
                            aria-label="Search employees"
                            placeholder="Search employees..."
                            value={search}
                            onChange={(event) =>
                                setSearch(event.target.value)
                            }
                        />

                    </div>

                    <select
                        className="gs-employee-filter-select"
                        aria-label="Filter by department"
                        value={departmentFilter}
                        onChange={(event) =>
                            setDepartmentFilter(
                                event.target.value
                            )
                        }
                    >
                        <option value="">
                            All Departments
                        </option>

                        {departments.map((department) => (
                            <option
                                key={department.id}
                                value={department.id}
                            >
                                {department.name}
                            </option>
                        ))}
                    </select>

                    <select
                        className="gs-employee-filter-select"
                        aria-label="Filter by gender"
                        value={genderFilter}
                        onChange={(event) =>
                            setGenderFilter(
                                event.target.value
                            )
                        }
                    >
                        <option value="">
                            All Genders
                        </option>

                        <option value="Male">
                            Male
                        </option>

                        <option value="Female">
                            Female
                        </option>

                        <option value="Other">
                            Other
                        </option>
                    </select>

                    <select
                        className="gs-employee-filter-select"
                        aria-label="Sort employees"
                        value={ordering}
                        onChange={(event) =>
                            setOrdering(
                                event.target.value
                            )
                        }
                    >
                        <option value="name">
                            Name: A to Z
                        </option>

                        <option value="-name">
                            Name: Z to A
                        </option>

                        <option value="salary">
                            Salary: Low to High
                        </option>

                        <option value="-salary">
                            Salary: High to Low
                        </option>

                        <option value="-joining_date">
                            Newest Joining Date
                        </option>

                        <option value="joining_date">
                            Oldest Joining Date
                        </option>
                    </select>

                    <button
                        type="button"
                        className="gs-employee-btn gs-employee-btn-secondary"
                        onClick={resetFilters}
                    >
                        <RefreshCw size={16} />

                        Reset
                    </button>

                </div>

                <div className="gs-employee-results-count">
                    <span>
                        {loading
                            ? "Loading employees..."
                            : error
                                ? "Unable to refresh employee data"
                                : (
                                    <>
                                        Showing{" "}
                                        <strong>
                                            {filteredEmployees.length}
                                        </strong>
                                        {" of "}
                                        {employees.length}
                                        {" employees"}
                                    </>
                                )}
                    </span>

                    <span>
                        {view === "card"
                            ? "Card view"
                            : "Table view"}
                    </span>
                </div>

                {/* ======================================
                    LOADING STATE
                ====================================== */}

                {loading ? (
                    <div
                        className="gs-employee-loading"
                        role="status"
                    >
                        <RefreshCw
                            size={32}
                            className="gs-employee-spin"
                        />

                        <span>
                            Loading employee records...
                        </span>
                    </div>

                ) : error ? (

                    <div className="gs-employee-empty">

                        <div className="gs-employee-empty-icon">
                            <AlertTriangle size={34} />
                        </div>

                        <h3>Unable to load employee data</h3>

                        <p>
                            Please refresh the page to
                            retrieve the latest records.
                        </p>

                        <button
                            type="button"
                            className="gs-employee-btn gs-employee-btn-secondary"
                            onClick={refreshData}
                        >
                            <RefreshCw size={16} />

                            Retry
                        </button>

                    </div>

                ) : filteredEmployees.length === 0 ? (

                    /* ==================================
                        EMPTY STATE
                    ================================== */

                    <div className="gs-employee-empty">

                        <div className="gs-employee-empty-icon">
                            <Users size={36} />
                        </div>

                        <h3>No employees found</h3>

                        <p>
                            {employees.length === 0
                                ? "Register your first employee to start building your staff directory."
                                : "Try adjusting your search or filters to find an employee."}
                        </p>

                        {employees.length === 0 ? (
                            canManage && (
                                <button
                                    type="button"
                                    className="gs-employee-btn gs-employee-btn-primary"
                                    disabled={
                                        departments.length === 0 ||
                                        busy
                                    }
                                    onClick={openAddModal}
                                >
                                    <Plus size={17} />

                                    Add Employee
                                </button>
                            )
                        ) : (
                            <button
                                type="button"
                                className="gs-employee-btn gs-employee-btn-secondary"
                                onClick={resetFilters}
                            >
                                Reset Filters
                            </button>
                        )}

                    </div>

                ) : view === "card" ? (

                    /* ==================================
                        EMPLOYEE CARD VIEW
                    ================================== */

                    <div className="gs-employee-grid">

                        {paginatedEmployees.map(
                            (employee) => (
                                <EmployeeCard
                                    key={employee.id}
                                    employee={employee}
                                    departmentName={
                                        getDepartmentName(employee)
                                    }
                                    canManage={canManage}
                                    disabled={busy}
                                    onView={setViewEmployee}
                                    onEdit={openEditModal}
                                    onDelete={handleDelete}
                                />
                            )
                        )}

                    </div>

                ) : (

                    /* ==================================
                        EMPLOYEE TABLE VIEW
                    ================================== */

                    <div className="gs-employee-table-wrapper">

                        <table className="gs-employee-table">

                            <thead>
                                <tr>
                                    <th>Employee</th>
                                    <th>Job Title</th>
                                    <th>Department</th>
                                    <th>Phone</th>
                                    <th>Salary</th>
                                    <th>Joining Date</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>

                            <tbody>

                                {paginatedEmployees.map(
                                    (employee) => (
                                        <tr key={employee.id}>

                                            <td>
                                                <div className="gs-employee-table-profile">

                                                    <EmployeeAvatar
                                                        name={
                                                            employee.name
                                                        }
                                                    />

                                                    <div className="gs-employee-table-profile-info">

                                                        <strong>
                                                            {employee.name}
                                                        </strong>

                                                        <span
                                                            title={
                                                                employee.email
                                                            }
                                                        >
                                                            {employee.email}
                                                        </span>

                                                    </div>

                                                </div>
                                            </td>

                                            <td>
                                                {employee.job_title}
                                            </td>

                                            <td>
                                                <span className="gs-employee-department">
                                                    <Building2 size={13} />

                                                    {getDepartmentName(
                                                        employee
                                                    )}
                                                </span>
                                            </td>

                                            <td>
                                                {employee.phone}
                                            </td>

                                            <td>
                                                <span className="gs-employee-table-salary">
                                                    {formatEmployeeCurrency(
                                                        employee.salary
                                                    )}
                                                </span>
                                            </td>

                                            <td>
                                                {formatEmployeeDate(
                                                    employee.joining_date
                                                )}
                                            </td>

                                            <td>
                                                {renderTableActions(
                                                    employee
                                                )}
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
                    !error &&
                    filteredEmployees.length > 0 && (

                    <div className="gs-employee-pagination">

                        <span>
                            Showing {firstRecord}–
                            {lastRecord} of{" "}
                            {filteredEmployees.length}
                            {" employees"}
                        </span>

                        <div className="gs-employee-pagination-controls">

                            <label htmlFor="employee-page-size">
                                Rows:
                            </label>

                            <select
                                id="employee-page-size"
                                value={pageSize}
                                onChange={(event) =>
                                    setPageSize(
                                        Number(
                                            event.target.value
                                        )
                                    )
                                }
                            >
                                {[6, 12, 24, 48].map(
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

                            <button
                                type="button"
                                className="gs-employee-icon-button"
                                aria-label="Previous page"
                                disabled={currentPage <= 1}
                                onClick={() =>
                                    setPage(currentPage - 1)
                                }
                            >
                                <ChevronLeft size={19} />
                            </button>

                            <span>
                                {currentPage} / {totalPages}
                            </span>

                            <button
                                type="button"
                                className="gs-employee-icon-button"
                                aria-label="Next page"
                                disabled={
                                    currentPage >= totalPages
                                }
                                onClick={() =>
                                    setPage(currentPage + 1)
                                }
                            >
                                <ChevronRight size={19} />
                            </button>

                        </div>

                    </div>

                )}

            </section>

            {/* ==========================================
                ADD / EDIT EMPLOYEE MODAL
            ========================================== */}

            {showModal && canManage && (

                <Modal
                    title={
                        editingEmployee
                            ? "Edit Employee"
                            : "Register New Employee"
                    }
                    onClose={closeModal}
                >

                    <form
                        className="gs-employee-form"
                        onSubmit={handleSubmit}
                    >

                        <div className="gs-employee-form-heading">

                            <UserPlus size={25} />

                            <div>
                                <h3>
                                    Employee Information
                                </h3>

                                <p>
                                    Enter personal and
                                    employment details.
                                </p>
                            </div>

                        </div>

                        <EmployeeAlert
                            type="error"
                            message={formError}
                            onClose={() =>
                                setFormError("")
                            }
                        />

                        <fieldset
                            className="gs-employee-fieldset"
                            disabled={saving}
                        >

                            <div className="gs-employee-form-grid">

                                <EmployeeFormField
                                    label="Full Name"
                                    name="name"
                                    value={form.name}
                                    onChange={handleChange}
                                    placeholder="Enter full name"
                                    required
                                    maxLength={100}
                                />

                                <EmployeeFormField
                                    label="Age"
                                    name="age"
                                    type="number"
                                    value={form.age}
                                    onChange={handleChange}
                                    placeholder="25"
                                    min={18}
                                    max={100}
                                    step={1}
                                    required
                                />

                                <EmployeeFormField
                                    label="Gender"
                                    name="gender"
                                    value={form.gender}
                                    onChange={handleChange}
                                    required
                                    options={[
                                        {
                                            value: "Male",
                                            label: "Male",
                                        },
                                        {
                                            value: "Female",
                                            label: "Female",
                                        },
                                        {
                                            value: "Other",
                                            label: "Other",
                                        },
                                    ]}
                                />

                                <EmployeeFormField
                                    label="Phone Number"
                                    name="phone"
                                    type="tel"
                                    value={form.phone}
                                    onChange={handleChange}
                                    placeholder="Enter phone number"
                                    maxLength={20}
                                    required
                                />

                                <EmployeeFormField
                                    label="Email Address"
                                    name="email"
                                    type="email"
                                    value={form.email}
                                    onChange={handleChange}
                                    placeholder="employee@example.com"
                                    required
                                />

                                <EmployeeFormField
                                    label="Job Title"
                                    name="job_title"
                                    value={form.job_title}
                                    onChange={handleChange}
                                    placeholder="e.g. Receptionist"
                                    required
                                />

                                <EmployeeFormField
                                    label="Department"
                                    name="department"
                                    value={form.department}
                                    onChange={handleChange}
                                    required
                                    options={[
                                        {
                                            value: "",
                                            label: "Select Department",
                                        },
                                        ...departments.map(
                                            (department) => ({
                                                value: String(
                                                    department.id
                                                ),
                                                label: department.name,
                                            })
                                        ),
                                    ]}
                                />

                                <EmployeeFormField
                                    label="Salary (₹)"
                                    name="salary"
                                    type="number"
                                    value={form.salary}
                                    onChange={handleChange}
                                    placeholder="30000"
                                    min={0}
                                    max={99999999.99}
                                    step="0.01"
                                    required
                                />

                                <EmployeeFormField
                                    label="Joining Date"
                                    name="joining_date"
                                    type="date"
                                    value={form.joining_date}
                                    onChange={handleChange}
                                    required
                                    fullWidth
                                />

                                <EmployeeFormField
                                    label="Address"
                                    name="address"
                                    type="textarea"
                                    value={form.address}
                                    onChange={handleChange}
                                    placeholder="Enter employee address"
                                    fullWidth
                                />

                            </div>

                        </fieldset>

                        <div className="gs-employee-form-actions">

                            <button
                                type="button"
                                className="gs-employee-btn gs-employee-btn-secondary"
                                onClick={closeModal}
                                disabled={saving}
                            >
                                Cancel
                            </button>

                            <button
                                type="submit"
                                className="gs-employee-btn gs-employee-btn-primary"
                                disabled={saving}
                            >
                                {saving ? (
                                    <>
                                        <RefreshCw
                                            size={16}
                                            className="gs-employee-spin"
                                        />

                                        Saving...
                                    </>
                                ) : editingEmployee ? (
                                    <>
                                        <CheckCircle size={17} />

                                        Update Employee
                                    </>
                                ) : (
                                    <>
                                        <UserPlus size={17} />

                                        Register Employee
                                    </>
                                )}
                            </button>

                        </div>

                    </form>

                </Modal>

            )}

            {/* ==========================================
                VIEW EMPLOYEE PROFILE MODAL
            ========================================== */}

            {viewEmployee && (

                <Modal
                    title="Employee Profile"
                    onClose={() =>
                        setViewEmployee(null)
                    }
                >

                    <div className="gs-employee-profile-details">

                        {/* Profile banner */}

                        <div className="gs-employee-profile-banner">

                            <EmployeeAvatar
                                name={viewEmployee.name}
                                large
                            />

                            <div className="gs-employee-profile-banner-info">

                                <h2>
                                    {viewEmployee.name}
                                </h2>

                                <p>
                                    {viewEmployee.job_title}
                                </p>

                                <span className="gs-employee-department">
                                    <Building2 size={14} />

                                    {getDepartmentName(
                                        viewEmployee
                                    )}
                                </span>

                            </div>

                        </div>

                        {/* Personal details */}

                        <h3 className="gs-employee-detail-heading">
                            Personal Information
                        </h3>

                        <div className="gs-employee-detail-grid">

                            {[
                                [
                                    "Employee ID",
                                    `EMP #${viewEmployee.id}`,
                                ],
                                [
                                    "Full Name",
                                    viewEmployee.name,
                                ],
                                [
                                    "Age",
                                    viewEmployee.age != null
                                        ? `${viewEmployee.age} years`
                                        : "—",
                                ],
                                [
                                    "Gender",
                                    viewEmployee.gender,
                                ],
                                [
                                    "Phone Number",
                                    viewEmployee.phone,
                                ],
                                [
                                    "Email Address",
                                    viewEmployee.email,
                                ],
                            ].map(([label, value]) => (
                                <div
                                    key={label}
                                    className="gs-employee-detail-item"
                                >
                                    <span>{label}</span>

                                    <strong>
                                        {value ?? "—"}
                                    </strong>
                                </div>
                            ))}

                            <div className="gs-employee-detail-item full-width">

                                <span>Address</span>

                                <strong>
                                    {viewEmployee.address ||
                                        "Not provided"}
                                </strong>

                            </div>

                        </div>

                        {/* Employment details */}

                        <h3 className="gs-employee-detail-heading">
                            Employment Information
                        </h3>

                        <div className="gs-employee-detail-grid">

                            <div className="gs-employee-detail-item">
                                <span>Job Title</span>

                                <strong>
                                    {viewEmployee.job_title}
                                </strong>
                            </div>

                            <div className="gs-employee-detail-item">
                                <span>Department</span>

                                <strong>
                                    {getDepartmentName(
                                        viewEmployee
                                    )}
                                </strong>
                            </div>

                            <div className="gs-employee-detail-item full-width">
                                <span>Joining Date</span>

                                <strong>
                                    {formatEmployeeDate(
                                        viewEmployee.joining_date
                                    )}
                                </strong>
                            </div>

                        </div>

                        {/* Salary information */}

                        <div className="gs-employee-profile-salary">

                            <div>
                                <span>
                                    Employee Salary
                                </span>
                            </div>

                            <strong>
                                {formatEmployeeCurrency(
                                    viewEmployee.salary
                                )}
                            </strong>

                        </div>

                        {/* Modal actions */}

                        <div className="gs-employee-form-actions">

                            <button
                                type="button"
                                className="gs-employee-btn gs-employee-btn-secondary"
                                onClick={() =>
                                    setViewEmployee(null)
                                }
                            >
                                Close
                            </button>

                            {canManage && (
                                <button
                                    type="button"
                                    className="gs-employee-btn gs-employee-btn-primary"
                                    disabled={busy}
                                    onClick={() =>
                                        openEditModal(
                                            viewEmployee
                                        )
                                    }
                                >
                                    <Pencil size={16} />

                                    Edit Employee
                                </button>
                            )}

                        </div>

                    </div>

                </Modal>

            )}

        </main>
    );
}
