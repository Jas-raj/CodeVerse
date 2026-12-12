
import {
    BedDouble,
    CalendarClock,
    UserRound,
    ClipboardList,
    AlertTriangle,
    History,
} from "lucide-react";

import HousekeepingStatus from "./HousekeepingStatus";
import TaskPriority from "./TaskPriority";

import "../styles/housekeeping.css";

const ROOM_IMAGES = {
    Single: "/images/single-room.jpg",
    Double: "/images/double-room.jpg",
    Deluxe: "/images/deluxe-room.jpg",
    Suite: "/images/suite-room.jpg",
};

function formatDate(value) {
    if (!value) return "No due date";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Not available";
    }

    return date.toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
    });
}

function getInitials(name) {
    if (!name) return "?";

    return name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word.charAt(0).toUpperCase())
        .join("");
}

export default function HousekeepingCard({
    task,
    actions,
    onRoomHistory,
}) {
    const image = ROOM_IMAGES[task.room_type];
    const employee = task.assigned_to_name;

    return (
        <article
            className={
                `hk-task-card ${
                    task.is_overdue ? "hk-task-overdue" : ""
                }`
            }
        >
            {/* Room photograph */}

            <div className="hk-task-image">
                {image ? (
                    <img
                        src={image}
                        alt={`${task.room_type} room illustration`}
                        loading="lazy"
                        onError={(event) => {
                            event.currentTarget.style.display = "none";
                        }}
                    />
                ) : (
                    <div className="hk-task-image-placeholder">
                        <BedDouble size={40} />
                    </div>
                )}

                <div className="hk-task-image-overlay" />

                <div className="hk-task-room-label">
                    <BedDouble size={17} />
                    Room {task.room_number}
                </div>

                <div className="hk-task-image-priority">
                    <TaskPriority priority={task.priority} />
                </div>

                {task.is_overdue && (
                    <div className="hk-task-overdue-label">
                        <AlertTriangle size={14} />
                        Overdue
                    </div>
                )}
            </div>

            {/* Task information */}

            <div className="hk-task-card-content">
                <div className="hk-task-card-heading">
                    <div>
                        <h3>{task.task_type}</h3>
                        <p>{task.room_type || "Room"}</p>
                    </div>

                    <HousekeepingStatus
                        value={task.room_cleaning_status}
                    />
                </div>

                <div
                    className="hk-task-reference"
                    title={task.task_reference}
                >
                    <ClipboardList size={15} />
                    <span>{task.task_reference}</span>
                </div>

                <div className="hk-task-status-row">
                    <span>Task Status</span>

                    <HousekeepingStatus value={task.status} />
                </div>

                {/* Assigned employee */}

                <div className="hk-task-employee">
                    <div className="hk-task-avatar">
                        {employee ? (
                            getInitials(employee)
                        ) : (
                            <UserRound size={19} />
                        )}
                    </div>

                    <div className="hk-task-employee-info">
                        <span>Assigned Employee</span>

                        <strong>
                            {employee || "Unassigned"}
                        </strong>
                    </div>
                </div>

                {/* Due date */}

                <div
                    className={
                        `hk-task-due ${
                            task.is_overdue ? "hk-dirty-text" : ""
                        }`
                    }
                >
                    <CalendarClock size={17} />

                    <div>
                        <span>Due Date</span>
                        <strong>{formatDate(task.due_at)}</strong>
                    </div>
                </div>

                {/* Room cleaning history */}

                <button
                    type="button"
                    className="hk-task-history-button"
                    onClick={() => onRoomHistory(task)}
                >
                    <History size={15} />
                    Room Cleaning History
                </button>

                {/* Permission-controlled actions */}

                <div className="hk-task-card-actions">
                    {actions}
                </div>
            </div>
        </article>
    );
}
