from datetime import timedelta
from decimal import Decimal

from django.contrib.auth.models import User, Group
from django.urls import reverse
from django.utils import timezone

from rest_framework import status
from rest_framework.test import APITestCase

from customers.models import Customer
from rooms.models import Room

from .models import Booking
from .services import calculate_overdue_duration
from payments.models import Payment


# ==========================================
# BOOKING LIFECYCLE TESTS
# ==========================================

class BookingLifecycleTests(APITestCase):

    def setUp(self):

        # Create test roles

        admin_group, _ = Group.objects.get_or_create(
            name="Administrator"
        )

        receptionist_group, _ = Group.objects.get_or_create(
            name="Receptionist"
        )

        housekeeping_group, _ = Group.objects.get_or_create(
            name="Housekeeping"
        )

        # Create test users

        self.admin = User.objects.create_user(
            username="test_admin",
            password="TestAdmin123!"
        )

        self.admin.groups.add(admin_group)

        self.receptionist = User.objects.create_user(
            username="test_receptionist",
            password="TestReception123!"
        )

        self.receptionist.groups.add(receptionist_group)

        self.housekeeping = User.objects.create_user(
            username="test_housekeeping",
            password="TestHousekeeping123!"
        )

        self.housekeeping.groups.add(housekeeping_group)

        self.client.force_authenticate(user=self.admin)

        # Create test customer

        self.customer = Customer.objects.create(
            name="Test Customer",
            gender="Male",
            email="customer@example.com",
            phone="9999999999",
            country="India",
            address="Test Address",
            id_type="Passport",
            id_number="TEST12345"
        )

        # Create test rooms

        self.room = Room.objects.create(
            room_number="101",
            room_type="Double",
            price=Decimal("1500.00"),
            availability="Available",
            cleaning_status="Clean"
        )

        self.second_room = Room.objects.create(
            room_number="102",
            room_type="Single",
            price=Decimal("1000.00"),
            availability="Available",
            cleaning_status="Clean"
        )

        # Reservation dates

        self.now = timezone.now()

        self.check_in = self.now + timedelta(days=5)

        self.check_out = self.check_in + timedelta(days=3)

        self.booking_url = reverse("booking-list")


    # ======================================
    # HELPER METHODS
    # ======================================

    def booking_payload(self, **overrides):

        payload = {
            "customer": self.customer.id,
            "room": self.room.id,
            "check_in": self.check_in.isoformat(),
            "check_out": self.check_out.isoformat(),
            "deposit": "0.00",
        }

        payload.update(overrides)

        return payload

    def create_booking(self, **overrides):

        data = {
            "customer": self.customer,
            "room": self.room,
            "check_in": self.check_in,
            "check_out": self.check_out,
            "total_amount": Decimal("4500.00"),
            "deposit": Decimal("0.00"),
            "status": "Reserved",
        }

        data.update(overrides)
        booking = Booking.objects.create(**data)

        if booking.deposit > Decimal("0.00"):
            Payment.objects.create(
                booking=booking,
                amount=booking.deposit,
                transaction_type="Payment",
                payment_method="Unknown",
            )

        return booking

    def create_current_booking(self, **overrides):

        data = {
            "check_in": self.now - timedelta(hours=2),
            "check_out": self.now + timedelta(days=1),
            "total_amount": Decimal("3000.00"),
        }

        data.update(overrides)

        return self.create_booking(**data)

    def create_checked_in_booking(self, **overrides):

        data = {
            "status": "Checked In",
            "actual_check_in": self.now - timedelta(hours=1),
        }

        data.update(overrides)

        booking = self.create_current_booking(**data)

        booking.room.availability = "Occupied"

        booking.room.save(
            update_fields=["availability"]
        )

        return booking

    def action_url(self, booking, action):

        return f"/api/bookings/{booking.id}/{action}/"


    # ======================================
    # 1. BOOKING CREATION
    # ======================================

    def test_create_booking_success(self):

        response = self.client.post(
            self.booking_url,
            self.booking_payload(),
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED
        )

        booking = Booking.objects.get(
            id=response.data["id"]
        )

        self.assertEqual(
            booking.status,
            "Reserved"
        )

        self.assertEqual(
            booking.total_amount,
            Decimal("4500.00")
        )

        self.room.refresh_from_db()

        self.assertEqual(
            self.room.availability,
            "Available"
        )


    # ======================================
    # 2. INVALID BOOKING DATES
    # ======================================

    def test_invalid_booking_dates(self):

        response = self.client.post(
            self.booking_url,
            self.booking_payload(
                check_out=self.check_in.isoformat()
            ),
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.assertEqual(Booking.objects.count(), 0)


    # ======================================
    # 3. NEGATIVE DEPOSIT
    # ======================================

    def test_negative_deposit(self):

        response = self.client.post(
            self.booking_url,
            self.booking_payload(
                deposit="-100.00"
            ),
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )


    # ======================================
    # 4. EXCESS DEPOSIT
    # ======================================

    def test_deposit_exceeds_total(self):

        response = self.client.post(
            self.booking_url,
            self.booking_payload(
                deposit="5000.00"
            ),
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )


    # ======================================
    # 5. OVERLAPPING RESERVATIONS
    # ======================================

    def test_overlapping_booking_rejected(self):

        self.create_booking()

        response = self.client.post(
            self.booking_url,
            self.booking_payload(),
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.assertEqual(Booking.objects.count(), 1)


    # ======================================
    # 6. ADJACENT RESERVATIONS
    # ======================================

    def test_adjacent_booking_allowed(self):

        self.create_booking()

        response = self.client.post(
            self.booking_url,
            self.booking_payload(
                check_in=self.check_out.isoformat(),
                check_out=(
                    self.check_out + timedelta(days=2)
                ).isoformat()
            ),
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED
        )


    # ======================================
    # 7. MAINTENANCE ROOM
    # ======================================

    def test_maintenance_room_rejected(self):

        self.room.availability = "Maintenance"

        self.room.save(
            update_fields=["availability"]
        )

        response = self.client.post(
            self.booking_url,
            self.booking_payload(),
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )


    # ======================================
    # 8. ROOM AVAILABILITY SEARCH
    # ======================================

    def test_available_room_search(self):

        response = self.client.get(
            "/api/bookings/available-rooms/",
            {
                "check_in": self.check_in.isoformat(),
                "check_out": self.check_out.isoformat(),
            }
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            response.data["available_count"],
            2
        )

        self.assertEqual(
            response.data["nights"],
            3
        )


    # ======================================
    # 9. EXCLUDE RESERVED ROOM
    # ======================================

    def test_availability_excludes_reserved_room(self):

        self.create_booking()

        response = self.client.get(
            "/api/bookings/available-rooms/",
            {
                "check_in": self.check_in.isoformat(),
                "check_out": self.check_out.isoformat(),
            }
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        room_ids = [
            room["id"]
            for room in response.data["rooms"]
        ]

        self.assertNotIn(
            self.room.id,
            room_ids
        )

        self.assertIn(
            self.second_room.id,
            room_ids
        )


    # ======================================
    # 10. ROOM TYPE FILTER
    # ======================================

    def test_availability_room_type_filter(self):

        response = self.client.get(
            "/api/bookings/available-rooms/",
            {
                "check_in": self.check_in.isoformat(),
                "check_out": self.check_out.isoformat(),
                "room_type": "Double",
            }
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            response.data["available_count"],
            1
        )

        self.assertEqual(
            response.data["rooms"][0]["id"],
            self.room.id
        )


    # ======================================
    # 11. PRICE FILTER
    # ======================================

    def test_availability_price_filter(self):

        response = self.client.get(
            "/api/bookings/available-rooms/",
            {
                "check_in": self.check_in.isoformat(),
                "check_out": self.check_out.isoformat(),
                "max_price": "1200.00",
            }
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            response.data["available_count"],
            1
        )

        self.assertEqual(
            response.data["rooms"][0]["id"],
            self.second_room.id
        )


    # ======================================
    # 12. RESCHEDULE SUCCESS
    # ======================================

    def test_reschedule_booking(self):

        booking = self.create_booking(
            deposit=Decimal("1000.00")
        )

        new_check_in = self.now + timedelta(days=15)

        new_check_out = new_check_in + timedelta(days=4)

        response = self.client.post(
            self.action_url(booking, "reschedule"),
            {
                "check_in": new_check_in.isoformat(),
                "check_out": new_check_out.isoformat(),
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.check_in,
            new_check_in
        )

        self.assertEqual(
            booking.total_amount,
            Decimal("6000.00")
        )

        self.assertEqual(
            booking.deposit,
            Decimal("1000.00")
        )


    # ======================================
    # 13. RESCHEDULE CONFLICT
    # ======================================

    def test_reschedule_conflict_rejected(self):

        booking = self.create_booking()

        new_check_in = self.now + timedelta(days=15)

        new_check_out = new_check_in + timedelta(days=3)

        self.create_booking(
            check_in=new_check_in,
            check_out=new_check_out
        )

        response = self.client.post(
            self.action_url(booking, "reschedule"),
            {
                "check_in": new_check_in.isoformat(),
                "check_out": new_check_out.isoformat(),
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.check_in,
            self.check_in
        )


    # ======================================
    # 14. RESCHEDULE CHECKED-IN BOOKING
    # ======================================

    def test_checked_in_reschedule_rejected(self):

        booking = self.create_checked_in_booking()

        response = self.client.post(
            self.action_url(booking, "reschedule"),
            {
                "check_in": self.check_in.isoformat(),
                "check_out": self.check_out.isoformat(),
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )


    # ======================================
    # 15. PARTIAL PAYMENT
    # ======================================

    def test_partial_payment(self):

        booking = self.create_booking()

        response = self.client.post(
            self.action_url(booking, "payment"),
            {
                "amount": "1000.00"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.deposit,
            Decimal("1000.00")
        )

        self.assertEqual(
            booking.balance,
            Decimal("3500.00")
        )


    # ======================================
    # 16. OVERPAYMENT
    # ======================================

    def test_overpayment_rejected(self):

        booking = self.create_booking()

        response = self.client.post(
            self.action_url(booking, "payment"),
            {
                "amount": "5000.00"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.deposit,
            Decimal("0.00")
        )


    # ======================================
    # 17. NEGATIVE PAYMENT
    # ======================================

    def test_negative_payment_rejected(self):

        booking = self.create_booking()

        response = self.client.post(
            self.action_url(booking, "payment"),
            {
                "amount": "-500.00"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )


    # ======================================
    # 18. CHECK-IN SUCCESS
    # ======================================

    def test_check_in_success(self):

        booking = self.create_current_booking()

        response = self.client.post(
            self.action_url(booking, "check-in")
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        booking.refresh_from_db()

        self.room.refresh_from_db()

        self.assertEqual(
            booking.status,
            "Checked In"
        )

        self.assertIsNotNone(
            booking.actual_check_in
        )

        self.assertEqual(
            self.room.availability,
            "Occupied"
        )


    # ======================================
    # 19. EARLY CHECK-IN
    # ======================================

    def test_early_check_in_rejected(self):

        booking = self.create_booking()

        response = self.client.post(
            self.action_url(booking, "check-in")
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )


    # ======================================
    # 20. DIRTY ROOM CHECK-IN
    # ======================================

    def test_dirty_room_check_in_rejected(self):

        booking = self.create_current_booking()

        self.room.cleaning_status = "Dirty"

        self.room.save(
            update_fields=["cleaning_status"]
        )

        response = self.client.post(
            self.action_url(booking, "check-in")
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )


    # ======================================
    # 21. CHECKOUT WITH OUTSTANDING BALANCE
    # ======================================

    def test_unpaid_checkout_rejected(self):

        booking = self.create_checked_in_booking()

        response = self.client.post(
            self.action_url(booking, "check-out")
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.status,
            "Checked In"
        )


    # ======================================
    # 22. SUCCESSFUL CHECKOUT
    # ======================================

    def test_checkout_success(self):

        booking = self.create_checked_in_booking(
            deposit=Decimal("3000.00")
        )

        response = self.client.post(
            self.action_url(booking, "check-out")
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        booking.refresh_from_db()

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


    # ======================================
    # 23. CANCEL RESERVATION
    # ======================================

    def test_cancel_reservation(self):

        booking = self.create_booking()

        response = self.client.post(
            self.action_url(booking, "cancel")
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.status,
            "Cancelled"
        )


    # ======================================
    # 24. CANCEL PAID RESERVATION
    # ======================================

    def test_paid_cancellation_rejected(self):

        booking = self.create_booking(
            deposit=Decimal("1000.00")
        )

        response = self.client.post(
            self.action_url(booking, "cancel")
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )


    # ======================================
    # 25. OVERDUE DURATION
    # ======================================

    def test_overdue_duration(self):

        booking = self.create_checked_in_booking(
            check_in=self.now - timedelta(days=2),
            check_out=self.now - timedelta(
                hours=5,
                minutes=30
            ),
            actual_check_in=self.now - timedelta(days=2)
        )

        result = calculate_overdue_duration(
            booking,
            now=self.now
        )

        self.assertTrue(
            result["is_overdue"]
        )

        self.assertEqual(
            result["overdue_minutes"],
            330
        )

        self.assertEqual(
            result["overdue_duration"],
            "5h 30m"
        )


    # ======================================
    # 26. OVERDUE API
    # ======================================

    def test_overdue_api(self):

        booking = self.create_checked_in_booking(
            check_in=self.now - timedelta(days=2),
            check_out=self.now - timedelta(hours=2),
            actual_check_in=self.now - timedelta(days=2)
        )

        response = self.client.get(
            "/api/bookings/overdue/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            response.data["overdue_count"],
            1
        )

        self.assertEqual(
            response.data["affected_rooms"],
            1
        )

        self.assertEqual(
            response.data["bookings"][0]["id"],
            booking.id
        )

        self.assertTrue(
            response.data["bookings"][0]["is_overdue"]
        )


    # ======================================
    # 27. OVERDUE ROOM BLOCKS RESERVATIONS
    # ======================================

    def test_overdue_room_blocks_booking(self):

        self.create_checked_in_booking(
            check_in=self.now - timedelta(days=2),
            check_out=self.now - timedelta(hours=2),
            actual_check_in=self.now - timedelta(days=2)
        )

        response = self.client.post(
            self.booking_url,
            self.booking_payload(),
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )


    # ======================================
    # 28. DASHBOARD OVERDUE STATISTICS
    # ======================================

    def test_dashboard_overdue_count(self):

        self.create_checked_in_booking(
            check_in=self.now - timedelta(days=2),
            check_out=self.now - timedelta(hours=2),
            actual_check_in=self.now - timedelta(days=2)
        )

        response = self.client.get(
            "/api/dashboard/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            response.data["overdue_bookings"],
            1
        )


    # ======================================
    # 29. PDF INVOICE
    # ======================================

    def test_invoice_generation(self):

        booking = self.create_booking()

        response = self.client.get(
            self.action_url(booking, "invoice")
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            response["Content-Type"],
            "application/pdf"
        )

        pdf_content = b"".join(
            response.streaming_content
        )

        self.assertTrue(
            pdf_content.startswith(b"%PDF")
        )


    # ======================================
    # 30. RECEPTIONIST ACCESS
    # ======================================

    def test_receptionist_booking_access(self):

        self.client.force_authenticate(
            user=self.receptionist
        )

        response = self.client.get(
            self.booking_url
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )


    # ======================================
    # 31. HOUSEKEEPING ACCESS
    # ======================================

    def test_housekeeping_booking_access_denied(self):

        self.client.force_authenticate(
            user=self.housekeeping
        )

        response = self.client.get(
            self.booking_url
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN
        )

        response = self.client.get(
            "/api/bookings/overdue/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN
        )


    # ======================================
    # 32. UNAUTHENTICATED ACCESS
    # ======================================

    def test_unauthenticated_booking_access(self):

        self.client.force_authenticate(
            user=None
        )

        response = self.client.get(
            self.booking_url
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_401_UNAUTHORIZED
        )