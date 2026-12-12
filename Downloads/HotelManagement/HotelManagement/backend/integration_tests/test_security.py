from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone

from rest_framework.test import APIClient

from rooms.models import Room
from bookings.models import Booking
from payments.models import Payment
from housekeeping.models import HousekeepingTask

from .base import HotelIntegrationTestCase


User = get_user_model()


class ApplicationSecurityTests(
    HotelIntegrationTestCase
):

    # =============================================
    # FINANCIAL SECURITY
    # =============================================

    def test_01_receptionist_cannot_process_refund(self):

        booking = self.create_booking(
            deposit="2000.00"
        )

        payment = Payment.objects.get(
            booking=booking,
            transaction_type="Payment"
        )

        self.authenticate_receptionist()

        response = self.client.post(
            f"/api/payments/{payment.id}/refund/",
            {
                "amount": "1000.00",
                "reason": "Unauthorized refund"
            },
            format="json"
        )

        self.assertEqual(response.status_code, 403)

        self.assertFalse(
            Payment.objects.filter(
                booking=booking,
                transaction_type="Refund"
            ).exists()
        )

        booking.refresh_from_db()

        self.assertEqual(
            booking.deposit,
            Decimal("2000.00")
        )

    def test_02_payment_transaction_cannot_be_modified(self):

        booking = self.create_booking(
            deposit="1000.00"
        )

        payment = Payment.objects.get(
            booking=booking
        )

        response = self.client.patch(
            f"/api/payments/{payment.id}/",
            {
                "amount": "999999.00"
            },
            format="json"
        )

        self.assertEqual(response.status_code, 405)

        payment.refresh_from_db()

        self.assertEqual(
            payment.amount,
            Decimal("1000.00")
        )

    def test_03_payment_transaction_cannot_be_deleted(self):

        booking = self.create_booking(
            deposit="1000.00"
        )

        payment = Payment.objects.get(
            booking=booking
        )

        response = self.client.delete(
            f"/api/payments/{payment.id}/"
        )

        self.assertEqual(response.status_code, 405)

        self.assertTrue(
            Payment.objects.filter(
                pk=payment.id
            ).exists()
        )

        self.assert_ledger_consistent(booking)

    def test_04_payment_actor_cannot_be_spoofed(self):

        booking = self.create_booking()

        self.authenticate_receptionist()

        response = self.client.post(
            f"/api/bookings/{booking.id}/payment/",
            {
                "amount": "1000.00",
                "payment_method": "Cash",
                "recorded_by": self.admin.id
            },
            format="json"
        )

        self.assertIn(
            response.status_code,
            [200, 400]
        )

        if response.status_code == 200:

            payment = Payment.objects.get(
                booking=booking
            )

            self.assertEqual(
                payment.recorded_by_id,
                self.receptionist.id
            )

        else:

            self.assertFalse(
                Payment.objects.filter(
                    booking=booking
                ).exists()
            )

        self.assert_ledger_consistent(booking)

    # =============================================
    # BOOKING MASS ASSIGNMENT
    # =============================================

    def test_05_booking_price_cannot_be_manipulated(self):

        self.authenticate_receptionist()

        check_in = timezone.now()

        check_out = check_in + timedelta(days=2)

        response = self.client.post(
            "/api/bookings/",
            {
                "customer": self.customer.id,
                "room": self.room.id,
                "check_in": check_in.isoformat(),
                "check_out": check_out.isoformat(),
                "deposit": "0.00",
                "total_amount": "1.00"
            },
            format="json"
        )

        self.assertIn(
            response.status_code,
            [201, 400]
        )

        if response.status_code == 201:

            booking = Booking.objects.get(
                pk=response.data["id"]
            )

            self.assertEqual(
                booking.total_amount,
                Decimal("6000.00")
            )

        else:

            self.assertFalse(
                Booking.objects.exists()
            )

    def test_06_booking_status_cannot_be_manipulated(self):

        check_in = timezone.now()

        check_out = check_in + timedelta(days=2)

        response = self.client.post(
            "/api/bookings/",
            {
                "customer": self.customer.id,
                "room": self.room.id,
                "check_in": check_in.isoformat(),
                "check_out": check_out.isoformat(),
                "deposit": "0.00",
                "status": "Checked Out"
            },
            format="json"
        )

        self.assertIn(
            response.status_code,
            [201, 400]
        )

        if response.status_code == 201:

            booking = Booking.objects.get(
                pk=response.data["id"]
            )

            self.assertEqual(
                booking.status,
                "Reserved"
            )

        else:

            self.assertFalse(
                Booking.objects.exists()
            )

        self.room.refresh_from_db()

        self.assertEqual(
            self.room.availability,
            "Available"
        )

    def test_07_booking_cannot_be_updated_directly(self):

        booking = self.create_booking()

        response = self.client.patch(
            f"/api/bookings/{booking.id}/",
            {
                "status": "Checked Out",
                "deposit": "6000.00"
            },
            format="json"
        )

        self.assertEqual(response.status_code, 405)

        booking.refresh_from_db()

        self.assertEqual(
            booking.status,
            "Reserved"
        )

        self.assertEqual(
            booking.deposit,
            Decimal("0.00")
        )

    def test_08_booking_cannot_be_deleted_directly(self):

        booking = self.create_booking()

        response = self.client.delete(
            f"/api/bookings/{booking.id}/"
        )

        self.assertEqual(response.status_code, 405)

        self.assertTrue(
            Booking.objects.filter(
                pk=booking.id
            ).exists()
        )

    # =============================================
    # USER PRIVILEGE ESCALATION
    # =============================================

    def test_09_profile_cannot_grant_admin_privileges(self):

        self.authenticate_receptionist()

        response = self.client.patch(
            "/api/auth/profile/",
            {
                "role": "Administrator",
                "is_superuser": True,
                "is_staff": True,
                "groups": ["Administrator"]
            },
            format="json"
        )

        self.assertIn(
            response.status_code,
            [400, 403, 405]
        )

        self.receptionist.refresh_from_db()

        self.assertFalse(
            self.receptionist.is_superuser
        )

        self.assertFalse(
            self.receptionist.is_staff
        )

        self.assertFalse(
            self.receptionist.groups.filter(
                name="Administrator"
            ).exists()
        )

    # =============================================
    # AUDIT LOG SECURITY
    # =============================================

    def get_audit_event(self):

        from audit.models import AuditLog

        self.authenticate_admin()

        previous_ids = list(
            AuditLog.objects.values_list(
                "id",
                flat=True
            )
        )

        self.create_booking()

        event = AuditLog.objects.exclude(
            id__in=previous_ids
        ).order_by("-id").first()

        self.assertIsNotNone(
            event,
            "Booking creation must generate an audit event."
        )

        return event

    def test_10_receptionist_cannot_read_audit_logs(self):

        self.authenticate_receptionist()

        response = self.client.get(
            "/api/audit/"
        )

        self.assertEqual(response.status_code, 403)

    def test_11_housekeeper_cannot_read_audit_logs(self):

        self.authenticate_housekeeper()

        response = self.client.get(
            "/api/audit/"
        )

        self.assertEqual(response.status_code, 403)

    def test_12_audit_record_cannot_be_created_via_api(self):

        response = self.client.post(
            "/api/audit/",
            {
                "action": "Fake Action",
                "module": "Bookings",
                "description": "Fake audit record"
            },
            format="json"
        )

        self.assertEqual(response.status_code, 405)

    def test_13_audit_record_cannot_be_modified(self):

        event = self.get_audit_event()

        original_action = event.action

        response = self.client.patch(
            f"/api/audit/{event.id}/",
            {
                "action": "Modified Action"
            },
            format="json"
        )

        self.assertEqual(response.status_code, 405)

        event.refresh_from_db()

        self.assertEqual(
            event.action,
            original_action
        )

    def test_14_audit_record_cannot_be_deleted(self):

        from audit.models import AuditLog

        event = self.get_audit_event()

        response = self.client.delete(
            f"/api/audit/{event.id}/"
        )

        self.assertEqual(response.status_code, 405)

        self.assertTrue(
            AuditLog.objects.filter(
                pk=event.id
            ).exists()
        )

    def test_15_audit_logs_do_not_expose_login_password(self):

        from audit.models import AuditLog

        client = APIClient()

        password = "TestAdmin@123"

        response = client.post(
            "/api/auth/login/",
            {
                "username": "integration_admin",
                "password": password
            },
            format="json"
        )

        self.assertEqual(response.status_code, 200)

        access_token = response.data["access"]

        refresh_token = response.data["refresh"]

        client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {access_token}"
        )

        response = client.post(
            "/api/bookings/",
            {
                "customer": self.customer.id,
                "room": self.room.id,
                "check_in": timezone.now().isoformat(),
                "check_out": (
                    timezone.now() + timedelta(days=1)
                ).isoformat(),
                "deposit": "0.00"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            201,
            response.data
        )

        records = list(
            AuditLog.objects.values()
        )

        self.assertTrue(records)

        audit_content = str(records)

        self.assertNotIn(
            password,
            audit_content
        )

        self.assertNotIn(
            access_token,
            audit_content
        )

        self.assertNotIn(
            refresh_token,
            audit_content
        )

        self.assertNotIn(
            self.admin.password,
            audit_content
        )

    # =============================================
    # INPUT HANDLING SECURITY
    # =============================================

    def test_16_sql_injection_login_input_rejected(self):

        client = APIClient()

        response = client.post(
            "/api/auth/login/",
            {
                "username": "' OR '1'='1",
                "password": "' OR '1'='1"
            },
            format="json"
        )

        self.assertEqual(response.status_code, 401)

        self.assertNotIn("access", response.data)

    def test_17_sql_like_search_input_is_safe(self):

        original_room_count = Room.objects.count()

        response = self.client.get(
            "/api/rooms/",
            {
                "search": "' OR '1'='1"
            }
        )

        self.assertEqual(response.status_code, 200)

        if isinstance(response.data, dict):

            results = response.data["results"]

        else:

            results = response.data

        self.assertEqual(len(results), 0)

        self.assertEqual(
            Room.objects.count(),
            original_room_count
        )

    def test_18_invalid_payment_input_rejected(self):

        booking = self.create_booking()

        invalid_amounts = [
            "-100",
            "0",
            "NaN",
            "Infinity",
            "100.001",
            "999999999999999999999",
            "invalid"
        ]

        for amount in invalid_amounts:

            with self.subTest(amount=amount):

                response = self.client.post(
                    f"/api/bookings/{booking.id}/payment/",
                    {
                        "amount": amount,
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

        self.assert_ledger_consistent(booking)

    # =============================================
    # HOUSEKEEPING WORKFLOW SECURITY
    # =============================================

    def test_19_cleaning_task_cannot_skip_workflow(self):

        task = self.create_checkout_task()

        self.authenticate_admin()

        response = self.client.patch(
            f"/api/housekeeping/{task.id}/",
            {
                "status": "Completed"
            },
            format="json"
        )

        self.assertEqual(response.status_code, 405)

        task.refresh_from_db()

        self.assertEqual(
            task.status,
            "Pending"
        )

        self.room.refresh_from_db()

        self.assertEqual(
            self.room.cleaning_status,
            "Dirty"
        )

    def test_20_cleaning_history_cannot_be_deleted(self):

        task = self.create_checkout_task()

        self.authenticate_admin()

        response = self.client.delete(
            f"/api/housekeeping/{task.id}/"
        )

        self.assertEqual(response.status_code, 405)

        self.assertTrue(
            HousekeepingTask.objects.filter(
                pk=task.id
            ).exists()
        )

    # =============================================
    # REPORT AND DOCUMENT SECURITY
    # =============================================

    def test_21_report_response_not_publicly_cached(self):

        response = self.client.get(
            "/api/reports/dashboard/"
        )

        self.assertEqual(response.status_code, 200)

        cache_control = response.get(
            "Cache-Control",
            ""
        ).lower()

        self.assertIn(
            "no-store",
            cache_control
        )

    def test_22_unauthenticated_invoice_access_rejected(self):

        booking = self.create_booking()

        client = APIClient()

        response = client.get(
            f"/api/bookings/{booking.id}/invoice/"
        )

        self.assertEqual(response.status_code, 401)

    def test_23_unauthenticated_receipt_access_rejected(self):

        booking = self.create_booking(
            deposit="1000.00"
        )

        payment = Payment.objects.get(
            booking=booking
        )

        client = APIClient()

        response = client.get(
            f"/api/payments/{payment.id}/receipt/"
        )

        self.assertEqual(response.status_code, 401)

    def test_24_housekeeper_cannot_read_customer_details(self):

        self.authenticate_housekeeper()

        response = self.client.get(
            f"/api/customers/{self.customer.id}/"
        )

        self.assertEqual(response.status_code, 403)

    def test_25_housekeeper_cannot_read_employee_details(self):

        self.authenticate_housekeeper()

        response = self.client.get(
            f"/api/employees/{self.employee.id}/"
        )

        self.assertEqual(response.status_code, 403)