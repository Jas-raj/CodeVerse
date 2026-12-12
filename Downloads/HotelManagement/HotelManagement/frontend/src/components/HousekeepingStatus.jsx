
import {
    Clock,
    UserCheck,
    Brush,
    ClipboardCheck,
    CircleCheck,
    CircleX,
    AlertTriangle,
    CircleHelp,
} from "lucide-react";

import "../styles/housekeeping.css";

const STATUS_CONFIG = {
    Pending: {
        icon: Clock,
        color: "pending",
    },
    Assigned: {
        icon: UserCheck,
        color: "assigned",
    },
    "In Progress": {
        icon: Brush,
        color: "in-progress",
    },
    "Awaiting Inspection": {
        icon: ClipboardCheck,
        color: "awaiting-inspection",
    },
    Completed: {
        icon: CircleCheck,
        color: "completed",
    },
    Cancelled: {
        icon: CircleX,
        color: "cancelled",
    },
    Clean: {
        icon: CircleCheck,
        color: "clean",
    },
    Dirty: {
        icon: AlertTriangle,
        color: "dirty",
    },
    Passed: {
        icon: CircleCheck,
        color: "passed",
    },
    Failed: {
        icon: CircleX,
        color: "failed",
    },
    Available: {
        icon: CircleCheck,
        color: "available",
    },
    Busy: {
        icon: Clock,
        color: "busy",
    },
    Overdue: {
        icon: AlertTriangle,
        color: "overdue",
    },
};

export default function HousekeepingStatus({ value }) {
    const config = STATUS_CONFIG[value] || {
        icon: CircleHelp,
        color: "unknown",
    };

    const Icon = config.icon;

    return (
        <span className={`hk-badge hk-${config.color}`}>
            <Icon size={13} />
            {value || "Unknown"}
        </span>
    );
}
