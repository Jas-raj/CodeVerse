from decimal import Decimal

from django.utils import timezone

from rest_framework import serializers

from rooms.models import Room

from payments.services import VALID_PAYMENT_METHODS

from .models import Booking

from .services import (
    validate_booking_dates,
    calculate_nights,
    calculate_overdue_duration,
)


# ==========================================
# BOOKING SERIALIZER
# ==========================================

class BookingSerializer(serializers.ModelSerializer):

    customer_name = serializers.CharField(
        source="customer.name",
        read_only=True
    )

    room_number = serializers.CharField(
        source="room.room_number",
        read_only=True
    )

    room_type = serializers.CharField(
        source="room.room_type",
        read_only=True
    )

    balance = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        read_only=True
    )

    nights = serializers.SerializerMethodField()

    is_overdue = serializers.SerializerMethodField()

    overdue_hours = serializers.SerializerMethodField()

    overdue_minutes = serializers.SerializerMethodField()

    overdue_duration = serializers.SerializerMethodField()

    payment_status = serializers.SerializerMethodField()

    # Initial deposit payment details

    payment_method = serializers.ChoiceField(
        choices=VALID_PAYMENT_METHODS,
        required=False,
        default="Unknown",
        write_only=True
    )

    external_reference = serializers.CharField(
        max_length=100,
        required=False,
        allow_blank=True,
        default="",
        write_only=True
    )

    payment_notes = serializers.CharField(
        max_length=2000,
        required=False,
        allow_blank=True,
        default="",
        write_only=True
    )

    class Meta:

        model = Booking

        fields = "__all__"

        read_only_fields = [
            "total_amount",
            "status",
            "actual_check_in",
            "actual_check_out",
            "created_at",
        ]

    def get_nights(self, obj):

        return calculate_nights(
            obj.check_in,
            obj.check_out
        )

    def validate(self, attrs):

        validate_booking_dates(
            attrs["check_in"],
            attrs["check_out"]
        )

        deposit = attrs.get(
            "deposit",
            Decimal("0.00")
        )

        if deposit < Decimal("0.00"):

            raise serializers.ValidationError({
                "deposit": "Deposit cannot be negative."
            })

        return attrs

    # ======================================
    # PAYMENT STATUS
    # ======================================

    def get_payment_status(self, obj):

        if obj.balance == Decimal("0.00"):

            return "Paid"

        if obj.deposit == Decimal("0.00"):

            return "Unpaid"

        if obj.balance > Decimal("0.00"):

            return "Partially Paid"

        return "Overpaid"

    # ======================================
    # OVERDUE INFORMATION
    # ======================================

    def get_overdue_info(self, obj):

        if "overdue_now" not in self.context:

            self.context["overdue_now"] = timezone.now()

        return calculate_overdue_duration(
            obj,
            now=self.context["overdue_now"]
        )

    def get_is_overdue(self, obj):

        return self.get_overdue_info(obj)["is_overdue"]

    def get_overdue_hours(self, obj):

        return self.get_overdue_info(obj)["overdue_hours"]

    def get_overdue_minutes(self, obj):

        return self.get_overdue_info(obj)["overdue_minutes"]

    def get_overdue_duration(self, obj):

        return self.get_overdue_info(obj)["overdue_duration"]


# ==========================================
# ROOM AVAILABILITY SEARCH
# ==========================================

class RoomAvailabilitySearchSerializer(serializers.Serializer):

    check_in = serializers.DateTimeField()

    check_out = serializers.DateTimeField()

    room_type = serializers.ChoiceField(
        choices=[
            "Single",
            "Double",
            "Deluxe",
            "Suite",
        ],
        required=False
    )

    min_price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal("0.00"),
        required=False
    )

    max_price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal("0.00"),
        required=False
    )

    def validate(self, attrs):

        validate_booking_dates(
            attrs["check_in"],
            attrs["check_out"]
        )

        minimum = attrs.get("min_price")

        maximum = attrs.get("max_price")

        if (
            minimum is not None
            and maximum is not None
            and minimum > maximum
        ):

            raise serializers.ValidationError({
                "max_price":
                    "Maximum price must be greater than "
                    "or equal to minimum price."
            })

        return attrs


# ==========================================
# AVAILABLE ROOM SERIALIZER
# ==========================================

class AvailableRoomSerializer(serializers.ModelSerializer):

    nights = serializers.SerializerMethodField()

    estimated_total = serializers.SerializerMethodField()

    class Meta:

        model = Room

        fields = [
            "id",
            "room_number",
            "room_type",
            "price",
            "availability",
            "cleaning_status",
            "nights",
            "estimated_total",
        ]

    def get_nights(self, obj):

        return self.context["nights"]

    def get_estimated_total(self, obj):

        return str(
            (
                obj.price * self.context["nights"]
            ).quantize(Decimal("0.01"))
        )


# ==========================================
# BOOKING RESCHEDULE SERIALIZER
# ==========================================

class BookingRescheduleSerializer(serializers.Serializer):

    check_in = serializers.DateTimeField()

    check_out = serializers.DateTimeField()

    def validate(self, attrs):

        validate_booking_dates(
            attrs["check_in"],
            attrs["check_out"]
        )

        if attrs["check_in"] < timezone.now():

            raise serializers.ValidationError({
                "check_in":
                    "New check-in must not be in the past."
            })

        return attrs