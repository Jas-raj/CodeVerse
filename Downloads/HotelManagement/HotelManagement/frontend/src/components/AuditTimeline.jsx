
import {
    Activity,
    ShieldCheck,
    CalendarDays,
    Wallet,
    BedDouble,
    Users,
    UserRound,
    Building2,
    Car,
    ClipboardCheck,
    LogIn,
    FileText,
    Clock,
    ChevronRight,
} from "lucide-react";

import AuditSeverity from "./AuditSeverity";
import AuditStatus from "./AuditStatus";

import "../styles/audit.css";

const MODULE_CONFIG = {
    authentication: {
        icon: LogIn,
        color: "blue",
    },

    accounts: {
        icon: LogIn,
        color: "blue",
    },

    security: {
        icon: ShieldCheck,
        color: "red",
    },

    bookings: {
        icon: CalendarDays,
        color: "purple",
    },

    payments: {
        icon: Wallet,
        color: "green",
    },

    rooms: {
        icon: BedDouble,
        color: "gold",
    },

    customers: {
        icon: Users,
        color: "blue",
    },

    employees: {
        icon: UserRound,
        color: "purple",
    },

    departments: {
        icon: Building2,
        color: "gold",
    },

    drivers: {
        icon: Car,
        color: "blue",
    },

    housekeeping: {
        icon: ClipboardCheck,
        color: "green",
    },

    reports: {
        icon: FileText,
        color: "gold",
    },
};

function getModuleConfig(module) {
    const key = String(
        module || ""
    ).trim().toLowerCase();

    return MODULE_CONFIG[key] || {
        icon: Activity,
        color: "gold",
    };
}

export function formatAuditDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function relativeTime(value) {
    if (!value) return "Unknown time";

    const timestamp = new Date(value).getTime();

    if (!Number.isFinite(timestamp)) {
        return "Unknown time";
    }

    const seconds = Math.floor(
        (Date.now() - timestamp) / 1000
    );

    if (seconds < 0) {
        return formatAuditDate(value);
    }

    if (seconds < 60) {
        return "Just now";
    }

    const minutes = Math.floor(seconds / 60);

    if (minutes < 60) {
        return `${minutes} min ago`;
    }

    const hours = Math.floor(minutes / 60);

    if (hours < 24) {
        return `${hours} hr ago`;
    }

    const days = Math.floor(hours / 24);

    if (days < 7) {
        return `${days} day${days === 1 ? "" : "s"} ago`;
    }

    return formatAuditDate(value);
}

export default function AuditTimeline({
    events = [],
    loading = false,
    onView,
    limit = 6,
}) {
    const visibleEvents = Array.isArray(events)
        ? events.slice(0, limit)
        : [];

    return (
        <section className="gs-audit-timeline">

            <div className="gs-audit-timeline-header">
                <div>
                    <h3>Recent Activity</h3>

                    <p>
                        Latest recorded system events
                    </p>
                </div>

                <Activity size={22} />
            </div>

            {loading ? (
                <div className="gs-audit-empty">
                    Loading recent activity...
                </div>
            ) : visibleEvents.length === 0 ? (
                <div className="gs-audit-empty">
                    <Clock size={30} />

                    <p>No recent activity found.</p>
                </div>
            ) : (
                <div className="gs-audit-timeline-list">

                    {visibleEvents.map((event) => {
                        const config =
                            getModuleConfig(
                                event.module
                            );

                        const Icon = config.icon;

                        return (
                            <article
                                className="gs-audit-timeline-item"
                                key={
                                    event.event_id ||
                                    event.id
                                }
                            >
                                <div
                                    className={
                                        `gs-audit-timeline-icon ${config.color}`
                                    }
                                >
                                    <Icon size={20} />
                                </div>

                                <div className="gs-audit-timeline-content">

                                    <strong>
                                        {event.description ||
                                            event.action ||
                                            "System event"}
                                    </strong>

                                    <div className="gs-audit-timeline-meta">
                                        <span>
                                            {event.actor_display ||
                                                event.actor_username ||
                                                "System"}
                                        </span>

                                        <span>·</span>

                                        <span>
                                            {event.module ||
                                                "General"}
                                        </span>

                                        <span>·</span>

                                        <time
                                            dateTime={
                                                event.created_at
                                            }
                                            title={
                                                formatAuditDate(
                                                    event.created_at
                                                )
                                            }
                                        >
                                            {relativeTime(
                                                event.created_at
                                            )}
                                        </time>
                                    </div>

                                    <div className="gs-audit-timeline-badges">
                                        <AuditSeverity
                                            severity={
                                                event.severity
                                            }
                                        />

                                        <AuditStatus
                                            status={
                                                event.status
                                            }
                                        />
                                    </div>
                                </div>

                                {onView && (
                                    <button
                                        type="button"
                                        className="gs-audit-timeline-view"
                                        aria-label="View event details"
                                        onClick={() =>
                                            onView(event)
                                        }
                                    >
                                        <ChevronRight
                                            size={20}
                                        />
                                    </button>
                                )}
                            </article>
                        );
                    })}

                </div>
            )}
        </section>
    );
}
