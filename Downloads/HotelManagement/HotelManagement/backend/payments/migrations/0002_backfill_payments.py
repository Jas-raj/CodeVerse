import uuid

from decimal import Decimal

from django.db import migrations
from django.db.models import Sum


# ==========================================
# MIGRATE EXISTING DEPOSITS
# ==========================================

def backfill_payments(apps, schema_editor):

    Booking = apps.get_model(
        "bookings",
        "Booking"
    )

    Payment = apps.get_model(
        "payments",
        "Payment"
    )

    database = schema_editor.connection.alias

    bookings = Booking.objects.using(
        database
    ).all()

    migrated_count = 0

    for booking in bookings.iterator():

        if (
            booking.deposit < Decimal("0.00")
            or booking.deposit > booking.total_amount
        ):

            raise RuntimeError(
                f"Invalid existing deposit for booking "
                f"#{booking.id}. Resolve before migration."
            )

        transactions = Payment.objects.using(
            database
        ).filter(
            booking_id=booking.id
        )

        if transactions.exists():

            total_payments = transactions.filter(
                transaction_type="Payment"
            ).aggregate(
                total=Sum("amount")
            )["total"] or Decimal("0.00")

            total_refunds = transactions.filter(
                transaction_type="Refund"
            ).aggregate(
                total=Sum("amount")
            )["total"] or Decimal("0.00")

            if (
                total_payments - total_refunds
                != booking.deposit
            ):

                raise RuntimeError(
                    f"Existing payment ledger mismatch "
                    f"for booking #{booking.id}."
                )

            continue

        if booking.deposit == Decimal("0.00"):

            continue

        Payment.objects.using(database).create(

            booking_id=booking.id,

            transaction_reference=(
                f"PAY-{uuid.uuid4().hex.upper()}"
            ),

            amount=booking.deposit,

            payment_method="Unknown",

            transaction_type="Payment",

            external_reference="",

            notes=(
                "Historical cumulative deposit imported "
                "during payment ledger migration. "
                "Original transaction dates, methods "
                "and staff information are unavailable."
            ),

            recorded_by_id=None,

            is_legacy=True
        )

        migrated_count += 1

    print(
        f"\nMigrated {migrated_count} historical deposits."
    )


# ==========================================
# MIGRATION CONFIGURATION
# ==========================================

class Migration(migrations.Migration):

    dependencies = [
        ("payments", "0001_initial"),
    ]

    operations = [

        migrations.RunPython(
            backfill_payments
        ),

    ]