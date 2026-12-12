
import { useEffect, useState } from "react";

import {
    ClipboardList,
    ClipboardCheck,
    Clock,
    Brush,
    CheckCircle,
    AlertCircle,
    AlertTriangle,
    Plus,
    Search,
    RefreshCw,
    Eye,
    X,
    ChevronLeft,
    ChevronRight,
    LayoutGrid,
    Columns3,
    List,
} from "lucide-react";

import api from "../api/axios";
import { useAuth } from "../context/AuthContext";

import HousekeepingCard from "../components/HousekeepingCard";
import HousekeepingStatus from "../components/HousekeepingStatus";
import TaskPriority from "../components/TaskPriority";

import "../styles/theme.css";
import "../styles/housekeeping.css";

const BASE = "housekeeping/";

const STATUSES = [
    "Pending",
    "Assigned",
    "In Progress",
    "Awaiting Inspection",
    "Completed",
    "Cancelled",
];

const PRIORITIES = [
    "Low",
    "Normal",
    "High",
    "Urgent",
];

const TASK_TYPES = [
    "Routine Cleaning",
    "Deep Cleaning",
    "Recleaning",
    "Other",
];

const CHECKLIST = [
    ["bathroom_clean", "Bathroom cleaned and sanitized"],
    ["bed_clean", "Bed and linen cleaned"],
    ["floor_clean", "Floor cleaned"],
    ["amenities_available", "Amenities replenished"],
    ["waste_removed", "Waste removed"],
];

const MODAL_TITLES = {
    create: "Create Housekeeping Task",
    assign: "Assign Housekeeping Employee",
    start: "Start Cleaning",
    "complete-cleaning": "Complete Cleaning",
    inspect: "Room Quality Inspection",
    priority: "Update Task Priority",
    cancel: "Cancel Housekeeping Task",
    "add-note": "Add Task Note",
    details: "Housekeeping Task Details",
    "room-history": "Room Cleaning History",
};

const ACTION_PERMISSIONS = {
    create: "createHousekeepingTasks",
    assign: "assignHousekeepingTasks",
    start: "startCleaning",
    "complete-cleaning": "completeCleaning",
    inspect: "inspectRooms",
    priority: "updateTaskPriority",
    cancel: "cancelHousekeepingTasks",
    "add-note": "addHousekeepingNotes",
};

const emptyChecklist = () =>
    Object.fromEntries(
        CHECKLIST.map(([key]) => [key, false])
    );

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

function errorMessage(error) {
    const data = error.response?.data;

    if (typeof data === "string") return data;

    if (data && typeof data === "object") {
        return Object.entries(data)
            .map(([key, value]) =>
                `${key}: ${
                    Array.isArray(value)
                        ? value.join(", ")
                        : typeof value === "object"
                        ? JSON.stringify(value)
                        : value
                }`
            )
            .join(" | ");
    }

    return error.message || "Something went wrong.";
}

async function fetchAll(endpoint) {
    let url = endpoint;
    const records = [];
    const visited = new Set();

    while (url && !visited.has(url)) {
        visited.add(url);

        const { data } = await api.get(url);

        if (Array.isArray(data)) {
            records.push(...data);
            break;
        }

        records.push(...(data.results || []));
        url = data.next;
    }

    return records;
}

function getInitialView() {
    try {
        const saved = localStorage.getItem(
            "grandstay-housekeeping-view"
        );

        return ["card", "kanban", "table"].includes(saved)
            ? saved
            : "card";
    } catch {
        return "card";
    }
}

/* =========================================
   MODAL COMPONENT
========================================= */

function Modal({
    title,
    children,
    onClose,
    busy,
}) {
    useEffect(() => {
        const handleKey = (event) => {
            if (event.key === "Escape" && !busy) {
                onClose();
            }
        };

        window.addEventListener("keydown", handleKey);

        return () =>
            window.removeEventListener(
                "keydown",
                handleKey
            );
    }, [onClose, busy]);

    return (
        <div
            className="hk-modal-overlay"
            onClick={() => !busy && onClose()}
        >
            <section
                className="hk-modal"
                role="dialog"
                aria-modal="true"
                aria-label={title}
                onClick={(event) =>
                    event.stopPropagation()
                }
            >
                <div className="hk-modal-header">
                    <h2>{title}</h2>

                    <button
                        type="button"
                        className="hk-icon-button"
                        disabled={busy}
                        onClick={onClose}
                        aria-label="Close"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="hk-modal-body">
                    {children}
                </div>
            </section>
        </div>
    );
}

/* =========================================
   REUSABLE DETAIL GRID
========================================= */

function DetailGrid({ fields }) {
    return (
        <div className="hk-detail-grid">
            {fields.map(([label, value]) => (
                <div key={label}>
                    <small>{label}</small>
                    <strong>
                        {value === null ||
                        value === undefined ||
                        value === ""
                            ? "—"
                            : value}
                    </strong>
                </div>
            ))}
        </div>
    );
}

/* =========================================
   REUSABLE FORM FIELDS
========================================= */

function SelectField({
    label,
    value,
    onChange,
    options,
    required = false,
    placeholder,
}) {
    return (
        <label className="hk-form-field">
            {label}

            <select
                value={value ?? ""}
                required={required}
                onChange={(event) =>
                    onChange(event.target.value)
                }
            >
                {placeholder && (
                    <option value="">
                        {placeholder}
                    </option>
                )}

                {options.map((option) => {
                    const item =
                        typeof option === "string"
                            ? {
                                value: option,
                                label: option,
                            }
                            : option;

                    return (
                        <option
                            key={item.value}
                            value={item.value}
                            disabled={item.disabled}
                        >
                            {item.label}
                        </option>
                    );
                })}
            </select>
        </label>
    );
}

function TextField({
    label,
    value,
    onChange,
    required = false,
    rows = 4,
}) {
    return (
        <label className="hk-form-field">
            {label}

            <textarea
                rows={rows}
                maxLength={2000}
                required={required}
                value={value || ""}
                onChange={(event) =>
                    onChange(event.target.value)
                }
            />
        </label>
    );
}

/* =========================================
   MAIN HOUSEKEEPING PAGE
========================================= */

export default function Housekeeping() {
    const { can } = useAuth();

    const [tasks, setTasks] = useState([]);
    const [summary, setSummary] = useState({});
    const [count, setCount] = useState(0);

    const [view, setView] = useState(getInitialView);

    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);

    const [error, setError] = useState("");
    const [summaryError, setSummaryError] = useState("");
    const [formError, setFormError] = useState("");
    const [success, setSuccess] = useState("");

    const [search, setSearch] = useState("");
    const [debouncedSearch, setDebouncedSearch] =
        useState("");

    const [statusFilter, setStatusFilter] = useState("");
    const [priorityFilter, setPriorityFilter] =
        useState("");

    const [overdueOnly, setOverdueOnly] = useState(false);

    const [ordering, setOrdering] =
        useState("-created_at");

    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    const [refreshKey, setRefreshKey] = useState(0);

    const [modal, setModal] = useState(null);
    const [selectedTask, setSelectedTask] =
        useState(null);

    const [rooms, setRooms] = useState([]);
    const [employees, setEmployees] = useState([]);

    const [activities, setActivities] = useState([]);
    const [inspections, setInspections] = useState([]);

    const [roomHistory, setRoomHistory] = useState([]);
    const [roomSummary, setRoomSummary] =
        useState(null);

    const [form, setForm] = useState({});
    const [checklist, setChecklist] =
        useState(emptyChecklist);

    const totalPages = Math.max(
        1,
        Math.ceil(count / pageSize)
    );

    const inspectionScore =
        Object.values(checklist).filter(Boolean).length;

    const inspectionPassed =
        inspectionScore === CHECKLIST.length;

    const cleanRooms = Number(summary.clean_rooms || 0);
    const dirtyRooms = Number(summary.dirty_rooms || 0);

    const totalRooms = cleanRooms + dirtyRooms;

    const cleanPercentage = totalRooms
        ? (cleanRooms / totalRooms) * 100
        : 0;

    const dirtyPercentage = totalRooms
        ? (dirtyRooms / totalRooms) * 100
        : 0;

    const isReadOnlyModal = [
        "details",
        "room-history",
    ].includes(modal);

    const reload = () =>
        setRefreshKey((value) => value + 1);

    /* =====================================
       SAVE VIEW PREFERENCE
    ===================================== */

    useEffect(() => {
        try {
            localStorage.setItem(
                "grandstay-housekeeping-view",
                view
            );
        } catch {
            // Continue without saved preferences.
        }
    }, [view]);

    /* =====================================
       DEBOUNCED SEARCH
    ===================================== */

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(search.trim());
            setPage(1);
        }, 300);

        return () => clearTimeout(timer);
    }, [search]);

    /* =====================================
       FETCH HOUSEKEEPING TASKS
    ===================================== */

    useEffect(() => {
        const controller = new AbortController();

        async function loadTasks() {
            setLoading(true);
            setError("");

            try {
                const params = {
                    page,
                    page_size: pageSize,
                    ordering,
                };

                if (debouncedSearch) {
                    params.search = debouncedSearch;
                }

                if (statusFilter) {
                    params.status = statusFilter;
                }

                if (priorityFilter) {
                    params.priority = priorityFilter;
                }

                if (overdueOnly) {
                    params.is_overdue = true;
                }

                const { data } = await api.get(BASE, {
                    params,
                    signal: controller.signal,
                });

                if (controller.signal.aborted) return;

                const results = Array.isArray(data)
                    ? data
                    : data.results || [];

                const total = Array.isArray(data)
                    ? data.length
                    : data.count || 0;

                setTasks(results);
                setCount(total);

                const lastPage = Math.max(
                    1,
                    Math.ceil(total / pageSize)
                );

                if (page > lastPage) {
                    setPage(lastPage);
                }
            } catch (err) {
                if (controller.signal.aborted) return;

                if (
                    err.response?.status === 404 &&
                    page > 1
                ) {
                    setPage(1);
                } else {
                    setTasks([]);
                    setCount(0);
                    setError(errorMessage(err));
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        loadTasks();

        return () => controller.abort();
    }, [
        page,
        pageSize,
        debouncedSearch,
        statusFilter,
        priorityFilter,
        overdueOnly,
        ordering,
        refreshKey,
    ]);

    /* =====================================
       FETCH DASHBOARD SUMMARY
    ===================================== */

    useEffect(() => {
        const controller = new AbortController();

        setSummaryError("");

        api.get(`${BASE}summary/`, {
            signal: controller.signal,
        })
            .then(({ data }) => {
                if (!controller.signal.aborted) {
                    setSummary(data);
                }
            })
            .catch((err) => {
                if (!controller.signal.aborted) {
                    setSummaryError(errorMessage(err));
                }
            });

        return () => controller.abort();
    }, [refreshKey]);

    /* =====================================
       AUTOMATIC REFRESH
    ===================================== */

    useEffect(() => {
        const timer = setInterval(() => {
            if (!modal && !busy) {
                setRefreshKey((value) => value + 1);
            }
        }, 60000);

        return () => clearInterval(timer);
    }, [modal, busy]);

    /* =====================================
       SUCCESS NOTIFICATION
    ===================================== */

    useEffect(() => {
        if (!success) return;

        const timer = setTimeout(
            () => setSuccess(""),
            5000
        );

        return () => clearTimeout(timer);
    }, [success]);

    function closeModal() {
        if (busy) return;

        setModal(null);
        setSelectedTask(null);
        setForm({});
        setFormError("");
    }

    function changeField(name, value) {
        setForm((previous) => ({
            ...previous,
            [name]: value,
        }));
    }

    /* =====================================
       OPEN ACTION MODAL
    ===================================== */

    async function openModal(type, task = null) {
        if (busy) return;

        const permission = ACTION_PERMISSIONS[type];

        if (permission && !can(permission)) {
            setError(
                "You do not have permission for this operation."
            );
            return;
        }

        setSelectedTask(task);
        setFormError("");
        setError("");

        setRooms([]);
        setEmployees([]);
        setActivities([]);
        setInspections([]);
        setRoomHistory([]);
        setRoomSummary(null);

        setForm({
            room: "",
            task_type: "Routine Cleaning",
            priority: task?.priority || "Normal",
            instructions: "",
            due_at: "",
            assigned_to: task?.assigned_to || "",
            cleaning_notes: "",
            remarks: "",
            reason: "",
            note: "",
        });

        setChecklist(emptyChecklist());
        setModal(type);
        setBusy(true);

        try {
            if (type === "create") {
                setRooms(
                    await fetchAll(
                        `${BASE}eligible-rooms/`
                    )
                );
            }

            if (type === "assign") {
                setEmployees(
                    await fetchAll(`${BASE}employees/`)
                );
            }

            if (type === "details") {
                const [
                    detail,
                    activityData,
                    inspectionData,
                ] = await Promise.all([
                    api.get(`${BASE}${task.id}/`),

                    fetchAll(
                        `${BASE}${task.id}/activities/`
                    ),

                    fetchAll(
                        `${BASE}${task.id}/inspections/`
                    ),
                ]);

                setSelectedTask(detail.data);
                setActivities(activityData);
                setInspections(inspectionData);
            }

            if (type === "room-history") {
                const [history, stats] =
                    await Promise.all([
                        fetchAll(
                            `${BASE}room/${task.room}/history/`
                        ),

                        api.get(
                            `${BASE}room/${task.room}/summary/`
                        ),
                    ]);

                setRoomHistory(history);
                setRoomSummary(stats.data);
            }
        } catch (err) {
            setFormError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    }

    /* =====================================
       SUBMIT HOUSEKEEPING OPERATIONS
    ===================================== */

    async function submitAction(event) {
        event.preventDefault();

        if (busy) return;

        const permission = ACTION_PERMISSIONS[modal];

        if (!permission || !can(permission)) {
            setFormError(
                "You do not have permission for this operation."
            );
            return;
        }

        setBusy(true);
        setFormError("");

        try {
            let endpoint = BASE;
            let payload = {};

            const taskUrl =
                `${BASE}${selectedTask?.id}/`;

            switch (modal) {
                case "create":
                    if (!form.room) {
                        throw new Error(
                            "Please select a room."
                        );
                    }

                    payload = {
                        room: Number(form.room),
                        task_type: form.task_type,
                        priority: form.priority,
                        instructions:
                            form.instructions.trim(),
                        due_at: form.due_at
                            ? new Date(
                                form.due_at
                            ).toISOString()
                            : null,
                    };
                    break;

                case "assign":
                    if (!form.assigned_to) {
                        throw new Error(
                            "Please select an employee."
                        );
                    }

                    endpoint = `${taskUrl}assign/`;

                    payload = {
                        assigned_to: Number(
                            form.assigned_to
                        ),
                    };
                    break;

                case "start":
                    endpoint = `${taskUrl}start/`;
                    break;

                case "complete-cleaning":
                    endpoint =
                        `${taskUrl}complete-cleaning/`;

                    payload = {
                        cleaning_notes:
                            form.cleaning_notes.trim(),
                    };
                    break;

                case "inspect":
                    endpoint = `${taskUrl}inspect/`;

                    if (
                        !inspectionPassed &&
                        !form.remarks.trim()
                    ) {
                        throw new Error(
                            "Remarks are required for failed inspections."
                        );
                    }

                    payload = {
                        ...checklist,
                        remarks: form.remarks.trim(),
                    };
                    break;

                case "priority":
                    endpoint = `${taskUrl}priority/`;

                    payload = {
                        priority: form.priority,
                    };
                    break;

                case "cancel":
                    endpoint = `${taskUrl}cancel/`;

                    if (!form.reason.trim()) {
                        throw new Error(
                            "Cancellation reason is required."
                        );
                    }

                    payload = {
                        reason: form.reason.trim(),
                    };
                    break;

                case "add-note":
                    endpoint = `${taskUrl}add-note/`;

                    if (!form.note.trim()) {
                        throw new Error(
                            "Please enter a task note."
                        );
                    }

                    payload = {
                        note: form.note.trim(),
                    };
                    break;

                default:
                    throw new Error(
                        "Unsupported operation."
                    );
            }

            const { data } = await api.post(
                endpoint,
                payload
            );

            setSuccess(
                data.message || "Operation successful."
            );

            setModal(null);
            setSelectedTask(null);

            if (modal === "create") {
                setPage(1);
            }

            reload();
        } catch (err) {
            setFormError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    }

    /* =====================================
       RESET FILTERS
    ===================================== */

    function resetFilters() {
        setSearch("");
        setDebouncedSearch("");
        setStatusFilter("");
        setPriorityFilter("");
        setOverdueOnly(false);
        setOrdering("-created_at");
        setPage(1);
    }

    /* =====================================
       STATISTICS
    ===================================== */

    const stats = [
        {
            label: "Active Tasks",
            value: summary.active_tasks,
            icon: ClipboardList,
            color: "blue",
            filter: "",
        },
        {
            label: "Pending",
            value: summary.pending_tasks,
            icon: Clock,
            color: "orange",
            filter: "Pending",
        },
        {
            label: "In Progress",
            value: summary.in_progress_tasks,
            icon: Brush,
            color: "purple",
            filter: "In Progress",
        },
        {
            label: "Awaiting Inspection",
            value: summary.awaiting_inspection_tasks,
            icon: ClipboardCheck,
            color: "gold",
            filter: "Awaiting Inspection",
        },
        {
            label: "Completed",
            value: summary.completed_tasks,
            icon: CheckCircle,
            color: "green",
            filter: "Completed",
        },
        {
            label: "Overdue",
            value: summary.overdue_tasks,
            icon: AlertCircle,
            color: "red",
            filter: "Overdue",
        },
    ];

    function handleStatClick(filter) {
        setStatusFilter(
            filter === "Overdue" ? "" : filter
        );

        setOverdueOnly(filter === "Overdue");
        setPage(1);
    }

    /* =====================================
       PERMISSION-CONTROLLED ACTIONS
    ===================================== */

    function renderActions(task) {
        const active = ![
            "Completed",
            "Cancelled",
        ].includes(task.status);

        return (
            <div className="hk-actions">
                <button
                    type="button"
                    className="hk-btn hk-btn-small hk-btn-outline"
                    disabled={busy}
                    onClick={() =>
                        openModal("details", task)
                    }
                >
                    <Eye size={14} />
                    View
                </button>

                {can("assignHousekeepingTasks") &&
                    ["Pending", "Assigned"].includes(
                        task.status
                    ) && (
                        <button
                            type="button"
                            className="hk-btn hk-btn-small hk-btn-primary"
                            disabled={busy}
                            onClick={() =>
                                openModal("assign", task)
                            }
                        >
                            {task.assigned_to
                                ? "Reassign"
                                : "Assign"}
                        </button>
                    )}

                {can("startCleaning") &&
                    task.status === "Assigned" && (
                        <button
                            type="button"
                            className="hk-btn hk-btn-small hk-btn-primary"
                            disabled={busy}
                            onClick={() =>
                                openModal("start", task)
                            }
                        >
                            Start
                        </button>
                    )}

                {can("completeCleaning") &&
                    task.status === "In Progress" && (
                        <button
                            type="button"
                            className="hk-btn hk-btn-small hk-btn-primary"
                            disabled={busy}
                            onClick={() =>
                                openModal(
                                    "complete-cleaning",
                                    task
                                )
                            }
                        >
                            Complete
                        </button>
                    )}

                {can("inspectRooms") &&
                    task.status ===
                        "Awaiting Inspection" && (
                        <button
                            type="button"
                            className="hk-btn hk-btn-small hk-btn-gold"
                            disabled={busy}
                            onClick={() =>
                                openModal("inspect", task)
                            }
                        >
                            Inspect
                        </button>
                    )}

                {active &&
                    can("addHousekeepingNotes") && (
                        <button
                            type="button"
                            className="hk-btn hk-btn-small hk-btn-outline"
                            disabled={busy}
                            onClick={() =>
                                openModal("add-note", task)
                            }
                        >
                            Note
                        </button>
                    )}

                {active &&
                    can("updateTaskPriority") && (
                        <button
                            type="button"
                            className="hk-btn hk-btn-small hk-btn-outline"
                            disabled={busy}
                            onClick={() =>
                                openModal("priority", task)
                            }
                        >
                            Priority
                        </button>
                    )}

                {active &&
                    can("cancelHousekeepingTasks") && (
                        <button
                            type="button"
                            className="hk-btn hk-btn-small hk-btn-danger"
                            disabled={busy}
                            onClick={() =>
                                openModal("cancel", task)
                            }
                        >
                            Cancel
                        </button>
                    )}
            </div>
        );
    }

    /* =====================================
       TASK CARD RENDERER
    ===================================== */

    function renderTaskCard(task) {
        return (
            <HousekeepingCard
                key={task.id}
                task={task}
                actions={renderActions(task)}
                onRoomHistory={(item) =>
                    openModal("room-history", item)
                }
            />
        );
    }

    /* =====================================
       TABLE VIEW
    ===================================== */

    function renderTable() {
        return (
            <div className="hk-table-wrapper">
                <table className="hk-table">
                    <thead>
                        <tr>
                            <th>Task Reference</th>
                            <th>Room</th>
                            <th>Task Type</th>
                            <th>Employee</th>
                            <th>Priority</th>
                            <th>Status</th>
                            <th>Due Date</th>
                            <th>Actions</th>
                        </tr>
                    </thead>

                    <tbody>
                        {tasks.map((task) => (
                            <tr key={task.id}>
                                <td>
                                    <strong
                                        title={
                                            task.task_reference
                                        }
                                    >
                                        {task.task_reference}
                                    </strong>

                                    <small>
                                        {formatDate(
                                            task.created_at
                                        )}
                                    </small>
                                </td>

                                <td>
                                    <button
                                        type="button"
                                        className="hk-text-button"
                                        onClick={() =>
                                            openModal(
                                                "room-history",
                                                task
                                            )
                                        }
                                    >
                                        Room {task.room_number}
                                    </button>

                                    <small>
                                        {task.room_type}
                                    </small>

                                    <HousekeepingStatus
                                        value={
                                            task.room_cleaning_status
                                        }
                                    />
                                </td>

                                <td>{task.task_type}</td>

                                <td>
                                    {task.assigned_to_name ||
                                        "Unassigned"}
                                </td>

                                <td>
                                    <TaskPriority
                                        priority={task.priority}
                                    />
                                </td>

                                <td>
                                    <HousekeepingStatus
                                        value={task.status}
                                    />

                                    {task.is_overdue && (
                                        <small className="hk-dirty-text">
                                            Overdue
                                        </small>
                                    )}
                                </td>

                                <td>
                                    {formatDate(task.due_at)}
                                </td>

                                <td>
                                    {renderActions(task)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        );
    }

    /* =====================================
       KANBAN VIEW
    ===================================== */

    function renderKanban() {
        const columns = statusFilter
            ? [statusFilter]
            : STATUSES;

        return (
            <>
                <p
                    className="hk-muted"
                    style={{
                        padding: "0 24px",
                        marginTop: 0,
                    }}
                >
                    Showing tasks on the current page.
                    Use filters or pagination to view more.
                </p>

                <div className="hk-kanban-board">
                    {columns.map((status) => {
                        const columnTasks =
                            tasks.filter(
                                (task) =>
                                    task.status === status
                            );

                        return (
                            <section
                                className="hk-kanban-column"
                                key={status}
                            >
                                <div className="hk-kanban-header">
                                    <HousekeepingStatus
                                        value={status}
                                    />

                                    <span className="hk-kanban-count">
                                        {columnTasks.length}
                                    </span>
                                </div>

                                <div className="hk-kanban-tasks">
                                    {columnTasks.length === 0 ? (
                                        <div className="hk-kanban-empty">
                                            No tasks
                                        </div>
                                    ) : (
                                        columnTasks.map(
                                            renderTaskCard
                                        )
                                    )}
                                </div>
                            </section>
                        );
                    })}
                </div>
            </>
        );
    }

    /* =====================================
       ACTION FORM
    ===================================== */

    function renderActionForm() {
        return (
            <form
                className="hk-form"
                onSubmit={submitAction}
            >
                <fieldset disabled={busy}>
                    {modal === "create" && (
                        <>
                            <SelectField
                                label="Select Room"
                                required
                                placeholder="Select a room"
                                value={form.room}
                                onChange={(value) =>
                                    changeField("room", value)
                                }
                                options={rooms.map((room) => ({
                                    value: room.id,
                                    label:
                                        `Room ${room.room_number} — ` +
                                        `${room.room_type} — ` +
                                        `${room.cleaning_status}`,
                                }))}
                            />

                            {!busy &&
                                rooms.length === 0 && (
                                    <p className="hk-muted">
                                        No eligible rooms are available.
                                    </p>
                                )}

                            <SelectField
                                label="Task Type"
                                value={form.task_type}
                                onChange={(value) =>
                                    changeField(
                                        "task_type",
                                        value
                                    )
                                }
                                options={TASK_TYPES}
                            />

                            <label className="hk-form-field">
                                Due Date (optional)

                                <input
                                    type="datetime-local"
                                    value={form.due_at}
                                    onChange={(event) =>
                                        changeField(
                                            "due_at",
                                            event.target.value
                                        )
                                    }
                                />
                            </label>

                            <TextField
                                label="Instructions"
                                rows={3}
                                value={form.instructions}
                                onChange={(value) =>
                                    changeField(
                                        "instructions",
                                        value
                                    )
                                }
                            />
                        </>
                    )}

                    {["create", "priority"].includes(
                        modal
                    ) && (
                        <SelectField
                            label="Priority"
                            value={form.priority}
                            options={PRIORITIES}
                            onChange={(value) =>
                                changeField("priority", value)
                            }
                        />
                    )}

                    {modal === "assign" && (
                        <>
                            <SelectField
                                label="Select Employee"
                                required
                                placeholder="Select housekeeping employee"
                                value={form.assigned_to}
                                onChange={(value) =>
                                    changeField(
                                        "assigned_to",
                                        value
                                    )
                                }
                                options={employees.map(
                                    (employee) => ({
                                        value: employee.id,
                                        label:
                                            `${employee.name} — ` +
                                            (employee.workload?.is_busy
                                                ? "Busy"
                                                : "Available"),
                                        disabled:
                                            employee.workload?.is_busy &&
                                            String(employee.id) !==
                                                String(
                                                    selectedTask?.assigned_to
                                                ),
                                    })
                                )}
                            />

                            <div className="hk-employee-list">
                                {employees.map((employee) => (
                                    <div
                                        className="hk-employee-card"
                                        key={employee.id}
                                    >
                                        <div className="hk-task-avatar">
                                            {employee.name
                                                ?.trim()
                                                .split(/\s+/)
                                                .slice(0, 2)
                                                .map((word) =>
                                                    word[0].toUpperCase()
                                                )
                                                .join("") || "?"}
                                        </div>

                                        <strong>
                                            {employee.name}
                                        </strong>

                                        <small>
                                            {employee.job_title}
                                        </small>

                                        <span>
                                            Active tasks:{" "}
                                            {employee.workload
                                                ?.total_active_tasks ??
                                                "—"}
                                        </span>

                                        <HousekeepingStatus
                                            value={
                                                employee.workload?.is_busy
                                                    ? "Busy"
                                                    : "Available"
                                            }
                                        />
                                    </div>
                                ))}
                            </div>
                        </>
                    )}

                    {modal === "start" && (
                        <div className="hk-info">
                            Confirm that cleaning has started
                            for this room. The task will move
                            to In Progress.
                        </div>
                    )}

                    {modal === "complete-cleaning" && (
                        <>
                            <div className="hk-info">
                                The room will remain Dirty
                                until an administrator passes
                                its inspection.
                            </div>

                            <TextField
                                label="Cleaning Notes"
                                value={form.cleaning_notes}
                                onChange={(value) =>
                                    changeField(
                                        "cleaning_notes",
                                        value
                                    )
                                }
                            />
                        </>
                    )}

                    {modal === "inspect" && (
                        <>
                            <div className="hk-info">
                                Select each item only after
                                verifying that it meets the
                                required standard.
                            </div>

                            <div className="hk-checklist">
                                {CHECKLIST.map(
                                    ([key, label]) => (
                                        <label key={key}>
                                            <input
                                                type="checkbox"
                                                checked={
                                                    checklist[key]
                                                }
                                                onChange={(event) =>
                                                    setChecklist(
                                                        (previous) => ({
                                                            ...previous,
                                                            [key]:
                                                                event.target
                                                                    .checked,
                                                        })
                                                    )
                                                }
                                            />

                                            {label}
                                        </label>
                                    )
                                )}
                            </div>

                            <div className="hk-inspection-score">
                                <strong>
                                    Inspection Score:{" "}
                                    {inspectionScore}/5
                                </strong>

                                <HousekeepingStatus
                                    value={
                                        inspectionPassed
                                            ? "Passed"
                                            : "Failed"
                                    }
                                />
                            </div>

                            <div className="hk-progress">
                                <div
                                    className="hk-progress-clean"
                                    style={{
                                        width:
                                            `${inspectionScore * 20}%`,
                                    }}
                                />
                            </div>

                            <TextField
                                label={
                                    inspectionPassed
                                        ? "Inspection Remarks"
                                        : "Inspection Remarks (Required)"
                                }
                                required={!inspectionPassed}
                                value={form.remarks}
                                onChange={(value) =>
                                    changeField(
                                        "remarks",
                                        value
                                    )
                                }
                            />

                            <div
                                className={
                                    inspectionPassed
                                        ? "hk-alert hk-alert-success"
                                        : "hk-info"
                                }
                            >
                                {inspectionPassed
                                    ? "Room will be marked Clean and the task Completed."
                                    : "Task will reopen for corrective cleaning."}
                            </div>
                        </>
                    )}

                    {modal === "cancel" && (
                        <>
                            <div className="hk-info">
                                Cancelling a task does not
                                approve the room as Clean.
                            </div>

                            <TextField
                                label="Cancellation Reason"
                                required
                                value={form.reason}
                                onChange={(value) =>
                                    changeField(
                                        "reason",
                                        value
                                    )
                                }
                            />
                        </>
                    )}

                    {modal === "add-note" && (
                        <TextField
                            label="Task Note"
                            required
                            value={form.note}
                            onChange={(value) =>
                                changeField("note", value)
                            }
                        />
                    )}
                </fieldset>

                <div className="hk-modal-footer">
                    <button
                        type="button"
                        className="hk-btn hk-btn-outline"
                        disabled={busy}
                        onClick={closeModal}
                    >
                        Close
                    </button>

                    <button
                        type="submit"
                        disabled={
                            busy ||
                            (modal === "create" &&
                                !form.room) ||
                            (modal === "assign" &&
                                !form.assigned_to)
                        }
                        className={`hk-btn ${
                            modal === "cancel"
                                ? "hk-btn-danger"
                                : "hk-btn-primary"
                        }`}
                    >
                        {busy
                            ? "Processing..."
                            : modal === "inspect"
                            ? "Submit Inspection"
                            : modal === "cancel"
                            ? "Confirm Cancellation"
                            : modal === "create"
                            ? "Create Task"
                            : "Confirm"}
                    </button>
                </div>
            </form>
        );
    }

    /* =====================================
       TASK DETAILS AND ACTIVITY TIMELINE
    ===================================== */

    function renderTaskDetails() {
        if (!selectedTask) return null;

        return (
            <>
                <DetailGrid
                    fields={[
                        [
                            "Task Type",
                            selectedTask.task_type,
                        ],
                        [
                            "Priority",
                            selectedTask.priority,
                        ],
                        [
                            "Employee",
                            selectedTask.assigned_to_name ||
                                "Unassigned",
                        ],
                        [
                            "Created By",
                            selectedTask.created_by_name,
                        ],
                        [
                            "Created At",
                            formatDate(
                                selectedTask.created_at
                            ),
                        ],
                        [
                            "Due Date",
                            formatDate(
                                selectedTask.due_at
                            ),
                        ],
                        [
                            "Started At",
                            formatDate(
                                selectedTask.started_at
                            ),
                        ],
                        [
                            "Cleaned At",
                            formatDate(
                                selectedTask.cleaned_at
                            ),
                        ],
                        [
                            "Completed At",
                            formatDate(
                                selectedTask.completed_at
                            ),
                        ],
                        [
                            "Cleaning Duration",
                            selectedTask
                                .cleaning_duration_minutes !=
                            null
                                ? `${selectedTask.cleaning_duration_minutes} min`
                                : "—",
                        ],
                        [
                            "Booking",
                            selectedTask.booking
                                ? `#${selectedTask.booking}`
                                : "Manual task",
                        ],
                    ]}
                />

                <h3>Instructions</h3>

                <p>
                    {selectedTask.instructions || "None"}
                </p>

                <h3>Cleaning Notes</h3>

                <p>
                    {selectedTask.cleaning_notes || "None"}
                </p>

                {selectedTask.cancellation_reason && (
                    <>
                        <h3>Cancellation Reason</h3>

                        <p>
                            {
                                selectedTask.cancellation_reason
                            }
                        </p>
                    </>
                )}

                <h3>Activity Timeline</h3>

                <div className="hk-timeline">
                    {activities.length === 0 && (
                        <p className="hk-muted">
                            No activity records.
                        </p>
                    )}

                    {activities.map((activity) => (
                        <div
                            className="hk-timeline-item"
                            key={activity.id}
                        >
                            <strong>
                                {activity.action}
                            </strong>

                            <small>
                                {formatDate(
                                    activity.created_at
                                )}
                                {" · "}
                                {activity.performed_by_name ||
                                    "System"}
                            </small>

                            <p>
                                {activity.description}
                            </p>

                            {activity.previous_status !==
                                activity.new_status && (
                                <small>
                                    {activity.previous_status ||
                                        "—"}
                                    {" → "}
                                    {activity.new_status ||
                                        "—"}
                                </small>
                            )}
                        </div>
                    ))}
                </div>

                <h3>Inspection History</h3>

                {inspections.length === 0 && (
                    <p className="hk-muted">
                        No inspections recorded.
                    </p>
                )}

                {inspections.map((inspection) => (
                    <div
                        className="hk-history-card"
                        key={inspection.id}
                    >
                        <div className="hk-history-header">
                            <HousekeepingStatus
                                value={inspection.result}
                            />

                            <strong>
                                {inspection.checklist_score}/5
                            </strong>
                        </div>

                        <small>
                            {formatDate(
                                inspection.inspected_at
                            )}
                            {" · "}
                            {inspection.inspected_by_name ||
                                "Unknown"}
                        </small>

                        {CHECKLIST.map(([key, label]) => (
                            <div
                                key={key}
                                className={
                                    inspection[key]
                                        ? "hk-clean-text"
                                        : "hk-dirty-text"
                                }
                            >
                                {inspection[key]
                                    ? "✓"
                                    : "✗"}
                                {" "}
                                {label}
                            </div>
                        ))}

                        <p>{inspection.remarks}</p>
                    </div>
                ))}
            </>
        );
    }

    /* =====================================
       ROOM CLEANING HISTORY
    ===================================== */

    function renderRoomHistory() {
        const statistics =
            roomSummary?.inspection_statistics;

        return (
            <>
                {statistics && (
                    <DetailGrid
                        fields={[
                            [
                                "Total Inspections",
                                statistics.total_inspections,
                            ],
                            [
                                "Pass Rate",
                                statistics.inspection_pass_rate !=
                                null
                                    ? `${statistics.inspection_pass_rate}%`
                                    : "—",
                            ],
                            [
                                "Completed Tasks",
                                statistics.completed_cleaning_tasks,
                            ],
                            [
                                "Average Cleaning Time",
                                statistics.average_cleaning_duration_minutes !=
                                null
                                    ? `${statistics.average_cleaning_duration_minutes} min`
                                    : "—",
                            ],
                        ]}
                    />
                )}

                <h3>Previous Cleaning Tasks</h3>

                {roomHistory.length === 0 && (
                    <p className="hk-muted">
                        No cleaning history available.
                    </p>
                )}

                {roomHistory.map((task) => (
                    <div
                        className="hk-history-card"
                        key={task.id}
                    >
                        <div className="hk-history-header">
                            <strong>
                                {task.task_reference}
                            </strong>

                            <HousekeepingStatus
                                value={task.status}
                            />
                        </div>

                        <p>{task.task_type}</p>

                        <small>
                            {task.assigned_to_name ||
                                "Unassigned"}
                            {" · "}
                            {formatDate(task.created_at)}
                        </small>

                        <p>
                            Inspection:{" "}
                            {task.latest_inspection_result ||
                                "Not inspected"}
                        </p>

                        <button
                            type="button"
                            className="hk-btn hk-btn-outline hk-btn-small"
                            onClick={() =>
                                openModal("details", task)
                            }
                        >
                            <Eye size={14} />
                            View Details
                        </button>
                    </div>
                ))}
            </>
        );
    }

    /* =====================================
       MAIN PAGE UI
    ===================================== */

    return (
        <div className="hk-page">

            {/* Page heading */}

            <div className="hk-page-header">
                <div>
                    <h1>Housekeeping Management</h1>

                    <p>
                        Manage room cleaning, staff assignments
                        and quality inspections.
                    </p>
                </div>

                <div className="hk-header-actions">
                    <button
                        type="button"
                        className="hk-btn hk-btn-outline"
                        onClick={reload}
                        disabled={loading || busy}
                    >
                        <RefreshCw size={16} />
                        Refresh
                    </button>

                    {can("createHousekeepingTasks") && (
                        <button
                            type="button"
                            className="hk-btn hk-btn-primary"
                            disabled={busy}
                            onClick={() =>
                                openModal("create")
                            }
                        >
                            <Plus size={18} />
                            New Task
                        </button>
                    )}
                </div>
            </div>

            {/* Notifications */}

            {error && (
                <div
                    className="hk-alert hk-alert-error"
                    role="alert"
                >
                    {error}

                    <button
                        type="button"
                        aria-label="Dismiss error"
                        onClick={() => setError("")}
                    >
                        <X size={17} />
                    </button>
                </div>
            )}

            {summaryError && (
                <div className="hk-alert hk-alert-error">
                    Summary unavailable: {summaryError}
                </div>
            )}

            {success && (
                <div
                    className="hk-alert hk-alert-success"
                    role="status"
                >
                    <span>
                        <CheckCircle
                            size={17}
                            style={{
                                verticalAlign: "middle",
                                marginRight: 8,
                            }}
                        />

                        {success}
                    </span>

                    <button
                        type="button"
                        aria-label="Dismiss notification"
                        onClick={() => setSuccess("")}
                    >
                        <X size={17} />
                    </button>
                </div>
            )}

            {/* Statistics cards */}

            <div className="hk-stats-grid">
                {stats.map((stat) => {
                    const Icon = stat.icon;

                    const active =
                        stat.filter === "Overdue"
                            ? overdueOnly
                            : !overdueOnly &&
                              stat.filter !== "" &&
                              statusFilter === stat.filter;

                    return (
                        <button
                            type="button"
                            key={stat.label}
                            className={`hk-stat-card ${
                                active ? "active" : ""
                            }`}
                            onClick={() =>
                                handleStatClick(stat.filter)
                            }
                        >
                            <div
                                className={
                                    `hk-stat-icon hk-${stat.color}`
                                }
                            >
                                <Icon size={23} />
                            </div>

                            <div>
                                <span>{stat.label}</span>

                                <h2>
                                    {stat.value ?? "—"}
                                </h2>
                            </div>
                        </button>
                    );
                })}
            </div>

            {/* Overdue warning */}

            {Number(summary.overdue_tasks || 0) > 0 && (
                <div className="hk-overdue-alert">
                    <AlertTriangle size={24} />

                    <div style={{ flex: 1 }}>
                        <strong>
                            {summary.overdue_tasks} overdue
                            housekeeping task(s)
                        </strong>

                        <p
                            style={{
                                margin: "5px 0 0",
                                fontSize: 13,
                            }}
                        >
                            Review tasks that have exceeded
                            their scheduled due date.
                        </p>
                    </div>

                    <button
                        type="button"
                        className="hk-btn hk-btn-danger"
                        onClick={() =>
                            handleStatClick("Overdue")
                        }
                    >
                        View Overdue
                    </button>
                </div>
            )}

            {/* Room readiness */}

            <div className="hk-readiness">
                <div>
                    <h3>Room Readiness</h3>

                    <p>
                        Current room cleaning status
                    </p>
                </div>

                <div className="hk-readiness-content">
                    <div className="hk-readiness-labels">
                        <span className="hk-clean-text">
                            {summary.clean_rooms ?? "—"} Clean
                        </span>

                        <span className="hk-dirty-text">
                            {summary.dirty_rooms ?? "—"} Dirty
                        </span>
                    </div>

                    <div
                        className="hk-progress"
                        aria-label={
                            `${cleanRooms} clean rooms, ` +
                            `${dirtyRooms} dirty rooms`
                        }
                    >
                        <div
                            className="hk-progress-clean"
                            style={{
                                width: `${cleanPercentage}%`,
                            }}
                        />

                        <div
                            className="hk-progress-dirty"
                            style={{
                                width: `${dirtyPercentage}%`,
                            }}
                        />
                    </div>
                </div>
            </div>

            {/* Cleaning tasks panel */}

            <section className="hk-panel">
                <div className="hk-panel-header">
                    <div>
                        <h2>Cleaning Tasks</h2>

                        <p
                            className="hk-muted"
                            style={{ margin: "7px 0 0" }}
                        >
                            Manage housekeeping operations
                        </p>
                    </div>

                    <div className="hk-panel-header-actions">
                        <span className="hk-muted">
                            {count} records
                        </span>

                        {/* View switcher */}

                        <div
                            className="hk-view-switch"
                            role="group"
                            aria-label="Task view"
                        >
                            <button
                                type="button"
                                className={
                                    view === "card"
                                        ? "active"
                                        : ""
                                }
                                aria-pressed={view === "card"}
                                onClick={() =>
                                    setView("card")
                                }
                            >
                                <LayoutGrid size={16} />
                                Cards
                            </button>

                            <button
                                type="button"
                                className={
                                    view === "kanban"
                                        ? "active"
                                        : ""
                                }
                                aria-pressed={
                                    view === "kanban"
                                }
                                onClick={() =>
                                    setView("kanban")
                                }
                            >
                                <Columns3 size={16} />
                                Kanban
                            </button>

                            <button
                                type="button"
                                className={
                                    view === "table"
                                        ? "active"
                                        : ""
                                }
                                aria-pressed={view === "table"}
                                onClick={() =>
                                    setView("table")
                                }
                            >
                                <List size={16} />
                                Table
                            </button>
                        </div>
                    </div>
                </div>

                {/* Search and filters */}

                <div className="hk-filters">
                    <div className="hk-search">
                        <Search size={17} />

                        <input
                            aria-label="Search tasks"
                            placeholder="Search task, room or employee..."
                            value={search}
                            onChange={(event) =>
                                setSearch(event.target.value)
                            }
                        />
                    </div>

                    <select
                        aria-label="Filter by status"
                        value={statusFilter}
                        onChange={(event) => {
                            setStatusFilter(
                                event.target.value
                            );

                            setPage(1);
                        }}
                    >
                        <option value="">
                            All Statuses
                        </option>

                        {STATUSES.map((value) => (
                            <option
                                key={value}
                                value={value}
                            >
                                {value}
                            </option>
                        ))}
                    </select>

                    <select
                        aria-label="Filter by priority"
                        value={priorityFilter}
                        onChange={(event) => {
                            setPriorityFilter(
                                event.target.value
                            );

                            setPage(1);
                        }}
                    >
                        <option value="">
                            All Priorities
                        </option>

                        {PRIORITIES.map((value) => (
                            <option
                                key={value}
                                value={value}
                            >
                                {value}
                            </option>
                        ))}
                    </select>

                    <select
                        aria-label="Sort tasks"
                        value={ordering}
                        onChange={(event) => {
                            setOrdering(event.target.value);
                            setPage(1);
                        }}
                    >
                        <option value="-created_at">
                            Newest First
                        </option>

                        <option value="created_at">
                            Oldest First
                        </option>

                        <option value="due_at">
                            Due Date
                        </option>

                        <option value="-updated_at">
                            Recently Updated
                        </option>
                    </select>

                    <label className="hk-checkbox">
                        <input
                            type="checkbox"
                            checked={overdueOnly}
                            onChange={(event) => {
                                setOverdueOnly(
                                    event.target.checked
                                );

                                setPage(1);
                            }}
                        />

                        Overdue only
                    </label>

                    <button
                        type="button"
                        className="hk-btn hk-btn-outline"
                        onClick={resetFilters}
                    >
                        Reset
                    </button>
                </div>

                {/* Task views */}

                {loading ? (
                    <div className="hk-empty-state">
                        <RefreshCw size={30} />

                        <strong>
                            Loading housekeeping tasks...
                        </strong>
                    </div>
                ) : tasks.length === 0 ? (
                    <div className="hk-empty-state">
                        <ClipboardList size={42} />

                        <strong>
                            No housekeeping tasks found
                        </strong>

                        <p>
                            Try changing your filters or
                            creating a new cleaning task.
                        </p>

                        <button
                            type="button"
                            className="hk-btn hk-btn-outline"
                            onClick={resetFilters}
                        >
                            Clear Filters
                        </button>
                    </div>
                ) : view === "card" ? (
                    <div className="hk-task-grid">
                        {tasks.map(renderTaskCard)}
                    </div>
                ) : view === "kanban" ? (
                    renderKanban()
                ) : (
                    renderTable()
                )}

                {/* Pagination */}

                <div className="hk-pagination">
                    <span>
                        Showing{" "}
                        {count
                            ? (page - 1) * pageSize + 1
                            : 0}
                        {" – "}
                        {Math.min(
                            page * pageSize,
                            count
                        )}
                        {" of "}
                        {count}
                    </span>

                    <div className="hk-pagination-controls">
                        <select
                            aria-label="Tasks per page"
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
                                        {size} / page
                                    </option>
                                )
                            )}
                        </select>

                        <button
                            type="button"
                            className="hk-icon-button"
                            disabled={
                                page === 1 || loading
                            }
                            onClick={() =>
                                setPage(
                                    (value) => value - 1
                                )
                            }
                            aria-label="Previous page"
                        >
                            <ChevronLeft size={18} />
                        </button>

                        <span>
                            {page} / {totalPages}
                        </span>

                        <button
                            type="button"
                            className="hk-icon-button"
                            disabled={
                                page >= totalPages ||
                                loading
                            }
                            onClick={() =>
                                setPage(
                                    (value) => value + 1
                                )
                            }
                            aria-label="Next page"
                        >
                            <ChevronRight size={18} />
                        </button>
                    </div>
                </div>
            </section>

            {/* Action modals */}

            {modal && (
                <Modal
                    title={MODAL_TITLES[modal]}
                    onClose={closeModal}
                    busy={busy}
                >
                    {selectedTask && (
                        <div className="hk-task-context">
                            <strong>
                                Room {selectedTask.room_number}
                            </strong>

                            <span>
                                {selectedTask.task_reference}
                            </span>

                            <HousekeepingStatus
                                value={selectedTask.status}
                            />
                        </div>
                    )}

                    {formError && (
                        <div
                            className="hk-alert hk-alert-error"
                            role="alert"
                        >
                            {formError}
                        </div>
                    )}

                    {busy && (
                        <p className="hk-muted">
                            Please wait...
                        </p>
                    )}

                    {!isReadOnlyModal &&
                        renderActionForm()}

                    {modal === "details" &&
                        !busy &&
                        !formError &&
                        renderTaskDetails()}

                    {modal === "room-history" &&
                        !busy &&
                        !formError &&
                        renderRoomHistory()}

                    {isReadOnlyModal && (
                        <div className="hk-modal-footer">
                            <button
                                type="button"
                                className="hk-btn hk-btn-outline"
                                disabled={busy}
                                onClick={closeModal}
                            >
                                Close
                            </button>
                        </div>
                    )}
                </Modal>
            )}
        </div>
    );
}
