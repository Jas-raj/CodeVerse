
import {
    CheckCircle,
    CarFront,
    Moon,
    CircleHelp,
} from "lucide-react";

import "../styles/drivers.css";


// ======================================================
// DRIVER STATUS CONFIGURATION
// ======================================================

export const DRIVER_STATUS_CONFIG = {

    Available: {
        label: "Available",
        className: "available",
        icon: CheckCircle,
        description: "Ready for guest transportation",
        color: "#16a34a",
    },

    Busy: {
        label: "Busy",
        className: "busy",
        icon: CarFront,
        description: "Currently occupied",
        color: "#d97706",
    },

    "Off Duty": {
        label: "Off Duty",
        className: "off-duty",
        icon: Moon,
        description: "Not available for service",
        color: "#64748b",
    },

};


// ======================================================
// STATUS OPTIONS
// ======================================================

export const DRIVER_STATUS_OPTIONS = [
    "Available",
    "Busy",
    "Off Duty",
];


// ======================================================
// FALLBACK CONFIGURATION
// ======================================================

const UNKNOWN_STATUS = {
    label: "Unknown",
    className: "unknown",
    icon: CircleHelp,
    description: "Unrecognized driver status",
    color: "#94a3b8",
};


// ======================================================
// GET STATUS CONFIGURATION
// ======================================================

export function getDriverStatusConfig(value) {

    const normalizedValue = String(value ?? "")
        .trim()
        .toLowerCase();

    const matchedStatus = DRIVER_STATUS_OPTIONS.find(
        (status) =>
            status.toLowerCase() === normalizedValue
    );

    return matchedStatus
        ? DRIVER_STATUS_CONFIG[matchedStatus]
        : UNKNOWN_STATUS;

}


// ======================================================
// DRIVER STATUS BADGE
// ======================================================

export default function DriverStatus({
    value,
    showIcon = true,
    size = "normal",
}) {

    const config = getDriverStatusConfig(value);

    const Icon = config.icon;

    const badgeSize =
        size === "small" ? "small" : "normal";

    return (

        <span
            className={[
                "gs-driver-status",
                `gs-driver-status-${config.className}`,
                `gs-driver-status-${badgeSize}`,
            ].join(" ")}
            title={config.description}
        >

            {showIcon && (
                <Icon
                    size={badgeSize === "small" ? 13 : 15}
                    strokeWidth={2}
                    aria-hidden="true"
                />
            )}

            <span>
                {config.label}
            </span>

        </span>

    );

}
