from datetime import timedelta
from decimal import Decimal

from django.contrib.auth.models import User, Group
from django.utils import timezone

from rest_framework import status
from rest_framework.test import APITestCase

from customers.models import Customer
from bookings.models import Booking

from .models import Room


# ==========================================
# ROOM CONSISTENCY TESTS
# ==========================================

class RoomConsistencyTests(APITestCase):

    def setUp(self):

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

        self.admin = User.objects.create_user(
            username="room_admin",
            password="TestAdmin123!"
        )

        self.admin.groups.add(admin_group)

        self.receptionist = User.objects.create_user(
            username="room_receptionist",
            password="TestReception123!"
        )

        self.receptionist.groups.add(receptionist_group)

        self.housekeeping = User.objects.create_user(
            username="room_housekeeping",
            password="TestHousekeeping123!"
        )

        self.housekeeping.groups.add(housekeeping_group)

        self.client.force_authenticate(
            user=self.admin
        )

        # Create room

        self.room = Room.objects.create(
            room_number="201",
            room_type="Double",
            price=Decimal("1500.00"),
            availability="Available",
            cleaning_status="Clean"
        )

        # Create customer

        self.customer = Customer.objects.create(
            name="Room Test Customer",
            gender="Male",
            email="roomtest@example.com",
            phone="8888888888",
            country="India",
            address="Test Address",
            id_type="Passport",
            id_number="ROOMTEST123"
        )

        self.now = timezone.now()

        self.room_url = f"/api/rooms/{self.room.id}/"

        self.cleaning_url = (
            f"/api/rooms/{self.room.id}/cleaning/"
        )


    # ======================================
    # HELPER METHODS
    # ======================================

    def create_booking(self, **overrides):

        data = {
            "customer": self.customer,
            "room": self.room,
            "check_in": self.now + timedelta(days=2),
            "check_out": self.now + timedelta(days=5),
            "total_amount": Decimal("4500.00"),
            "deposit": Decimal("0.00"),
            "status": "Reserved",
        }

        data.update(overrides)

        return Booking.objects.create(**data)

    def occupy_room(self):

        booking = self.create_booking(
            check_in=self.now - timedelta(hours=2),
            check_out=self.now + timedelta(days=1),
            actual_check_in=self.now - timedelta(hours=1),
            status="Checked In"
        )

        self.room.availability = "Occupied"

        self.room.save(
            update_fields=["availability"]
        )

        return booking


    # ======================================
    # 1. CREATE ROOM
    # ======================================

    def test_create_room_success(self):

        response = self.client.post(
            "/api/rooms/",
            {
                "room_number": "202",
                "room_type": "Single",
                "price": "1000.00",
                "availability": "Available",
                "cleaning_status": "Clean",
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED
        )


    # ======================================
    # 2. CREATE OCCUPIED ROOM
    # ======================================

    def test_create_occupied_room_rejected(self):

        response = self.client.post(
            "/api/rooms/",
            {
                "room_number": "203",
                "room_type": "Double",
                "price": "1500.00",
                "availability": "Occupied",
                "cleaning_status": "Clean",
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )


    # ======================================
    # 3. MANUAL OCCUPATION
    # ======================================

    def test_manual_occupation_rejected(self):

        response = self.client.patch(
            self.room_url,
            {
                "availability": "Occupied"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.room.refresh_from_db()

        self.assertEqual(
            self.room.availability,
            "Available"
        )


    # ======================================
    # 4. MANUAL RELEASE
    # ======================================

    def test_manual_release_rejected(self):

        self.occupy_room()

        response = self.client.patch(
            self.room_url,
            {
                "availability": "Available"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )


    # ======================================
    # 5. OCCUPIED ROOM MAINTENANCE
    # ======================================

    def test_occupied_room_maintenance_rejected(self):

        self.occupy_room()

        response = self.client.patch(
            self.room_url,
            {
                "availability": "Maintenance"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )


    # ======================================
    # 6. RESERVED ROOM MAINTENANCE
    # ======================================

    def test_reserved_room_maintenance_rejected(self):

        self.create_booking()

        response = self.client.patch(
            self.room_url,
            {
                "availability": "Maintenance"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )


    # ======================================
    # 7. VALID MAINTENANCE
    # ======================================

    def test_maintenance_allowed(self):

        response = self.client.patch(
            self.room_url,
            {
                "availability": "Maintenance"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.room.refresh_from_db()

        self.assertEqual(
            self.room.availability,
            "Maintenance"
        )


    # ======================================
    # 8. ROOM PRICE UPDATE
    # ======================================

    def test_price_update_preserves_booking_total(self):

        booking = self.create_booking()

        response = self.client.patch(
            self.room_url,
            {
                "price": "2000.00"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        booking.refresh_from_db()

        self.room.refresh_from_db()

        self.assertEqual(
            self.room.price,
            Decimal("2000.00")
        )

        self.assertEqual(
            booking.total_amount,
            Decimal("4500.00")
        )


    # ======================================
    # 9. OCCUPIED ROOM CLEANING
    # ======================================

    def test_occupied_room_cleaning_rejected(self):

        self.occupy_room()

        response = self.client.patch(
            self.cleaning_url,
            {
                "cleaning_status": "Dirty"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )


    # ======================================
    # 10. DELETE ROOM WITH BOOKING HISTORY
    # ======================================

    def test_room_with_booking_history_cannot_be_deleted(self):

        self.create_booking(
            status="Cancelled"
        )

        response = self.client.delete(
            self.room_url
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.assertTrue(
            Room.objects.filter(
                id=self.room.id
            ).exists()
        )


    # ======================================
    # 11. DELETE UNUSED ROOM
    # ======================================

    def test_unused_room_deletion(self):

        response = self.client.delete(
            self.room_url
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_204_NO_CONTENT
        )

        self.assertFalse(
            Room.objects.filter(
                id=self.room.id
            ).exists()
        )


    # ======================================
    # 12. HOUSEKEEPING CLEANING ACCESS
    # ======================================

    def test_housekeeping_can_update_cleaning(self):

        self.room.cleaning_status = "Dirty"

        self.room.save(
            update_fields=["cleaning_status"]
        )

        self.client.force_authenticate(
            user=self.housekeeping
        )

        response = self.client.patch(
            self.cleaning_url,
            {
                "cleaning_status": "Clean"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.room.refresh_from_db()

        self.assertEqual(
            self.room.cleaning_status,
            "Clean"
        )


    # ======================================
    # 13. HOUSEKEEPING PRICE UPDATE
    # ======================================

    def test_housekeeping_cannot_update_price(self):

        self.client.force_authenticate(
            user=self.housekeeping
        )

        response = self.client.patch(
            self.room_url,
            {
                "price": "500.00"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN
        )


    # ======================================
    # 14. RECEPTIONIST ROOM UPDATE
    # ======================================

    def test_receptionist_cannot_modify_room(self):

        self.client.force_authenticate(
            user=self.receptionist
        )

        response = self.client.patch(
            self.room_url,
            {
                "price": "500.00"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN
        )

        response = self.client.patch(
            self.cleaning_url,
            {
                "cleaning_status": "Dirty"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN
        )