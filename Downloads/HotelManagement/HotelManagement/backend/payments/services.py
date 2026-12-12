from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.core.exceptions import (
    ValidationError as DjangoValidationError
)

from rest_framework.exceptions import ValidationError

from accounts.permissions import has_role

from bookings.models import Booking
from rooms.models import Room

from .models import Payment


# ==========================================
# PAYMENT METHODS
# ==========================================

VALID_PAYMENT_METHODS = [
    "Cash",
    "UPI",
    "Card",
    "Bank Transfer",
    "Other",
    "Unknown",
]


# ==========================================
# TOTAL PAYMENTS
# ==========================================

def get_total_payments(booking):

    return Payment.objects.filter(
        booking=booking,
        transaction_type="Payment"
    ).aggregate(
        total=Sum("amount")
    )["total"] or Decimal("0.00")


# ==========================================
# TOTAL REFUNDS
# ==========================================

def get_total_refunds(booking):

    return Payment.objects.filter(
        booking=booking,
        transaction_type="Refund"
    ).aggregate(
        total=Sum("amount")
    )["total"] or Decimal("0.00")


# ==========================================
# NET AMOUNT PAID
# ==========================================

def get_net_paid(booking):

    return (
        get_total_payments(booking)
        - get_total_refunds(booking)
    )


# ==========================================
# VALIDATE TRANSACTION AMOUNT
# ==========================================

def validate_payment_amount(amount):

    try:

        amount = Decimal(str(amount))

    except (ValueError, TypeError, ArithmeticError):

        raise ValidationError({
            "amount": "Invalid transaction amount."
        })

    if not amount.is_finite():

        raise ValidationError({
            "amount": "Amount must be finite."
        })

    if amount <= Decimal("0.00"):

        raise ValidationError({
            "amount": "Amount must be positive."
        })

    if amount > Decimal("9999999999.99"):

        raise ValidationError({
            "amount": "Amount exceeds the allowed limit."
        })

    if amount != amount.quantize(Decimal("0.01")):

        raise ValidationError({
            "amount": "Only two decimal places are allowed."
        })

    return amount.quantize(Decimal("0.01"))


# ==========================================
# LEDGER CONSISTENCY
# ==========================================

def validate_ledger_consistency(booking):

    net_paid = get_net_paid(booking)

    if booking.deposit != net_paid:

        raise ValidationError({
            "error":
                "Payment ledger does not match the "
                "booking deposit. Contact an administrator."
        })

    if net_paid < Decimal("0.00"):

        raise ValidationError({
            "error": "Invalid negative payment balance."
        })

    return net_paid


# ==========================================
# SAVE VALIDATED TRANSACTION
# ==========================================

def save_transaction(payment):

    try:

        payment.full_clean()

    except DjangoValidationError as error:

        raise ValidationError(error.message_dict)

    payment.save()

    return payment


# ==========================================
# RECORD PAYMENT
# ==========================================

@transaction.atomic
def record_payment(
    booking,
    amount,
    recorded_by=None,
    payment_method="Unknown",
    external_reference="",
    notes=""
):

    amount = validate_payment_amount(amount)

    if payment_method not in VALID_PAYMENT_METHODS:

        raise ValidationError({
            "payment_method": "Invalid payment method."
        })

    # Lock order: Room -> Booking

    Room.objects.select_for_update().get(
        pk=booking.room_id
    )

    booking = Booking.objects.select_for_update().get(
        pk=booking.pk
    )

    if booking.status not in [
        "Reserved",
        "Checked In",
    ]:

        raise ValidationError({
            "error":
                "Payments are not allowed for "
                "this booking status."
        })

    net_paid = validate_ledger_consistency(booking)

    outstanding_balance = (
        booking.total_amount - net_paid
    )

    if amount > outstanding_balance:

        raise ValidationError({
            "amount":
                "Payment cannot exceed the "
                "outstanding balance."
        })

    payment = Payment(
        booking=booking,
        amount=amount,
        payment_method=payment_method,
        transaction_type="Payment",
        external_reference=external_reference,
        notes=notes,
        recorded_by=recorded_by,
        is_legacy=False
    )

    save_transaction(payment)

    booking.deposit = net_paid + amount

    booking.save(
        update_fields=["deposit"]
    )

    return payment


# ==========================================
# TOTAL REFUNDED AGAINST A PAYMENT
# ==========================================

def get_refunded_amount(payment):

    if payment.transaction_type != "Payment":

        raise ValidationError({
            "error":
                "Only original payments can be refunded."
        })

    return Payment.objects.filter(
        original_payment=payment,
        transaction_type="Refund"
    ).aggregate(
        total=Sum("amount")
    )["total"] or Decimal("0.00")


# ==========================================
# REMAINING REFUNDABLE AMOUNT
# ==========================================

def get_refundable_amount(payment):

    refunded_amount = get_refunded_amount(payment)

    return max(
        Decimal("0.00"),
        payment.amount - refunded_amount
    )


# ==========================================
# REFUND INFORMATION
# ==========================================

def get_refund_information(payment):

    refunded_amount = get_refunded_amount(payment)

    refundable_amount = get_refundable_amount(payment)

    booking = payment.booking

    ledger_consistent = (
        booking.deposit == get_net_paid(booking)
    )

    maximum_refund = max(
        Decimal("0.00"),
        min(
            refundable_amount,
            booking.deposit
        )
    )

    can_refund = (
        booking.status == "Reserved"
        and maximum_refund > Decimal("0.00")
        and ledger_consistent
    )

    if not can_refund:

        maximum_refund = Decimal("0.00")

    return {
        "payment_id": payment.id,
        "booking_id": booking.id,
        "transaction_reference":
            payment.transaction_reference,
        "original_amount": payment.amount,
        "refunded_amount": refunded_amount,
        "refundable_amount": refundable_amount,
        "maximum_refund": maximum_refund,
        "payment_method": payment.payment_method,
        "booking_status": booking.status,
        "ledger_consistent": ledger_consistent,
        "can_refund": can_refund,
    }


# ==========================================
# PROCESS REFUND
# ==========================================

@transaction.atomic
def record_refund(
    original_payment,
    amount,
    reason,
    recorded_by,
    payment_method=None,
    external_reference=""
):

    # Administrator authorization

    if not has_role(
        recorded_by,
        "Administrator"
    ):

        from rest_framework.exceptions import (
            PermissionDenied
        )

        raise PermissionDenied(
            "Only administrators can record refunds."
        )

    amount = validate_payment_amount(amount)

    if not isinstance(reason, str):

        raise ValidationError({
            "reason": "A refund reason is required."
        })

    reason = reason.strip()

    if not reason:

        raise ValidationError({
            "reason": "A refund reason is required."
        })

    if len(reason) > 2000:

        raise ValidationError({
            "reason":
                "Refund reason cannot exceed "
                "2000 characters."
        })

    # Maintain consistent database locking order:
    # Room -> Booking -> Original Payment

    Room.objects.select_for_update().get(
        pk=original_payment.booking.room_id
    )

    booking = Booking.objects.select_for_update().get(
        pk=original_payment.booking_id
    )

    original_payment = (
        Payment.objects.select_for_update().get(
            pk=original_payment.pk
        )
    )

    # Validate original transaction

    if original_payment.transaction_type != "Payment":

        raise ValidationError({
            "error": "A refund cannot itself be refunded."
        })

    if original_payment.booking_id != booking.id:

        raise ValidationError({
            "error": "Payment booking mismatch."
        })

    # Validate booking status

    if booking.status != "Reserved":

        raise ValidationError({
            "error":
                "Refunds are currently allowed "
                "only for reserved bookings."
        })

    # Validate ledger consistency

    net_paid = validate_ledger_consistency(booking)

    # Validate cumulative refund limit

    refundable_amount = get_refundable_amount(
        original_payment
    )

    if refundable_amount <= Decimal("0.00"):

        raise ValidationError({
            "amount":
                "This payment has already been fully refunded."
        })

    if amount > refundable_amount:

        raise ValidationError({
            "amount":
                f"Refund cannot exceed the remaining "
                f"refundable amount of INR {refundable_amount}."
        })

    if amount > net_paid:

        raise ValidationError({
            "amount":
                "Refund cannot exceed the booking's "
                "net amount paid."
        })

    # Determine refund method

    if payment_method is None:

        payment_method = original_payment.payment_method

    if payment_method not in VALID_PAYMENT_METHODS:

        raise ValidationError({
            "payment_method": "Invalid refund method."
        })

    # Create separate refund transaction

    refund = Payment(
        booking=booking,
        amount=amount,
        payment_method=payment_method,
        transaction_type="Refund",
        original_payment=original_payment,
        external_reference=external_reference,
        notes=reason,
        recorded_by=recorded_by,
        is_legacy=False
    )

    save_transaction(refund)

    # Synchronize booking deposit

    booking.deposit = net_paid - amount

    booking.save(
        update_fields=["deposit"]
    )

    return refund


# ==========================================
# BOOKING PAYMENT SUMMARY
# ==========================================

def get_payment_summary(booking):

    total_payments = get_total_payments(booking)

    total_refunds = get_total_refunds(booking)

    net_paid = total_payments - total_refunds

    outstanding_balance = (
        booking.total_amount - net_paid
    )

    if outstanding_balance == Decimal("0.00"):

        payment_status = "Paid"

    elif net_paid == Decimal("0.00"):

        payment_status = "Unpaid"

    elif outstanding_balance > Decimal("0.00"):

        payment_status = "Partially Paid"

    else:

        payment_status = "Overpaid"

    return {
        "booking_id": booking.id,
        "total_amount": booking.total_amount,
        "total_payments": total_payments,
        "total_refunds": total_refunds,
        "net_paid": net_paid,
        "outstanding_balance": outstanding_balance,
        "payment_status": payment_status,
        "ledger_consistent": booking.deposit == net_paid,
    }