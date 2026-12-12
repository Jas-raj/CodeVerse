
import {
    ArrowDown,
    Minus,
    ArrowUp,
    AlertTriangle,
} from "lucide-react";

import "../styles/housekeeping.css";

const PRIORITIES = {
    Low: {
        icon: ArrowDown,
        color: "low",
    },
    Normal: {
        icon: Minus,
        color: "normal",
    },
    High: {
        icon: ArrowUp,
        color: "high",
    },
    Urgent: {
        icon: AlertTriangle,
        color: "urgent",
    },
};

export default function TaskPriority({ priority }) {
    const config = PRIORITIES[priority] || PRIORITIES.Normal;
    const Icon = config.icon;

    return (
        <span className={`hk-priority hk-priority-${config.color}`}>
            <Icon size={14} />
            {priority || "Normal"}
        </span>
    );
}
