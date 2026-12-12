import uuid
from decimal import Decimal

from django.conf import settings
from django.db import models
from django.core.validators import MinValueValidator
from django.core.exceptions import ValidationError

from bookings.models import Booking


# ==========================================
# GENERATE UNIQUE TRANSACTION REFERENCE
# ==========================================

def generate_transaction_reference():

    return f"PAY-{uuid.uuid4().hex.upper()}"


# ==========================================
# PAYMENT MODEL
# ==========================================

class Payment(models.Model):

    # Payment methods

    PAYMENT_METHOD_CHOICES = [
        ("Cash", "Cash"),
        ("UPI", "UPI"),
        ("Card", "Card"),
        ("Bank Transfer", "Bank Transfer"),
        ("Other", "Other"),
        ("Unknown", "Unknown"),
    ]

    # Transaction types

    TRANSACTION_TYPE_CHOICES = [
        ("Payment", "Payment"),
        ("Refund", "Refund"),
    ]

    # ======================================
    # BOOKING RELATIONSHIP
    # ======================================

    booking = models.ForeignKey(
        Booking,
        on_delete=models.PROTECT,
        related_name="payments"
    )

    # ======================================
    # TRANSACTION REFERENCE
    # ======================================

    transaction_reference = models.CharField(
        max_length=40,
        unique=True,
        default=generate_transaction_reference,
        editable=False
    )

    # ======================================
    # TRANSACTION AMOUNT
    # ======================================

    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[
            MinValueValidator(
                Decimal("0.01")
            )
        ]
    )

    # ======================================
    # PAYMENT METHOD
    # ======================================

    payment_method = models.CharField(
        max_length=20,
        choices=PAYMENT_METHOD_CHOICES,
        default="Cash"
    )

    # ======================================
    # TRANSACTION TYPE
    # ======================================

    transaction_type = models.CharField(
        max_length=20,
        choices=TRANSACTION_TYPE_CHOICES,
        default="Payment"
    )

    # ======================================
    # ORIGINAL PAYMENT FOR REFUNDS
    # ======================================

    original_payment = models.ForeignKey(
        "self",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="refunds"
    )

    # ======================================
    # EXTERNAL TRANSACTION REFERENCE
    # ======================================

    external_reference = models.CharField(
        max_length=100,
        blank=True,
        default=""
    )

    # ======================================
    # PAYMENT DESCRIPTION
    # ======================================

    notes = models.TextField(
        blank=True,
        default=""
    )

    # ======================================
    # STAFF MEMBER
    # ======================================

    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="recorded_payments"
    )

    # ======================================
    # LEGACY PAYMENT IDENTIFICATION
    # ======================================

    is_legacy = models.BooleanField(
        default=False
    )

    # ======================================
    # TRANSACTION TIMESTAMP
    # ======================================

    created_at = models.DateTimeField(
        auto_now_add=True
    )

    # ======================================
    # MODEL CONFIGURATION
    # ======================================

    class Meta:

        ordering = [
            "-created_at",
            "-id"
        ]

        indexes = [

            models.Index(
                fields=[
                    "booking",
                    "created_at"
                ]
            ),

            models.Index(
                fields=[
                    "transaction_type",
                    "created_at"
                ]
            ),

            models.Index(
                fields=[
                    "payment_method",
                    "created_at"
                ]
            ),
        ]

        constraints = [

            models.CheckConstraint(
                condition=models.Q(
                    amount__gt=0
                ),
                name="payment_amount_positive"
            ),

            models.CheckConstraint(
                condition=(
                    models.Q(
                        transaction_type="Payment",
                        original_payment__isnull=True
                    )
                    |
                    models.Q(
                        transaction_type="Refund",
                        original_payment__isnull=False
                    )
                ),
                name="payment_refund_reference_valid"
            ),
        ]

    # ======================================
    # MODEL VALIDATION
    # ======================================

    def clean(self):

        super().clean()

        if self.amount is not None:

            if self.amount <= Decimal("0.00"):

                raise ValidationError({
                    "amount":
                        "Transaction amount must be positive."
                })

        if self.transaction_type == "Refund":

            if not self.original_payment_id:

                raise ValidationError({
                    "original_payment":
                        "A refund must reference "
                        "an original payment."
                })

            original = self.original_payment

            if original.transaction_type != "Payment":

                raise ValidationError({
                    "original_payment":
                        "A refund must reference a payment, "
                        "not another refund."
                })

            if original.booking_id != self.booking_id:

                raise ValidationError({
                    "original_payment":
                        "The original payment must belong "
                        "to the same booking."
                })

            if self.amount is not None:

                if self.amount > original.amount:

                    raise ValidationError({
                        "amount":
                            "Refund cannot exceed "
                            "the original payment amount."
                    })

        elif self.original_payment_id:

            raise ValidationError({
                "original_payment":
                    "A normal payment cannot reference "
                    "another payment."
            })

    # ======================================
    # SIGNED TRANSACTION AMOUNT
    # ======================================

    @property
    def signed_amount(self):

        if self.transaction_type == "Refund":

            return -self.amount

        return self.amount

    # ======================================
    # STRING REPRESENTATION
    # ======================================

    def __str__(self):

        return (
            f"{self.transaction_reference} | "
            f"Booking #{self.booking_id} | "
            f"{self.transaction_type} | "
            f"INR {self.amount}"
        )