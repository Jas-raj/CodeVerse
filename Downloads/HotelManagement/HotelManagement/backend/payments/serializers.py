from decimal import Decimal

from rest_framework import serializers

from .models import Payment
from .services import VALID_PAYMENT_METHODS


# ==========================================
# PAYMENT INPUT SERIALIZER
# ==========================================

class PaymentCreateSerializer(serializers.Serializer):

    amount = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.01")
    )

    payment_method = serializers.ChoiceField(
        choices=VALID_PAYMENT_METHODS,
        required=False,
        default="Unknown"
    )

    external_reference = serializers.CharField(
        max_length=100,
        required=False,
        allow_blank=True,
        default=""
    )

    notes = serializers.CharField(
        max_length=2000,
        required=False,
        allow_blank=True,
        default=""
    )


# ==========================================
# REFUND INPUT SERIALIZER
# ==========================================

class RefundCreateSerializer(serializers.Serializer):

    amount = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.01")
    )

    reason = serializers.CharField(
        max_length=2000,
        required=True,
        allow_blank=False,
        trim_whitespace=True
    )

    payment_method = serializers.ChoiceField(
        choices=VALID_PAYMENT_METHODS,
        required=False
    )

    external_reference = serializers.CharField(
        max_length=100,
        required=False,
        allow_blank=True,
        default=""
    )


# ==========================================
# PAYMENT RESPONSE SERIALIZER
# ==========================================

class PaymentSerializer(serializers.ModelSerializer):

    customer_name = serializers.CharField(
        source="booking.customer.name",
        read_only=True
    )

    room_number = serializers.CharField(
        source="booking.room.room_number",
        read_only=True
    )

    recorded_by_name = serializers.CharField(
        source="recorded_by.username",
        read_only=True,
        allow_null=True
    )

    original_transaction_reference = serializers.CharField(
        source="original_payment.transaction_reference",
        read_only=True,
        allow_null=True
    )

    signed_amount = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        read_only=True
    )

    class Meta:

        model = Payment

        fields = [
            "id",
            "booking",
            "customer_name",
            "room_number",
            "transaction_reference",
            "amount",
            "signed_amount",
            "payment_method",
            "transaction_type",
            "original_payment",
            "original_transaction_reference",
            "external_reference",
            "notes",
            "recorded_by",
            "recorded_by_name",
            "is_legacy",
            "created_at",
        ]

        read_only_fields = fields


# ==========================================
# REFUND INFORMATION SERIALIZER
# ==========================================

class RefundInformationSerializer(serializers.Serializer):

    payment_id = serializers.IntegerField()

    booking_id = serializers.IntegerField()

    transaction_reference = serializers.CharField()

    original_amount = serializers.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    refunded_amount = serializers.DecimalField(
        max_digits=20,
        decimal_places=2
    )

    refundable_amount = serializers.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    maximum_refund = serializers.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    payment_method = serializers.CharField()

    booking_status = serializers.CharField()

    ledger_consistent = serializers.BooleanField()

    can_refund = serializers.BooleanField()


# ==========================================
# BOOKING PAYMENT SUMMARY
# ==========================================

class BookingPaymentSummarySerializer(
    serializers.Serializer
):

    booking_id = serializers.IntegerField()

    total_amount = serializers.DecimalField(
        max_digits=12,
        decimal_places=2
    )

    total_payments = serializers.DecimalField(
        max_digits=20,
        decimal_places=2
    )

    total_refunds = serializers.DecimalField(
        max_digits=20,
        decimal_places=2
    )

    net_paid = serializers.DecimalField(
        max_digits=20,
        decimal_places=2
    )

    outstanding_balance = serializers.DecimalField(
        max_digits=20,
        decimal_places=2
    )

    payment_status = serializers.CharField()

    ledger_consistent = serializers.BooleanField()


# ==========================================
# PAYMENT METHOD SUMMARY
# ==========================================

class PaymentMethodSummarySerializer(
    serializers.Serializer
):

    payment_method = serializers.CharField()

    transaction_count = serializers.IntegerField()

    total_payments = serializers.DecimalField(
        max_digits=20,
        decimal_places=2
    )

    total_refunds = serializers.DecimalField(
        max_digits=20,
        decimal_places=2
    )

    net_collections = serializers.DecimalField(
        max_digits=20,
        decimal_places=2
    )


# ==========================================
# OVERALL PAYMENT SUMMARY
# ==========================================

class PaymentSummarySerializer(serializers.Serializer):

    transaction_count = serializers.IntegerField()

    payment_count = serializers.IntegerField()

    refund_count = serializers.IntegerField()

    legacy_transaction_count = serializers.IntegerField()

    total_payments = serializers.DecimalField(
        max_digits=20,
        decimal_places=2
    )

    total_refunds = serializers.DecimalField(
        max_digits=20,
        decimal_places=2
    )

    net_collections = serializers.DecimalField(
        max_digits=20,
        decimal_places=2
    )

    payment_methods = PaymentMethodSummarySerializer(
        many=True
    )