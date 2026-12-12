from datetime import date, datetime, time, timedelta
from decimal import Decimal, ROUND_HALF_UP

from django.db.models import (
    Count,
    Sum,
    Q,
    F,
    Value,
    DecimalField,
    ExpressionWrapper,
)

from django.db.models.functions import (
    Coalesce,
    Greatest,
    TruncDate,
    TruncMonth,
)

from django.utils import timezone

from rest_framework.exceptions import ValidationError

from bookings.models import Booking
from payments.models import Payment
from rooms.models import Room


# ======================================================
# CONSTANTS
# ======================================================

ZERO = Decimal("0.00")

HUNDRED = Decimal("100.00")

MAX_REPORT_DAYS = 366

ACTIVE_BOOKING_STATUSES = [
    "Reserved",
    "Checked In",
]

ROOM_TYPES = [
    "Single",
    "Double",
    "Deluxe",
    "Suite",
]

PAYMENT_METHODS = [
    "Cash",
    "UPI",
    "Card",
    "Bank Transfer",
    "Other",
    "Unknown",
]


# ======================================================
# DECIMAL UTILITIES
# ======================================================

def money_field():

    return DecimalField(
        max_digits=24,
        decimal_places=2,
    )


def money(value):

    if value is None:
        return ZERO

    return Decimal(str(value)).quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP,
    )


def percentage(numerator, denominator):

    numerator = Decimal(str(numerator))
    denominator = Decimal(str(denominator))

    if denominator <= ZERO:
        return None

    return (
        numerator / denominator * HUNDRED
    ).quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP,
    )


# ======================================================
# DATE VALIDATION
# ======================================================

def parse_report_date(value, field_name):

    if isinstance(value, datetime):

        raise ValidationError({
            field_name: "Provide a date without a time."
        })

    if isinstance(value, date):
        return value

    if isinstance(value, str):

        try:
            parsed = date.fromisoformat(value)

            if parsed.isoformat() != value:
                raise ValueError

            return parsed

        except ValueError:
            pass

    raise ValidationError({
        field_name: "Use YYYY-MM-DD format."
    })


def validate_date_range(
    start_date=None,
    end_date=None,
):

    today = timezone.localdate()

    if end_date is None:
        end_date = today
    else:
        end_date = parse_report_date(
            end_date,
            "end_date",
        )

    if start_date is None:

        start_date = end_date.replace(day=1)

    else:

        start_date = parse_report_date(
            start_date,
            "start_date",
        )

    if start_date > end_date:

        raise ValidationError({
            "end_date": (
                "End date must be on or after start date."
            )
        })

    if end_date > today:

        raise ValidationError({
            "end_date": (
                "Financial reports cannot include future dates."
            )
        })

    total_days = (
        end_date - start_date
    ).days + 1

    if total_days > MAX_REPORT_DAYS:

        raise ValidationError({
            "date_range": (
                f"Maximum report duration is "
                f"{MAX_REPORT_DAYS} days."
            )
        })

    return start_date, end_date


def get_date_boundaries(
    start_date=None,
    end_date=None,
):

    start_date, end_date = validate_date_range(
        start_date,
        end_date,
    )

    current_timezone = timezone.get_current_timezone()

    start_datetime = timezone.make_aware(
        datetime.combine(
            start_date,
            time.min,
        ),
        current_timezone,
    )

    end_datetime = timezone.make_aware(
        datetime.combine(
            end_date + timedelta(days=1),
            time.min,
        ),
        current_timezone,
    )

    return start_datetime, end_datetime


# ======================================================
# DATE-FILTERED QUERYSETS
# ======================================================

def get_payment_queryset(
    start_date=None,
    end_date=None,
):

    start_datetime, end_datetime = get_date_boundaries(
        start_date,
        end_date,
    )

    return Payment.objects.filter(
        created_at__gte=start_datetime,
        created_at__lt=end_datetime,
    )


def get_booking_queryset(
    start_date=None,
    end_date=None,
):

    start_datetime, end_datetime = get_date_boundaries(
        start_date,
        end_date,
    )

    return Booking.objects.filter(
        created_at__gte=start_datetime,
        created_at__lt=end_datetime,
    )


def get_completed_booking_queryset(
    start_date=None,
    end_date=None,
):

    start_datetime, end_datetime = get_date_boundaries(
        start_date,
        end_date,
    )

    return Booking.objects.filter(
        status="Checked Out",
        actual_check_out__gte=start_datetime,
        actual_check_out__lt=end_datetime,
    )


# ======================================================
# PAYMENT AGGREGATION
# ======================================================

def payment_aggregate_fields():

    return {

        "gross_collections": Coalesce(
            Sum(
                "amount",
                filter=Q(
                    transaction_type="Payment"
                ),
                output_field=money_field(),
            ),
            Value(
                ZERO,
                output_field=money_field(),
            ),
            output_field=money_field(),
        ),

        "total_refunds": Coalesce(
            Sum(
                "amount",
                filter=Q(
                    transaction_type="Refund"
                ),
                output_field=money_field(),
            ),
            Value(
                ZERO,
                output_field=money_field(),
            ),
            output_field=money_field(),
        ),

        "payment_count": Count(
            "id",
            filter=Q(
                transaction_type="Payment"
            ),
        ),

        "refund_count": Count(
            "id",
            filter=Q(
                transaction_type="Refund"
            ),
        ),

        "legacy_transaction_count": Count(
            "id",
            filter=Q(
                is_legacy=True
            ),
        ),
    }


def normalize_payment_totals(data):

    gross = money(
        data.get("gross_collections")
    )

    refunds = money(
        data.get("total_refunds")
    )

    payment_count = data.get(
        "payment_count",
        0,
    )

    refund_count = data.get(
        "refund_count",
        0,
    )

    return {
        "gross_collections": gross,
        "total_refunds": refunds,
        "net_collections": money(
            gross - refunds
        ),
        "payment_count": payment_count,
        "refund_count": refund_count,
        "transaction_count": (
            payment_count + refund_count
        ),
        "legacy_transaction_count": data.get(
            "legacy_transaction_count",
            0,
        ),
    }


def get_payment_totals(
    start_date=None,
    end_date=None,
):

    queryset = get_payment_queryset(
        start_date,
        end_date,
    )

    data = queryset.aggregate(
        **payment_aggregate_fields()
    )

    return normalize_payment_totals(data)


# ======================================================
# BOOKING FINANCIAL SUMMARY
# ======================================================

def get_booking_financial_summary(
    start_date=None,
    end_date=None,
):

    queryset = get_booking_queryset(
        start_date,
        end_date,
    )

    valid_bookings = queryset.exclude(
        status="Cancelled"
    )

    totals = valid_bookings.aggregate(

        total_booking_value=Coalesce(
            Sum(
                "total_amount",
                output_field=money_field(),
            ),
            Value(
                ZERO,
                output_field=money_field(),
            ),
            output_field=money_field(),
        ),

        amount_paid=Coalesce(
            Sum(
                "deposit",
                output_field=money_field(),
            ),
            Value(
                ZERO,
                output_field=money_field(),
            ),
            output_field=money_field(),
        ),
    )

    return {

        "total_bookings": queryset.count(),

        "valid_bookings": valid_bookings.count(),

        "reserved_bookings": queryset.filter(
            status="Reserved"
        ).count(),

        "checked_in_bookings": queryset.filter(
            status="Checked In"
        ).count(),

        "checked_out_bookings": queryset.filter(
            status="Checked Out"
        ).count(),

        "cancelled_bookings": queryset.filter(
            status="Cancelled"
        ).count(),

        "total_booking_value": money(
            totals["total_booking_value"]
        ),

        "current_amount_paid": money(
            totals["amount_paid"]
        ),
    }


# ======================================================
# COMPLETED BOOKING VALUE
# ======================================================

def get_completed_booking_summary(
    start_date=None,
    end_date=None,
):

    queryset = get_completed_booking_queryset(
        start_date,
        end_date,
    )

    totals = queryset.aggregate(

        completed_booking_count=Count("id"),

        completed_booking_value=Coalesce(
            Sum(
                "total_amount",
                output_field=money_field(),
            ),
            Value(
                ZERO,
                output_field=money_field(),
            ),
            output_field=money_field(),
        ),
    )

    return {
        "completed_booking_count": totals[
            "completed_booking_count"
        ],
        "completed_booking_value": money(
            totals["completed_booking_value"]
        ),
    }


# ======================================================
# OUTSTANDING PAYMENTS
# ======================================================

def get_outstanding_bookings():

    balance_expression = ExpressionWrapper(
        F("total_amount") - F("deposit"),
        output_field=money_field(),
    )

    return Booking.objects.filter(
        status__in=ACTIVE_BOOKING_STATUSES,
    ).annotate(
        outstanding_balance=balance_expression,
    ).filter(
        outstanding_balance__gt=ZERO,
    ).select_related(
        "customer",
        "room",
    ).order_by(
        "-outstanding_balance",
        "id",
    )


def get_outstanding_summary():

    queryset = Booking.objects.filter(
        status__in=ACTIVE_BOOKING_STATUSES,
    )

    balance_expression = ExpressionWrapper(
        F("total_amount") - F("deposit"),
        output_field=money_field(),
    )

    queryset = queryset.annotate(

        outstanding_balance=Greatest(
            balance_expression,
            Value(
                ZERO,
                output_field=money_field(),
            ),
            output_field=money_field(),
        ),

        overpaid_balance=Greatest(
            ExpressionWrapper(
                F("deposit") - F("total_amount"),
                output_field=money_field(),
            ),
            Value(
                ZERO,
                output_field=money_field(),
            ),
            output_field=money_field(),
        ),
    )

    totals = queryset.aggregate(

        active_booking_count=Count("id"),

        active_booking_value=Coalesce(
            Sum(
                "total_amount",
                output_field=money_field(),
            ),
            Value(
                ZERO,
                output_field=money_field(),
            ),
            output_field=money_field(),
        ),

        active_amount_paid=Coalesce(
            Sum(
                "deposit",
                output_field=money_field(),
            ),
            Value(
                ZERO,
                output_field=money_field(),
            ),
            output_field=money_field(),
        ),

        total_outstanding=Coalesce(
            Sum(
                "outstanding_balance",
                output_field=money_field(),
            ),
            Value(
                ZERO,
                output_field=money_field(),
            ),
            output_field=money_field(),
        ),

        total_overpaid=Coalesce(
            Sum(
                "overpaid_balance",
                output_field=money_field(),
            ),
            Value(
                ZERO,
                output_field=money_field(),
            ),
            output_field=money_field(),
        ),

        unpaid_booking_count=Count(
            "id",
            filter=Q(
                outstanding_balance__gt=ZERO
            ),
        ),

        fully_paid_booking_count=Count(
            "id",
            filter=Q(
                deposit=F("total_amount")
            ),
        ),

        overpaid_booking_count=Count(
            "id",
            filter=Q(
                deposit__gt=F("total_amount")
            ),
        ),
    )

    booking_value = money(
        totals["active_booking_value"]
    )

    amount_paid = money(
        totals["active_amount_paid"]
    )

    outstanding = money(
        totals["total_outstanding"]
    )

    return {

        "scope": "current_active_bookings",

        "active_booking_count": totals[
            "active_booking_count"
        ],

        "active_booking_value": booking_value,

        "active_amount_paid": amount_paid,

        "total_outstanding": outstanding,

        "total_overpaid": money(
            totals["total_overpaid"]
        ),

        "unpaid_booking_count": totals[
            "unpaid_booking_count"
        ],

        "fully_paid_booking_count": totals[
            "fully_paid_booking_count"
        ],

        "overpaid_booking_count": totals[
            "overpaid_booking_count"
        ],

        "collection_rate": percentage(
            amount_paid,
            booking_value,
        ),
    }


# ======================================================
# DAILY COLLECTIONS
# ======================================================

def get_daily_collections(
    start_date=None,
    end_date=None,
):

    start_date, end_date = validate_date_range(
        start_date,
        end_date,
    )

    queryset = get_payment_queryset(
        start_date,
        end_date,
    )

    rows = queryset.annotate(

        report_date=TruncDate(
            "created_at",
            tzinfo=timezone.get_current_timezone(),
        ),

    ).values(
        "report_date"
    ).annotate(
        **payment_aggregate_fields()
    ).order_by(
        "report_date"
    )

    grouped_data = {
        row["report_date"]: row
        for row in rows
    }

    results = []

    current_date = start_date

    while current_date <= end_date:

        data = grouped_data.get(
            current_date,
            {},
        )

        totals = normalize_payment_totals(
            data
        )

        results.append({
            "date": current_date.isoformat(),
            **totals,
        })

        current_date += timedelta(days=1)

    return results


# ======================================================
# MONTHLY COLLECTIONS
# ======================================================

def get_next_month(current_date):

    if current_date.month == 12:

        return date(
            current_date.year + 1,
            1,
            1,
        )

    return date(
        current_date.year,
        current_date.month + 1,
        1,
    )


def get_monthly_collections(
    start_date=None,
    end_date=None,
):

    start_date, end_date = validate_date_range(
        start_date,
        end_date,
    )

    queryset = get_payment_queryset(
        start_date,
        end_date,
    )

    rows = queryset.annotate(

        report_month=TruncMonth(
            "created_at",
            tzinfo=timezone.get_current_timezone(),
        ),

    ).values(
        "report_month"
    ).annotate(
        **payment_aggregate_fields()
    ).order_by(
        "report_month"
    )

    grouped_data = {
        row["report_month"].date(): row
        for row in rows
    }

    current_month = start_date.replace(
        day=1
    )

    final_month = end_date.replace(
        day=1
    )

    results = []

    while current_month <= final_month:

        data = grouped_data.get(
            current_month,
            {},
        )

        totals = normalize_payment_totals(
            data
        )

        results.append({

            "month": current_month.strftime(
                "%Y-%m"
            ),

            "month_name": current_month.strftime(
                "%B %Y"
            ),

            **totals,
        })

        current_month = get_next_month(
            current_month
        )

    return results


# ======================================================
# PAYMENT METHOD BREAKDOWN
# ======================================================

def get_payment_method_breakdown(
    start_date=None,
    end_date=None,
):

    queryset = get_payment_queryset(
        start_date,
        end_date,
    )

    rows = queryset.values(
        "payment_method"
    ).annotate(
        **payment_aggregate_fields()
    ).order_by(
        "payment_method"
    )

    grouped_data = {
        row["payment_method"]: row
        for row in rows
    }

    overall_totals = get_payment_totals(
        start_date,
        end_date,
    )

    gross_collections = overall_totals[
        "gross_collections"
    ]

    methods = list(PAYMENT_METHODS)

    for method in grouped_data:

        if method not in methods:
            methods.append(method)

    results = []

    for method in methods:

        data = grouped_data.get(
            method,
            {},
        )

        totals = normalize_payment_totals(
            data
        )

        results.append({

            "payment_method": method,

            **totals,

            "collection_share": percentage(
                totals["gross_collections"],
                gross_collections,
            ),
        })

    return results


# ======================================================
# ROOM TYPE COLLECTIONS
# ======================================================

def get_room_type_collections(
    start_date=None,
    end_date=None,
):

    queryset = get_payment_queryset(
        start_date,
        end_date,
    )

    rows = queryset.values(
        "booking__room__room_type"
    ).annotate(
        **payment_aggregate_fields()
    ).order_by(
        "booking__room__room_type"
    )

    grouped_data = {

        row["booking__room__room_type"]: row

        for row in rows
    }

    room_counts = {

        row["room_type"]: row["room_count"]

        for row in Room.objects.values(
            "room_type"
        ).annotate(
            room_count=Count("id")
        )
    }

    overall_totals = get_payment_totals(
        start_date,
        end_date,
    )

    gross_collections = overall_totals[
        "gross_collections"
    ]

    room_types = list(ROOM_TYPES)

    for room_type in grouped_data:

        if room_type not in room_types:
            room_types.append(room_type)

    results = []

    for room_type in room_types:

        data = grouped_data.get(
            room_type,
            {},
        )

        totals = normalize_payment_totals(
            data
        )

        results.append({

            "room_type": room_type,

            "current_room_count": room_counts.get(
                room_type,
                0,
            ),

            **totals,

            "collection_share": percentage(
                totals["gross_collections"],
                gross_collections,
            ),
        })

    return results


# ======================================================
# LEGACY PAYMENT INFORMATION
# ======================================================

def get_legacy_payment_summary(
    start_date=None,
    end_date=None,
):

    queryset = get_payment_queryset(
        start_date,
        end_date,
    ).filter(
        is_legacy=True
    )

    data = queryset.aggregate(
        **payment_aggregate_fields()
    )

    totals = normalize_payment_totals(
        data
    )

    return {

        **totals,

        "contains_legacy_data": (
            totals["transaction_count"] > 0
        ),

        "notice": (
            "Legacy transactions were migrated from "
            "existing booking deposits. Their recorded "
            "dates may not represent original payment dates."
        ),
    }


# ======================================================
# COMPLETE FINANCIAL REPORT
# ======================================================

def get_financial_report(
    start_date=None,
    end_date=None,
):

    start_date, end_date = validate_date_range(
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

        "generated_at": (
            timezone.now().isoformat()
        ),

        "financial_summary": get_payment_totals(
            start_date,
            end_date,
        ),

        "booking_summary": get_booking_financial_summary(
            start_date,
            end_date,
        ),

        "completed_booking_summary": (
            get_completed_booking_summary(
                start_date,
                end_date,
            )
        ),

        "outstanding_summary": (
            get_outstanding_summary()
        ),

        "daily_collections": get_daily_collections(
            start_date,
            end_date,
        ),

        "monthly_collections": get_monthly_collections(
            start_date,
            end_date,
        ),

        "payment_methods": get_payment_method_breakdown(
            start_date,
            end_date,
        ),

        "room_type_collections": (
            get_room_type_collections(
                start_date,
                end_date,
            )
        ),

        "legacy_payment_summary": (
            get_legacy_payment_summary(
                start_date,
                end_date,
            )
        ),

        "report_notes": [

            "Collections are grouped by payment "
            "transaction creation date.",

            "Booking value is grouped by booking "
            "creation date and current booking status.",

            "Completed booking value is grouped "
            "by actual checkout date.",

            "Outstanding balances represent the "
            "current active bookings, not a historical "
            "balance as of the selected end date.",

            "Room type collections use the current "
            "room category.",

            "Legacy transaction dates may differ "
            "from actual payment dates.",

            "Collections are not equivalent to "
            "recognized accounting revenue or profit.",
        ],
    }