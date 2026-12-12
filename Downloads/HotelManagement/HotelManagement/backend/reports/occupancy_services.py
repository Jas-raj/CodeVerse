from collections import defaultdict
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.db.models import Count, Q
from django.utils import timezone

from bookings.models import Booking
from rooms.models import Room

from reports.services import (
    ZERO,
    ROOM_TYPES,
    money,
    percentage,
    validate_date_range,
    get_date_boundaries,
    get_booking_queryset,
    get_completed_booking_queryset,
)


# ======================================================
# CONSTANTS
# ======================================================

SECONDS_PER_DAY = Decimal("86400")

STAY_STATUSES = [
    "Checked In",
    "Checked Out",
]


# ======================================================
# UTILITY FUNCTIONS
# ======================================================

def safe_divide(numerator, denominator):

    numerator = Decimal(str(numerator))
    denominator = Decimal(str(denominator))

    if denominator <= ZERO:
        return None

    return money(
        numerator / denominator
    )


def duration_seconds(start, end):

    if not start or not end:
        return ZERO

    # Convert to UTC to calculate elapsed time correctly.

    from datetime import timezone as datetime_timezone

    start = start.astimezone(
        datetime_timezone.utc
    )

    end = end.astimezone(
        datetime_timezone.utc
    )

    seconds = Decimal(
        str((end - start).total_seconds())
    )

    return max(ZERO, seconds)


def duration_days(start, end):

    return (
        duration_seconds(start, end)
        / SECONDS_PER_DAY
    )


def get_overlap(start_a, end_a, start_b, end_b):

    overlap_start = max(
        start_a,
        start_b,
    )

    overlap_end = min(
        end_a,
        end_b,
    )

    if overlap_end <= overlap_start:
        return None

    return overlap_start, overlap_end


def get_day_boundaries(report_date):

    current_timezone = (
        timezone.get_current_timezone()
    )

    start = timezone.make_aware(
        datetime.combine(
            report_date,
            time.min,
        ),
        current_timezone,
    )

    end = timezone.make_aware(
        datetime.combine(
            report_date + timedelta(days=1),
            time.min,
        ),
        current_timezone,
    )

    return start, end


# ======================================================
# CURRENT ROOM INVENTORY
# ======================================================

def get_current_room_inventory():

    totals = Room.objects.aggregate(

        total_rooms=Count("id"),

        available_rooms=Count(
            "id",
            filter=Q(
                availability="Available"
            ),
        ),

        occupied_rooms=Count(
            "id",
            filter=Q(
                availability="Occupied"
            ),
        ),

        maintenance_rooms=Count(
            "id",
            filter=Q(
                availability="Maintenance"
            ),
        ),

        clean_rooms=Count(
            "id",
            filter=Q(
                cleaning_status="Clean"
            ),
        ),

        dirty_rooms=Count(
            "id",
            filter=Q(
                cleaning_status="Dirty"
            ),
        ),

        ready_rooms=Count(
            "id",
            filter=Q(
                availability="Available",
                cleaning_status="Clean",
            ),
        ),

        available_dirty_rooms=Count(
            "id",
            filter=Q(
                availability="Available",
                cleaning_status="Dirty",
            ),
        ),
    )

    operational_rooms = (
        totals["total_rooms"]
        - totals["maintenance_rooms"]
    )

    return {

        **totals,

        "operational_rooms": operational_rooms,

        "occupancy_rate": percentage(
            totals["occupied_rooms"],
            operational_rooms,
        ),

        "room_readiness_rate": percentage(
            totals["ready_rooms"],
            totals["available_rooms"],
        ),

        "maintenance_rate": percentage(
            totals["maintenance_rooms"],
            totals["total_rooms"],
        ),

        "scope": "current_room_inventory",
    }


# ======================================================
# ROOM TYPE INVENTORY
# ======================================================

def get_room_type_inventory():

    rows = Room.objects.values(
        "room_type"
    ).annotate(

        total_rooms=Count("id"),

        occupied_rooms=Count(
            "id",
            filter=Q(
                availability="Occupied"
            ),
        ),

        available_rooms=Count(
            "id",
            filter=Q(
                availability="Available"
            ),
        ),

        maintenance_rooms=Count(
            "id",
            filter=Q(
                availability="Maintenance"
            ),
        ),

        ready_rooms=Count(
            "id",
            filter=Q(
                availability="Available",
                cleaning_status="Clean",
            ),
        ),

        dirty_rooms=Count(
            "id",
            filter=Q(
                cleaning_status="Dirty"
            ),
        ),
    ).order_by(
        "room_type"
    )

    grouped_data = {
        row["room_type"]: row
        for row in rows
    }

    room_types = list(ROOM_TYPES)

    for room_type in grouped_data:

        if room_type not in room_types:
            room_types.append(room_type)

    results = []

    for room_type in room_types:

        row = grouped_data.get(
            room_type,
            {},
        )

        total_rooms = row.get(
            "total_rooms",
            0,
        )

        maintenance_rooms = row.get(
            "maintenance_rooms",
            0,
        )

        occupied_rooms = row.get(
            "occupied_rooms",
            0,
        )

        operational_rooms = (
            total_rooms
            - maintenance_rooms
        )

        results.append({

            "room_type": room_type,

            "total_rooms": total_rooms,

            "operational_rooms": operational_rooms,

            "available_rooms": row.get(
                "available_rooms",
                0,
            ),

            "occupied_rooms": occupied_rooms,

            "maintenance_rooms": maintenance_rooms,

            "ready_rooms": row.get(
                "ready_rooms",
                0,
            ),

            "dirty_rooms": row.get(
                "dirty_rooms",
                0,
            ),

            "occupancy_rate": percentage(
                occupied_rooms,
                operational_rooms,
            ),
        })

    return results


# ======================================================
# ACTUAL GUEST STAYS
# ======================================================

def get_actual_stay_queryset(
    start_date=None,
    end_date=None,
):

    period_start, period_end = get_date_boundaries(
        start_date,
        end_date,
    )

    effective_end = min(
        period_end,
        timezone.now(),
    )

    return Booking.objects.filter(

        status__in=STAY_STATUSES,

        actual_check_in__isnull=False,

        actual_check_in__lt=effective_end,

    ).filter(

        Q(
            status="Checked In"
        )

        |

        Q(
            status="Checked Out",
            actual_check_out__gt=period_start,
        )

    ).select_related(
        "room"
    ).order_by(
        "actual_check_in",
        "id",
    )


def get_actual_stay_interval(
    booking,
    now=None,
):

    now = now or timezone.now()

    start = booking.actual_check_in

    if not start:
        return None

    if booking.status == "Checked Out":

        end = booking.actual_check_out

        if not end:
            return None

    elif booking.status == "Checked In":

        end = now

    else:

        return None

    end = min(end, now)

    if end <= start:
        return None

    return start, end


# ======================================================
# ESTIMATED ROOM REVENUE ALLOCATION
# ======================================================

def get_allocated_room_revenue(
    booking,
    overlap_seconds,
    stay_seconds,
):

    if stay_seconds <= ZERO:
        return ZERO

    booking_value = Decimal(
        str(booking.total_amount)
    )

    if booking_value < ZERO:
        return ZERO

    if booking.status == "Checked Out":

        allocation_seconds = stay_seconds

    else:

        scheduled_seconds = duration_seconds(
            booking.check_in,
            booking.check_out,
        )

        allocation_seconds = max(
            scheduled_seconds,
            stay_seconds,
        )

    if allocation_seconds <= ZERO:
        return ZERO

    return (
        booking_value
        * overlap_seconds
        / allocation_seconds
    )


# ======================================================
# OCCUPANCY CALCULATION
# ======================================================

def empty_metrics():

    return {
        "occupied_room_nights": ZERO,
        "estimated_room_revenue": ZERO,
        "stay_ids": set(),
    }


def build_occupancy_dataset(
    start_date=None,
    end_date=None,
):

    start_date, end_date = validate_date_range(
        start_date,
        end_date,
    )

    now = timezone.now()

    period_start, period_end = get_date_boundaries(
        start_date,
        end_date,
    )

    effective_end = min(
        period_end,
        now,
    )

    inventory = get_current_room_inventory()

    room_type_inventory = (
        get_room_type_inventory()
    )

    daily_data = {}

    room_type_data = defaultdict(
        empty_metrics
    )

    current_date = start_date

    while current_date <= end_date:

        daily_data[current_date] = (
            empty_metrics()
        )

        current_date += timedelta(days=1)

    bookings = get_actual_stay_queryset(
        start_date,
        end_date,
    )

    invalid_stay_count = 0

    for booking in bookings:

        interval = get_actual_stay_interval(
            booking,
            now,
        )

        if not interval:

            invalid_stay_count += 1

            continue

        stay_start, stay_end = interval

        stay_seconds = duration_seconds(
            stay_start,
            stay_end,
        )

        period_overlap = get_overlap(
            stay_start,
            stay_end,
            period_start,
            effective_end,
        )

        if not period_overlap:
            continue

        overlap_start, overlap_end = (
            period_overlap
        )

        first_date = timezone.localtime(
            overlap_start
        ).date()

        last_date = timezone.localtime(
            overlap_end
        ).date()

        current_date = max(
            start_date,
            first_date,
        )

        last_date = min(
            end_date,
            last_date,
        )

        room_type = booking.room.room_type

        while current_date <= last_date:

            day_start, day_end = (
                get_day_boundaries(
                    current_date
                )
            )

            daily_overlap = get_overlap(
                overlap_start,
                overlap_end,
                day_start,
                day_end,
            )

            if daily_overlap:

                actual_start, actual_end = (
                    daily_overlap
                )

                occupied_seconds = (
                    duration_seconds(
                        actual_start,
                        actual_end,
                    )
                )

                occupied_nights = (
                    occupied_seconds
                    / SECONDS_PER_DAY
                )

                allocated_revenue = (
                    get_allocated_room_revenue(
                        booking,
                        occupied_seconds,
                        stay_seconds,
                    )
                )

                day_metrics = daily_data[
                    current_date
                ]

                day_metrics[
                    "occupied_room_nights"
                ] += occupied_nights

                day_metrics[
                    "estimated_room_revenue"
                ] += allocated_revenue

                day_metrics[
                    "stay_ids"
                ].add(
                    booking.id
                )

                type_metrics = room_type_data[
                    room_type
                ]

                type_metrics[
                    "occupied_room_nights"
                ] += occupied_nights

                type_metrics[
                    "estimated_room_revenue"
                ] += allocated_revenue

                type_metrics[
                    "stay_ids"
                ].add(
                    booking.id
                )

            current_date += timedelta(days=1)

    return {

        "start_date": start_date,

        "end_date": end_date,

        "generated_at": now,

        "effective_end": effective_end,

        "inventory": inventory,

        "room_type_inventory": (
            room_type_inventory
        ),

        "daily_data": daily_data,

        "room_type_data": room_type_data,

        "invalid_stay_count": invalid_stay_count,
    }


# ======================================================
# PERFORMANCE METRICS
# ======================================================

def calculate_performance_metrics(
    occupied_room_nights,
    available_room_nights,
    estimated_room_revenue,
):

    occupied_room_nights = Decimal(
        str(occupied_room_nights)
    )

    available_room_nights = Decimal(
        str(available_room_nights)
    )

    estimated_room_revenue = Decimal(
        str(estimated_room_revenue)
    )

    occupancy_rate = percentage(
        occupied_room_nights,
        available_room_nights,
    )

    adr = safe_divide(
        estimated_room_revenue,
        occupied_room_nights,
    )

    revpar = safe_divide(
        estimated_room_revenue,
        available_room_nights,
    )

    return {

        "available_room_nights": money(
            available_room_nights
        ),

        "occupied_room_nights": money(
            occupied_room_nights
        ),

        "unoccupied_room_nights": money(
            max(
                ZERO,
                available_room_nights
                - occupied_room_nights,
            )
        ),

        "occupancy_rate": occupancy_rate,

        "estimated_room_revenue": money(
            estimated_room_revenue
        ),

        "adr": adr,

        "revpar": revpar,

        "capacity_exceeded": (
            occupied_room_nights
            > available_room_nights
        ),
    }


# ======================================================
# HISTORICAL OCCUPANCY SUMMARY
# ======================================================

def get_historical_occupancy_summary(
    start_date=None,
    end_date=None,
    dataset=None,
):

    if dataset is None:

        dataset = build_occupancy_dataset(
            start_date,
            end_date,
        )

    period_start, _ = get_date_boundaries(
        dataset["start_date"],
        dataset["end_date"],
    )

    elapsed_days = duration_days(
        period_start,
        dataset["effective_end"],
    )

    # Historical room availability is unavailable.
    # Use current total room inventory as a proxy.

    total_rooms = dataset[
        "inventory"
    ]["total_rooms"]

    available_room_nights = (
        Decimal(total_rooms)
        * elapsed_days
    )

    occupied_room_nights = ZERO

    estimated_room_revenue = ZERO

    stay_ids = set()

    for metrics in dataset[
        "daily_data"
    ].values():

        occupied_room_nights += metrics[
            "occupied_room_nights"
        ]

        estimated_room_revenue += metrics[
            "estimated_room_revenue"
        ]

        stay_ids.update(
            metrics["stay_ids"]
        )

    return {

        **calculate_performance_metrics(
            occupied_room_nights,
            available_room_nights,
            estimated_room_revenue,
        ),

        "total_rooms_used_for_capacity": (
            total_rooms
        ),

        "elapsed_reporting_days": money(
            elapsed_days
        ),

        "guest_stay_count": len(stay_ids),

        "invalid_stay_count": dataset[
            "invalid_stay_count"
        ],

        "capacity_basis": (
            "current_total_room_inventory"
        ),

        "is_estimated": True,
    }


# ======================================================
# DAILY OCCUPANCY
# ======================================================

def get_daily_occupancy(
    start_date=None,
    end_date=None,
    dataset=None,
):

    if dataset is None:

        dataset = build_occupancy_dataset(
            start_date,
            end_date,
        )

    total_rooms = dataset[
        "inventory"
    ]["total_rooms"]

    results = []

    for report_date, metrics in dataset[
        "daily_data"
    ].items():

        day_start, day_end = (
            get_day_boundaries(
                report_date
            )
        )

        effective_day_end = min(
            day_end,
            dataset["effective_end"],
        )

        elapsed_days = duration_days(
            day_start,
            effective_day_end,
        )

        available_room_nights = (
            Decimal(total_rooms)
            * elapsed_days
        )

        results.append({

            "date": report_date.isoformat(),

            "guest_stay_count": len(
                metrics["stay_ids"]
            ),

            "is_partial_day": (
                effective_day_end < day_end
            ),

            **calculate_performance_metrics(

                metrics[
                    "occupied_room_nights"
                ],

                available_room_nights,

                metrics[
                    "estimated_room_revenue"
                ],
            ),
        })

    return results


# ======================================================
# MONTHLY OCCUPANCY
# ======================================================

def get_monthly_occupancy(
    start_date=None,
    end_date=None,
    dataset=None,
):

    if dataset is None:

        dataset = build_occupancy_dataset(
            start_date,
            end_date,
        )

    total_rooms = dataset[
        "inventory"
    ]["total_rooms"]

    monthly_data = {}

    for report_date, metrics in dataset[
        "daily_data"
    ].items():

        month_key = report_date.strftime(
            "%Y-%m"
        )

        if month_key not in monthly_data:

            monthly_data[month_key] = {

                "month": month_key,

                "month_name": report_date.strftime(
                    "%B %Y"
                ),

                "available_room_nights": ZERO,

                "occupied_room_nights": ZERO,

                "estimated_room_revenue": ZERO,

                "stay_ids": set(),
            }

        month = monthly_data[
            month_key
        ]

        day_start, day_end = (
            get_day_boundaries(
                report_date
            )
        )

        effective_day_end = min(
            day_end,
            dataset["effective_end"],
        )

        elapsed_days = duration_days(
            day_start,
            effective_day_end,
        )

        month[
            "available_room_nights"
        ] += (
            Decimal(total_rooms)
            * elapsed_days
        )

        month[
            "occupied_room_nights"
        ] += metrics[
            "occupied_room_nights"
        ]

        month[
            "estimated_room_revenue"
        ] += metrics[
            "estimated_room_revenue"
        ]

        month["stay_ids"].update(
            metrics["stay_ids"]
        )

    results = []

    for month in monthly_data.values():

        results.append({

            "month": month["month"],

            "month_name": month["month_name"],

            "guest_stay_count": len(
                month["stay_ids"]
            ),

            **calculate_performance_metrics(

                month[
                    "occupied_room_nights"
                ],

                month[
                    "available_room_nights"
                ],

                month[
                    "estimated_room_revenue"
                ],
            ),
        })

    return results


# ======================================================
# ROOM TYPE PERFORMANCE
# ======================================================

def get_room_type_performance(
    start_date=None,
    end_date=None,
    dataset=None,
):

    if dataset is None:

        dataset = build_occupancy_dataset(
            start_date,
            end_date,
        )

    period_start, _ = get_date_boundaries(
        dataset["start_date"],
        dataset["end_date"],
    )

    elapsed_days = duration_days(
        period_start,
        dataset["effective_end"],
    )

    results = []

    for inventory in dataset[
        "room_type_inventory"
    ]:

        room_type = inventory[
            "room_type"
        ]

        metrics = dataset[
            "room_type_data"
        ].get(
            room_type,
            empty_metrics(),
        )

        available_room_nights = (
            Decimal(
                inventory["total_rooms"]
            )
            * elapsed_days
        )

        results.append({

            "room_type": room_type,

            "current_total_rooms": inventory[
                "total_rooms"
            ],

            "current_occupied_rooms": inventory[
                "occupied_rooms"
            ],

            "current_ready_rooms": inventory[
                "ready_rooms"
            ],

            "current_occupancy_rate": inventory[
                "occupancy_rate"
            ],

            "guest_stay_count": len(
                metrics["stay_ids"]
            ),

            **calculate_performance_metrics(

                metrics[
                    "occupied_room_nights"
                ],

                available_room_nights,

                metrics[
                    "estimated_room_revenue"
                ],
            ),
        })

    return results


# ======================================================
# AVERAGE LENGTH OF STAY
# ======================================================

def get_average_length_of_stay(
    start_date=None,
    end_date=None,
):

    bookings = get_completed_booking_queryset(
        start_date,
        end_date,
    )

    total_stay_days = ZERO

    completed_stays = 0

    invalid_stays = 0

    shortest_stay = None

    longest_stay = None

    for booking in bookings.iterator():

        start = booking.actual_check_in

        end = booking.actual_check_out

        if (
            not start
            or not end
            or end <= start
        ):

            invalid_stays += 1

            continue

        stay_days = duration_days(
            start,
            end,
        )

        total_stay_days += stay_days

        completed_stays += 1

        if (
            shortest_stay is None
            or stay_days < shortest_stay
        ):

            shortest_stay = stay_days

        if (
            longest_stay is None
            or stay_days > longest_stay
        ):

            longest_stay = stay_days

    return {

        "completed_stays": completed_stays,

        "invalid_stays": invalid_stays,

        "total_stay_days": money(
            total_stay_days
        ),

        "average_length_of_stay": safe_divide(
            total_stay_days,
            completed_stays,
        ),

        "shortest_stay_days": (
            money(shortest_stay)
            if shortest_stay is not None
            else None
        ),

        "longest_stay_days": (
            money(longest_stay)
            if longest_stay is not None
            else None
        ),
    }


# ======================================================
# BOOKING STATUS AND CANCELLATION RATE
# ======================================================

def get_booking_status_analytics(
    start_date=None,
    end_date=None,
):

    queryset = get_booking_queryset(
        start_date,
        end_date,
    )

    totals = queryset.aggregate(

        total_bookings=Count("id"),

        reserved_bookings=Count(
            "id",
            filter=Q(
                status="Reserved"
            ),
        ),

        checked_in_bookings=Count(
            "id",
            filter=Q(
                status="Checked In"
            ),
        ),

        checked_out_bookings=Count(
            "id",
            filter=Q(
                status="Checked Out"
            ),
        ),

        cancelled_bookings=Count(
            "id",
            filter=Q(
                status="Cancelled"
            ),
        ),
    )

    total_bookings = totals[
        "total_bookings"
    ]

    cancelled_bookings = totals[
        "cancelled_bookings"
    ]

    distribution = [

        {
            "status": "Reserved",
            "count": totals[
                "reserved_bookings"
            ],
        },

        {
            "status": "Checked In",
            "count": totals[
                "checked_in_bookings"
            ],
        },

        {
            "status": "Checked Out",
            "count": totals[
                "checked_out_bookings"
            ],
        },

        {
            "status": "Cancelled",
            "count": cancelled_bookings,
        },
    ]

    for item in distribution:

        item["percentage"] = percentage(
            item["count"],
            total_bookings,
        )

    return {

        **totals,

        "cancellation_rate": percentage(
            cancelled_bookings,
            total_bookings,
        ),

        "completion_rate": percentage(
            totals["checked_out_bookings"],
            total_bookings,
        ),

        "status_distribution": distribution,

        "scope": (
            "bookings_created_during_period"
        ),
    }


# ======================================================
# MISSING STAY TIMESTAMP INFORMATION
# ======================================================

def get_stay_data_quality_summary():

    missing_check_in = Booking.objects.filter(

        status__in=STAY_STATUSES,

        actual_check_in__isnull=True,

    ).count()

    missing_check_out = Booking.objects.filter(

        status="Checked Out",

        actual_check_out__isnull=True,

    ).count()

    return {

        "missing_actual_check_in_count": (
            missing_check_in
        ),

        "missing_actual_check_out_count": (
            missing_check_out
        ),

        "has_missing_timestamps": (

            missing_check_in > 0

            or missing_check_out > 0
        ),

        "scope": "all_booking_records",
    }


# ======================================================
# COMPLETE OCCUPANCY REPORT
# ======================================================

def get_occupancy_report(
    start_date=None,
    end_date=None,
):

    start_date, end_date = validate_date_range(
        start_date,
        end_date,
    )

    dataset = build_occupancy_dataset(
        start_date,
        end_date,
    )

    return {

        "period": {

            "start_date": start_date.isoformat(),

            "end_date": end_date.isoformat(),

            "total_days": (
                end_date - start_date
            ).days + 1,

            "timezone": (
                timezone.get_current_timezone_name()
            ),

            "currency": "INR",
        },

        "generated_at": dataset[
            "generated_at"
        ].isoformat(),

        "current_inventory": dataset[
            "inventory"
        ],

        "historical_occupancy": (
            get_historical_occupancy_summary(
                dataset=dataset
            )
        ),

        "daily_occupancy": get_daily_occupancy(
            dataset=dataset
        ),

        "monthly_occupancy": get_monthly_occupancy(
            dataset=dataset
        ),

        "room_type_performance": (
            get_room_type_performance(
                dataset=dataset
            )
        ),

        "length_of_stay": (
            get_average_length_of_stay(
                start_date,
                end_date,
            )
        ),

        "booking_analytics": (
            get_booking_status_analytics(
                start_date,
                end_date,
            )
        ),

        "data_quality": (
            get_stay_data_quality_summary()
        ),

        "report_notes": [

            "Current occupancy excludes rooms "
            "currently under maintenance.",

            "Historical capacity uses the current "
            "total room inventory, including rooms "
            "currently under maintenance.",

            "Historical room inventory and "
            "maintenance schedules are unavailable.",

            "Occupied room nights are calculated "
            "as actual occupied hours divided by 24.",

            "The current day is calculated only "
            "up to the report generation time.",

            "Room revenue is estimated by allocating "
            "booking value across actual stay duration.",

            "Active stays use the greater of scheduled "
            "and elapsed stay duration for allocation.",

            "ADR and RevPAR are estimated operational "
            "metrics, not audited hotel accounting figures.",

            "Bookings with missing actual stay "
            "timestamps may be excluded.",

            "Cancellation rate uses current status "
            "of bookings created during the period.",

            "Daily and monthly rounded values may "
            "differ slightly from overall totals.",

            "Overlapping or inconsistent booking "
            "records may produce occupancy above 100%.",
        ],
    }