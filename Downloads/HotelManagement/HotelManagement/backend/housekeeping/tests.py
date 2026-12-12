from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.utils import timezone

from rest_framework import status
from rest_framework.test import APITestCase

from rooms.models import Room
from customers.models import Customer
from bookings.models import Booking
from departments.models import Department
from employees.models import Employee

from housekeeping.models import (
    HousekeepingTask,
    HousekeepingInspection,
    HousekeepingActivity,
)


User = get_user_model()


class HousekeepingTests(APITestCase):

    BASE_URL = "/api/housekeeping/"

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

        cls.housekeeper = User.objects.create_user(
            username="test_housekeeper",
            password="TestPassword123!"
        )

        cls.housekeeper.groups.add(housekeeping_group)

        cls.unassigned_user = User.objects.create_user(
            username="test_unassigned",
            password="TestPassword123!"
        )

        # Departments

        cls.housekeeping_department = Department.objects.create(
            name="Housekeeping",
            budget=Decimal("100000.00"),
            description="Room cleaning department"
        )

        cls.reception_department = Department.objects.create(
            name="Reception",
            budget=Decimal("100000.00"),
            description="Reception department"
        )

        # Employees

        cls.employee = Employee.objects.create(
            name="Test Housekeeping Employee",
            age=28,
            gender="Male",
            phone="9000000001",
            email="housekeeping1@example.com",
            job_title="Housekeeping Attendant",
            department=cls.housekeeping_department,
            salary=Decimal("22000.00"),
            joining_date=timezone.localdate(),
            address="Test Address"
        )

        cls.second_employee = Employee.objects.create(
            name="Second Housekeeping Employee",
            age=26,
            gender="Female",
            phone="9000000002",
            email="housekeeping2@example.com",
            job_title="Housekeeping Attendant",
            department=cls.housekeeping_department,
            salary=Decimal("21000.00"),
            joining_date=timezone.localdate(),
            address="Test Address"
        )

        cls.reception_employee = Employee.objects.create(
            name="Reception Employee",
            age=27,
            gender="Male",
            phone="9000000003",
            email="reception@example.com",
            job_title="Receptionist",
            department=cls.reception_department,
            salary=Decimal("25000.00"),
            joining_date=timezone.localdate(),
            address="Test Address"
        )

        # Rooms

        cls.room = Room.objects.create(
            room_number="501",
            room_type="Deluxe",
            price=Decimal("2000.00"),
            availability="Available",
            cleaning_status="Dirty"
        )

        cls.second_room = Room.objects.create(
            room_number="502",
            room_type="Double",
            price=Decimal("1500.00"),
            availability="Available",
            cleaning_status="Dirty"
        )

        cls.clean_room = Room.objects.create(
            room_number="503",
            room_type="Single",
            price=Decimal("1000.00"),
            availability="Available",
            cleaning_status="Clean"
        )

        cls.occupied_room = Room.objects.create(
            room_number="504",
            room_type="Suite",
            price=Decimal("5000.00"),
            availability="Occupied",
            cleaning_status="Clean"
        )

        # Customer

        cls.customer = Customer.objects.create(
            name="Test Customer",
            gender="Male",
            email="customer@example.com",
            phone="9000000004",
            country="India",
            address="Test Address",
            id_type="Other",
            id_number="TEST-001"
        )

    def setUp(self):

        self.client.force_authenticate(
            user=self.admin
        )

    # ==================================================
    # Helper methods
    # ==================================================

    def task_url(self, task, action=None):

        url = f"{self.BASE_URL}{task.id}/"

        if action:
            url += f"{action}/"

        return url

    def create_task(self, room=None, **kwargs):

        room = room or self.room

        payload = {
            "room": room.id,
            "task_type": "Routine Cleaning",
            "priority": "Normal",
            "instructions": "Clean and sanitize the room.",
        }

        payload.update(kwargs)

        response = self.client.post(
            self.BASE_URL,
            payload,
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
            response.data
        )

        return HousekeepingTask.objects.get(
            room=room,
            status="Pending"
        )

    def assign_task(self, task, employee=None):

        employee = employee or self.employee

        response = self.client.post(
            self.task_url(task, "assign"),
            {
                "assigned_to": employee.id
            },
            format="json"
        )

        self.assertIn(
            response.status_code,
            [200, 201],
            response.data
        )

        task.refresh_from_db()

        return task

    def start_task(self, task):

        response = self.client.post(
            self.task_url(task, "start"),
            {},
            format="json"
        )

        self.assertIn(
            response.status_code,
            [200, 201],
            response.data
        )

        task.refresh_from_db()

        return task

    def complete_cleaning(self, task):

        response = self.client.post(
            self.task_url(task, "complete-cleaning"),
            {
                "cleaning_notes": "Room cleaning completed."
            },
            format="json"
        )

        self.assertIn(
            response.status_code,
            [200, 201],
            response.data
        )

        task.refresh_from_db()

        return task

    def create_inspection_ready_task(self):

        task = self.create_task()

        self.assign_task(task)

        self.start_task(task)

        self.complete_cleaning(task)

        return task

    def inspection_payload(self, passed=True):

        return {
            "bathroom_clean": passed,
            "bed_clean": True,
            "floor_clean": True,
            "amenities_available": True,
            "waste_removed": True,
            "remarks": (
                "All checks passed."
                if passed
                else "Bathroom requires additional cleaning."
            )
        }

    def inspect_task(self, task, passed=True):

        response = self.client.post(
            self.task_url(task, "inspect"),
            self.inspection_payload(passed),
            format="json"
        )

        self.assertIn(
            response.status_code,
            [200, 201],
            response.data
        )

        task.refresh_from_db()

        return task

    def get_records(self, response):

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data
        )

        if isinstance(response.data, list):
            return response.data

        return response.data.get("results", [])

    # ==================================================
    # A. TASK CREATION TESTS
    # ==================================================

    def test_01_admin_can_create_task(self):

        task = self.create_task()

        self.assertEqual(task.status, "Pending")
        self.assertEqual(task.room_id, self.room.id)
        self.assertEqual(task.priority, "Normal")

    def test_02_housekeeping_can_create_task(self):

        self.client.force_authenticate(
            user=self.housekeeper
        )

        response = self.client.post(
            self.BASE_URL,
            {
                "room": self.room.id,
                "task_type": "Routine Cleaning",
                "priority": "Normal",
            },
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_03_duplicate_active_task_rejected(self):

        self.create_task()

        response = self.client.post(
            self.BASE_URL,
            {
                "room": self.room.id,
                "task_type": "Routine Cleaning",
                "priority": "Normal"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.assertEqual(
            HousekeepingTask.objects.filter(
                room=self.room
            ).count(),
            1
        )

    def test_04_occupied_room_task_rejected(self):

        response = self.client.post(
            self.BASE_URL,
            {
                "room": self.occupied_room.id,
                "task_type": "Routine Cleaning",
                "priority": "Normal"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

    def test_05_invalid_priority_rejected(self):

        response = self.client.post(
            self.BASE_URL,
            {
                "room": self.room.id,
                "task_type": "Routine Cleaning",
                "priority": "Invalid Priority"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

    def test_06_invalid_task_type_rejected(self):

        response = self.client.post(
            self.BASE_URL,
            {
                "room": self.room.id,
                "task_type": "Invalid Task",
                "priority": "Normal"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

    def test_07_nonexistent_room_rejected(self):

        response = self.client.post(
            self.BASE_URL,
            {
                "room": 999999,
                "task_type": "Routine Cleaning",
                "priority": "Normal"
            },
            format="json"
        )

        self.assertIn(
            response.status_code,
            [400, 404]
        )

    def test_08_task_creation_generates_activity(self):

        task = self.create_task()

        self.assertTrue(
            HousekeepingActivity.objects.filter(
                task=task
            ).exists()
        )

    # ==================================================
    # B. EMPLOYEE ASSIGNMENT TESTS
    # ==================================================

    def test_09_assign_housekeeping_employee(self):

        task = self.create_task()

        self.assign_task(task)

        self.assertEqual(task.status, "Assigned")

        self.assertEqual(
            task.assigned_to_id,
            self.employee.id
        )

    def test_10_reception_employee_rejected(self):

        task = self.create_task()

        response = self.client.post(
            self.task_url(task, "assign"),
            {
                "assigned_to": self.reception_employee.id
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        task.refresh_from_db()

        self.assertEqual(task.status, "Pending")

    def test_11_nonexistent_employee_rejected(self):

        task = self.create_task()

        response = self.client.post(
            self.task_url(task, "assign"),
            {
                "assigned_to": 999999
            },
            format="json"
        )

        self.assertIn(
            response.status_code,
            [400, 404]
        )

    def test_12_reassign_employee(self):

        task = self.create_task()

        self.assign_task(task)

        self.assign_task(
            task,
            self.second_employee
        )

        self.assertEqual(
            task.assigned_to_id,
            self.second_employee.id
        )

    def test_13_busy_employee_assignment_rejected(self):

        first_task = self.create_task()

        self.assign_task(first_task)

        self.start_task(first_task)

        second_task = self.create_task(
            room=self.second_room
        )

        response = self.client.post(
            self.task_url(second_task, "assign"),
            {
                "assigned_to": self.employee.id
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        second_task.refresh_from_db()

        self.assertEqual(
            second_task.status,
            "Pending"
        )

    def test_14_housekeeping_cannot_assign_employee(self):

        task = self.create_task()

        self.client.force_authenticate(
            user=self.housekeeper
        )

        response = self.client.post(
            self.task_url(task, "assign"),
            {
                "assigned_to": self.employee.id
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN
        )

    # ==================================================
    # C. TASK LIFECYCLE TESTS
    # ==================================================

    def test_15_start_assigned_task(self):

        task = self.create_task()

        self.assign_task(task)

        self.start_task(task)

        self.assertEqual(
            task.status,
            "In Progress"
        )

        self.assertIsNotNone(task.started_at)

    def test_16_cannot_start_pending_task(self):

        task = self.create_task()

        response = self.client.post(
            self.task_url(task, "start"),
            {},
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

    def test_17_cannot_start_task_twice(self):

        task = self.create_task()

        self.assign_task(task)

        self.start_task(task)

        response = self.client.post(
            self.task_url(task, "start"),
            {},
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

    def test_18_complete_cleaning(self):

        task = self.create_inspection_ready_task()

        self.assertEqual(
            task.status,
            "Awaiting Inspection"
        )

        self.assertIsNotNone(task.cleaned_at)

    def test_19_room_remains_dirty_after_cleaning(self):

        self.create_inspection_ready_task()

        self.room.refresh_from_db()

        self.assertEqual(
            self.room.cleaning_status,
            "Dirty"
        )

    def test_20_cannot_complete_pending_task(self):

        task = self.create_task()

        response = self.client.post(
            self.task_url(task, "complete-cleaning"),
            {
                "cleaning_notes": "Completed"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

    def test_21_housekeeping_can_start_cleaning(self):

        task = self.create_task()

        self.assign_task(task)

        self.client.force_authenticate(
            user=self.housekeeper
        )

        self.start_task(task)

        self.assertEqual(
            task.status,
            "In Progress"
        )

    def test_22_housekeeping_can_complete_cleaning(self):

        task = self.create_task()

        self.assign_task(task)

        self.start_task(task)

        self.client.force_authenticate(
            user=self.housekeeper
        )

        self.complete_cleaning(task)

        self.assertEqual(
            task.status,
            "Awaiting Inspection"
        )

    # ==================================================
    # D. ROOM INSPECTION TESTS
    # ==================================================

    def test_23_passed_inspection_completes_task(self):

        task = self.create_inspection_ready_task()

        self.inspect_task(task, passed=True)

        self.assertEqual(
            task.status,
            "Completed"
        )

        self.assertIsNotNone(
            task.completed_at
        )

    def test_24_passed_inspection_marks_room_clean(self):

        task = self.create_inspection_ready_task()

        self.inspect_task(task, passed=True)

        self.room.refresh_from_db()

        self.assertEqual(
            self.room.cleaning_status,
            "Clean"
        )

    def test_25_failed_inspection_reopens_task(self):

        task = self.create_inspection_ready_task()

        self.inspect_task(task, passed=False)

        self.assertEqual(
            task.status,
            "Assigned"
        )

        self.room.refresh_from_db()

        self.assertEqual(
            self.room.cleaning_status,
            "Dirty"
        )

    def test_26_failed_inspection_requires_remarks(self):

        task = self.create_inspection_ready_task()

        payload = self.inspection_payload(
            passed=False
        )

        payload["remarks"] = ""

        response = self.client.post(
            self.task_url(task, "inspect"),
            payload,
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        task.refresh_from_db()

        self.assertEqual(
            task.status,
            "Awaiting Inspection"
        )

        self.assertFalse(
            HousekeepingInspection.objects.filter(
                task=task
            ).exists()
        )

    def test_27_inspection_before_cleaning_rejected(self):

        task = self.create_task()

        response = self.client.post(
            self.task_url(task, "inspect"),
            self.inspection_payload(),
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

    def test_28_housekeeping_cannot_approve_inspection(self):

        task = self.create_inspection_ready_task()

        self.client.force_authenticate(
            user=self.housekeeper
        )

        response = self.client.post(
            self.task_url(task, "inspect"),
            self.inspection_payload(),
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN
        )

        self.room.refresh_from_db()

        self.assertEqual(
            self.room.cleaning_status,
            "Dirty"
        )

    def test_29_inspection_history_is_created(self):

        task = self.create_inspection_ready_task()

        self.inspect_task(task)

        self.assertEqual(
            HousekeepingInspection.objects.filter(
                task=task
            ).count(),
            1
        )

    def test_30_corrective_cleaning_workflow(self):

        task = self.create_inspection_ready_task()

        # First inspection fails

        self.inspect_task(
            task,
            passed=False
        )

        self.assertEqual(
            task.status,
            "Assigned"
        )

        # Corrective cleaning

        self.start_task(task)

        self.complete_cleaning(task)

        # Second inspection passes

        self.inspect_task(
            task,
            passed=True
        )

        self.assertEqual(
            task.status,
            "Completed"
        )

        self.room.refresh_from_db()

        self.assertEqual(
            self.room.cleaning_status,
            "Clean"
        )

        self.assertEqual(
            HousekeepingInspection.objects.filter(
                task=task
            ).count(),
            2
        )

    def test_31_completed_task_cannot_be_inspected_again(self):

        task = self.create_inspection_ready_task()

        self.inspect_task(task)

        response = self.client.post(
            self.task_url(task, "inspect"),
            self.inspection_payload(),
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

    # ==================================================
    # E. PRIORITY, NOTES AND CANCELLATION
    # ==================================================

    def test_32_admin_can_update_priority(self):

        task = self.create_task()

        response = self.client.post(
            self.task_url(task, "priority"),
            {
                "priority": "Urgent"
            },
            format="json"
        )

        self.assertIn(
            response.status_code,
            [200, 201]
        )

        task.refresh_from_db()

        self.assertEqual(
            task.priority,
            "Urgent"
        )

    def test_33_housekeeping_cannot_update_priority(self):

        task = self.create_task()

        self.client.force_authenticate(
            user=self.housekeeper
        )

        response = self.client.post(
            self.task_url(task, "priority"),
            {
                "priority": "Urgent"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN
        )

    def test_34_admin_can_cancel_pending_task(self):

        task = self.create_task()

        response = self.client.post(
            self.task_url(task, "cancel"),
            {
                "reason": "Cleaning task no longer required."
            },
            format="json"
        )

        self.assertIn(
            response.status_code,
            [200, 201]
        )

        task.refresh_from_db()

        self.assertEqual(
            task.status,
            "Cancelled"
        )

    def test_35_cancelled_task_does_not_clean_room(self):

        task = self.create_task()

        response = self.client.post(
            self.task_url(task, "cancel"),
            {
                "reason": "Task cancelled for rescheduling."
            },
            format="json"
        )

        self.assertIn(
            response.status_code,
            [200, 201]
        )

        self.room.refresh_from_db()

        self.assertEqual(
            self.room.cleaning_status,
            "Dirty"
        )

    def test_36_cancellation_requires_reason(self):

        task = self.create_task()

        response = self.client.post(
            self.task_url(task, "cancel"),
            {
                "reason": ""
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

    def test_37_add_task_note(self):

        task = self.create_task()

        previous_count = (
            HousekeepingActivity.objects.filter(
                task=task
            ).count()
        )

        response = self.client.post(
            self.task_url(task, "add-note"),
            {
                "note": "Additional towels required."
            },
            format="json"
        )

        self.assertIn(
            response.status_code,
            [200, 201]
        )

        self.assertGreater(
            HousekeepingActivity.objects.filter(
                task=task
            ).count(),
            previous_count
        )

    def test_38_empty_note_rejected(self):

        task = self.create_task()

        response = self.client.post(
            self.task_url(task, "add-note"),
            {
                "note": ""
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

    # ==================================================
    # F. ROOM CONSISTENCY TESTS
    # ==================================================

    def test_39_direct_room_cleaning_bypass_rejected(self):

        self.create_task()

        response = self.client.patch(
            f"/api/rooms/{self.room.id}/",
            {
                "cleaning_status": "Clean"
            },
            format="json"
        )

        self.room.refresh_from_db()

        # The API may reject the field or ignore it.
        # In either case the room must remain Dirty.

        self.assertEqual(
            self.room.cleaning_status,
            "Dirty"
        )

        self.assertIn(
            response.status_code,
            [200, 400, 403]
        )

    def test_40_cleaning_endpoint_bypass_rejected(self):

        self.create_task()

        response = self.client.patch(
            f"/api/rooms/{self.room.id}/cleaning/",
            {
                "cleaning_status": "Clean"
            },
            format="json"
        )

        self.room.refresh_from_db()

        self.assertEqual(
            self.room.cleaning_status,
            "Dirty"
        )

        self.assertIn(
            response.status_code,
            [400, 403, 404, 405]
        )

    def test_41_dirty_room_check_in_rejected(self):

        now = timezone.now()

        booking = Booking.objects.create(
            customer=self.customer,
            room=self.room,
            check_in=now - timedelta(hours=1),
            check_out=now + timedelta(days=1),
            total_amount=Decimal("4000.00"),
            deposit=Decimal("0.00"),
            status="Reserved"
        )

        response = self.client.post(
            f"/api/bookings/{booking.id}/check-in/",
            {},
            format="json"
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

    def test_42_check_in_after_successful_inspection(self):

        task = self.create_inspection_ready_task()

        self.inspect_task(task)

        now = timezone.now()

        booking = Booking.objects.create(
            customer=self.customer,
            room=self.room,
            check_in=now - timedelta(hours=1),
            check_out=now + timedelta(days=1),
            total_amount=Decimal("4000.00"),
            deposit=Decimal("0.00"),
            status="Reserved"
        )

        response = self.client.post(
            f"/api/bookings/{booking.id}/check-in/",
            {},
            format="json"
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
            "Checked In"
        )

        self.assertEqual(
            self.room.availability,
            "Occupied"
        )

    # ==================================================
    # G. BOOKING CHECKOUT INTEGRATION
    # ==================================================

    def create_paid_booking(self):

        now = timezone.now()

        response = self.client.post(
            "/api/bookings/",
            {
                "customer": self.customer.id,
                "room": self.clean_room.id,
                "check_in": (
                    now - timedelta(hours=1)
                ).isoformat(),
                "check_out": (
                    now + timedelta(hours=20)
                ).isoformat(),
                "deposit": "1000.00",
                "payment_method": "Cash"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
            response.data
        )

        booking = Booking.objects.get(
            room=self.clean_room,
            status="Reserved"
        )

        response = self.client.post(
            f"/api/bookings/{booking.id}/check-in/",
            {},
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.balance,
            Decimal("0.00")
        )

        return booking

    def test_43_checkout_creates_housekeeping_task(self):

        booking = self.create_paid_booking()

        response = self.client.post(
            f"/api/bookings/{booking.id}/check-out/",
            {},
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data
        )

        self.assertTrue(
            HousekeepingTask.objects.filter(
                booking=booking,
                room=self.clean_room
            ).exists()
        )

    def test_44_checkout_marks_room_dirty(self):

        booking = self.create_paid_booking()

        response = self.client.post(
            f"/api/bookings/{booking.id}/check-out/",
            {},
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data
        )

        self.clean_room.refresh_from_db()

        self.assertEqual(
            self.clean_room.availability,
            "Available"
        )

        self.assertEqual(
            self.clean_room.cleaning_status,
            "Dirty"
        )

    def test_45_duplicate_checkout_does_not_create_task(self):

        booking = self.create_paid_booking()

        url = f"/api/bookings/{booking.id}/check-out/"

        first_response = self.client.post(
            url,
            {},
            format="json"
        )

        self.assertEqual(
            first_response.status_code,
            status.HTTP_200_OK
        )

        second_response = self.client.post(
            url,
            {},
            format="json"
        )

        self.assertEqual(
            second_response.status_code,
            status.HTTP_400_BAD_REQUEST
        )

        self.assertEqual(
            HousekeepingTask.objects.filter(
                booking=booking
            ).count(),
            1
        )

    # ==================================================
    # H. API FILTERING AND HISTORY
    # ==================================================

    def test_46_list_housekeeping_tasks(self):

        self.create_task()

        self.create_task(
            room=self.second_room
        )

        response = self.client.get(
            self.BASE_URL
        )

        records = self.get_records(response)

        self.assertEqual(len(records), 2)

    def test_47_filter_tasks_by_status(self):

        first_task = self.create_task()

        self.assign_task(first_task)

        self.create_task(
            room=self.second_room
        )

        response = self.client.get(
            self.BASE_URL,
            {
                "status": "Assigned"
            }
        )

        records = self.get_records(response)

        self.assertEqual(len(records), 1)

        self.assertEqual(
            records[0]["status"],
            "Assigned"
        )

    def test_48_filter_tasks_by_priority(self):

        self.create_task(
            priority="Urgent"
        )

        self.create_task(
            room=self.second_room,
            priority="Low"
        )

        response = self.client.get(
            self.BASE_URL,
            {
                "priority": "Urgent"
            }
        )

        records = self.get_records(response)

        self.assertEqual(len(records), 1)

        self.assertEqual(
            records[0]["priority"],
            "Urgent"
        )

    def test_49_search_by_room_number(self):

        self.create_task()

        self.create_task(
            room=self.second_room
        )

        response = self.client.get(
            self.BASE_URL,
            {
                "search": "501"
            }
        )

        records = self.get_records(response)

        self.assertEqual(len(records), 1)

        self.assertEqual(
            records[0]["room_number"],
            "501"
        )

    def test_50_task_pagination(self):

        self.create_task()

        self.create_task(
            room=self.second_room
        )

        response = self.client.get(
            self.BASE_URL,
            {
                "page": 1,
                "page_size": 1
            }
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            response.data["count"],
            2
        )

        self.assertEqual(
            len(response.data["results"]),
            1
        )

        self.assertIsNotNone(
            response.data["next"]
        )

    def test_51_housekeeping_summary(self):

        self.create_task()

        response = self.client.get(
            f"{self.BASE_URL}summary/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            response.data["pending_tasks"],
            1
        )

        self.assertEqual(
            response.data["active_tasks"],
            1
        )

    def test_52_task_activity_history(self):

        task = self.create_inspection_ready_task()

        response = self.client.get(
            self.task_url(task, "activities")
        )

        records = self.get_records(response)

        self.assertGreaterEqual(
            len(records),
            4
        )

    def test_53_task_inspection_history(self):

        task = self.create_inspection_ready_task()

        self.inspect_task(task)

        response = self.client.get(
            self.task_url(task, "inspections")
        )

        records = self.get_records(response)

        self.assertEqual(
            len(records),
            1
        )

        self.assertEqual(
            records[0]["result"],
            "Passed"
        )

    def test_54_room_cleaning_history(self):

        task = self.create_inspection_ready_task()

        self.inspect_task(task)

        response = self.client.get(
            f"{self.BASE_URL}room/{self.room.id}/history/"
        )

        records = self.get_records(response)

        self.assertEqual(
            len(records),
            1
        )

        self.assertEqual(
            records[0]["status"],
            "Completed"
        )

    def test_55_room_inspection_summary(self):

        task = self.create_inspection_ready_task()

        self.inspect_task(task)

        response = self.client.get(
            f"{self.BASE_URL}room/{self.room.id}/summary/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertIn(
            "inspection_statistics",
            response.data
        )

    def test_56_eligible_employees(self):

        response = self.client.get(
            f"{self.BASE_URL}employees/"
        )

        records = self.get_records(response)

        employee_ids = [
            employee["id"]
            for employee in records
        ]

        self.assertIn(
            self.employee.id,
            employee_ids
        )

        self.assertNotIn(
            self.reception_employee.id,
            employee_ids
        )

    def test_57_eligible_rooms_exclude_occupied(self):

        response = self.client.get(
            f"{self.BASE_URL}eligible-rooms/"
        )

        records = self.get_records(response)

        room_ids = [
            room["id"]
            for room in records
        ]

        self.assertIn(
            self.room.id,
            room_ids
        )

        self.assertNotIn(
            self.occupied_room.id,
            room_ids
        )

    # ==================================================
    # I. SECURITY AND ACCESS CONTROL
    # ==================================================

    def test_58_receptionist_cannot_list_tasks(self):

        self.client.force_authenticate(
            user=self.receptionist
        )

        response = self.client.get(
            self.BASE_URL
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN
        )

    def test_59_receptionist_cannot_create_task(self):

        self.client.force_authenticate(
            user=self.receptionist
        )

        response = self.client.post(
            self.BASE_URL,
            {
                "room": self.room.id,
                "task_type": "Routine Cleaning",
                "priority": "Normal"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN
        )

    def test_60_unauthenticated_access_rejected(self):

        self.client.force_authenticate(
            user=None
        )

        response = self.client.get(
            self.BASE_URL
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_401_UNAUTHORIZED
        )

    def test_61_unassigned_user_access_rejected(self):

        self.client.force_authenticate(
            user=self.unassigned_user
        )

        response = self.client.get(
            self.BASE_URL
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN
        )

    def test_62_housekeeping_can_view_tasks(self):

        self.create_task()

        self.client.force_authenticate(
            user=self.housekeeper
        )

        response = self.client.get(
            self.BASE_URL
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

    def test_63_direct_task_status_update_rejected(self):

        task = self.create_task()

        response = self.client.patch(
            self.task_url(task),
            {
                "status": "Completed"
            },
            format="json"
        )

        task.refresh_from_db()

        self.assertEqual(
            task.status,
            "Pending"
        )

        self.assertIn(
            response.status_code,
            [200, 400, 403, 405]
        )

    def test_64_direct_task_deletion_rejected(self):

        task = self.create_task()

        response = self.client.delete(
            self.task_url(task)
        )

        self.assertIn(
            response.status_code,
            [403, 405]
        )

        self.assertTrue(
            HousekeepingTask.objects.filter(
                id=task.id
            ).exists()
        )