from datetime import date, datetime
from decimal import Decimal

from rest_framework import serializers

from bookings.models import Booking

from reports.services import validate_date_range


# ======================================================
# DATE RANGE VALIDATION
# ======================================================

class ReportDateRangeSerializer(serializers.Serializer):

    start_date = serializers.DateField(
        required=False,
        input_formats=["%Y-%m-%d"],
    )

    end_date = serializers.DateField(
        required=False,
        input_formats=["%Y-%m-%d"],
    )

    def validate(self, attrs):

        start_date, end_date = validate_date_range(
            start_date=attrs.get("start_date"),
            end_date=attrs.get("end_date"),
        )

        attrs["start_date"] = start_date

        attrs["end_date"] = end_date

        return attrs


# ======================================================
# OUTSTANDING BOOKING FILTERS
# ======================================================

class OutstandingBookingFilterSerializer(
    serializers.Serializer
):

    search = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=100,
        default="",
    )

    status = serializers.ChoiceField(
        choices=[
            "Reserved",
            "Checked In",
        ],
        required=False,
    )

    room_type = serializers.ChoiceField(
        choices=[
            "Single",
            "Double",
            "Deluxe",
            "Suite",
        ],
        required=False,
    )

    min_balance = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.00"),
        required=False,
    )

    max_balance = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.00"),
        required=False,
    )

    ordering = serializers.ChoiceField(
        choices=[
            "outstanding_balance",
            "-outstanding_balance",
            "check_in",
            "-check_in",
            "check_out",
            "-check_out",
            "created_at",
            "-created_at",
        ],
        default="-outstanding_balance",
        required=False,
    )

    def validate(self, attrs):

        minimum = attrs.get("min_balance")

        maximum = attrs.get("max_balance")

        if (
            minimum is not None
            and maximum is not None
            and minimum > maximum
        ):

            raise serializers.ValidationError({

                "max_balance": (
                    "Maximum balance must be greater "
                    "than or equal to minimum balance."
                )

            })

        return attrs


# ======================================================
# OUTSTANDING BOOKING SERIALIZER
# ======================================================

class OutstandingBookingSerializer(
    serializers.ModelSerializer
):

    customer_name = serializers.CharField(
        source="customer.name",
        read_only=True,
    )

    room_number = serializers.CharField(
        source="room.room_number",
        read_only=True,
    )

    room_type = serializers.CharField(
        source="room.room_type",
        read_only=True,
    )

    outstanding_balance = serializers.DecimalField(
        max_digits=24,
        decimal_places=2,
        read_only=True,
    )

    payment_status = serializers.SerializerMethodField()

    collection_rate = serializers.SerializerMethodField()

    class Meta:

        model = Booking

        fields = [

            "id",

            "customer",

            "customer_name",

            "room",

            "room_number",

            "room_type",

            "check_in",

            "check_out",

            "actual_check_in",

            "status",

            "total_amount",

            "deposit",

            "outstanding_balance",

            "payment_status",

            "collection_rate",

            "created_at",
        ]

        read_only_fields = fields

    def get_payment_status(self, obj):

        if obj.deposit > obj.total_amount:
            return "Overpaid"

        if obj.deposit == obj.total_amount:
            return "Paid"

        if obj.deposit == Decimal("0.00"):
            return "Unpaid"

        return "Partially Paid"

    def get_collection_rate(self, obj):

        if obj.total_amount <= Decimal("0.00"):
            return None

        rate = (
            obj.deposit
            / obj.total_amount
            * Decimal("100")
        )

        return str(
            rate.quantize(Decimal("0.01"))
        )


# ======================================================
# REPORT RESPONSE SERIALIZATION
# ======================================================

def serialize_report_data(value):

    """
    Convert report values into JSON-compatible data.

    Decimal values are returned as strings to preserve
    monetary precision.

    Undefined metrics remain null.
    """

    if isinstance(value, Decimal):

        return format(value, "f")

    if isinstance(value, datetime):

        return value.isoformat()

    if isinstance(value, date):

        return value.isoformat()

    if isinstance(value, dict):

        return {

            key: serialize_report_data(item)

            for key, item in value.items()
        }

    if isinstance(value, (list, tuple)):

        return [

            serialize_report_data(item)

            for item in value
        ]

    return value