
import {
  CalendarClock,
  DoorOpen,
  CircleCheck,
  CircleX,
  Clock,
} from "lucide-react";

import "../styles/bookings.css";

const STATUS_CONFIG = {
  Reserved: {
    icon: CalendarClock,
    className: "reserved",
  },
  "Checked In": {
    icon: DoorOpen,
    className: "checked-in",
  },
  "Checked Out": {
    icon: CircleCheck,
    className: "checked-out",
  },
  Cancelled: {
    icon: CircleX,
    className: "cancelled",
  },
  Overdue: {
    icon: Clock,
    className: "overdue",
  },
};

export default function BookingStatus({
  status,
  isOverdue = false,
}) {
  const displayStatus = isOverdue ? "Overdue" : status;

  const config =
    STATUS_CONFIG[displayStatus] || {
      icon: CalendarClock,
      className: "unknown",
    };

  const Icon = config.icon;

  return (
    <span
      className={`gs-booking-status gs-booking-${config.className}`}
    >
      <Icon size={14} />
      {displayStatus}
    </span>
  );
}
