
import {
    useEffect,
    useState,
    useMemo,
    useCallback,
    useRef,
} from "react";

import {
    Users,
    CarFront,
    CheckCircle,
    Moon,
    Plus,
    Search,
    RefreshCw,
    Eye,
    Pencil,
    Trash2,
    LayoutGrid,
    List,
    ChevronLeft,
    ChevronRight,
    AlertCircle,
    X,
    Info,
    UserRound,
    LoaderCircle,
} from "lucide-react";

import {
    PieChart,
    Pie,
    Cell,
    ResponsiveContainer,
    Tooltip,
    Legend,
} from "recharts";

import api from "../api/axios";
import Modal from "../components/Modal";
import { useAuth } from "../context/AuthContext";

import DriverCard, {
    DriverAvatar,
    DriverVehicle,
    VehicleNumber,
    formatDriverReference,
    formatVehicleName,
} from "../components/DriverCard";

import DriverStatus, {
    DRIVER_STATUS_OPTIONS,
    getDriverStatusConfig,
} from "../components/DriverStatus";

import "../styles/theme.css";
import "../styles/management.css";
import "../styles/drivers.css";


// ======================================================
// CONSTANTS
// ======================================================

const INITIAL_FORM = {
    name: "",
    age: "",
    gender: "Male",
    phone: "",
    car_company: "",
    car_model: "",
    vehicle_number: "",
    location: "",
    status: "Available",
};

const GENDER_OPTIONS = [
    "Male",
    "Female",
    "Other",
];

const PAGE_SIZE_OPTIONS = [
    6,
    12,
    24,
    48,
];

const VIEW_STORAGE_KEY = "grandstay-driver-view";


// ======================================================
// ERROR HANDLING
// ======================================================

function getErrorMessage(error, fallback) {

    const data = error.response?.data;

    if (!data) {
        return fallback;
    }

    if (typeof data === "string") {
        return fallback;
    }

    if (data.detail) {
        return String(data.detail);
    }

    if (data.error) {
        return String(data.error);
    }

    return Object.entries(data)
        .map(([field, message]) => {

            const value = Array.isArray(message)
                ? message.join(", ")
                : typeof message === "object"
                    ? JSON.stringify(message)
                    : String(message);

            return `${field}: ${value}`;

        })
        .join(" | ") || fallback;

}


// ======================================================
// FETCH ALL DRIVER PAGES
// ======================================================

async function fetchAllDrivers(signal) {

    let next = "drivers/";

    const visited = new Set();

    const records = new Map();

    while (next) {

        if (visited.has(next)) {
            throw new Error(
                "Repeated pagination URL received."
            );
        }

        visited.add(next);

        const { data } = await api.get(next, {
            signal,
        });

        if (Array.isArray(data)) {

            data.forEach((driver) => {
                records.set(driver.id, driver);
            });

            break;

        }

        if (!Array.isArray(data?.results)) {

            throw new Error(
                "Invalid driver API response."
            );

        }

        data.results.forEach((driver) => {
            records.set(driver.id, driver);
        });

        next = data.next || null;

    }

    return Array.from(records.values());

}


// ======================================================
// FORMAT PERCENTAGE
// ======================================================

function calculatePercentage(value, total) {

    if (!total) {
        return 0;
    }

    return Number(
        ((value / total) * 100).toFixed(1)
    );

}


// ======================================================
// STATISTICS CARD
// ======================================================

function DriverStatCard({
    title,
    value,
    description,
    icon: Icon,
    color,
}) {

    return (

        <article className="gs-driver-stat-card">

            <div className="gs-driver-stat-content">

                <p>{title}</p>

                <h2>{value}</h2>

                <small>{description}</small>

            </div>

            <div
                className={`gs-driver-stat-icon ${color}`}
            >

                <Icon
                    size={24}
                    strokeWidth={1.8}
                />

            </div>

        </article>

    );

}


// ======================================================
// NOTIFICATION COMPONENT
// ======================================================

function DriverAlert({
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
            : type === "info"
                ? Info
                : AlertCircle;

    return (

        <div
            className={`gs-driver-alert gs-driver-alert-${type}`}
            role={type === "error" ? "alert" : "status"}
        >

            <Icon size={18} />

            <span>{message}</span>

            {onClose && (

                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Dismiss notification"
                >

                    <X size={17} />

                </button>

            )}

        </div>

    );

}


// ======================================================
// CHART TOOLTIP
// ======================================================

function DriverChartTooltip({
    active,
    payload,
}) {

    if (!active || !payload?.length) {
        return null;
    }

    const item = payload[0].payload;

    return (

        <div className="gs-driver-chart-tooltip">

            <strong>{item.name}</strong>

            <p>
                Drivers: {item.value}
            </p>

            <p>
                Percentage: {item.percentage}%
            </p>

        </div>

    );

}


// ======================================================
// DRIVER AVAILABILITY CHART
// ======================================================

function DriverAvailabilityChart({
    chartData,
    totalDrivers,
}) {

    const visibleData = chartData.filter(
        (item) => item.value > 0
    );

    return (

        <section className="gs-driver-chart-panel">

            <div className="gs-driver-chart-header">

                <div>

                    <h2>Driver Availability</h2>

                    <p>
                        Distribution of current driver statuses.
                    </p>

                </div>

                <CarFront
                    size={22}
                    color="#c9a66b"
                />

            </div>

            {totalDrivers > 0 ? (

                <div className="gs-driver-chart">

                    <ResponsiveContainer
                        width="100%"
                        height="100%"
                    >

                        <PieChart>

                            <Pie
                                data={visibleData}
                                dataKey="value"
                                nameKey="name"
                                cx="50%"
                                cy="45%"
                                innerRadius="48%"
                                outerRadius="75%"
                                paddingAngle={3}
                                stroke="none"
                                isAnimationActive={false}
                            >

                                {visibleData.map((item) => (

                                    <Cell
                                        key={item.name}
                                        fill={item.color}
                                    />

                                ))}

                            </Pie>

                            <Tooltip
                                content={<DriverChartTooltip />}
                            />

                            <Legend
                                verticalAlign="bottom"
                                iconType="circle"
                                iconSize={9}
                                wrapperStyle={{
                                    fontSize: 12,
                                }}
                            />

                            <text
                                x="50%"
                                y="43%"
                                textAnchor="middle"
                                dominantBaseline="middle"
                                fill="var(--text-primary, #14283c)"
                                fontSize="28"
                                fontWeight="700"
                            >

                                {totalDrivers}

                            </text>

                            <text
                                x="50%"
                                y="53%"
                                textAnchor="middle"
                                fill="var(--text-secondary, #64748b)"
                                fontSize="12"
                            >

                                Total Drivers

                            </text>

                        </PieChart>

                    </ResponsiveContainer>

                </div>

            ) : (

                <div className="gs-driver-chart-empty">

                    <CarFront size={42} />

                    <span>
                        No driver data available.
                    </span>

                </div>

            )}

        </section>

    );

}


// ======================================================
// FLEET AVAILABILITY OVERVIEW
// ======================================================

function FleetAvailability({
    chartData,
    totalDrivers,
}) {

    return (

        <section className="gs-driver-chart-panel">

            <div className="gs-driver-chart-header">

                <div>

                    <h2>Fleet Availability</h2>

                    <p>
                        Current transportation readiness.
                    </p>

                </div>

                <CheckCircle
                    size={22}
                    color="#c9a66b"
                />

            </div>

            <div className="gs-driver-availability-list">

                {chartData.map((item) => (

                    <div
                        key={item.name}
                        className="gs-driver-availability-item"
                    >

                        <div className="gs-driver-availability-heading">

                            <div className="gs-driver-availability-label">

                                <span
                                    className={`gs-driver-status-dot ${item.className}`}
                                />

                                {item.name}

                            </div>

                            <strong>

                                {item.value} / {totalDrivers}
                                {" · "}
                                {item.percentage}%

                            </strong>

                        </div>

                        <div
                            className="gs-driver-progress"
                            role="progressbar"
                            aria-label={item.name}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={item.percentage}
                        >

                            <div
                                className={[
                                    "gs-driver-progress-fill",
                                    `gs-driver-progress-${item.className}`,
                                ].join(" ")}
                                style={{
                                    width: `${item.percentage}%`,
                                }}
                            />

                        </div>

                    </div>

                ))}

            </div>

            <div className="gs-driver-availability-note">

                <Info size={17} />

                <span>
                    Availability reflects the latest saved
                    driver records. It does not represent
                    live vehicle tracking.
                </span>

            </div>

        </section>

    );

}


// ======================================================
// FORM FIELD
// ======================================================

function DriverFormField({
    name,
    label,
    value,
    onChange,
    type = "text",
    options,
    required = true,
    placeholder,
    fullWidth = false,
    min,
    max,
}) {

    const fieldId = `driver-form-${name}`;

    return (

        <div
            className={[
                "gs-driver-form-field",
                fullWidth ? "full-width" : "",
            ].filter(Boolean).join(" ")}
        >

            <label htmlFor={fieldId}>

                {label}

                {required && <span> *</span>}

            </label>

            {options ? (

                <select
                    id={fieldId}
                    name={name}
                    value={value}
                    onChange={onChange}
                    required={required}
                >

                    {options.map((option) => (

                        <option
                            key={option}
                            value={option}
                        >

                            {option}

                        </option>

                    ))}

                </select>

            ) : (

                <input
                    id={fieldId}
                    name={name}
                    type={type}
                    value={value}
                    onChange={onChange}
                    placeholder={placeholder}
                    required={required}
                    min={min}
                    max={max}
                    step={type === "number" ? 1 : undefined}
                />

            )}

        </div>

    );

}


// ======================================================
// DETAIL ITEM
// ======================================================

function DriverDetailItem({
    label,
    value,
    fullWidth = false,
}) {

    return (

        <div
            className={[
                "gs-driver-detail-item",
                fullWidth ? "full-width" : "",
            ].filter(Boolean).join(" ")}
        >

            <span>{label}</span>

            <strong>

                {value === null ||
                value === undefined ||
                value === ""
                    ? "Not specified"
                    : value}

            </strong>

        </div>

    );

}


// ======================================================
// MAIN DRIVERS PAGE
// ======================================================

export default function Drivers() {

    // ==================================================
    // AUTHENTICATION AND PERMISSIONS
    // ==================================================

    const { can } = useAuth();

    const canManageDrivers = can("manageDrivers");


    // ==================================================
    // DATA STATE
    // ==================================================

    const [drivers, setDrivers] = useState([]);

    const [loading, setLoading] = useState(true);

    const [saving, setSaving] = useState(false);

    const [error, setError] = useState("");

    const [success, setSuccess] = useState("");

    const [formError, setFormError] = useState("");

    const requestRef = useRef(null);

    const mutationRef = useRef(false);


    // ==================================================
    // FILTER STATE
    // ==================================================

    const [search, setSearch] = useState("");

    const [statusFilter, setStatusFilter] = useState("");

    const [companyFilter, setCompanyFilter] = useState("");

    const [sortBy, setSortBy] = useState("name-asc");


    // ==================================================
    // PAGINATION STATE
    // ==================================================

    const [page, setPage] = useState(1);

    const [pageSize, setPageSize] = useState(6);


    // ==================================================
    // VIEW STATE
    // ==================================================

    const [view, setView] = useState(() => {

        try {

            return localStorage.getItem(
                VIEW_STORAGE_KEY
            ) === "table"
                ? "table"
                : "cards";

        } catch {

            return "cards";

        }

    });


    // ==================================================
    // MODAL AND FORM STATE
    // ==================================================

    const [showFormModal, setShowFormModal] =
        useState(false);

    const [showViewModal, setShowViewModal] =
        useState(false);

    const [editingDriver, setEditingDriver] =
        useState(null);

    const [selectedDriver, setSelectedDriver] =
        useState(null);

    const [form, setForm] = useState({
        ...INITIAL_FORM,
    });


    // ==================================================
    // FETCH DRIVER DATA
    // ==================================================

    const loadDrivers = useCallback(async () => {

        requestRef.current?.abort();

        const controller = new AbortController();

        requestRef.current = controller;

        setLoading(true);

        setError("");

        try {

            const records = await fetchAllDrivers(
                controller.signal
            );

            if (!controller.signal.aborted) {

                setDrivers(records);

            }

        } catch (err) {

            if (
                controller.signal.aborted ||
                err.code === "ERR_CANCELED"
            ) {
                return;
            }

            setError(
                getErrorMessage(
                    err,
                    "Unable to load drivers."
                )
            );

        } finally {

            if (
                !controller.signal.aborted &&
                requestRef.current === controller
            ) {

                setLoading(false);

            }

        }

    }, []);


    // ==================================================
    // INITIAL DATA LOAD
    // ==================================================

    useEffect(() => {

        loadDrivers();

        return () => {

            requestRef.current?.abort();

        };

    }, [loadDrivers]);


    // ==================================================
    // AUTOMATIC REFRESH
    // ==================================================

    useEffect(() => {

        if (
            showFormModal ||
            showViewModal ||
            saving ||
            loading
        ) {
            return;
        }

        const timer = window.setInterval(() => {

            if (
                !document.hidden &&
                !mutationRef.current
            ) {

                loadDrivers();

            }

        }, 60000);

        return () => window.clearInterval(timer);

    }, [
        loadDrivers,
        showFormModal,
        showViewModal,
        saving,
        loading,
    ]);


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

            // Continue if browser storage is unavailable.

        }

    }, [view]);


    // ==================================================
    // SUCCESS MESSAGE AUTO DISMISS
    // ==================================================

    useEffect(() => {

        if (!success) {
            return;
        }

        const timer = window.setTimeout(() => {

            setSuccess("");

        }, 5000);

        return () => window.clearTimeout(timer);

    }, [success]);


    // ==================================================
    // DRIVER STATISTICS
    // ==================================================

    const statistics = useMemo(() => {

        const total = drivers.length;

        const available = drivers.filter(
            (driver) => driver.status === "Available"
        ).length;

        const busy = drivers.filter(
            (driver) => driver.status === "Busy"
        ).length;

        const offDuty = drivers.filter(
            (driver) => driver.status === "Off Duty"
        ).length;

        const unknown =
            total - available - busy - offDuty;

        return {

            total,

            available,

            busy,

            offDuty,

            unknown,

            availabilityRate: calculatePercentage(
                available,
                total
            ),

        };

    }, [drivers]);


    // ==================================================
    // CHART DATA
    // ==================================================

    const chartData = useMemo(() => {

        const items = [

            {
                name: "Available",
                value: statistics.available,
            },

            {
                name: "Busy",
                value: statistics.busy,
            },

            {
                name: "Off Duty",
                value: statistics.offDuty,
            },

        ];

        if (statistics.unknown > 0) {

            items.push({
                name: "Unknown",
                value: statistics.unknown,
            });

        }

        return items.map((item) => {

            const config = getDriverStatusConfig(
                item.name
            );

            return {

                ...item,

                color: config.color,

                className: config.className,

                percentage: calculatePercentage(
                    item.value,
                    statistics.total
                ),

            };

        });

    }, [statistics]);


    // ==================================================
    // UNIQUE VEHICLE COMPANIES
    // ==================================================

    const companies = useMemo(() => {

        return Array.from(

            new Set(

                drivers
                    .map((driver) =>
                        driver.car_company
                    )
                    .filter(Boolean)

            )

        ).sort((a, b) => a.localeCompare(b));

    }, [drivers]);


    // ==================================================
    // FILTER AND SORT DRIVERS
    // ==================================================

    const filteredDrivers = useMemo(() => {

        const query = search
            .trim()
            .toLowerCase();

        const result = drivers.filter((driver) => {

            const searchableValues = [

                driver.name,

                driver.phone,

                driver.car_company,

                driver.car_model,

                driver.vehicle_number,

                driver.location,

                driver.status,

                formatDriverReference(driver.id),

            ];

            const matchesSearch =
                !query ||
                searchableValues.some((value) =>

                    String(value ?? "")
                        .toLowerCase()
                        .includes(query)

                );

            const matchesStatus =
                !statusFilter ||
                driver.status === statusFilter;

            const matchesCompany =
                !companyFilter ||
                driver.car_company === companyFilter;

            return (
                matchesSearch &&
                matchesStatus &&
                matchesCompany
            );

        });

        result.sort((a, b) => {

            switch (sortBy) {

                case "name-desc":

                    return String(b.name || "")
                        .localeCompare(
                            String(a.name || "")
                        );

                case "age-asc":

                    return Number(a.age || 0) -
                        Number(b.age || 0);

                case "age-desc":

                    return Number(b.age || 0) -
                        Number(a.age || 0);

                case "vehicle-asc":

                    return formatVehicleName(a)
                        .localeCompare(
                            formatVehicleName(b)
                        );

                case "status":

                    return String(a.status || "")
                        .localeCompare(
                            String(b.status || "")
                        );

                case "newest":

                    return Number(b.id) -
                        Number(a.id);

                case "name-asc":

                default:

                    return String(a.name || "")
                        .localeCompare(
                            String(b.name || "")
                        );

            }

        });

        return result;

    }, [
        drivers,
        search,
        statusFilter,
        companyFilter,
        sortBy,
    ]);


    // ==================================================
    // PAGINATION CALCULATIONS
    // ==================================================

    const totalPages = Math.max(

        1,

        Math.ceil(
            filteredDrivers.length / pageSize
        )

    );

    const currentPage = Math.min(
        page,
        totalPages
    );

    const startIndex =
        (currentPage - 1) * pageSize;

    const endIndex = Math.min(

        startIndex + pageSize,

        filteredDrivers.length

    );

    const visibleDrivers = filteredDrivers.slice(
        startIndex,
        endIndex
    );


    // ==================================================
    // RESET PAGE ON FILTER CHANGES
    // ==================================================

    useEffect(() => {

        setPage(1);

    }, [
        search,
        statusFilter,
        companyFilter,
        sortBy,
        pageSize,
    ]);


    useEffect(() => {

        setPage((previous) =>
            Math.min(previous, totalPages)
        );

    }, [totalPages]);


    // ==================================================
    // CLEAR FILTERS
    // ==================================================

    function clearFilters() {

        setSearch("");

        setStatusFilter("");

        setCompanyFilter("");

        setSortBy("name-asc");

        setPage(1);

    }

    const hasFilters = Boolean(

        search ||

        statusFilter ||

        companyFilter ||

        sortBy !== "name-asc"

    );


    // ==================================================
    // OPEN ADD DRIVER MODAL
    // ==================================================

    function openAddModal() {

        if (
            !canManageDrivers ||
            mutationRef.current
        ) {
            return;
        }

        setEditingDriver(null);

        setForm({
            ...INITIAL_FORM,
        });

        setFormError("");

        setShowFormModal(true);

    }


    // ==================================================
    // OPEN EDIT DRIVER MODAL
    // ==================================================

    function openEditModal(driver) {

        if (
            !canManageDrivers ||
            mutationRef.current
        ) {
            return;
        }

        setEditingDriver(driver);

        setForm({

            name: driver.name ?? "",

            age: driver.age ?? "",

            gender: driver.gender ?? "Male",

            phone: driver.phone ?? "",

            car_company: driver.car_company ?? "",

            car_model: driver.car_model ?? "",

            vehicle_number:
                driver.vehicle_number ?? "",

            location: driver.location ?? "",

            status: driver.status ?? "Available",

        });

        setFormError("");

        setShowViewModal(false);

        setSelectedDriver(null);

        setShowFormModal(true);

    }


    // ==================================================
    // CLOSE FORM MODAL
    // ==================================================

    function closeFormModal() {

        if (mutationRef.current) {
            return;
        }

        setShowFormModal(false);

        setEditingDriver(null);

        setForm({
            ...INITIAL_FORM,
        });

        setFormError("");

    }


    // ==================================================
    // OPEN DRIVER DETAILS
    // ==================================================

    function openViewModal(driver) {

        setSelectedDriver(driver);

        setShowViewModal(true);

    }


    // ==================================================
    // CLOSE DRIVER DETAILS
    // ==================================================

    function closeViewModal() {

        setShowViewModal(false);

        setSelectedDriver(null);

    }


    // ==================================================
    // HANDLE FORM CHANGES
    // ==================================================

    function handleFormChange(event) {

        const { name, value } = event.target;

        setForm((previous) => ({

            ...previous,

            [name]:

                name === "vehicle_number"

                    ? value.toUpperCase()

                    : value,

        }));

        if (formError) {

            setFormError("");

        }

    }


    // ==================================================
    // FORM VALIDATION
    // ==================================================

    function validateForm() {

        const requiredFields = [

            ["name", "Driver name"],

            ["age", "Age"],

            ["gender", "Gender"],

            ["phone", "Phone number"],

            ["car_company", "Car company"],

            ["car_model", "Car model"],

            ["vehicle_number", "Vehicle number"],

            ["location", "Current location"],

            ["status", "Driver status"],

        ];

        for (const [field, label] of requiredFields) {

            if (
                !String(form[field] ?? "").trim()
            ) {

                return `${label} is required.`;

            }

        }

        const age = Number(form.age);

        if (

            !Number.isInteger(age) ||

            age < 18 ||

            age > 100

        ) {

            return "Driver age must be between 18 and 100 years.";

        }

        if (
            !GENDER_OPTIONS.includes(form.gender)
        ) {

            return "Please select a valid gender.";

        }

        if (
            !DRIVER_STATUS_OPTIONS.includes(form.status)
        ) {

            return "Please select a valid driver status.";

        }

        const registration = form.vehicle_number
            .trim()
            .toUpperCase();

        const duplicate = drivers.some((driver) => {

            return (

                driver.id !== editingDriver?.id &&

                String(driver.vehicle_number || "")
                    .trim()
                    .toUpperCase() === registration

            );

        });

        if (duplicate) {

            return "This vehicle registration number is already assigned.";

        }

        return "";

    }


    // ==================================================
    // ADD OR UPDATE DRIVER
    // ==================================================

    async function handleSubmit(event) {

        event.preventDefault();

        if (
            !canManageDrivers ||
            mutationRef.current
        ) {
            return;
        }

        const validationError = validateForm();

        if (validationError) {

            setFormError(validationError);

            return;

        }

        mutationRef.current = true;

        setSaving(true);

        setFormError("");

        setSuccess("");

        const payload = {

            name: form.name.trim(),

            age: Number(form.age),

            gender: form.gender,

            phone: form.phone.trim(),

            car_company: form.car_company.trim(),

            car_model: form.car_model.trim(),

            vehicle_number: form.vehicle_number
                .trim()
                .toUpperCase(),

            location: form.location.trim(),

            status: form.status,

        };

        try {

            if (editingDriver) {

                await api.patch(

                    `drivers/${editingDriver.id}/`,

                    payload

                );

                setSuccess(
                    "Driver updated successfully."
                );

            } else {

                await api.post(

                    "drivers/",

                    payload

                );

                setSuccess(
                    "Driver added successfully."
                );

            }

            setShowFormModal(false);

            setEditingDriver(null);

            setForm({
                ...INITIAL_FORM,
            });

            await loadDrivers();

        } catch (err) {

            setFormError(

                getErrorMessage(

                    err,

                    editingDriver

                        ? "Unable to update driver."

                        : "Unable to add driver."

                )

            );

        } finally {

            mutationRef.current = false;

            setSaving(false);

        }

    }


    // ==================================================
    // DELETE DRIVER
    // ==================================================

    async function handleDelete(driver) {

        if (
            !canManageDrivers ||
            mutationRef.current
        ) {
            return;
        }

        const confirmed = window.confirm(

            `Are you sure you want to delete ${driver.name}?\n\n` +

            "This action cannot be undone."

        );

        if (!confirmed) {
            return;
        }

        mutationRef.current = true;

        setSaving(true);

        setError("");

        setSuccess("");

        try {

            await api.delete(
                `drivers/${driver.id}/`
            );

            if (
                selectedDriver?.id === driver.id
            ) {

                closeViewModal();

            }

            setSuccess(
                "Driver deleted successfully."
            );

            await loadDrivers();

        } catch (err) {

            setError(

                getErrorMessage(

                    err,

                    "Unable to delete driver."

                )

            );

        } finally {

            mutationRef.current = false;

            setSaving(false);

        }

    }


    // ==================================================
    // MAIN PAGE RENDER
    // ==================================================

    return (

        <div className="gs-drivers-page">

            {/* ==========================================
                PAGE HEADER
            ========================================== */}

            <header className="gs-drivers-header">

                <div>

                    <div className="gs-drivers-eyebrow">

                        GrandStay Transportation

                    </div>

                    <h1>Drivers</h1>

                    <p>

                        Manage hotel transportation,
                        driver profiles and vehicle availability.

                    </p>

                </div>

                <div className="gs-drivers-header-actions">

                    <button
                        type="button"
                        className="gs-driver-btn gs-driver-btn-secondary"
                        onClick={loadDrivers}
                        disabled={loading || saving}
                    >

                        <RefreshCw
                            size={17}
                            className={
                                loading
                                    ? "gs-driver-spin"
                                    : ""
                            }
                        />

                        Refresh

                    </button>

                    {canManageDrivers && (

                        <button
                            type="button"
                            className="gs-driver-btn gs-driver-btn-primary"
                            onClick={openAddModal}
                            disabled={saving}
                        >

                            <Plus size={18} />

                            Add Driver

                        </button>

                    )}

                </div>

            </header>


            {/* ==========================================
                NOTIFICATIONS
            ========================================== */}

            <DriverAlert
                type="error"
                message={error}
                onClose={() => setError("")}
            />

            <DriverAlert
                type="success"
                message={success}
                onClose={() => setSuccess("")}
            />

            {!canManageDrivers && (

                <DriverAlert
                    type="info"
                    message="You have read-only access to driver information."
                />

            )}


            {/* ==========================================
                STATISTICS
            ========================================== */}

            <section
                className="gs-driver-stats-grid"
                aria-label="Driver statistics"
            >

                <DriverStatCard

                    title="Total Drivers"

                    value={statistics.total}

                    description="Registered drivers"

                    icon={Users}

                    color="blue"

                />

                <DriverStatCard

                    title="Available"

                    value={statistics.available}

                    description={
                        `${statistics.availabilityRate}% of all drivers`
                    }

                    icon={CheckCircle}

                    color="green"

                />

                <DriverStatCard

                    title="Busy"

                    value={statistics.busy}

                    description="Currently occupied"

                    icon={CarFront}

                    color="orange"

                />

                <DriverStatCard

                    title="Off Duty"

                    value={statistics.offDuty}

                    description="Unavailable for service"

                    icon={Moon}

                    color="gray"

                />

            </section>


            {/* ==========================================
                ANALYTICS
            ========================================== */}

            <section className="gs-driver-analytics-grid">

                <DriverAvailabilityChart

                    chartData={chartData}

                    totalDrivers={statistics.total}

                />

                <FleetAvailability

                    chartData={chartData}

                    totalDrivers={statistics.total}

                />

            </section>


            {/* ==========================================
                DRIVER DIRECTORY
            ========================================== */}

            <section className="gs-driver-directory">

                <div className="gs-driver-directory-header">

                    <div>

                        <h2>Driver Directory</h2>

                        <p>

                            Browse and manage registered drivers.

                        </p>

                    </div>

                    <div className="gs-driver-directory-actions">

                        <div
                            className="gs-driver-view-switch"
                            aria-label="Driver display mode"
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
                    SEARCH AND FILTERS
                ====================================== */}

                <div className="gs-driver-filters">

                    <div className="gs-driver-search">

                        <Search size={18} />

                        <input
                            type="search"
                            placeholder="Search drivers or vehicles..."
                            aria-label="Search drivers"
                            value={search}
                            onChange={(event) =>
                                setSearch(event.target.value)
                            }
                        />

                    </div>

                    <select
                        className="gs-driver-filter-select"
                        aria-label="Filter by driver status"
                        value={statusFilter}
                        onChange={(event) =>
                            setStatusFilter(event.target.value)
                        }
                    >

                        <option value="">

                            All Statuses

                        </option>

                        {DRIVER_STATUS_OPTIONS.map((status) => (

                            <option
                                key={status}
                                value={status}
                            >

                                {status}

                            </option>

                        ))}

                    </select>

                    <select
                        className="gs-driver-filter-select"
                        aria-label="Filter by vehicle company"
                        value={companyFilter}
                        onChange={(event) =>
                            setCompanyFilter(event.target.value)
                        }
                    >

                        <option value="">

                            All Companies

                        </option>

                        {companies.map((company) => (

                            <option
                                key={company}
                                value={company}
                            >

                                {company}

                            </option>

                        ))}

                    </select>

                    <select
                        className="gs-driver-filter-select"
                        aria-label="Sort drivers"
                        value={sortBy}
                        onChange={(event) =>
                            setSortBy(event.target.value)
                        }
                    >

                        <option value="name-asc">

                            Name: A–Z

                        </option>

                        <option value="name-desc">

                            Name: Z–A

                        </option>

                        <option value="age-asc">

                            Age: Low to High

                        </option>

                        <option value="age-desc">

                            Age: High to Low

                        </option>

                        <option value="vehicle-asc">

                            Vehicle Name

                        </option>

                        <option value="status">

                            Driver Status

                        </option>

                        <option value="newest">

                            Newest First

                        </option>

                    </select>

                    {hasFilters && (

                        <button
                            type="button"
                            className="gs-driver-btn gs-driver-btn-secondary"
                            onClick={clearFilters}
                        >

                            <X size={15} />

                            Clear

                        </button>

                    )}

                </div>


                {/* ======================================
                    RESULTS COUNT
                ====================================== */}

                <div className="gs-driver-results-count">

                    <span>

                        <strong>
                            {filteredDrivers.length}
                        </strong>

                        {" drivers found"}

                    </span>

                    <span>

                        Total registered: {statistics.total}

                    </span>

                </div>


                {/* ======================================
                    LOADING STATE
                ====================================== */}

                {loading && drivers.length === 0 ? (

                    <div
                        className="gs-driver-loading"
                        role="status"
                    >

                        <LoaderCircle
                            size={34}
                            className="gs-driver-spin"
                        />

                        Loading driver information...

                    </div>

                ) : error && drivers.length === 0 ? (

                    <div className="gs-driver-empty">

                        <AlertCircle size={36} />

                        <h3>Unable to load drivers</h3>

                        <p>

                            Please check your connection
                            and try again.

                        </p>

                        <button
                            type="button"
                            className="gs-driver-btn gs-driver-btn-secondary"
                            onClick={loadDrivers}
                        >

                            <RefreshCw size={16} />

                            Try Again

                        </button>

                    </div>

                ) : filteredDrivers.length === 0 ? (

                    /* ==================================
                       EMPTY STATE
                    ================================== */

                    <div className="gs-driver-empty">

                        <div className="gs-driver-empty-icon">

                            <CarFront size={34} />

                        </div>

                        <h3>

                            {hasFilters

                                ? "No matching drivers"

                                : "No drivers registered"}

                        </h3>

                        <p>

                            {hasFilters

                                ? "Try adjusting your search or filters."

                                : "Registered drivers will appear here."}

                        </p>

                        {hasFilters ? (

                            <button
                                type="button"
                                className="gs-driver-btn gs-driver-btn-secondary"
                                onClick={clearFilters}
                            >

                                Clear Filters

                            </button>

                        ) : canManageDrivers ? (

                            <button
                                type="button"
                                className="gs-driver-btn gs-driver-btn-primary"
                                onClick={openAddModal}
                                disabled={saving}
                            >

                                <Plus size={17} />

                                Add First Driver

                            </button>

                        ) : null}

                    </div>

                ) : view === "cards" ? (

                    /* ==================================
                       DRIVER CARD VIEW
                    ================================== */

                    <div className="gs-driver-grid">

                        {visibleDrivers.map((driver) => (

                            <DriverCard

                                key={driver.id}

                                driver={driver}

                                canManage={canManageDrivers}

                                disabled={saving}

                                onView={openViewModal}

                                onEdit={openEditModal}

                                onDelete={handleDelete}

                            />

                        ))}

                    </div>

                ) : (

                    /* ==================================
                       DRIVER TABLE VIEW
                    ================================== */

                    <div className="gs-driver-table-wrapper">

                        <table className="gs-driver-table">

                            <thead>

                                <tr>

                                    <th>Driver</th>

                                    <th>Age / Gender</th>

                                    <th>Contact</th>

                                    <th>Vehicle</th>

                                    <th>Location</th>

                                    <th>Status</th>

                                    <th>Actions</th>

                                </tr>

                            </thead>

                            <tbody>

                                {visibleDrivers.map((driver) => (

                                    <tr key={driver.id}>

                                        <td>

                                            <div className="gs-driver-table-profile">

                                                <DriverAvatar
                                                    name={driver.name}
                                                    size="small"
                                                />

                                                <div className="gs-driver-table-profile-info">

                                                    <strong
                                                        title={driver.name}
                                                    >

                                                        {driver.name}

                                                    </strong>

                                                    <span>

                                                        {formatDriverReference(
                                                            driver.id
                                                        )}

                                                    </span>

                                                </div>

                                            </div>

                                        </td>

                                        <td>

                                            {driver.age} years

                                            <div className="gs-driver-muted">

                                                {driver.gender}

                                            </div>

                                        </td>

                                        <td>

                                            {driver.phone || "—"}

                                        </td>

                                        <td>

                                            <div className="gs-driver-table-vehicle">

                                                <strong>

                                                    {formatVehicleName(driver)}

                                                </strong>

                                                <VehicleNumber
                                                    value={driver.vehicle_number}
                                                    compact
                                                />

                                            </div>

                                        </td>

                                        <td>

                                            <span
                                                className="gs-driver-table-location"
                                                title={driver.location}
                                            >

                                                {driver.location || "—"}

                                            </span>

                                        </td>

                                        <td>

                                            <DriverStatus
                                                value={driver.status}
                                                size="small"
                                            />

                                        </td>

                                        <td>

                                            <div className="gs-driver-table-actions">

                                                <button
                                                    type="button"
                                                    className="gs-driver-action-button"
                                                    title="View driver"
                                                    aria-label={`View ${driver.name}`}
                                                    onClick={() =>
                                                        openViewModal(driver)
                                                    }
                                                >

                                                    <Eye size={16} />

                                                </button>

                                                {canManageDrivers && (

                                                    <>

                                                        <button
                                                            type="button"
                                                            className="gs-driver-action-button gs-driver-edit-button"
                                                            title="Edit driver"
                                                            aria-label={`Edit ${driver.name}`}
                                                            disabled={saving}
                                                            onClick={() =>
                                                                openEditModal(driver)
                                                            }
                                                        >

                                                            <Pencil size={16} />

                                                        </button>

                                                        <button
                                                            type="button"
                                                            className="gs-driver-action-button gs-driver-delete-button"
                                                            title="Delete driver"
                                                            aria-label={`Delete ${driver.name}`}
                                                            disabled={saving}
                                                            onClick={() =>
                                                                handleDelete(driver)
                                                            }
                                                        >

                                                            <Trash2 size={16} />

                                                        </button>

                                                    </>

                                                )}

                                            </div>

                                        </td>

                                    </tr>

                                ))}

                            </tbody>

                        </table>

                    </div>

                )}


                {/* ======================================
                    PAGINATION
                ====================================== */}

                {filteredDrivers.length > 0 && (

                    <div className="gs-driver-pagination">

                        <span>

                            Showing {startIndex + 1}
                            {"–"}
                            {endIndex}
                            {" of "}
                            {filteredDrivers.length}
                            {" drivers"}

                        </span>

                        <div className="gs-driver-pagination-controls">

                            <label htmlFor="driver-page-size">

                                Per page:

                            </label>

                            <select
                                id="driver-page-size"
                                value={pageSize}
                                onChange={(event) =>
                                    setPageSize(
                                        Number(event.target.value)
                                    )
                                }
                            >

                                {PAGE_SIZE_OPTIONS.map((size) => (

                                    <option
                                        key={size}
                                        value={size}
                                    >

                                        {size}

                                    </option>

                                ))}

                            </select>

                            <button
                                type="button"
                                className="gs-driver-action-button"
                                disabled={currentPage <= 1}
                                aria-label="Previous page"
                                onClick={() =>
                                    setPage(currentPage - 1)
                                }
                            >

                                <ChevronLeft size={18} />

                            </button>

                            <span>

                                Page {currentPage} of {totalPages}

                            </span>

                            <button
                                type="button"
                                className="gs-driver-action-button"
                                disabled={currentPage >= totalPages}
                                aria-label="Next page"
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
                ADD / EDIT DRIVER MODAL
            ========================================== */}

            {showFormModal && canManageDrivers && (

                <Modal
                    title={
                        editingDriver
                            ? "Edit Driver"
                            : "Add New Driver"
                    }
                    onClose={closeFormModal}
                >

                    <form
                        className="gs-driver-form"
                        onSubmit={handleSubmit}
                    >

                        <div className="gs-driver-form-heading">

                            <UserRound size={28} />

                            <div>

                                <h3>

                                    {editingDriver

                                        ? "Update Driver Profile"

                                        : "Register a New Driver"}

                                </h3>

                                <p>

                                    Enter the driver's personal,
                                    vehicle and availability details.

                                </p>

                            </div>

                        </div>

                        <DriverAlert
                            type="error"
                            message={formError}
                            onClose={() => setFormError("")}
                        />

                        <fieldset
                            className="gs-driver-fieldset"
                            disabled={saving}
                        >

                            <h3 className="gs-driver-form-section">

                                Personal Information

                            </h3>

                            <div className="gs-driver-form-grid">

                                <DriverFormField

                                    name="name"

                                    label="Driver Name"

                                    value={form.name}

                                    onChange={handleFormChange}

                                    placeholder="Enter full name"

                                    fullWidth

                                />

                                <DriverFormField

                                    name="age"

                                    label="Age"

                                    type="number"

                                    min={18}

                                    max={100}

                                    value={form.age}

                                    onChange={handleFormChange}

                                    placeholder="Enter age"

                                />

                                <DriverFormField

                                    name="gender"

                                    label="Gender"

                                    value={form.gender}

                                    options={GENDER_OPTIONS}

                                    onChange={handleFormChange}

                                />

                                <DriverFormField

                                    name="phone"

                                    label="Phone Number"

                                    type="tel"

                                    value={form.phone}

                                    onChange={handleFormChange}

                                    placeholder="Enter contact number"

                                    fullWidth

                                />

                            </div>

                            <h3
                                className="gs-driver-form-section"
                                style={{ marginTop: 24 }}
                            >

                                Vehicle Information

                            </h3>

                            <div className="gs-driver-form-grid">

                                <DriverFormField

                                    name="car_company"

                                    label="Car Company"

                                    value={form.car_company}

                                    onChange={handleFormChange}

                                    placeholder="e.g. Toyota"

                                />

                                <DriverFormField

                                    name="car_model"

                                    label="Car Model"

                                    value={form.car_model}

                                    onChange={handleFormChange}

                                    placeholder="e.g. Innova"

                                />

                                <DriverFormField

                                    name="vehicle_number"

                                    label="Vehicle Registration"

                                    value={form.vehicle_number}

                                    onChange={handleFormChange}

                                    placeholder="e.g. UP 65 AB 1234"

                                    fullWidth

                                />

                            </div>

                            <h3
                                className="gs-driver-form-section"
                                style={{ marginTop: 24 }}
                            >

                                Availability Information

                            </h3>

                            <div className="gs-driver-form-grid">

                                <DriverFormField

                                    name="location"

                                    label="Current Location"

                                    value={form.location}

                                    onChange={handleFormChange}

                                    placeholder="e.g. Hotel Main Entrance"

                                    fullWidth

                                />

                                <DriverFormField

                                    name="status"

                                    label="Driver Status"

                                    value={form.status}

                                    options={DRIVER_STATUS_OPTIONS}

                                    onChange={handleFormChange}

                                    fullWidth

                                />

                            </div>

                        </fieldset>

                        <div className="gs-driver-form-actions">

                            <button
                                type="button"
                                className="gs-driver-btn gs-driver-btn-secondary"
                                onClick={closeFormModal}
                                disabled={saving}
                            >

                                Cancel

                            </button>

                            <button
                                type="submit"
                                className="gs-driver-btn gs-driver-btn-primary"
                                disabled={saving}
                            >

                                {saving ? (

                                    <>

                                        <LoaderCircle
                                            size={17}
                                            className="gs-driver-spin"
                                        />

                                        Saving...

                                    </>

                                ) : editingDriver ? (

                                    <>

                                        <CheckCircle size={17} />

                                        Save Changes

                                    </>

                                ) : (

                                    <>

                                        <Plus size={17} />

                                        Add Driver

                                    </>

                                )}

                            </button>

                        </div>

                    </form>

                </Modal>

            )}


            {/* ==========================================
                DRIVER DETAILS MODAL
            ========================================== */}

            {showViewModal && selectedDriver && (

                <Modal
                    title="Driver Details"
                    onClose={closeViewModal}
                >

                    <div className="gs-driver-details">

                        <div className="gs-driver-detail-banner">

                            <DriverAvatar

                                name={selectedDriver.name}

                                size="large"

                            />

                            <div className="gs-driver-detail-banner-info">

                                <span className="gs-driver-reference">

                                    {formatDriverReference(
                                        selectedDriver.id
                                    )}

                                </span>

                                <h2>

                                    {selectedDriver.name}

                                </h2>

                                <p>

                                    Hotel Transportation Driver

                                </p>

                            </div>

                            <DriverStatus

                                value={selectedDriver.status}

                            />

                        </div>

                        <h3 className="gs-driver-detail-heading">

                            Personal Information

                        </h3>

                        <div className="gs-driver-detail-grid">

                            <DriverDetailItem

                                label="Driver ID"

                                value={formatDriverReference(
                                    selectedDriver.id
                                )}

                            />

                            <DriverDetailItem

                                label="Full Name"

                                value={selectedDriver.name}

                            />

                            <DriverDetailItem

                                label="Age"

                                value={`${selectedDriver.age} years`}

                            />

                            <DriverDetailItem

                                label="Gender"

                                value={selectedDriver.gender}

                            />

                            <DriverDetailItem

                                label="Contact Number"

                                value={selectedDriver.phone}

                                fullWidth

                            />

                        </div>

                        <h3 className="gs-driver-detail-heading">

                            Assigned Vehicle

                        </h3>

                        <DriverVehicle

                            driver={selectedDriver}

                        />

                        <div className="gs-driver-detail-grid">

                            <DriverDetailItem

                                label="Car Company"

                                value={selectedDriver.car_company}

                            />

                            <DriverDetailItem

                                label="Car Model"

                                value={selectedDriver.car_model}

                            />

                            <DriverDetailItem

                                label="Registration Number"

                                value={selectedDriver.vehicle_number}

                                fullWidth

                            />

                        </div>

                        <h3 className="gs-driver-detail-heading">

                            Availability

                        </h3>

                        <div className="gs-driver-detail-grid">

                            <DriverDetailItem

                                label="Current Location"

                                value={selectedDriver.location}

                                fullWidth

                            />

                            <DriverDetailItem

                                label="Driver Status"

                                value={selectedDriver.status}

                                fullWidth

                            />

                        </div>

                        <div className="gs-driver-form-actions">

                            <button
                                type="button"
                                className="gs-driver-btn gs-driver-btn-secondary"
                                onClick={closeViewModal}
                            >

                                Close

                            </button>

                            {canManageDrivers && (

                                <button
                                    type="button"
                                    className="gs-driver-btn gs-driver-btn-primary"
                                    disabled={saving}
                                    onClick={() =>
                                        openEditModal(selectedDriver)
                                    }
                                >

                                    <Pencil size={16} />

                                    Edit Driver

                                </button>

                            )}

                        </div>

                    </div>

                </Modal>

            )}

        </div>

    );

}
