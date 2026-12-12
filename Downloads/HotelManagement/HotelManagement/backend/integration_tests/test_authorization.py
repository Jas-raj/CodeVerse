from django.contrib.auth import get_user_model

from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from .base import HotelIntegrationTestCase


User = get_user_model()


class AuthorizationSecurityTests(
    HotelIntegrationTestCase
):

    MODULE_ENDPOINTS = {
        "dashboard": "/api/dashboard/",
        "rooms": "/api/rooms/",
        "customers": "/api/customers/",
        "bookings": "/api/bookings/",
        "payments": "/api/payments/",
        "housekeeping": "/api/housekeeping/",
        "drivers": "/api/drivers/",
        "employees": "/api/employees/",
        "departments": "/api/departments/",
        "reports": "/api/reports/dashboard/",
        "audit": "/api/audit/"
    }

    def assert_module_permissions(
        self,
        user,
        allowed_modules
    ):

        self.client.force_authenticate(
            user=user
        )

        for module, endpoint in (
            self.MODULE_ENDPOINTS.items()
        ):

            with self.subTest(
                module=module,
                username=user.username
            ):

                response = self.client.get(
                    endpoint
                )

                expected_status = (
                    200
                    if module in allowed_modules
                    else 403
                )

                self.assertEqual(
                    response.status_code,
                    expected_status,
                    f"{module}: {response.data}"
                )

    # =============================================
    # ROLE ACCESS TESTS
    # =============================================

    def test_01_administrator_module_access(self):

        self.assert_module_permissions(
            self.admin,
            set(self.MODULE_ENDPOINTS.keys())
        )

    def test_02_receptionist_module_access(self):

        self.assert_module_permissions(
            self.receptionist,
            {
                "dashboard",
                "rooms",
                "customers",
                "bookings",
                "payments",
                "drivers"
            }
        )

    def test_03_housekeeping_module_access(self):

        self.assert_module_permissions(
            self.housekeeper,
            {
                "dashboard",
                "rooms",
                "housekeeping"
            }
        )

    def test_04_superuser_module_access(self):

        superuser = User.objects.create_superuser(
            username="security_superuser",
            email="superuser@example.com",
            password="SuperuserTest123"
        )

        self.assert_module_permissions(
            superuser,
            set(self.MODULE_ENDPOINTS.keys())
        )

    def test_05_unassigned_user_restricted(self):

        user = User.objects.create_user(
            username="unassigned_user",
            password="UnassignedTest123"
        )

        self.client.force_authenticate(
            user=user
        )

        for module, endpoint in (
            self.MODULE_ENDPOINTS.items()
        ):

            # Dashboard behavior may depend on
            # the core dashboard permission.

            if module == "dashboard":
                continue

            with self.subTest(module=module):

                response = self.client.get(
                    endpoint
                )

                self.assertEqual(
                    response.status_code,
                    403
                )

    def test_06_unauthenticated_module_access(self):

        self.client = APIClient()

        for module, endpoint in (
            self.MODULE_ENDPOINTS.items()
        ):

            with self.subTest(module=module):

                response = self.client.get(
                    endpoint
                )

                self.assertEqual(
                    response.status_code,
                    401
                )

    # =============================================
    # ROOM MANAGEMENT PERMISSIONS
    # =============================================

    def test_07_receptionist_cannot_create_room(self):

        self.authenticate_receptionist()

        response = self.client.post(
            "/api/rooms/",
            {
                "room_number": "501",
                "room_type": "Deluxe",
                "price": "5000.00",
                "availability": "Available"
            },
            format="json"
        )

        self.assertEqual(response.status_code, 403)

    def test_08_housekeeper_cannot_change_room_price(self):

        self.authenticate_housekeeper()

        original_price = self.room.price

        response = self.client.patch(
            f"/api/rooms/{self.room.id}/",
            {
                "price": "1.00"
            },
            format="json"
        )

        self.assertEqual(response.status_code, 403)

        self.room.refresh_from_db()

        self.assertEqual(
            self.room.price,
            original_price
        )

    def test_09_receptionist_cannot_delete_room(self):

        self.authenticate_receptionist()

        response = self.client.delete(
            f"/api/rooms/{self.room.id}/"
        )

        self.assertEqual(response.status_code, 403)

    def test_10_housekeeper_cannot_create_booking(self):

        self.authenticate_housekeeper()

        response = self.client.post(
            "/api/bookings/",
            {},
            format="json"
        )

        self.assertEqual(response.status_code, 403)

    # =============================================
    # EMPLOYEE AND DEPARTMENT PERMISSIONS
    # =============================================

    def test_11_receptionist_cannot_create_employee(self):

        self.authenticate_receptionist()

        response = self.client.post(
            "/api/employees/",
            {},
            format="json"
        )

        self.assertEqual(response.status_code, 403)

    def test_12_housekeeper_cannot_change_salary(self):

        self.authenticate_housekeeper()

        original_salary = self.employee.salary

        response = self.client.patch(
            f"/api/employees/{self.employee.id}/",
            {
                "salary": "100000.00"
            },
            format="json"
        )

        self.assertEqual(response.status_code, 403)

        self.employee.refresh_from_db()

        self.assertEqual(
            self.employee.salary,
            original_salary
        )

    def test_13_receptionist_cannot_delete_department(self):

        self.authenticate_receptionist()

        response = self.client.delete(
            f"/api/departments/{self.department.id}/"
        )

        self.assertEqual(response.status_code, 403)

    def test_14_receptionist_cannot_create_driver(self):

        self.authenticate_receptionist()

        response = self.client.post(
            "/api/drivers/",
            {},
            format="json"
        )

        self.assertEqual(response.status_code, 403)

    # =============================================
    # BOOKING AND PAYMENT PERMISSIONS
    # =============================================

    def test_15_housekeeper_cannot_checkin_guest(self):

        booking = self.create_booking()

        self.authenticate_housekeeper()

        response = self.client.post(
            f"/api/bookings/{booking.id}/check-in/",
            {},
            format="json"
        )

        self.assertEqual(response.status_code, 403)

        booking.refresh_from_db()

        self.assertEqual(
            booking.status,
            "Reserved"
        )

    def test_16_housekeeper_cannot_record_payment(self):

        booking = self.create_booking()

        self.authenticate_housekeeper()

        response = self.client.post(
            f"/api/bookings/{booking.id}/payment/",
            {
                "amount": "1000.00",
                "payment_method": "Cash"
            },
            format="json"
        )

        self.assertEqual(response.status_code, 403)

        self.assert_ledger_consistent(booking)

    def test_17_housekeeper_cannot_download_invoice(self):

        booking = self.create_booking()

        self.authenticate_housekeeper()

        response = self.client.get(
            f"/api/bookings/{booking.id}/invoice/"
        )

        self.assertEqual(response.status_code, 403)

    # =============================================
    # HOUSEKEEPING PERMISSIONS
    # =============================================

    def test_18_housekeeper_cannot_assign_employee(self):

        task = self.create_checkout_task()

        self.authenticate_housekeeper()

        response = self.client.post(
            f"/api/housekeeping/{task.id}/assign/",
            {
                "assigned_to": self.employee.id
            },
            format="json"
        )

        self.assertEqual(response.status_code, 403)

        task.refresh_from_db()

        self.assertIsNone(task.assigned_to_id)

    def test_19_housekeeper_cannot_approve_inspection(self):

        task = self.create_checkout_task()

        self.assign_cleaning_task(task)

        self.complete_cleaning_task(task)

        self.authenticate_housekeeper()

        response = self.client.post(
            f"/api/housekeeping/{task.id}/inspect/",
            {
                "bathroom_clean": True,
                "bed_clean": True,
                "floor_clean": True,
                "amenities_available": True,
                "waste_removed": True
            },
            format="json"
        )

        self.assertEqual(response.status_code, 403)

        task.refresh_from_db()

        self.assertEqual(
            task.status,
            "Awaiting Inspection"
        )

    def test_20_receptionist_cannot_create_cleaning_task(self):

        self.authenticate_receptionist()

        response = self.client.post(
            "/api/housekeeping/",
            {
                "room": self.room.id,
                "task_type": "Routine Cleaning",
                "priority": "Normal"
            },
            format="json"
        )

        self.assertEqual(response.status_code, 403)

    def test_21_housekeeper_cannot_create_manual_task(self):

        self.authenticate_housekeeper()

        response = self.client.post(
            "/api/housekeeping/",
            {
                "room": self.room.id,
                "task_type": "Routine Cleaning",
                "priority": "Normal"
            },
            format="json"
        )

        self.assertEqual(response.status_code, 403)

    # =============================================
    # PRIVILEGE ESCALATION TESTS
    # =============================================

    def test_22_staff_flag_does_not_grant_admin_role(self):

        self.receptionist.is_staff = True

        self.receptionist.save(
            update_fields=["is_staff"]
        )

        self.authenticate_receptionist()

        response = self.client.get(
            "/api/reports/dashboard/"
        )

        self.assertEqual(response.status_code, 403)

    def test_23_role_removal_invalidates_admin_access(self):

        token = str(
            AccessToken.for_user(self.admin)
        )

        self.admin.groups.clear()

        client = APIClient()

        client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {token}"
        )

        response = client.get(
            "/api/reports/dashboard/"
        )

        self.assertEqual(response.status_code, 403)

    def test_24_forged_role_header_does_not_grant_access(self):

        self.authenticate_receptionist()

        response = self.client.get(
            "/api/reports/dashboard/",
            HTTP_X_ROLE="Administrator",
            HTTP_X_USER_ROLE="Administrator"
        )

        self.assertEqual(response.status_code, 403)