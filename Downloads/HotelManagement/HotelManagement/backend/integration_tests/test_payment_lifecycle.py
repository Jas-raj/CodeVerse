
from decimal import Decimal

from payments.models import Payment

from .base import HotelIntegrationTestCase


class PaymentLifecycleIntegrationTests(
    HotelIntegrationTestCase
):

    def test_01_initial_deposit_creates_transaction(self):

        booking = self.create_booking(
            deposit="2000.00"
        )

        payment = Payment.objects.get(
            booking=booking,
            transaction_type="Payment"
        )

        self.assertEqual(
            payment.amount,
            Decimal("2000.00")
        )

        self.assertEqual(
            payment.payment_method,
            "Cash"
        )

        self.assert_ledger_consistent(booking)

    def test_02_multiple_payment_transactions(self):

        booking = self.create_booking(
            deposit="1000.00"
        )

        self.record_payment(
            booking,
            "2000.00",
            "UPI"
        )

        self.record_payment(
            booking,
            "3000.00",
            "Card"
        )

        self.assertEqual(
            booking.deposit,
            Decimal("6000.00")
        )

        self.assertEqual(
            Payment.objects.filter(
                booking=booking,
                transaction_type="Payment"
            ).count(),
            3
        )

        self.assert_ledger_consistent(booking)

    def test_03_overpayment_rejected(self):

        booking = self.create_booking(
            deposit="1000.00"
        )

        response = self.client.post(
            f"/api/bookings/{booking.id}/payment/",
            {
                "amount": "6000.00",
                "payment_method": "UPI"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            400
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.deposit,
            Decimal("1000.00")
        )

        self.assert_ledger_consistent(booking)

    def test_04_negative_payment_rejected(self):

        booking = self.create_booking()

        response = self.client.post(
            f"/api/bookings/{booking.id}/payment/",
            {
                "amount": "-1000.00",
                "payment_method": "Cash"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            400
        )

        self.assertFalse(
            Payment.objects.filter(
                booking=booking
            ).exists()
        )

    def test_05_partial_refund_updates_ledger(self):

        booking = self.create_booking(
            deposit="3000.00"
        )

        payment = Payment.objects.get(
            booking=booking,
            transaction_type="Payment"
        )

        response = self.client.post(
            f"/api/payments/{payment.id}/refund/",
            {
                "amount": "1000.00",
                "reason": "Integration test refund"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            201,
            response.data
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.deposit,
            Decimal("2000.00")
        )

        refund = Payment.objects.get(
            booking=booking,
            transaction_type="Refund"
        )

        self.assertEqual(
            refund.original_payment_id,
            payment.id
        )

        self.assertEqual(
            refund.amount,
            Decimal("1000.00")
        )

        self.assert_ledger_consistent(booking)

    def test_06_full_refund_allows_cancellation(self):

        booking = self.create_booking(
            deposit="3000.00"
        )

        payment = Payment.objects.get(
            booking=booking,
            transaction_type="Payment"
        )

        response = self.client.post(
            f"/api/payments/{payment.id}/refund/",
            {
                "amount": "3000.00",
                "reason": "Guest cancelled reservation"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            201,
            response.data
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.deposit,
            Decimal("0.00")
        )

        response = self.client.post(
            f"/api/bookings/{booking.id}/cancel/",
            {},
            format="json"
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.status,
            "Cancelled"
        )

        self.assert_ledger_consistent(booking)

    def test_07_refund_above_original_payment_rejected(self):

        booking = self.create_booking(
            deposit="1000.00"
        )

        payment = Payment.objects.get(
            booking=booking,
            transaction_type="Payment"
        )

        response = self.client.post(
            f"/api/payments/{payment.id}/refund/",
            {
                "amount": "1500.00",
                "reason": "Invalid refund test"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            400
        )

        self.assertFalse(
            Payment.objects.filter(
                booking=booking,
                transaction_type="Refund"
            ).exists()
        )

        self.assert_ledger_consistent(booking)

    def test_08_payment_after_checkout_rejected(self):

        booking = self.create_booking()

        self.check_in_booking(booking)

        self.settle_booking(booking)

        self.check_out_booking(booking)

        response = self.client.post(
            f"/api/bookings/{booking.id}/payment/",
            {
                "amount": "100.00",
                "payment_method": "Cash"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            400
        )

        self.assert_ledger_consistent(booking)

    def test_09_payment_receipt_generation(self):

        booking = self.create_booking(
            deposit="1000.00"
        )

        payment = Payment.objects.get(
            booking=booking
        )

        response = self.client.get(
            f"/api/payments/{payment.id}/receipt/"
        )

        self.assertEqual(
            response.status_code,
            200
        )

        self.assertIn(
            "application/pdf",
            response["Content-Type"]
        )

        if response.streaming:

            content = b"".join(
                response.streaming_content
            )

        else:

            content = response.content

        self.assertTrue(
            content.startswith(b"%PDF")
        )

    def test_10_payment_summary_matches_ledger(self):

        booking = self.create_booking(
            deposit="1000.00"
        )

        self.record_payment(
            booking,
            "2000.00"
        )

        response = self.client.get(
            f"/api/bookings/{booking.id}/payment-summary/"
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        self.assertEqual(
            Decimal(str(response.data["net_paid"])),
            Decimal("3000.00")
        )

        self.assertEqual(
            Decimal(
                str(response.data["outstanding_balance"])
            ),
            Decimal("3000.00")
        )

        self.assertTrue(
            response.data["ledger_consistent"]
        )