from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.db.models import Sum
from django.utils import timezone

from rest_framework import status
from rest_framework.test import APITestCase

from bookings.models import Booking
from customers.models import Customer
from rooms.models import Room
from payments.models import Payment


User = get_user_model()


class PaymentManagementTests(APITestCase):

    # ==========================================
    # TEST DATA
    # ==========================================

    @classmethod
    def setUpTestData(cls):

        # Create roles

        admin_group, _ = Group.objects.get_or_create(
            name="Administrator"
        )

        receptionist_group, _ = Group.objects.get_or_create(
            name="Receptionist"
        )

        housekeeping_group, _ = Group.objects.get_or_create(
            name="Housekeeping"
        )

        # Create users

        cls.admin = User.objects.create_user(
            username="test_admin",
            password="TestPassword123!"
        )

        cls.admin.groups.add(admin_group)

        cls.receptionist = User.objects.create_user(
            username="test_receptionist",
            password="TestPassword123!"
        )

        cls.receptionist.groups.add(receptionist_group)

        cls.housekeeping = User.objects.create_user(
            username="test_housekeeping",
            password="TestPassword123!"
        )

        cls.housekeeping.groups.add(housekeeping_group)

        # Create customer

        cls.customer = Customer.objects.create(
            name="Test Customer",
            gender="Male",
            email="customer@example.com",
            phone="9999999999",
            country="India",
            address="Test Address",
            id_type="Other",
            id_number="TEST-ID-001"
        )

        # Create room

        cls.room = Room.objects.create(
            room_number="501",
            room_type="Deluxe",
            price=Decimal("2000.00"),
            availability="Available",
            cleaning_status="Clean"
        )


    def setUp(self):

        self.client.force_authenticate(
            user=self.admin
        )

        self.check_in = (
            timezone.now() + timedelta(days=5)
        )

        self.check_out = (
            self.check_in + timedelta(days=3)
        )


    # ==========================================
    # HELPER METHODS
    # ==========================================

    def create_booking(self, deposit="0.00"):

        response = self.client.post(
            "/api/bookings/",
            {
                "customer": self.customer.id,
                "room": self.room.id,
                "check_in": self.check_in.isoformat(),
                "check_out": self.check_out.isoformat(),
                "deposit": deposit,
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
            response.data
        )

        return Booking.objects.get(
            id=response.data["id"]
        )


    def make_payment(
        self,
        booking,
        amount="1000.00",
        method="UPI"
    ):

        return self.client.post(
            f"/api/bookings/{booking.id}/payment/",
            {
                "amount": amount,
                "payment_method": method,
                "external_reference": "TEST-PAYMENT",
                "notes": "Automated test payment"
            },
            format="json"
        )


    def create_payment(
        self,
        booking,
        amount="1000.00",
        method="UPI"
    ):

        existing_ids = list(
            Payment.objects.filter(
                booking=booking
            ).values_list("id", flat=True)
        )

        response = self.make_payment(
            booking,
            amount,
            method
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data
        )

        return Payment.objects.filter(
            booking=booking,
            transaction_type="Payment"
        ).exclude(
            id__in=existing_ids
        ).get()


    def make_refund(
        self,
        payment,
        amount="500.00",
        reason="Automated test refund"
    ):

        return self.client.post(
            f"/api/payments/{payment.id}/refund/",
            {
                "amount": amount,
                "reason": reason,
                "payment_method": "UPI",
                "external_reference": "TEST-REFUND"
            },
            format="json"
        )


    def assert_ledger_consistent(self, booking):

        booking.refresh_from_db()

        payments = Payment.objects.filter(
            booking=booking,
            transaction_type="Payment"
        ).aggregate(
            total=Sum("amount")
        )["total"] or Decimal("0.00")

        refunds = Payment.objects.filter(
            booking=booking,
            transaction_type="Refund"
        ).aggregate(
            total=Sum("amount")
        )["total"] or Decimal("0.00")

        self.assertEqual(
            booking.deposit,
            payments - refunds
        )

        self.assertGreaterEqual(
            booking.deposit,
            Decimal("0.00")
        )

        self.assertLessEqual(
            booking.deposit,
            booking.total_amount
        )


    def get_records(self, response):

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data
        )

        if isinstance(response.data, list):
            return response.data

        return response.data["results"]


    # ==========================================
    # INITIAL DEPOSIT TESTS
    # ==========================================

    def test_01_booking_without_deposit(self):

        booking = self.create_booking()

        self.assertEqual(
            booking.deposit,
            Decimal("0.00")
        )

        self.assertEqual(
            booking.total_amount,
            Decimal("6000.00")
        )

        self.assertEqual(
            Payment.objects.filter(
                booking=booking
            ).count(),
            0
        )

        self.assert_ledger_consistent(booking)


    def test_02_initial_deposit_creates_payment(self):

        booking = self.create_booking("1500.00")

        payment = Payment.objects.get(
            booking=booking
        )

        self.assertEqual(
            payment.amount,
            Decimal("1500.00")
        )

        self.assertEqual(
            payment.transaction_type,
            "Payment"
        )

        self.assertEqual(
            payment.recorded_by,
            self.admin
        )

        self.assertFalse(payment.is_legacy)

        self.assert_ledger_consistent(booking)


    def test_03_initial_deposit_updates_balance(self):

        booking = self.create_booking("2000.00")

        self.assertEqual(
            booking.balance,
            Decimal("4000.00")
        )

        self.assert_ledger_consistent(booking)


    def test_04_excessive_initial_deposit_rejected(self):

        response = self.client.post(
            "/api/bookings/",
            {
                "customer": self.customer.id,
                "room": self.room.id,
                "check_in": self.check_in.isoformat(),
                "check_out": self.check_out.isoformat(),
                "deposit": "7000.00"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.assertEqual(
            Booking.objects.count(),
            0
        )

        self.assertEqual(
            Payment.objects.count(),
            0
        )


    # ==========================================
    # ADDITIONAL PAYMENT TESTS
    # ==========================================

    def test_05_additional_payment(self):

        booking = self.create_booking("1000.00")

        payment = self.create_payment(
            booking,
            "2000.00"
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.deposit,
            Decimal("3000.00")
        )

        self.assertEqual(
            booking.balance,
            Decimal("3000.00")
        )

        self.assertEqual(
            payment.amount,
            Decimal("2000.00")
        )

        self.assert_ledger_consistent(booking)


    def test_06_payment_method_is_saved(self):

        booking = self.create_booking()

        payment = self.create_payment(
            booking,
            "1000.00",
            "Card"
        )

        self.assertEqual(
            payment.payment_method,
            "Card"
        )


    def test_07_payment_metadata_is_saved(self):

        booking = self.create_booking()

        payment = self.create_payment(booking)

        self.assertEqual(
            payment.external_reference,
            "TEST-PAYMENT"
        )

        self.assertEqual(
            payment.notes,
            "Automated test payment"
        )

        self.assertEqual(
            payment.recorded_by,
            self.admin
        )


    def test_08_full_payment(self):

        booking = self.create_booking()

        self.create_payment(
            booking,
            "6000.00"
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.balance,
            Decimal("0.00")
        )

        self.assert_ledger_consistent(booking)


    def test_09_excessive_payment_rejected(self):

        booking = self.create_booking("5000.00")

        response = self.make_payment(
            booking,
            "2000.00"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.deposit,
            Decimal("5000.00")
        )

        self.assertEqual(
            booking.payments.count(),
            1
        )

        self.assert_ledger_consistent(booking)


    def test_10_negative_payment_rejected(self):

        booking = self.create_booking()

        response = self.make_payment(
            booking,
            "-100.00"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.assertEqual(
            booking.payments.count(),
            0
        )

        self.assert_ledger_consistent(booking)


    def test_11_zero_payment_rejected(self):

        booking = self.create_booking()

        response = self.make_payment(
            booking,
            "0.00"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.assert_ledger_consistent(booking)


    def test_12_invalid_payment_method_rejected(self):

        booking = self.create_booking()

        response = self.make_payment(
            booking,
            "1000.00",
            "Invalid Method"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.assert_ledger_consistent(booking)


    def test_13_multiple_payments(self):

        booking = self.create_booking("500.00")

        self.create_payment(booking, "1000.00")
        self.create_payment(booking, "1500.00")
        self.create_payment(booking, "2000.00")

        booking.refresh_from_db()

        self.assertEqual(
            booking.deposit,
            Decimal("5000.00")
        )

        self.assertEqual(
            booking.payments.count(),
            4
        )

        self.assert_ledger_consistent(booking)


    def test_14_transaction_references_are_unique(self):

        booking = self.create_booking()

        first = self.create_payment(booking)

        second = self.create_payment(booking)

        self.assertNotEqual(
            first.transaction_reference,
            second.transaction_reference
        )


    def test_15_payment_on_cancelled_booking_rejected(self):

        booking = self.create_booking()

        response = self.client.post(
            f"/api/bookings/{booking.id}/cancel/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        response = self.make_payment(booking)

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.assert_ledger_consistent(booking)


    # ==========================================
    # REFUND TESTS
    # ==========================================

    def test_16_partial_refund(self):

        booking = self.create_booking()

        payment = self.create_payment(
            booking,
            "2000.00"
        )

        response = self.make_refund(
            payment,
            "500.00"
        )

        self.assertIn(
            response.status_code,
            [
                status.HTTP_200_OK,
                status.HTTP_201_CREATED
            ],
            response.data
        )

        refund = Payment.objects.get(
            original_payment=payment,
            transaction_type="Refund"
        )

        self.assertEqual(
            refund.amount,
            Decimal("500.00")
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.deposit,
            Decimal("1500.00")
        )

        self.assert_ledger_consistent(booking)


    def test_17_full_refund(self):

        booking = self.create_booking()

        payment = self.create_payment(
            booking,
            "2000.00"
        )

        response = self.make_refund(
            payment,
            "2000.00"
        )

        self.assertIn(
            response.status_code,
            [200, 201],
            response.data
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.deposit,
            Decimal("0.00")
        )

        self.assertEqual(
            booking.balance,
            Decimal("6000.00")
        )

        self.assert_ledger_consistent(booking)


    def test_18_excessive_refund_rejected(self):

        booking = self.create_booking()

        payment = self.create_payment(
            booking,
            "1000.00"
        )

        response = self.make_refund(
            payment,
            "1500.00"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.assertEqual(
            payment.refunds.count(),
            0
        )

        self.assert_ledger_consistent(booking)


    def test_19_multiple_partial_refunds(self):

        booking = self.create_booking()

        payment = self.create_payment(
            booking,
            "2000.00"
        )

        first = self.make_refund(
            payment,
            "500.00"
        )

        second = self.make_refund(
            payment,
            "700.00"
        )

        self.assertIn(first.status_code, [200, 201])
        self.assertIn(second.status_code, [200, 201])

        booking.refresh_from_db()

        self.assertEqual(
            booking.deposit,
            Decimal("800.00")
        )

        self.assertEqual(
            payment.refunds.count(),
            2
        )

        self.assert_ledger_consistent(booking)


    def test_20_cumulative_refund_limit(self):

        booking = self.create_booking()

        payment = self.create_payment(
            booking,
            "1000.00"
        )

        response = self.make_refund(
            payment,
            "700.00"
        )

        self.assertIn(
            response.status_code,
            [200, 201]
        )

        response = self.make_refund(
            payment,
            "400.00"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.deposit,
            Decimal("300.00")
        )

        self.assertEqual(
            payment.refunds.count(),
            1
        )

        self.assert_ledger_consistent(booking)


    def test_21_refund_reason_required(self):

        booking = self.create_booking()

        payment = self.create_payment(booking)

        response = self.make_refund(
            payment,
            "500.00",
            reason=""
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.assert_ledger_consistent(booking)


    def test_22_negative_refund_rejected(self):

        booking = self.create_booking()

        payment = self.create_payment(booking)

        response = self.make_refund(
            payment,
            "-500.00"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.assert_ledger_consistent(booking)


    def test_23_zero_refund_rejected(self):

        booking = self.create_booking()

        payment = self.create_payment(booking)

        response = self.make_refund(
            payment,
            "0.00"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.assert_ledger_consistent(booking)


    def test_24_refund_of_refund_rejected(self):

        booking = self.create_booking()

        payment = self.create_payment(booking)

        response = self.make_refund(
            payment,
            "500.00"
        )

        self.assertIn(
            response.status_code,
            [200, 201]
        )

        refund = Payment.objects.get(
            original_payment=payment
        )

        response = self.make_refund(
            refund,
            "100.00"
        )

        self.assertIn(
            response.status_code,
            [400, 404]
        )

        self.assert_ledger_consistent(booking)


    def test_25_refundable_amount_endpoint(self):

        booking = self.create_booking()

        payment = self.create_payment(
            booking,
            "2000.00"
        )

        response = self.make_refund(
            payment,
            "500.00"
        )

        self.assertIn(
            response.status_code,
            [200, 201]
        )

        response = self.client.get(
            f"/api/payments/{payment.id}/refundable/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            Decimal(str(
                response.data["maximum_refund"]
            )),
            Decimal("1500.00")
        )

        self.assertTrue(
            response.data["can_refund"]
        )


    def test_26_refund_preserves_original_payment(self):

        booking = self.create_booking()

        payment = self.create_payment(
            booking,
            "2000.00"
        )

        original_reference = (
            payment.transaction_reference
        )

        response = self.make_refund(
            payment,
            "500.00"
        )

        self.assertIn(
            response.status_code,
            [200, 201]
        )

        payment.refresh_from_db()

        self.assertEqual(
            payment.amount,
            Decimal("2000.00")
        )

        self.assertEqual(
            payment.transaction_reference,
            original_reference
        )

        self.assertEqual(
            payment.transaction_type,
            "Payment"
        )

        self.assert_ledger_consistent(booking)


    # ==========================================
    # BOOKING LIFECYCLE TESTS
    # ==========================================

    def test_27_paid_booking_cannot_be_cancelled(self):

        booking = self.create_booking("1000.00")

        response = self.client.post(
            f"/api/bookings/{booking.id}/cancel/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.status,
            "Reserved"
        )


    def test_28_booking_cancellation_after_full_refund(self):

        booking = self.create_booking("1000.00")

        payment = booking.payments.get(
            transaction_type="Payment"
        )

        response = self.make_refund(
            payment,
            "1000.00"
        )

        self.assertIn(
            response.status_code,
            [200, 201]
        )

        response = self.client.post(
            f"/api/bookings/{booking.id}/cancel/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.status,
            "Cancelled"
        )

        self.assertEqual(
            booking.deposit,
            Decimal("0.00")
        )

        self.assert_ledger_consistent(booking)


    def test_29_partial_refund_does_not_allow_cancellation(self):

        booking = self.create_booking("2000.00")

        payment = booking.payments.get(
            transaction_type="Payment"
        )

        response = self.make_refund(
            payment,
            "1000.00"
        )

        self.assertIn(
            response.status_code,
            [200, 201]
        )

        response = self.client.post(
            f"/api/bookings/{booking.id}/cancel/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.assert_ledger_consistent(booking)


    def test_30_checked_in_booking_refund_rejected(self):

        booking = self.create_booking("1000.00")

        payment = booking.payments.get(
            transaction_type="Payment"
        )

        # Arrange checked-in state for this test.

        booking.status = "Checked In"

        booking.actual_check_in = timezone.now()

        booking.save(
            update_fields=[
                "status",
                "actual_check_in"
            ]
        )

        Room.objects.filter(
            id=booking.room_id
        ).update(
            availability="Occupied"
        )

        response = self.make_refund(
            payment,
            "500.00"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.assert_ledger_consistent(booking)


    def test_31_unpaid_booking_cannot_checkout(self):

        booking = self.create_booking("1000.00")

        booking.status = "Checked In"

        booking.actual_check_in = timezone.now()

        booking.save(
            update_fields=[
                "status",
                "actual_check_in"
            ]
        )

        Room.objects.filter(
            id=booking.room_id
        ).update(
            availability="Occupied"
        )

        response = self.client.post(
            f"/api/bookings/{booking.id}/check-out/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.assert_ledger_consistent(booking)


    def test_32_checkout_after_full_payment(self):

        booking = self.create_booking("6000.00")

        booking.status = "Checked In"

        booking.actual_check_in = timezone.now()

        booking.save(
            update_fields=[
                "status",
                "actual_check_in"
            ]
        )

        Room.objects.filter(
            id=booking.room_id
        ).update(
            availability="Occupied"
        )

        response = self.client.post(
            f"/api/bookings/{booking.id}/check-out/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data
        )

        booking.refresh_from_db()

        self.room.refresh_from_db()

        self.assertEqual(
            booking.status,
            "Checked Out"
        )

        self.assertEqual(
            self.room.availability,
            "Available"
        )

        self.assertEqual(
            self.room.cleaning_status,
            "Dirty"
        )

        self.assert_ledger_consistent(booking)


    # ==========================================
    # PAYMENT HISTORY API TESTS
    # ==========================================

    def test_33_payment_list(self):

        booking = self.create_booking()

        self.create_payment(booking)

        response = self.client.get(
            "/api/payments/"
        )

        records = self.get_records(response)

        self.assertEqual(len(records), 1)


    def test_34_payment_detail(self):

        booking = self.create_booking()

        payment = self.create_payment(booking)

        response = self.client.get(
            f"/api/payments/{payment.id}/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            response.data["id"],
            payment.id
        )

        self.assertEqual(
            response.data["transaction_reference"],
            payment.transaction_reference
        )


    def test_35_booking_payment_history(self):

        booking = self.create_booking("1000.00")

        self.create_payment(
            booking,
            "500.00"
        )

        response = self.client.get(
            f"/api/bookings/{booking.id}/payments/"
        )

        records = self.get_records(response)

        self.assertEqual(len(records), 2)


    def test_36_booking_payment_summary(self):

        booking = self.create_booking()

        payment = self.create_payment(
            booking,
            "2000.00"
        )

        response = self.make_refund(
            payment,
            "500.00"
        )

        self.assertIn(
            response.status_code,
            [200, 201]
        )

        response = self.client.get(
            f"/api/bookings/{booking.id}/payment-summary/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        data = response.data

        self.assertEqual(
            Decimal(str(data["total_payments"])),
            Decimal("2000.00")
        )

        self.assertEqual(
            Decimal(str(data["total_refunds"])),
            Decimal("500.00")
        )

        self.assertEqual(
            Decimal(str(data["net_paid"])),
            Decimal("1500.00")
        )

        self.assertEqual(
            Decimal(str(data["outstanding_balance"])),
            Decimal("4500.00")
        )

        self.assertTrue(
            data["ledger_consistent"]
        )


    def test_37_payment_method_filter(self):

        booking = self.create_booking()

        self.create_payment(
            booking,
            "1000.00",
            "Cash"
        )

        self.create_payment(
            booking,
            "1000.00",
            "UPI"
        )

        response = self.client.get(
            "/api/payments/",
            {"payment_method": "UPI"}
        )

        records = self.get_records(response)

        self.assertEqual(len(records), 1)

        self.assertEqual(
            records[0]["payment_method"],
            "UPI"
        )


    def test_38_transaction_type_filter(self):

        booking = self.create_booking()

        payment = self.create_payment(booking)

        response = self.make_refund(payment)

        self.assertIn(
            response.status_code,
            [200, 201]
        )

        response = self.client.get(
            "/api/payments/",
            {"transaction_type": "Refund"}
        )

        records = self.get_records(response)

        self.assertEqual(len(records), 1)

        self.assertEqual(
            records[0]["transaction_type"],
            "Refund"
        )


    def test_39_transaction_reference_search(self):

        booking = self.create_booking()

        payment = self.create_payment(booking)

        response = self.client.get(
            "/api/payments/",
            {
                "search":
                    payment.transaction_reference
            }
        )

        records = self.get_records(response)

        self.assertEqual(len(records), 1)

        self.assertEqual(
            records[0]["id"],
            payment.id
        )


    def test_40_customer_name_search(self):

        booking = self.create_booking()

        self.create_payment(booking)

        response = self.client.get(
            "/api/payments/",
            {"search": "Test Customer"}
        )

        records = self.get_records(response)

        self.assertEqual(len(records), 1)


    def test_41_payment_pagination(self):

        booking = self.create_booking()

        for _ in range(3):

            self.create_payment(
                booking,
                "100.00"
            )

        response = self.client.get(
            "/api/payments/",
            {
                "page": 1,
                "page_size": 2
            }
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            response.data["count"],
            3
        )

        self.assertEqual(
            len(response.data["results"]),
            2
        )

        self.assertIsNotNone(
            response.data["next"]
        )


    def test_42_payment_amount_ordering(self):

        booking = self.create_booking()

        self.create_payment(booking, "100.00")
        self.create_payment(booking, "500.00")
        self.create_payment(booking, "300.00")

        response = self.client.get(
            "/api/payments/",
            {"ordering": "-amount"}
        )

        records = self.get_records(response)

        amounts = [
            Decimal(str(record["amount"]))
            for record in records
        ]

        self.assertEqual(
            amounts,
            [
                Decimal("500.00"),
                Decimal("300.00"),
                Decimal("100.00")
            ]
        )


    # ==========================================
    # FINANCIAL SUMMARY TESTS
    # ==========================================

    def test_43_financial_summary(self):

        booking = self.create_booking()

        payment = self.create_payment(
            booking,
            "2000.00"
        )

        self.create_payment(
            booking,
            "1000.00"
        )

        response = self.make_refund(
            payment,
            "500.00"
        )

        self.assertIn(
            response.status_code,
            [200, 201]
        )

        response = self.client.get(
            "/api/payments/summary/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        data = response.data

        self.assertEqual(
            Decimal(str(data["total_payments"])),
            Decimal("3000.00")
        )

        self.assertEqual(
            Decimal(str(data["total_refunds"])),
            Decimal("500.00")
        )

        self.assertEqual(
            Decimal(str(data["net_collections"])),
            Decimal("2500.00")
        )

        self.assertEqual(
            data["transaction_count"],
            3
        )


    # ==========================================
    # ROLE-BASED ACCESS TESTS
    # ==========================================

    def test_44_receptionist_can_record_payment(self):

        booking = self.create_booking()

        self.client.force_authenticate(
            user=self.receptionist
        )

        payment = self.create_payment(booking)

        self.assertEqual(
            payment.recorded_by,
            self.receptionist
        )

        self.assert_ledger_consistent(booking)


    def test_45_receptionist_cannot_refund(self):

        booking = self.create_booking()

        payment = self.create_payment(booking)

        self.client.force_authenticate(
            user=self.receptionist
        )

        response = self.make_refund(payment)

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN
        )

        self.assert_ledger_consistent(booking)


    def test_46_receptionist_can_view_history(self):

        self.client.force_authenticate(
            user=self.receptionist
        )

        response = self.client.get(
            "/api/payments/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )


    def test_47_receptionist_cannot_view_financial_summary(self):

        self.client.force_authenticate(
            user=self.receptionist
        )

        response = self.client.get(
            "/api/payments/summary/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN
        )


    def test_48_housekeeping_cannot_view_payments(self):

        self.client.force_authenticate(
            user=self.housekeeping
        )

        response = self.client.get(
            "/api/payments/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN
        )


    def test_49_housekeeping_cannot_record_payment(self):

        booking = self.create_booking()

        self.client.force_authenticate(
            user=self.housekeeping
        )

        response = self.make_payment(booking)

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN
        )

        self.assert_ledger_consistent(booking)


    def test_50_unauthenticated_access_rejected(self):

        self.client.force_authenticate(user=None)

        response = self.client.get(
            "/api/payments/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_401_UNAUTHORIZED
        )


    # ==========================================
    # PDF RECEIPT TESTS
    # ==========================================

    def test_51_payment_receipt_pdf(self):

        booking = self.create_booking()

        payment = self.create_payment(booking)

        response = self.client.get(
            f"/api/payments/{payment.id}/receipt/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            response["Content-Type"],
            "application/pdf"
        )

        self.assertIn(
            "GrandStay_Payment_",
            response["Content-Disposition"]
        )

        try:

            pdf_data = b"".join(
                response.streaming_content
            )

            self.assertTrue(
                pdf_data.startswith(b"%PDF-")
            )

            self.assertGreater(
                len(pdf_data),
                1000
            )

        finally:

            response.close()


    def test_52_refund_receipt_pdf(self):

        booking = self.create_booking()

        payment = self.create_payment(booking)

        response = self.make_refund(payment)

        self.assertIn(
            response.status_code,
            [200, 201]
        )

        refund = Payment.objects.get(
            original_payment=payment
        )

        response = self.client.get(
            f"/api/payments/{refund.id}/receipt/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            response["Content-Type"],
            "application/pdf"
        )

        self.assertIn(
            "GrandStay_Refund_",
            response["Content-Disposition"]
        )

        try:

            pdf_data = b"".join(
                response.streaming_content
            )

            self.assertTrue(
                pdf_data.startswith(b"%PDF-")
            )

        finally:

            response.close()


    def test_53_receptionist_can_download_receipt(self):

        booking = self.create_booking()

        payment = self.create_payment(booking)

        self.client.force_authenticate(
            user=self.receptionist
        )

        response = self.client.get(
            f"/api/payments/{payment.id}/receipt/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        response.close()


    def test_54_housekeeping_cannot_download_receipt(self):

        booking = self.create_booking()

        payment = self.create_payment(booking)

        self.client.force_authenticate(
            user=self.housekeeping
        )

        response = self.client.get(
            f"/api/payments/{payment.id}/receipt/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN
        )


    def test_55_nonexistent_receipt_returns_404(self):

        response = self.client.get(
            "/api/payments/999999/receipt/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_404_NOT_FOUND
        )


    # ==========================================
    # LEDGER INTEGRITY TESTS
    # ==========================================

    def test_56_ledger_mismatch_detected(self):

        booking = self.create_booking("1000.00")

        # Deliberately corrupt the cached deposit
        # inside the isolated test database.

        Booking.objects.filter(
            id=booking.id
        ).update(
            deposit=Decimal("1500.00")
        )

        response = self.client.get(
            f"/api/bookings/{booking.id}/payment-summary/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertFalse(
            response.data["ledger_consistent"]
        )


    def test_57_payment_rejected_when_ledger_inconsistent(self):

        booking = self.create_booking("1000.00")

        Booking.objects.filter(
            id=booking.id
        ).update(
            deposit=Decimal("1500.00")
        )

        response = self.make_payment(
            booking,
            "500.00"
        )

        self.assertIn(
            response.status_code,
            [400, 409]
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.deposit,
            Decimal("1500.00")
        )

        self.assertEqual(
            booking.payments.count(),
            1
        )


    def test_58_payment_records_cannot_be_deleted_via_api(self):

        booking = self.create_booking()

        payment = self.create_payment(booking)

        response = self.client.delete(
            f"/api/payments/{payment.id}/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_405_METHOD_NOT_ALLOWED
        )

        self.assertTrue(
            Payment.objects.filter(
                id=payment.id
            ).exists()
        )

        self.assert_ledger_consistent(booking)


    def test_59_payment_records_cannot_be_edited_via_api(self):

        booking = self.create_booking()

        payment = self.create_payment(booking)

        response = self.client.patch(
            f"/api/payments/{payment.id}/",
            {"amount": "1.00"},
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_405_METHOD_NOT_ALLOWED
        )

        payment.refresh_from_db()

        self.assertEqual(
            payment.amount,
            Decimal("1000.00")
        )

        self.assert_ledger_consistent(booking)


    def test_60_direct_payment_creation_not_allowed(self):

        booking = self.create_booking()

        response = self.client.post(
            "/api/payments/",
            {
                "booking": booking.id,
                "amount": "1000.00",
                "payment_method": "Cash",
                "transaction_type": "Payment"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_405_METHOD_NOT_ALLOWED
        )

        self.assertEqual(
            booking.payments.count(),
            0
        )

        self.assert_ledger_consistent(booking)