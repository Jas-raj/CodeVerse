
import {
    CircleCheck,
    CircleX,
    Clock,
    ShieldBan,
    CircleHelp,
} from "lucide-react";

import "../styles/audit.css";

const STATUS_CONFIG = {
    success: {
        icon: CircleCheck,
        color: "success",
    },

    successful: {
        icon: CircleCheck,
        color: "success",
    },

    failed: {
        icon: CircleX,
        color: "failed",
    },

    failure: {
        icon: CircleX,
        color: "failed",
    },

    error: {
        icon: CircleX,
        color: "failed",
    },

    denied: {
        icon: ShieldBan,
        color: "denied",
    },

    blocked: {
        icon: ShieldBan,
        color: "denied",
    },

    pending: {
        icon: Clock,
        color: "pending",
    },
};

export default function AuditStatus({
    status,
}) {
    const key = String(
        status || ""
    ).trim().toLowerCase();

    const config = STATUS_CONFIG[key] || {
        icon: CircleHelp,
        color: "unknown",
    };

    const Icon = config.icon;

    return (
        <span
            className={
                `gs-audit-status ${config.color}`
            }
        >
            <Icon size={14} />

            <span>
                {status || "Unknown"}
            </span>
        </span>
    );
}
