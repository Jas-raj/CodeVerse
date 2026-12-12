
import {
    UserRound,
    Mail,
    Phone,
    Building2,
    CalendarDays,
    Wallet,
    Eye,
    Pencil,
    Trash2,
} from "lucide-react";

import "../styles/employees.css";

// ======================================================
// HELPER FUNCTIONS
// ======================================================

export function getEmployeeInitials(name) {
    return (
        String(name || "")
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((word) => word[0])
            .join("")
            .toUpperCase() || "?"
    );
}

export function formatEmployeeCurrency(value) {
    if (
        value === null ||
        value === undefined ||
        value === ""
    ) {
        return "—";
    }

    const amount = Number(value);

    if (!Number.isFinite(amount)) {
        return "—";
    }

    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
    }).format(amount);
}

export function formatEmployeeDate(value) {
    if (!value) {
        return "—";
    }

    const date = new Date(
        String(value).length === 10
            ? `${value}T00:00:00`
            : value
    );

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

// ======================================================
// AVATAR COLORS
// ======================================================

const AVATAR_COLORS = [
    "navy",
    "gold",
    "green",
    "purple",
    "blue",
    "rose",
];

export function getEmployeeAvatarColor(name) {
    const text = String(name || "");

    const hash = Array.from(text).reduce(
        (total, character) =>
            total + character.codePointAt(0),
        0
    );

    return AVATAR_COLORS[
        hash % AVATAR_COLORS.length
    ];
}

// ======================================================
// EMPLOYEE AVATAR
// ======================================================

export function EmployeeAvatar({
    name,
    large = false,
}) {
    const color =
        getEmployeeAvatarColor(name);

    return (
        <div
            className={[
                "gs-employee-avatar",
                `gs-employee-avatar-${color}`,
                large
                    ? "gs-employee-avatar-large"
                    : "",
            ]
                .filter(Boolean)
                .join(" ")}
            aria-hidden="true"
        >
            {name ? (
                getEmployeeInitials(name)
            ) : (
                <UserRound size={24} />
            )}
        </div>
    );
}

// ======================================================
// EMPLOYEE CARD
// ======================================================

export default function EmployeeCard({
    employee,
    departmentName,
    onView,
    onEdit,
    onDelete,
    canManage = false,
    disabled = false,
}) {
    if (!employee) {
        return null;
    }

    const department =
        departmentName ||
        employee.department_name ||
        "Unknown Department";

    return (
        <article className="gs-employee-card">

            {/* Decorative card header */}

            <div className="gs-employee-card-banner">
                <div className="gs-employee-banner-decoration" />

                <span className="gs-employee-id">
                    EMP #{employee.id}
                </span>

                <Building2
                    size={25}
                    className="gs-employee-banner-icon"
                />
            </div>

            {/* Employee identity */}

            <div className="gs-employee-card-profile">

                <EmployeeAvatar
                    name={employee.name}
                    large
                />

                <h3>
                    {employee.name || "Unnamed Employee"}
                </h3>

                <p>
                    {employee.job_title || "Not specified"}
                </p>

                <span className="gs-employee-department">
                    <Building2 size={13} />

                    {department}
                </span>

            </div>

            {/* Contact information */}

            <div className="gs-employee-card-details">

                <div className="gs-employee-info-row">
                    <div className="gs-employee-info-icon">
                        <Mail size={17} />
                    </div>

                    <div className="gs-employee-info-content">
                        <span>Email Address</span>

                        <strong title={employee.email}>
                            {employee.email || "Not provided"}
                        </strong>
                    </div>
                </div>

                <div className="gs-employee-info-row">
                    <div className="gs-employee-info-icon">
                        <Phone size={17} />
                    </div>

                    <div className="gs-employee-info-content">
                        <span>Phone Number</span>

                        <strong>
                            {employee.phone || "Not provided"}
                        </strong>
                    </div>
                </div>

                <div className="gs-employee-info-row">
                    <div className="gs-employee-info-icon">
                        <CalendarDays size={17} />
                    </div>

                    <div className="gs-employee-info-content">
                        <span>Joining Date</span>

                        <strong>
                            {formatEmployeeDate(
                                employee.joining_date
                            )}
                        </strong>
                    </div>
                </div>

            </div>

            {/* Salary information */}

            <div className="gs-employee-salary-panel">
                <div className="gs-employee-salary-icon">
                    <Wallet size={21} />
                </div>

                <div>
                    <span>Salary</span>

                    <strong>
                        {formatEmployeeCurrency(
                            employee.salary
                        )}
                    </strong>
                </div>
            </div>

            {/* Card actions */}

            <div className="gs-employee-card-actions">

                <button
                    type="button"
                    className="gs-employee-view-button"
                    onClick={() => onView?.(employee)}
                    disabled={disabled || !onView}
                >
                    <Eye size={16} />

                    View Profile
                </button>

                {canManage && (
                    <>
                        <button
                            type="button"
                            className="gs-employee-icon-button gs-employee-edit-button"
                            title="Edit employee"
                            aria-label={
                                `Edit ${employee.name}`
                            }
                            disabled={disabled || !onEdit}
                            onClick={() =>
                                onEdit?.(employee)
                            }
                        >
                            <Pencil size={17} />
                        </button>

                        <button
                            type="button"
                            className="gs-employee-icon-button gs-employee-delete-button"
                            title="Delete employee"
                            aria-label={
                                `Delete ${employee.name}`
                            }
                            disabled={disabled || !onDelete}
                            onClick={() =>
                                onDelete?.(employee)
                            }
                        >
                            <Trash2 size={17} />
                        </button>
                    </>
                )}

            </div>

        </article>
    );
}
