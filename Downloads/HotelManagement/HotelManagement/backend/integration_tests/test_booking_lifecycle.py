from datetime import timedelta
from decimal import Decimal

from django.utils import timezone

from bookings.models import Booking
from payments.models import Payment
from housekeeping.models import HousekeepingTask

from .base import HotelIntegrationTestCase


class BookingLifecycleIntegrationTests(
    HotelIntegrationTestCase
):

    def test_01_complete_booking_lifecycle(self):

        self.authenticate_receptionist()

        booking = self.create_booking(
            deposit="2000.00"
        )

        self.assertEqual(
            booking.status,
            "Reserved"
        )

        self.assertEqual(
            booking.total_amount,
            Decimal("6000.00")
        )

        self.assertEqual(
            booking.deposit,
            Decimal("2000.00")
        )

        self.assert_ledger_consistent(booking)

        # Check in

        self.check_in_booking(booking)

        self.room.refresh_from_db()

        self.assertEqual(
            booking.status,
            "Checked In"
        )

        self.assertEqual(
            self.room.availability,
            "Occupied"
        )

        self.assertIsNotNone(
            booking.actual_check_in
        )

        # Complete outstanding payment

        self.settle_booking(booking)

        self.assertEqual(
            booking.deposit,
            booking.total_amount
        )

        self.assert_ledger_consistent(booking)

        # Check out

        self.check_out_booking(booking)

        self.room.refresh_from_db()

        self.assertEqual(
            booking.status,
            "Checked Out"
        )

        self.assertIsNotNone(
            booking.actual_check_out
        )

        self.assertEqual(
            self.room.availability,
            "Available"
        )

        self.assertEqual(
            self.room.cleaning_status,
            "Dirty"
        )

        self.assertEqual(
            HousekeepingTask.objects.filter(
                booking=booking,
                task_type="Checkout Cleaning"
            ).count(),
            1
        )

    def test_02_overlapping_booking_is_rejected(self):

        booking = self.create_booking()

        response = self.client.post(
            "/api/bookings/",
            {
                "customer": self.customer.id,
                "room": self.room.id,
                "check_in": booking.check_in.isoformat(),
                "check_out": booking.check_out.isoformat(),
                "deposit": "0.00"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            400
        )

        self.assertEqual(
            Booking.objects.filter(
                room=self.room
            ).count(),
            1
        )

    def test_03_maintenance_room_booking_rejected(self):

        check_in = timezone.now()

        check_out = check_in + timedelta(days=2)

        response = self.client.post(
            "/api/bookings/",
            {
                "customer": self.customer.id,
                "room": self.maintenance_room.id,
                "check_in": check_in.isoformat(),
                "check_out": check_out.isoformat(),
                "deposit": "0.00"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            400
        )

        self.assertFalse(
            Booking.objects.filter(
                room=self.maintenance_room
            ).exists()
        )

    def test_04_checkout_with_balance_rejected(self):

        booking = self.create_booking(
            deposit="1000.00"
        )

        self.check_in_booking(booking)

        response = self.client.post(
            f"/api/bookings/{booking.id}/check-out/",
            {},
            format="json"
        )

        self.assertEqual(
            response.status_code,
            400
        )

        booking.refresh_from_db()

        self.room.refresh_from_db()

        self.assertEqual(
            booking.status,
            "Checked In"
        )

        self.assertEqual(
            self.room.availability,
            "Occupied"
        )

        self.assertFalse(
            HousekeepingTask.objects.filter(
                booking=booking
            ).exists()
        )

    def test_05_duplicate_checkout_rejected(self):

        booking = self.create_booking()

        self.check_in_booking(booking)

        self.settle_booking(booking)

        self.check_out_booking(booking)

        response = self.client.post(
            f"/api/bookings/{booking.id}/check-out/",
            {},
            format="json"
        )

        self.assertEqual(
            response.status_code,
            400
        )

        self.assertEqual(
            HousekeepingTask.objects.filter(
                booking=booking
            ).count(),
            1
        )

    def test_06_cancel_unpaid_booking(self):

        booking = self.create_booking()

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

        self.assertFalse(
            Payment.objects.filter(
                booking=booking
            ).exists()
        )

    def test_07_paid_booking_cannot_be_cancelled(self):

        booking = self.create_booking(
            deposit="1000.00"
        )

        response = self.client.post(
            f"/api/bookings/{booking.id}/cancel/",
            {},
            format="json"
        )

        self.assertEqual(
            response.status_code,
            400
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.status,
            "Reserved"
        )

        self.assert_ledger_consistent(booking)

    def test_08_available_room_search(self):

        check_in = timezone.now() + timedelta(days=1)

        check_out = check_in + timedelta(days=2)

        response = self.client.get(
            "/api/bookings/available-rooms/",
            {
                "check_in": check_in.isoformat(),
                "check_out": check_out.isoformat()
            }
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        room_ids = [
            room["id"]
            for room in response.data["rooms"]
        ]

        self.assertIn(
            self.room.id,
            room_ids
        )

        self.assertNotIn(
            self.maintenance_room.id,
            room_ids
        )

    def test_09_customer_registration(self):

        self.authenticate_receptionist()

        response = self.client.post(
            "/api/customers/",
            {
                "name": "New Integration Guest",
                "gender": "Male",
                "email": "newguest@example.com",
                "phone": "7777777777",
                "country": "India",
                "address": "Test Address",
                "id_type": "Passport",
                "id_number": "NEWTEST123"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            201,
            response.data
        )

        self.assertEqual(
            response.data["name"],
            "New Integration Guest"
        )

    def test_10_invoice_generation(self):

        booking = self.create_booking()

        self.check_in_booking(booking)

        self.settle_booking(booking)

        self.check_out_booking(booking)

        response = self.client.get(
            f"/api/bookings/{booking.id}/invoice/"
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