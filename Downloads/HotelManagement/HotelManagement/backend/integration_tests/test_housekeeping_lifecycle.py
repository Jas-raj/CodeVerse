from datetime import timedelta

from django.utils import timezone

from housekeeping.models import (
    HousekeepingTask,
    HousekeepingInspection
)

from .base import HotelIntegrationTestCase


class HousekeepingLifecycleIntegrationTests(
    HotelIntegrationTestCase
):

    def test_01_checkout_creates_cleaning_task(self):

        task = self.create_checkout_task()

        self.room.refresh_from_db()

        self.assertEqual(
            task.status,
            "Pending"
        )

        self.assertEqual(
            task.task_type,
            "Checkout Cleaning"
        )

        self.assertEqual(
            task.room_id,
            self.room.id
        )

        self.assertEqual(
            self.room.cleaning_status,
            "Dirty"
        )

    def test_02_complete_housekeeping_lifecycle(self):

        task = self.create_checkout_task()

        self.assign_cleaning_task(task)

        self.assertEqual(
            task.status,
            "Assigned"
        )

        self.assertEqual(
            task.assigned_to_id,
            self.employee.id
        )

        self.complete_cleaning_task(task)

        self.assertEqual(
            task.status,
            "Awaiting Inspection"
        )

        self.room.refresh_from_db()

        self.assertEqual(
            self.room.cleaning_status,
            "Dirty"
        )

        self.inspect_cleaning_task(task)

        self.room.refresh_from_db()

        self.assertEqual(
            task.status,
            "Completed"
        )

        self.assertEqual(
            self.room.cleaning_status,
            "Clean"
        )

        self.assertTrue(
            HousekeepingInspection.objects.filter(
                task=task,
                result="Passed"
            ).exists()
        )

    def test_03_failed_inspection_requires_recleaning(self):

        task = self.create_checkout_task()

        self.assign_cleaning_task(task)

        self.complete_cleaning_task(task)

        response = self.inspect_cleaning_task(
            task,
            passed=False
        )

        self.room.refresh_from_db()

        self.assertTrue(
            response.data["requires_recleaning"]
        )

        self.assertEqual(
            task.status,
            "Assigned"
        )

        self.assertEqual(
            self.room.cleaning_status,
            "Dirty"
        )

        self.assertTrue(
            HousekeepingInspection.objects.filter(
                task=task,
                result="Failed"
            ).exists()
        )

        # Reclean and inspect again

        self.complete_cleaning_task(task)

        self.inspect_cleaning_task(
            task,
            passed=True
        )

        self.room.refresh_from_db()

        self.assertEqual(
            task.status,
            "Completed"
        )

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

    def test_04_dirty_room_checkin_rejected(self):

        self.room.cleaning_status = "Dirty"

        self.room.save(
            update_fields=["cleaning_status"]
        )

        self.authenticate_receptionist()

        booking = self.create_booking()

        response = self.client.post(
            f"/api/bookings/{booking.id}/check-in/",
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

    def test_05_room_ready_for_next_guest(self):

        task = self.create_checkout_task()

        self.assign_cleaning_task(task)

        self.complete_cleaning_task(task)

        self.inspect_cleaning_task(task)

        self.authenticate_receptionist()

        check_in = timezone.now()

        check_out = check_in + timedelta(days=1)

        booking = self.create_booking(
            check_in=check_in,
            check_out=check_out
        )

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

        self.assertFalse(
            HousekeepingTask.objects.filter(
                room=self.room,
                status__in=[
                    "Pending",
                    "Assigned",
                    "In Progress",
                    "Awaiting Inspection"
                ]
            ).exists()
        )

    def test_06_duplicate_active_cleaning_task_rejected(self):

        self.create_checkout_task()

        self.authenticate_admin()

        response = self.client.post(
            "/api/housekeeping/",
            {
                "room": self.room.id,
                "task_type": "Routine Cleaning",
                "priority": "Normal",
                "instructions": "Duplicate task test"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            400
        )

        self.assertEqual(
            HousekeepingTask.objects.filter(
                room=self.room
            ).count(),
            1
        )

    def test_07_occupied_room_cleaning_task_rejected(self):

        booking = self.create_booking()

        self.check_in_booking(booking)

        response = self.client.post(
            "/api/housekeeping/",
            {
                "room": self.room.id,
                "task_type": "Routine Cleaning",
                "priority": "Normal"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            400
        )

        self.assertFalse(
            HousekeepingTask.objects.filter(
                room=self.room
            ).exists()
        )

    def test_08_employee_cannot_clean_two_rooms_at_once(self):

        first_task = self.create_checkout_task()

        self.assign_cleaning_task(first_task)

        self.authenticate_admin()

        response = self.client.post(
            "/api/housekeeping/",
            {
                "room": self.second_room.id,
                "task_type": "Routine Cleaning",
                "priority": "Normal"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            201,
            response.data
        )

        second_task = HousekeepingTask.objects.get(
            pk=response.data["task"]["id"]
        )

        # Multiple queued assignments are allowed.

        self.assign_cleaning_task(second_task)

        self.authenticate_housekeeper()

        response = self.client.post(
            f"/api/housekeeping/{first_task.id}/start/",
            {},
            format="json"
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        # Simultaneous active cleaning is not allowed.

        response = self.client.post(
            f"/api/housekeeping/{second_task.id}/start/",
            {},
            format="json"
        )

        self.assertEqual(
            response.status_code,
            400
        )

        second_task.refresh_from_db()

        self.assertEqual(
            second_task.status,
            "Assigned"
        )