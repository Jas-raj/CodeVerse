import {
    ArrowDownLeft,
    ArrowUpRight,
    CircleHelp,
} from "lucide-react";

import "../styles/payments.css";

export default function TransactionStatus({ type }) {
    const config = {
        Payment: {
            icon: ArrowDownLeft,
            className: "payment",
        },
        Refund: {
            icon: ArrowUpRight,
            className: "refund",
        },
    };

    const status = config[type] || {
        icon: CircleHelp,
        className: "unknown",
    };

    const Icon = status.icon;

    return (
        <span
            className={
                `gs-transaction-status ${status.className}`
            }
        >
            <Icon size={14} />
            {type || "Unknown"}
        </span>
    );
}