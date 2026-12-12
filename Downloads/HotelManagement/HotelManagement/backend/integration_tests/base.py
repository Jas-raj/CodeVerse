from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.utils import timezone

from rest_framework.test import APITestCase

from rooms.models import Room
from customers.models import Customer
from departments.models import Department
from employees.models import Employee
from bookings.models import Booking
from payments.models import Payment
from housekeeping.models import HousekeepingTask


User = get_user_model()


class HotelIntegrationTestCase(APITestCase):

    @classmethod
    def setUpTestData(cls):

        # =============================================
        # USER ROLES
        # =============================================

        admin_group, _ = Group.objects.get_or_create(
            name="Administrator"
        )

        receptionist_group, _ = Group.objects.get_or_create(
            name="Receptionist"
        )

        housekeeping_group, _ = Group.objects.get_or_create(
            name="Housekeeping"
        )

        # =============================================
        # TEST USERS
        # =============================================

        cls.admin = User.objects.create_user(
            username="integration_admin",
            password="TestAdmin@123"
        )

        cls.admin.groups.add(admin_group)

        cls.receptionist = User.objects.create_user(
            username="integration_receptionist",
            password="TestReception@123"
        )

        cls.receptionist.groups.add(receptionist_group)

        cls.housekeeper = User.objects.create_user(
            username="integration_housekeeper",
            password="TestCleaning@123"
        )

        cls.housekeeper.groups.add(housekeeping_group)

        # =============================================
        # CUSTOMER
        # =============================================

        cls.customer = Customer.objects.create(
            name="Integration Test Guest",
            gender="Male",
            email="guest@example.com",
            phone="9999999999",
            country="India",
            address="Test Address",
            id_type="Passport",
            id_number="TEST123456"
        )

        # =============================================
        # ROOMS
        # =============================================

        cls.room = Room.objects.create(
            room_number="101",
            room_type="Deluxe",
            price=Decimal("3000.00"),
            availability="Available",
            cleaning_status="Clean"
        )

        cls.second_room = Room.objects.create(
            room_number="102",
            room_type="Double",
            price=Decimal("2000.00"),
            availability="Available",
            cleaning_status="Clean"
        )

        cls.maintenance_room = Room.objects.create(
            room_number="103",
            room_type="Single",
            price=Decimal("1500.00"),
            availability="Maintenance",
            cleaning_status="Clean"
        )

        # =============================================
        # HOUSEKEEPING EMPLOYEE
        # =============================================

        cls.department = Department.objects.create(
            name="Housekeeping",
            budget=Decimal("100000.00"),
            description="Housekeeping Department"
        )

        cls.employee = Employee.objects.create(
            name="Test Cleaning Employee",
            age=30,
            gender="Male",
            phone="8888888888",
            email="cleaner@example.com",
            job_title="Housekeeping Staff",
            department=cls.department,
            salary=Decimal("25000.00"),
            joining_date=timezone.localdate(),
            address="Test Address"
        )

    def setUp(self):

        self.client.force_authenticate(
            user=self.admin
        )

        self.now = timezone.now()

    # =============================================
    # AUTHENTICATION HELPERS
    # =============================================

    def authenticate_admin(self):

        self.client.force_authenticate(
            user=self.admin
        )

    def authenticate_receptionist(self):

        self.client.force_authenticate(
            user=self.receptionist
        )

    def authenticate_housekeeper(self):

        self.client.force_authenticate(
            user=self.housekeeper
        )

    # =============================================
    # BOOKING HELPERS
    # =============================================

    def create_booking(
        self,
        room=None,
        deposit="0.00",
        check_in=None,
        check_out=None
    ):

        room = room or self.room

        check_in = check_in or (
            timezone.now() - timedelta(minutes=5)
        )

        check_out = check_out or (
            check_in + timedelta(days=2)
        )

        response = self.client.post(
            "/api/bookings/",
            {
                "customer": self.customer.id,
                "room": room.id,
                "check_in": check_in.isoformat(),
                "check_out": check_out.isoformat(),
                "deposit": deposit,
                "payment_method": "Cash"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            201,
            response.data
        )

        return Booking.objects.get(
            pk=response.data["id"]
        )

    def check_in_booking(self, booking):

        response = self.client.post(
            f"/api/bookings/{booking.id}/check-in/",
            {},
            format="json"
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        booking.refresh_from_db()

        return response

    def record_payment(
        self,
        booking,
        amount,
        payment_method="UPI"
    ):

        response = self.client.post(
            f"/api/bookings/{booking.id}/payment/",
            {
                "amount": str(amount),
                "payment_method": payment_method
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        booking.refresh_from_db()

        return response

    def settle_booking(self, booking):

        booking.refresh_from_db()

        balance = (
            booking.total_amount - booking.deposit
        )

        if balance > Decimal("0.00"):

            self.record_payment(
                booking,
                balance
            )

    def check_out_booking(self, booking):

        response = self.client.post(
            f"/api/bookings/{booking.id}/check-out/",
            {},
            format="json"
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        booking.refresh_from_db()

        return response

    # =============================================
    # HOUSEKEEPING HELPERS
    # =============================================

    def create_checkout_task(self):

        self.authenticate_receptionist()

        booking = self.create_booking()

        self.check_in_booking(booking)

        self.settle_booking(booking)

        self.check_out_booking(booking)

        return HousekeepingTask.objects.get(
            booking=booking,
            task_type="Checkout Cleaning"
        )

    def assign_cleaning_task(self, task):

        self.authenticate_admin()

        response = self.client.post(
            f"/api/housekeeping/{task.id}/assign/",
            {
                "assigned_to": self.employee.id
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        task.refresh_from_db()

    def complete_cleaning_task(self, task):

        self.authenticate_housekeeper()

        response = self.client.post(
            f"/api/housekeeping/{task.id}/start/",
            {},
            format="json"
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        response = self.client.post(
            f"/api/housekeeping/{task.id}/complete-cleaning/",
            {
                "cleaning_notes": "Room cleaned successfully."
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        task.refresh_from_db()

    def inspect_cleaning_task(self, task, passed=True):

        self.authenticate_admin()

        response = self.client.post(
            f"/api/housekeeping/{task.id}/inspect/",
            {
                "bathroom_clean": passed,
                "bed_clean": True,
                "floor_clean": True,
                "amenities_available": True,
                "waste_removed": True,
                "remarks": (
                    "Inspection passed."
                    if passed
                    else "Bathroom requires recleaning."
                )
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            201,
            response.data
        )

        task.refresh_from_db()

        return response

    # =============================================
    # PAYMENT LEDGER ASSERTION
    # =============================================

    def assert_ledger_consistent(self, booking):

        booking.refresh_from_db()

        payments = Payment.objects.filter(
            booking=booking,
            transaction_type="Payment"
        )

        refunds = Payment.objects.filter(
            booking=booking,
            transaction_type="Refund"
        )

        total_payments = sum(
            (payment.amount for payment in payments),
            Decimal("0.00")
        )

        total_refunds = sum(
            (refund.amount for refund in refunds),
            Decimal("0.00")
        )

        self.assertEqual(
            booking.deposit,
            total_payments - total_refunds
        )