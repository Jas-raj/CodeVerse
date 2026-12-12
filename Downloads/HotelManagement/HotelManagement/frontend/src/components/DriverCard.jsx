
import {
    CarFront,
    Phone,
    MapPin,
    Eye,
    Pencil,
    Trash2,
    UserRound,
} from "lucide-react";

import DriverStatus from "./DriverStatus";

import "../styles/drivers.css";


// ======================================================
// GET DRIVER INITIALS
// ======================================================

export function getDriverInitials(name) {

    return String(name || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word.charAt(0))
        .join("")
        .toUpperCase() || "?";

}


// ======================================================
// FORMAT DRIVER REFERENCE
// ======================================================

export function formatDriverReference(id) {

    if (id === null || id === undefined) {
        return "DRV #—";
    }

    return `DRV #${String(id).padStart(3, "0")}`;

}


// ======================================================
// FORMAT VEHICLE NAME
// ======================================================

export function formatVehicleName(driver) {

    const company = String(
        driver?.car_company || ""
    ).trim();

    const model = String(
        driver?.car_model || ""
    ).trim();

    if (
        company &&
        model.toLowerCase().startsWith(
            `${company.toLowerCase()} `
        )
    ) {
        return model;
    }

    return [company, model]
        .filter(Boolean)
        .join(" ") || "Vehicle not specified";

}


// ======================================================
// DRIVER AVATAR
// ======================================================

export function DriverAvatar({
    name,
    size = "normal",
}) {

    const avatarSize = [
        "small",
        "normal",
        "large",
    ].includes(size)
        ? size
        : "normal";

    return (

        <div
            className={
                `gs-driver-avatar gs-driver-avatar-${avatarSize}`
            }
            aria-hidden="true"
        >

            {String(name || "").trim() ? (

                getDriverInitials(name)

            ) : (

                <UserRound
                    size={avatarSize === "large" ? 30 : 20}
                />

            )}

        </div>

    );

}


// ======================================================
// VEHICLE REGISTRATION PLATE
// ======================================================

export function VehicleNumber({
    value,
    compact = false,
}) {

    const registration = String(value || "")
        .trim()
        .toUpperCase();

    return (

        <div
            className={[
                "gs-driver-vehicle-number",
                compact
                    ? "gs-driver-vehicle-number-compact"
                    : "",
            ].filter(Boolean).join(" ")}
            title={registration || "Registration unavailable"}
        >

            <span className="gs-driver-plate-indicator">
                IND
            </span>

            <span className="gs-driver-plate-text">

                {registration || "Not registered"}

            </span>

        </div>

    );

}


// ======================================================
// VEHICLE INFORMATION
// ======================================================

export function DriverVehicle({
    driver,
}) {

    return (

        <div className="gs-driver-vehicle">

            <div className="gs-driver-vehicle-heading">

                <div className="gs-driver-vehicle-icon">

                    <CarFront
                        size={32}
                        strokeWidth={1.6}
                        aria-hidden="true"
                    />

                </div>

                <div className="gs-driver-vehicle-info">

                    <span className="gs-driver-vehicle-label">

                        Assigned Vehicle

                    </span>

                    <h3>

                        {formatVehicleName(driver)}

                    </h3>

                </div>

            </div>

            <VehicleNumber
                value={driver.vehicle_number}
            />

        </div>

    );

}


// ======================================================
// DRIVER INFORMATION ITEM
// ======================================================

function DriverInformation({
    icon: Icon,
    label,
    value,
}) {

    return (

        <div className="gs-driver-information-item">

            <div className="gs-driver-information-icon">

                <Icon
                    size={18}
                    strokeWidth={1.8}
                    aria-hidden="true"
                />

            </div>

            <div className="gs-driver-information-content">

                <span>{label}</span>

                <strong title={String(value || "")}>

                    {value || "Not specified"}

                </strong>

            </div>

        </div>

    );

}


// ======================================================
// MAIN DRIVER CARD
// ======================================================

export default function DriverCard({

    driver,

    canManage = false,

    disabled = false,

    onView,

    onEdit,

    onDelete,

}) {

    if (!driver) {
        return null;
    }

    const driverName =
        driver.name || "Unnamed Driver";

    const driverAge =
        driver.age !== null &&
        driver.age !== undefined &&
        driver.age !== ""
            ? `${driver.age} years`
            : null;

    const personalDetails = [
        "Hotel Driver",
        driverAge,
        driver.gender,
    ].filter(Boolean).join(" · ");


    return (

        <article className="gs-driver-card">

            {/* ==========================================
                DRIVER PROFILE
            ========================================== */}

            <div className="gs-driver-card-header">

                <div className="gs-driver-card-profile">

                    <DriverAvatar
                        name={driver.name}
                    />

                    <div className="gs-driver-card-profile-info">

                        <h3 title={driverName}>

                            {driverName}

                        </h3>

                        <p>

                            {personalDetails}

                        </p>

                        <span className="gs-driver-reference">

                            {formatDriverReference(driver.id)}

                        </span>

                    </div>

                </div>

                <DriverStatus
                    value={driver.status}
                    size="small"
                />

            </div>


            {/* ==========================================
                VEHICLE DETAILS
            ========================================== */}

            <DriverVehicle
                driver={driver}
            />


            {/* ==========================================
                CONTACT AND LOCATION
            ========================================== */}

            <div className="gs-driver-card-information">

                <DriverInformation
                    icon={Phone}
                    label="Contact Number"
                    value={driver.phone}
                />

                <DriverInformation
                    icon={MapPin}
                    label="Current Location"
                    value={driver.location}
                />

            </div>


            {/* ==========================================
                ACTION BUTTONS
            ========================================== */}

            <div className="gs-driver-card-actions">

                {/* VIEW — ADMINISTRATOR AND RECEPTIONIST */}

                {typeof onView === "function" && (

                    <button
                        type="button"
                        className="gs-driver-card-view-button"
                        onClick={() => onView(driver)}
                        aria-label={`View ${driverName}`}
                    >

                        <Eye size={17} />

                        View Details

                    </button>

                )}


                {/* EDIT — ADMINISTRATOR ONLY */}

                {canManage &&
                    typeof onEdit === "function" && (

                    <button
                        type="button"
                        className="gs-driver-action-button gs-driver-edit-button"
                        title="Edit driver"
                        aria-label={`Edit ${driverName}`}
                        disabled={disabled}
                        onClick={() => onEdit(driver)}
                    >

                        <Pencil size={17} />

                    </button>

                )}


                {/* DELETE — ADMINISTRATOR ONLY */}

                {canManage &&
                    typeof onDelete === "function" && (

                    <button
                        type="button"
                        className="gs-driver-action-button gs-driver-delete-button"
                        title="Delete driver"
                        aria-label={`Delete ${driverName}`}
                        disabled={disabled}
                        onClick={() => onDelete(driver)}
                    >

                        <Trash2 size={17} />

                    </button>

                )}

            </div>

        </article>

    );

}
