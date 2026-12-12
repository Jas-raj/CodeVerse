
import {
    Building2,
    Users,
    Wallet,
    IndianRupee,
    Eye,
    Pencil,
    Trash2,
    ConciergeBell,
    Brush,
    Utensils,
    Car,
    Monitor,
    ShieldCheck,
    BriefcaseBusiness,
    AlertTriangle,
} from "lucide-react";

import "../styles/departments.css";

// ======================================================
// FORMAT CURRENCY
// ======================================================

export function formatDepartmentCurrency(value) {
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

// ======================================================
// DEPARTMENT ICON CONFIGURATION
// ======================================================

export function getDepartmentConfig(name) {
    const department = String(name || "")
        .trim()
        .toLowerCase();

    if (
        department.includes("housekeeping") ||
        department.includes("cleaning")
    ) {
        return {
            icon: Brush,
            color: "green",
        };
    }

    if (
        department.includes("front office") ||
        department.includes("reception") ||
        department.includes("guest service")
    ) {
        return {
            icon: ConciergeBell,
            color: "gold",
        };
    }

    if (
        department.includes("finance") ||
        department.includes("account")
    ) {
        return {
            icon: Wallet,
            color: "purple",
        };
    }

    if (
        department.includes("food") ||
        department.includes("beverage") ||
        department.includes("restaurant") ||
        department.includes("kitchen")
    ) {
        return {
            icon: Utensils,
            color: "orange",
        };
    }

    if (
        department.includes("transport") ||
        department.includes("driver")
    ) {
        return {
            icon: Car,
            color: "blue",
        };
    }

    if (
        department === "it" ||
        department.startsWith("it ") ||
        department.includes("technology") ||
        department.includes("technical")
    ) {
        return {
            icon: Monitor,
            color: "blue",
        };
    }

    if (department.includes("security")) {
        return {
            icon: ShieldCheck,
            color: "rose",
        };
    }

    if (
        department.includes("human resource") ||
        department === "hr"
    ) {
        return {
            icon: Users,
            color: "purple",
        };
    }

    if (
        department.includes("administration") ||
        department.includes("management")
    ) {
        return {
            icon: BriefcaseBusiness,
            color: "navy",
        };
    }

    return {
        icon: Building2,
        color: "navy",
    };
}

// ======================================================
// DEPARTMENT ICON
// ======================================================

export function DepartmentIcon({
    name,
    large = false,
}) {
    const config = getDepartmentConfig(name);

    const Icon = config.icon;

    return (
        <div
            className={[
                "gs-department-icon",
                `gs-department-icon-${config.color}`,
                large
                    ? "gs-department-icon-large"
                    : "",
            ]
                .filter(Boolean)
                .join(" ")}
            aria-hidden="true"
        >
            <Icon size={large ? 30 : 22} />
        </div>
    );
}

// ======================================================
// DEPARTMENT BUDGET CALCULATIONS
// ======================================================

export function calculateDepartmentBudget(
    budget,
    salaryExpenses,
    budgetPeriod = null
) {
    const allocatedBudget = Number(budget);

    const validBudget =
        budget !== null &&
        budget !== undefined &&
        budget !== "" &&
        Number.isFinite(allocatedBudget) &&
        allocatedBudget >= 0;

    const validSalary =
        salaryExpenses !== null &&
        salaryExpenses !== undefined &&
        salaryExpenses !== "" &&
        Number.isFinite(Number(salaryExpenses)) &&
        Number(salaryExpenses) >= 0;

    const monthlySalary = validSalary
        ? Number(salaryExpenses)
        : null;

    const validPeriod =
        budgetPeriod === "monthly" ||
        budgetPeriod === "annual";

    const comparable =
        validBudget &&
        validSalary &&
        validPeriod;

    const estimatedExpenses = comparable
        ? budgetPeriod === "annual"
            ? monthlySalary * 12
            : monthlySalary
        : null;

    const remainingBudget = comparable
        ? allocatedBudget - estimatedExpenses
        : null;

    const utilization =
        comparable && allocatedBudget > 0
            ? (estimatedExpenses / allocatedBudget) * 100
            : null;

    const overBudget =
        comparable &&
        estimatedExpenses > allocatedBudget;

    let status = "unknown";

    if (comparable) {
        if (overBudget) {
            status = "over-budget";
        } else if (allocatedBudget === 0) {
            status = "no-budget";
        } else if (utilization >= 85) {
            status = "warning";
        } else {
            status = "healthy";
        }
    }

    return {
        allocatedBudget: validBudget
            ? allocatedBudget
            : null,

        monthlySalary,
        estimatedExpenses,
        remainingBudget,
        utilization,
        overBudget,
        comparable,
        status,

        progress:
            utilization !== null
                ? Math.min(
                    100,
                    Math.max(0, utilization)
                )
                : overBudget
                    ? 100
                    : 0,
    };
}

// ======================================================
// BUDGET UTILIZATION COMPONENT
// ======================================================

export function DepartmentBudgetProgress({
    budget,
    salaryExpenses,
    budgetPeriod = null,
}) {
    const financials = calculateDepartmentBudget(
        budget,
        salaryExpenses,
        budgetPeriod
    );

    if (!financials.comparable) {
        return (
            <div className="gs-department-budget-unavailable">
                <span>Budget utilization</span>

                <small>
                    {salaryExpenses == null
                        ? "Salary data unavailable"
                        : "Confirm the budget period"}
                </small>
            </div>
        );
    }

    return (
        <div className="gs-department-utilization">

            <div className="gs-department-utilization-header">

                <span>
                    Budget utilization
                </span>

                <strong
                    className={
                        `gs-department-budget-text-${financials.status}`
                    }
                >
                    {financials.utilization !== null
                        ? `${financials.utilization.toFixed(1)}%`
                        : "N/A"}
                </strong>

            </div>

            <div
                className="gs-department-progress"
                role="progressbar"
                aria-label="Budget utilization"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={
                    financials.utilization !== null
                        ? financials.progress
                        : undefined
                }
                aria-valuetext={
                    financials.utilization !== null
                        ? `${financials.utilization.toFixed(1)} percent`
                        : "No allocated budget"
                }
            >
                <div
                    className={
                        `gs-department-progress-fill gs-department-progress-${financials.status}`
                    }
                    style={{
                        width: `${financials.progress}%`,
                    }}
                />
            </div>

            {financials.overBudget ? (
                <div className="gs-department-budget-warning">

                    <AlertTriangle size={14} />

                    <span>
                        Estimated salary expenses exceed
                        the allocated budget.
                    </span>

                </div>
            ) : financials.status === "no-budget" ? (
                <small className="gs-department-muted">
                    No budget allocated
                </small>
            ) : financials.status === "warning" ? (
                <small className="gs-department-budget-text-warning">
                    Approaching allocated budget
                </small>
            ) : (
                <small className="gs-department-budget-text-healthy">
                    Within allocated budget
                </small>
            )}

        </div>
    );
}

// ======================================================
// MAIN DEPARTMENT CARD
// ======================================================

export default function DepartmentCard({
    department,
    employeeCount = null,
    salaryExpenses = null,
    budgetPeriod = null,
    canManage = false,
    disabled = false,
    onView,
    onEdit,
    onDelete,
}) {
    if (!department) {
        return null;
    }

    const financials = calculateDepartmentBudget(
        department.budget,
        salaryExpenses,
        budgetPeriod
    );

    return (
        <article
            className={[
                "gs-department-card",
                financials.overBudget
                    ? "gs-department-card-over-budget"
                    : "",
            ]
                .filter(Boolean)
                .join(" ")}
        >

            {/* ==========================================
                DEPARTMENT HEADER
            ========================================== */}

            <div className="gs-department-card-header">

                <DepartmentIcon
                    name={department.name}
                    large
                />

                <div className="gs-department-card-heading">

                    <span className="gs-department-reference">
                        DEPT #{department.id}
                    </span>

                    <h3>
                        {department.name}
                    </h3>

                    <div className="gs-department-employee-count">

                        <Users size={14} />

                        <span>
                            {employeeCount == null
                                ? "Staff data unavailable"
                                : `${employeeCount} ${
                                    employeeCount === 1
                                        ? "employee"
                                        : "employees"
                                }`}
                        </span>

                    </div>

                </div>

            </div>

            {/* ==========================================
                DEPARTMENT DESCRIPTION
            ========================================== */}

            <div className="gs-department-card-description">

                <p>
                    {department.description ||
                        "No department description provided."}
                </p>

            </div>

            {/* ==========================================
                ALLOCATED BUDGET
            ========================================== */}

            <div className="gs-department-budget-panel">

                <div className="gs-department-budget-icon">
                    <Wallet size={23} />
                </div>

                <div className="gs-department-budget-content">

                    <span>
                        Allocated Budget
                    </span>

                    <strong>
                        {formatDepartmentCurrency(
                            department.budget
                        )}
                    </strong>

                    <small>
                        {budgetPeriod === "monthly"
                            ? "Monthly allocation"
                            : budgetPeriod === "annual"
                                ? "Annual allocation"
                                : "Budget period unspecified"}
                    </small>

                </div>

            </div>

            {/* ==========================================
                FINANCIAL INFORMATION
            ========================================== */}

            <div className="gs-department-financial-details">

                <div className="gs-department-financial-row">

                    <div className="gs-department-financial-label">

                        <IndianRupee size={16} />

                        <span>
                            Combined staff salaries
                        </span>

                    </div>

                    <strong>
                        {formatDepartmentCurrency(
                            financials.monthlySalary
                        )}
                    </strong>

                </div>

                {financials.comparable && (
                    <>
                        <div className="gs-department-financial-row">

                            <span>
                                Estimated {
                                    budgetPeriod === "annual"
                                        ? "annual"
                                        : "monthly"
                                } salaries
                            </span>

                            <strong>
                                {formatDepartmentCurrency(
                                    financials.estimatedExpenses
                                )}
                            </strong>

                        </div>

                        <div className="gs-department-financial-row">

                            <span>
                                Budget after salaries
                            </span>

                            <strong
                                className={
                                    financials.remainingBudget < 0
                                        ? "gs-department-negative"
                                        : "gs-department-positive"
                                }
                            >
                                {formatDepartmentCurrency(
                                    financials.remainingBudget
                                )}
                            </strong>

                        </div>
                    </>
                )}

            </div>

            {/* ==========================================
                BUDGET UTILIZATION
            ========================================== */}

            <DepartmentBudgetProgress
                budget={department.budget}
                salaryExpenses={salaryExpenses}
                budgetPeriod={budgetPeriod}
            />

            {/* ==========================================
                CARD ACTIONS
            ========================================== */}

            <div className="gs-department-card-actions">

                <button
                    type="button"
                    className="gs-department-view-button"
                    disabled={disabled || !onView}
                    onClick={() => onView?.(department)}
                >
                    <Eye size={16} />

                    View Details
                </button>

                {canManage && (
                    <>
                        <button
                            type="button"
                            className="gs-department-action-button gs-department-edit-button"
                            title="Edit department"
                            aria-label={`Edit ${department.name}`}
                            disabled={disabled || !onEdit}
                            onClick={() => onEdit?.(department)}
                        >
                            <Pencil size={17} />
                        </button>

                        <button
                            type="button"
                            className="gs-department-action-button gs-department-delete-button"
                            title="Delete department"
                            aria-label={`Delete ${department.name}`}
                            disabled={disabled || !onDelete}
                            onClick={() => onDelete?.(department)}
                        >
                            <Trash2 size={17} />
                        </button>
                    </>
                )}

            </div>

        </article>
    );
}
