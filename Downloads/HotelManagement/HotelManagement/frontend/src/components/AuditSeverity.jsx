
import {
    Info,
    AlertTriangle,
    ShieldAlert,
    CircleAlert,
    CircleHelp,
} from "lucide-react";

import "../styles/audit.css";

const SEVERITY_CONFIG = {
    info: {
        icon: Info,
        color: "info",
    },

    low: {
        icon: Info,
        color: "info",
    },

    warning: {
        icon: AlertTriangle,
        color: "warning",
    },

    medium: {
        icon: AlertTriangle,
        color: "warning",
    },

    high: {
        icon: CircleAlert,
        color: "high",
    },

    error: {
        icon: CircleAlert,
        color: "high",
    },

    critical: {
        icon: ShieldAlert,
        color: "critical",
    },
};

export default function AuditSeverity({
    severity,
}) {
    const key = String(
        severity || ""
    ).trim().toLowerCase();

    const config = SEVERITY_CONFIG[key] || {
        icon: CircleHelp,
        color: "unknown",
    };

    const Icon = config.icon;

    return (
        <span
            className={
                `gs-audit-severity ${config.color}`
            }
        >
            <Icon size={14} />

            <span>
                {severity || "Unknown"}
            </span>
        </span>
    );
}
