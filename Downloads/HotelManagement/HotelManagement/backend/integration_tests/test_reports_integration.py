from decimal import Decimal

from django.utils import timezone

from payments.models import Payment

from .base import HotelIntegrationTestCase


class ReportsIntegrationTests(
    HotelIntegrationTestCase
):

    def get_report_params(self):

        today = timezone.localdate().isoformat()

        return {
            "start_date": today,
            "end_date": today
        }

    def test_01_financial_report_matches_payments(self):

        booking = self.create_booking(
            deposit="2000.00"
        )

        self.record_payment(
            booking,
            "1000.00"
        )

        response = self.client.get(
            "/api/reports/financial/",
            self.get_report_params()
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        summary = response.data["financial_summary"]

        self.assertEqual(
            Decimal(str(summary["gross_collections"])),
            Decimal("3000.00")
        )

        self.assertEqual(
            Decimal(str(summary["total_refunds"])),
            Decimal("0.00")
        )

        self.assertEqual(
            Decimal(str(summary["net_collections"])),
            Decimal("3000.00")
        )

    def test_02_refunds_reflected_in_financial_report(self):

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
                "reason": "Report integration test"
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            201,
            response.data
        )

        response = self.client.get(
            "/api/reports/financial/",
            self.get_report_params()
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        summary = response.data["financial_summary"]

        self.assertEqual(
            Decimal(str(summary["gross_collections"])),
            Decimal("3000.00")
        )

        self.assertEqual(
            Decimal(str(summary["total_refunds"])),
            Decimal("1000.00")
        )

        self.assertEqual(
            Decimal(str(summary["net_collections"])),
            Decimal("2000.00")
        )

    def test_03_outstanding_report_matches_booking(self):

        booking = self.create_booking(
            deposit="2000.00"
        )

        response = self.client.get(
            "/api/reports/outstanding/"
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        self.assertEqual(
            response.data["count"],
            1
        )

        record = response.data["results"][0]

        self.assertEqual(
            record["id"],
            booking.id
        )

        self.assertEqual(
            Decimal(str(record["outstanding_balance"])),
            Decimal("4000.00")
        )

    def test_04_settled_booking_removed_from_outstanding(self):

        booking = self.create_booking()

        self.settle_booking(booking)

        response = self.client.get(
            "/api/reports/outstanding/"
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        self.assertEqual(
            response.data["count"],
            0
        )

    def test_05_current_occupancy_after_checkin(self):

        booking = self.create_booking()

        self.check_in_booking(booking)

        response = self.client.get(
            "/api/reports/occupancy/",
            self.get_report_params()
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        inventory = response.data["current_inventory"]

        self.assertEqual(
            inventory["total_rooms"],
            3
        )

        self.assertEqual(
            inventory["occupied_rooms"],
            1
        )

        self.assertEqual(
            inventory["maintenance_rooms"],
            1
        )

        self.assertEqual(
            Decimal(str(inventory["occupancy_rate"])),
            Decimal("50.00")
        )

    def test_06_completed_booking_value(self):

        booking = self.create_booking()

        self.check_in_booking(booking)

        self.settle_booking(booking)

        self.check_out_booking(booking)

        response = self.client.get(
            "/api/reports/dashboard/",
            self.get_report_params()
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        kpis = response.data["kpis"]

        self.assertEqual(
            Decimal(str(kpis["completed_booking_value"])),
            Decimal("6000.00")
        )

        self.assertEqual(
            Decimal(str(kpis["total_outstanding"])),
            Decimal("0.00")
        )

    def test_07_daily_collections_match_financial_summary(self):

        self.create_booking(
            deposit="2000.00"
        )

        response = self.client.get(
            "/api/reports/financial/",
            self.get_report_params()
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        summary = response.data["financial_summary"]

        daily_total = sum(
            (
                Decimal(str(record["net_collections"]))
                for record in response.data["daily_collections"]
            ),
            Decimal("0.00")
        )

        self.assertEqual(
            daily_total,
            Decimal(str(summary["net_collections"]))
        )

    def test_08_payment_method_breakdown(self):

        booking = self.create_booking(
            deposit="1000.00"
        )

        self.record_payment(
            booking,
            "2000.00",
            "UPI"
        )

        response = self.client.get(
            "/api/reports/payment-methods/",
            self.get_report_params()
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        methods = {
            record["payment_method"]: record
            for record in response.data["results"]
        }

        self.assertEqual(
            Decimal(
                str(methods["Cash"]["gross_collections"])
            ),
            Decimal("1000.00")
        )

        self.assertEqual(
            Decimal(
                str(methods["UPI"]["gross_collections"])
            ),
            Decimal("2000.00")
        )

    def test_09_invalid_report_date_range_rejected(self):

        response = self.client.get(
            "/api/reports/dashboard/",
            {
                "start_date": "2025-01-20",
                "end_date": "2025-01-01"
            }
        )

        self.assertEqual(
            response.status_code,
            400
        )

    def test_10_booking_activity_creates_audit_record(self):

        from audit.models import AuditLog

        previous_ids = list(
            AuditLog.objects.values_list(
                "id",
                flat=True
            )
        )

        self.authenticate_receptionist()

        booking = self.create_booking(
            deposit="1000.00"
        )

        new_events = AuditLog.objects.exclude(
            id__in=previous_ids
        )

        self.assertTrue(
            new_events.filter(
                module__iexact="Bookings",
                entity_id=str(booking.id)
            ).exists(),
            "Booking creation did not generate an audit event."
        )

    def test_11_administrator_can_read_audit_logs(self):

        self.create_booking()

        response = self.client.get(
            "/api/audit/"
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        self.assertGreater(
            response.data["count"],
            0
        )

    def test_12_audit_summary_endpoint(self):

        self.create_booking()

        response = self.client.get(
            "/api/audit/summary/"
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        self.assertGreater(
            response.data["total_events"],
            0
        )