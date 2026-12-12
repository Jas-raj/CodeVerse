from datetime import datetime, time, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.utils import timezone

from rest_framework import status
from rest_framework.test import APITestCase

from rooms.models import Room
from customers.models import Customer
from bookings.models import Booking
from payments.models import Payment


User = get_user_model()


# ======================================================
# REPORT TEST FIXTURES
# ======================================================

class ReportTestBase(APITestCase):

    @classmethod
    def setUpTestData(cls):

        # User roles

        admin_group, _ = Group.objects.get_or_create(
            name="Administrator"
        )

        receptionist_group, _ = Group.objects.get_or_create(
            name="Receptionist"
        )

        housekeeping_group, _ = Group.objects.get_or_create(
            name="Housekeeping"
        )

        cls.admin = User.objects.create_user(
            username="report_admin",
            password="ReportTest@123"
        )

        cls.admin.groups.add(admin_group)

        cls.receptionist = User.objects.create_user(
            username="report_receptionist",
            password="ReportTest@123"
        )

        cls.receptionist.groups.add(receptionist_group)

        cls.housekeeping = User.objects.create_user(
            username="report_housekeeping",
            password="ReportTest@123"
        )

        cls.housekeeping.groups.add(housekeeping_group)

        cls.unassigned_user = User.objects.create_user(
            username="report_unassigned",
            password="ReportTest@123"
        )

        cls.superuser = User.objects.create_superuser(
            username="report_superuser",
            email="admin@example.com",
            password="ReportTest@123"
        )

        # Reporting dates

        cls.today = timezone.localdate()

        cls.start_date = cls.today - timedelta(days=10)

        cls.end_date = cls.today - timedelta(days=1)

        cls.transaction_date = cls.start_date + timedelta(
            days=2
        )

        # Customer

        cls.customer = Customer.objects.create(
            name="Report Test Customer",
            gender="Male",
            email="customer@example.com",
            phone="9999999999",
            country="India",
            address="Test Address",
            id_type="Passport",
            id_number="TEST12345"
        )

        # Rooms

        cls.room1 = Room.objects.create(
            room_number="101",
            room_type="Single",
            price=Decimal("2000.00"),
            availability="Available",
            cleaning_status="Clean"
        )

        cls.room2 = Room.objects.create(
            room_number="102",
            room_type="Double",
            price=Decimal("3000.00"),
            availability="Occupied",
            cleaning_status="Clean"
        )

        cls.room3 = Room.objects.create(
            room_number="103",
            room_type="Deluxe",
            price=Decimal("4000.00"),
            availability="Available",
            cleaning_status="Dirty"
        )

        cls.room4 = Room.objects.create(
            room_number="104",
            room_type="Suite",
            price=Decimal("5000.00"),
            availability="Maintenance",
            cleaning_status="Clean"
        )

        # Completed booking

        cls.completed_booking = Booking.objects.create(
            customer=cls.customer,
            room=cls.room1,
            check_in=cls.make_datetime(cls.start_date),
            check_out=cls.make_datetime(
                cls.start_date + timedelta(days=2)
            ),
            actual_check_in=cls.make_datetime(
                cls.start_date
            ),
            actual_check_out=cls.make_datetime(
                cls.start_date + timedelta(days=2)
            ),
            total_amount=Decimal("4000.00"),
            deposit=Decimal("4000.00"),
            status="Checked Out"
        )

        # Reserved booking

        cls.reserved_booking = Booking.objects.create(
            customer=cls.customer,
            room=cls.room3,
            check_in=cls.make_datetime(
                cls.today + timedelta(days=2)
            ),
            check_out=cls.make_datetime(
                cls.today + timedelta(days=4)
            ),
            total_amount=Decimal("8000.00"),
            deposit=Decimal("2000.00"),
            status="Reserved"
        )

        # Checked-in booking

        cls.active_booking = Booking.objects.create(
            customer=cls.customer,
            room=cls.room2,
            check_in=cls.make_datetime(
                cls.today - timedelta(days=2)
            ),
            check_out=cls.make_datetime(
                cls.today + timedelta(days=1)
            ),
            actual_check_in=cls.make_datetime(
                cls.today - timedelta(days=2)
            ),
            total_amount=Decimal("9000.00"),
            deposit=Decimal("3000.00"),
            status="Checked In"
        )

        # Cancelled booking

        cls.cancelled_booking = Booking.objects.create(
            customer=cls.customer,
            room=cls.room1,
            check_in=cls.make_datetime(
                cls.today + timedelta(days=5)
            ),
            check_out=cls.make_datetime(
                cls.today + timedelta(days=6)
            ),
            total_amount=Decimal("2000.00"),
            deposit=Decimal("0.00"),
            status="Cancelled"
        )

        # Place booking creation dates inside report period

        Booking.objects.filter(
            pk__in=[
                cls.completed_booking.pk,
                cls.reserved_booking.pk,
                cls.active_booking.pk,
                cls.cancelled_booking.pk
            ]
        ).update(
            created_at=cls.make_datetime(
                cls.transaction_date
            )
        )

        # Payment transactions

        cls.payment1 = cls.create_transaction(
            booking=cls.completed_booking,
            amount="4000.00",
            method="Cash"
        )

        cls.payment2 = cls.create_transaction(
            booking=cls.reserved_booking,
            amount="3000.00",
            method="UPI"
        )

        cls.payment3 = cls.create_transaction(
            booking=cls.active_booking,
            amount="3000.00",
            method="Card"
        )

        # Partial refund

        cls.refund = cls.create_transaction(
            booking=cls.reserved_booking,
            amount="1000.00",
            method="UPI",
            transaction_type="Refund",
            original_payment=cls.payment2
        )

    @staticmethod
    def make_datetime(date, hour=0, minute=0):

        value = datetime.combine(
            date,
            time(hour, minute)
        )

        return timezone.make_aware(
            value,
            timezone.get_current_timezone()
        )

    @classmethod
    def create_transaction(
        cls,
        booking,
        amount,
        method="Cash",
        transaction_type="Payment",
        original_payment=None,
        transaction_date=None,
        is_legacy=False
    ):

        payment = Payment.objects.create(
            booking=booking,
            amount=Decimal(amount),
            payment_method=method,
            transaction_type=transaction_type,
            original_payment=original_payment,
            recorded_by=cls.admin,
            is_legacy=is_legacy,
            notes="Automated reporting test"
        )

        Payment.objects.filter(
            pk=payment.pk
        ).update(
            created_at=cls.make_datetime(
                transaction_date or cls.transaction_date,
                hour=12
            )
        )

        payment.refresh_from_db()

        return payment

    def setUp(self):

        self.client.force_authenticate(
            user=self.admin
        )

        self.date_params = {
            "start_date": self.start_date.isoformat(),
            "end_date": self.end_date.isoformat()
        }

    def get_report(self, endpoint="dashboard", **params):

        query = {
            **self.date_params,
            **params
        }

        response = self.client.get(
            f"/api/reports/{endpoint}/",
            query
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data
        )

        return response.data

    def get_outstanding(self, **params):

        response = self.client.get(
            "/api/reports/outstanding/",
            params
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data
        )

        return response.data

    def assertMoneyEqual(self, actual, expected):

        self.assertEqual(
            Decimal(str(actual)),
            Decimal(str(expected))
        )


# ======================================================
# 1. FINANCIAL ANALYTICS TESTS
# ======================================================

class FinancialReportTests(ReportTestBase):

    def test_gross_collections(self):

        report = self.get_report()

        self.assertMoneyEqual(
            report["kpis"]["gross_collections"],
            "10000.00"
        )

    def test_total_refunds(self):

        report = self.get_report()

        self.assertMoneyEqual(
            report["kpis"]["total_refunds"],
            "1000.00"
        )

    def test_net_collections(self):

        report = self.get_report()

        self.assertMoneyEqual(
            report["kpis"]["net_collections"],
            "9000.00"
        )

    def test_financial_calculation_identity(self):

        kpis = self.get_report()["kpis"]

        gross = Decimal(
            str(kpis["gross_collections"])
        )

        refunds = Decimal(
            str(kpis["total_refunds"])
        )

        net = Decimal(
            str(kpis["net_collections"])
        )

        self.assertEqual(
            gross - refunds,
            net
        )

    def test_completed_booking_value(self):

        report = self.get_report()

        self.assertMoneyEqual(
            report["kpis"]["completed_booking_value"],
            "4000.00"
        )

    def test_daily_collection_totals(self):

        report = self.get_report()

        rows = report["financial"]["daily_collections"]

        gross = sum(
            Decimal(str(row["gross_collections"]))
            for row in rows
        )

        refunds = sum(
            Decimal(str(row["total_refunds"]))
            for row in rows
        )

        net = sum(
            Decimal(str(row["net_collections"]))
            for row in rows
        )

        self.assertMoneyEqual(gross, "10000.00")

        self.assertMoneyEqual(refunds, "1000.00")

        self.assertMoneyEqual(net, "9000.00")

    def test_monthly_collection_totals(self):

        report = self.get_report()

        rows = report["financial"]["monthly_collections"]

        net = sum(
            Decimal(str(row["net_collections"]))
            for row in rows
        )

        self.assertMoneyEqual(net, "9000.00")

    def test_payment_method_distribution(self):

        report = self.get_report()

        rows = report["financial"]["payment_methods"]

        methods = {
            row["payment_method"]: row
            for row in rows
        }

        self.assertMoneyEqual(
            methods["Cash"]["gross_collections"],
            "4000.00"
        )

        self.assertMoneyEqual(
            methods["UPI"]["gross_collections"],
            "3000.00"
        )

        self.assertMoneyEqual(
            methods["Card"]["gross_collections"],
            "3000.00"
        )

    def test_transactions_outside_period_excluded(self):

        self.create_transaction(
            booking=self.completed_booking,
            amount="500.00",
            transaction_date=self.start_date - timedelta(
                days=1
            )
        )

        report = self.get_report()

        self.assertMoneyEqual(
            report["kpis"]["gross_collections"],
            "10000.00"
        )

    def test_start_date_boundary_included(self):

        Payment.objects.filter(
            pk=self.payment1.pk
        ).update(
            created_at=self.make_datetime(
                self.start_date
            )
        )

        report = self.get_report()

        self.assertMoneyEqual(
            report["kpis"]["gross_collections"],
            "10000.00"
        )

    def test_end_date_boundary_included(self):

        Payment.objects.filter(
            pk=self.payment1.pk
        ).update(
            created_at=self.make_datetime(
                self.end_date,
                hour=23,
                minute=59
            )
        )

        report = self.get_report()

        self.assertMoneyEqual(
            report["kpis"]["gross_collections"],
            "10000.00"
        )

    def test_empty_transaction_period(self):

        empty_date = self.start_date - timedelta(days=20)

        report = self.get_report(
            start_date=empty_date.isoformat(),
            end_date=empty_date.isoformat()
        )

        self.assertMoneyEqual(
            report["kpis"]["gross_collections"],
            "0.00"
        )

        self.assertMoneyEqual(
            report["kpis"]["total_refunds"],
            "0.00"
        )

        self.assertMoneyEqual(
            report["kpis"]["net_collections"],
            "0.00"
        )

    def test_negative_net_collections(self):

        refund_date = self.transaction_date + timedelta(
            days=1
        )

        Payment.objects.filter(
            pk=self.refund.pk
        ).update(
            created_at=self.make_datetime(refund_date)
        )

        report = self.get_report(
            start_date=refund_date.isoformat(),
            end_date=refund_date.isoformat()
        )

        self.assertMoneyEqual(
            report["kpis"]["net_collections"],
            "-1000.00"
        )

    def test_legacy_payment_warning(self):

        Payment.objects.filter(
            pk=self.payment1.pk
        ).update(
            is_legacy=True
        )

        report = self.get_report()

        self.assertTrue(
            report["warnings"]["contains_legacy_payments"]
        )


# ======================================================
# 2. OCCUPANCY ANALYTICS TESTS
# ======================================================

class OccupancyReportTests(ReportTestBase):

    def test_total_room_count(self):

        inventory = self.get_report()[
            "occupancy"
        ]["current_inventory"]

        self.assertEqual(
            inventory["total_rooms"],
            4
        )

    def test_available_room_count(self):

        inventory = self.get_report()[
            "occupancy"
        ]["current_inventory"]

        self.assertEqual(
            inventory["available_rooms"],
            2
        )

    def test_occupied_room_count(self):

        inventory = self.get_report()[
            "occupancy"
        ]["current_inventory"]

        self.assertEqual(
            inventory["occupied_rooms"],
            1
        )

    def test_maintenance_room_count(self):

        inventory = self.get_report()[
            "occupancy"
        ]["current_inventory"]

        self.assertEqual(
            inventory["maintenance_rooms"],
            1
        )

    def test_current_occupancy_rate(self):

        report = self.get_report()

        self.assertAlmostEqual(
            float(
                report["kpis"]["current_occupancy_rate"]
            ),
            33.33,
            places=2
        )

    def test_inventory_count_consistency(self):

        inventory = self.get_report()[
            "occupancy"
        ]["current_inventory"]

        calculated_total = (
            inventory["available_rooms"]
            + inventory["occupied_rooms"]
            + inventory["maintenance_rooms"]
        )

        self.assertEqual(
            calculated_total,
            inventory["total_rooms"]
        )

    def test_daily_occupancy_data(self):

        report = self.get_report()

        rows = report["occupancy"]["daily_occupancy"]

        expected_days = (
            self.end_date - self.start_date
        ).days + 1

        self.assertEqual(
            len(rows),
            expected_days
        )

    def test_room_type_performance(self):

        report = self.get_report()

        rows = report["occupancy"][
            "room_type_performance"
        ]

        room_types = {
            row["room_type"]
            for row in rows
        }

        self.assertTrue(
            {"Single", "Double", "Deluxe", "Suite"}
            .issubset(room_types)
        )

    def test_historical_occupancy_not_negative(self):

        report = self.get_report()

        occupancy = report["kpis"][
            "historical_occupancy_rate"
        ]

        self.assertIsNotNone(occupancy)

        self.assertGreaterEqual(
            Decimal(str(occupancy)),
            Decimal("0")
        )

    def test_adr_not_negative(self):

        report = self.get_report()

        adr = report["kpis"]["adr"]

        self.assertIsNotNone(adr)

        self.assertGreaterEqual(
            Decimal(str(adr)),
            Decimal("0")
        )

    def test_revpar_not_negative(self):

        report = self.get_report()

        revpar = report["kpis"]["revpar"]

        self.assertIsNotNone(revpar)

        self.assertGreaterEqual(
            Decimal(str(revpar)),
            Decimal("0")
        )

    def test_revpar_relationship(self):

        kpis = self.get_report()["kpis"]

        adr = Decimal(str(kpis["adr"]))

        occupancy = Decimal(
            str(kpis["historical_occupancy_rate"])
        )

        revpar = Decimal(str(kpis["revpar"]))

        expected = adr * occupancy / Decimal("100")

        # Allow small differences from rounding.

        self.assertLessEqual(
            abs(revpar - expected),
            Decimal("1.00")
        )

    def test_average_length_of_stay(self):

        report = self.get_report()

        self.assertMoneyEqual(
            report["kpis"]["average_length_of_stay"],
            "2.00"
        )

    def test_cancellation_rate(self):

        report = self.get_report()

        self.assertMoneyEqual(
            report["kpis"]["cancellation_rate"],
            "25.00"
        )

    def test_current_inventory_independent_of_dates(self):

        first = self.get_report()

        earlier_date = self.start_date - timedelta(days=30)

        second = self.get_report(
            start_date=earlier_date.isoformat(),
            end_date=earlier_date.isoformat()
        )

        self.assertEqual(
            first["occupancy"]["current_inventory"],
            second["occupancy"]["current_inventory"]
        )


# ======================================================
# 3. OUTSTANDING PAYMENT TESTS
# ======================================================

class OutstandingReportTests(ReportTestBase):

    def test_total_outstanding_balance(self):

        report = self.get_report()

        self.assertMoneyEqual(
            report["kpis"]["total_outstanding"],
            "12000.00"
        )

    def test_outstanding_booking_count(self):

        report = self.get_outstanding()

        self.assertEqual(
            report["count"],
            2
        )

    def test_outstanding_balance_calculation(self):

        report = self.get_outstanding()

        for row in report["results"]:

            total = Decimal(
                str(row["total_amount"])
            )

            paid = Decimal(
                str(row["deposit"])
            )

            outstanding = Decimal(
                str(row["outstanding_balance"])
            )

            self.assertEqual(
                total - paid,
                outstanding
            )

    def test_cancelled_booking_excluded(self):

        report = self.get_outstanding()

        booking_ids = {
            row["id"]
            for row in report["results"]
        }

        self.assertNotIn(
            self.cancelled_booking.pk,
            booking_ids
        )

    def test_completed_booking_excluded(self):

        report = self.get_outstanding()

        booking_ids = {
            row["id"]
            for row in report["results"]
        }

        self.assertNotIn(
            self.completed_booking.pk,
            booking_ids
        )

    def test_fully_paid_active_booking_excluded(self):

        self.create_transaction(
            booking=self.reserved_booking,
            amount="6000.00"
        )

        Booking.objects.filter(
            pk=self.reserved_booking.pk
        ).update(
            deposit=Decimal("8000.00")
        )

        report = self.get_outstanding()

        booking_ids = {
            row["id"]
            for row in report["results"]
        }

        self.assertNotIn(
            self.reserved_booking.pk,
            booking_ids
        )

    def test_reserved_status_filter(self):

        report = self.get_outstanding(
            status="Reserved"
        )

        self.assertEqual(
            report["count"],
            1
        )

        self.assertEqual(
            report["results"][0]["status"],
            "Reserved"
        )

    def test_checked_in_status_filter(self):

        report = self.get_outstanding(
            status="Checked In"
        )

        self.assertEqual(
            report["count"],
            1
        )

        self.assertEqual(
            report["results"][0]["status"],
            "Checked In"
        )

    def test_room_type_filter(self):

        report = self.get_outstanding(
            room_type="Deluxe"
        )

        self.assertEqual(
            report["count"],
            1
        )

        self.assertEqual(
            report["results"][0]["room_type"],
            "Deluxe"
        )

    def test_minimum_balance_filter(self):

        report = self.get_outstanding(
            min_balance="7000.00"
        )

        self.assertEqual(
            report["count"],
            0
        )

    def test_customer_search(self):

        report = self.get_outstanding(
            search="Report Test Customer"
        )

        self.assertEqual(
            report["count"],
            2
        )

    def test_room_number_search(self):

        report = self.get_outstanding(
            search="103"
        )

        self.assertEqual(
            report["count"],
            1
        )

        self.assertEqual(
            report["results"][0]["room_number"],
            "103"
        )

    def test_search_no_matching_bookings(self):

        report = self.get_outstanding(
            search="nonexistent-customer-12345"
        )

        self.assertEqual(
            report["count"],
            0
        )

    def test_outstanding_descending_order(self):

        # Make balances different to verify ordering.

        self.create_transaction(
            booking=self.reserved_booking,
            amount="1000.00"
        )

        Booking.objects.filter(
            pk=self.reserved_booking.pk
        ).update(
            deposit=Decimal("3000.00")
        )

        report = self.get_outstanding(
            ordering="-outstanding_balance"
        )

        balances = [
            Decimal(str(row["outstanding_balance"]))
            for row in report["results"]
        ]

        self.assertEqual(
            balances,
            sorted(balances, reverse=True)
        )

    def test_outstanding_ascending_order(self):

        self.create_transaction(
            booking=self.reserved_booking,
            amount="1000.00"
        )

        Booking.objects.filter(
            pk=self.reserved_booking.pk
        ).update(
            deposit=Decimal("3000.00")
        )

        report = self.get_outstanding(
            ordering="outstanding_balance"
        )

        balances = [
            Decimal(str(row["outstanding_balance"]))
            for row in report["results"]
        ]

        self.assertEqual(
            balances,
            sorted(balances)
        )

    def test_pagination_first_page(self):

        report = self.get_outstanding(
            page=1,
            page_size=1
        )

        self.assertEqual(
            report["count"],
            2
        )

        self.assertEqual(
            len(report["results"]),
            1
        )

        self.assertIsNotNone(
            report["next"]
        )

    def test_pagination_second_page(self):

        first = self.get_outstanding(
            page=1,
            page_size=1
        )

        second = self.get_outstanding(
            page=2,
            page_size=1
        )

        self.assertEqual(
            len(second["results"]),
            1
        )

        self.assertNotEqual(
            first["results"][0]["id"],
            second["results"][0]["id"]
        )

        self.assertIsNone(
            second["next"]
        )

    def test_filtered_summary(self):

        report = self.get_outstanding(
            room_type="Deluxe"
        )

        summary = report["filtered_summary"]

        self.assertEqual(
            summary["booking_count"],
            1
        )

        self.assertMoneyEqual(
            summary["total_outstanding"],
            "6000.00"
        )

    def test_filtered_summary_not_limited_to_page(self):

        report = self.get_outstanding(
            page_size=1
        )

        self.assertMoneyEqual(
            report["filtered_summary"]["total_outstanding"],
            "12000.00"
        )


# ======================================================
# 4. DATE VALIDATION TESTS
# ======================================================

class ReportDateValidationTests(ReportTestBase):

    def assertInvalidDates(self, start_date, end_date):

        response = self.client.get(
            "/api/reports/dashboard/",
            {
                "start_date": start_date,
                "end_date": end_date
            }
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
            response.data
        )

    def test_invalid_start_date(self):

        self.assertInvalidDates(
            "invalid-date",
            self.end_date.isoformat()
        )

    def test_invalid_end_date(self):

        self.assertInvalidDates(
            self.start_date.isoformat(),
            "invalid-date"
        )

    def test_start_date_after_end_date(self):

        self.assertInvalidDates(
            self.end_date.isoformat(),
            self.start_date.isoformat()
        )

    def test_future_end_date(self):

        self.assertInvalidDates(
            self.start_date.isoformat(),
            (
                self.today + timedelta(days=5)
            ).isoformat()
        )

    def test_reporting_period_exceeds_limit(self):

        self.assertInvalidDates(
            (
                self.today - timedelta(days=400)
            ).isoformat(),
            self.today.isoformat()
        )

    def test_single_day_report(self):

        date = self.transaction_date.isoformat()

        report = self.get_report(
            start_date=date,
            end_date=date
        )

        self.assertEqual(
            report["period"]["total_days"],
            1
        )

    def test_maximum_reporting_period(self):

        start_date = self.today - timedelta(days=365)

        report = self.get_report(
            start_date=start_date.isoformat(),
            end_date=self.today.isoformat()
        )

        self.assertEqual(
            report["period"]["total_days"],
            366
        )

    def test_leap_day_date_validation(self):

        report = self.get_report(
            start_date="2024-02-29",
            end_date="2024-02-29"
        )

        self.assertEqual(
            report["period"]["total_days"],
            1
        )


# ======================================================
# 5. REPORT API SECURITY TESTS
# ======================================================

class ReportPermissionTests(ReportTestBase):

    ENDPOINTS = [
        "dashboard",
        "financial",
        "occupancy",
        "daily-collections",
        "monthly-collections",
        "daily-occupancy",
        "monthly-occupancy",
        "room-performance",
        "outstanding",
        "payment-methods"
    ]

    def get_endpoint(self, endpoint):

        params = (
            {}
            if endpoint == "outstanding"
            else self.date_params
        )

        return self.client.get(
            f"/api/reports/{endpoint}/",
            params
        )

    def test_administrator_can_access_all_reports(self):

        for endpoint in self.ENDPOINTS:

            with self.subTest(endpoint=endpoint):

                response = self.get_endpoint(endpoint)

                self.assertEqual(
                    response.status_code,
                    status.HTTP_200_OK,
                    response.data
                )

    def test_receptionist_cannot_access_reports(self):

        self.client.force_authenticate(
            user=self.receptionist
        )

        for endpoint in self.ENDPOINTS:

            with self.subTest(endpoint=endpoint):

                response = self.get_endpoint(endpoint)

                self.assertEqual(
                    response.status_code,
                    status.HTTP_403_FORBIDDEN
                )

    def test_housekeeping_cannot_access_reports(self):

        self.client.force_authenticate(
            user=self.housekeeping
        )

        for endpoint in self.ENDPOINTS:

            with self.subTest(endpoint=endpoint):

                response = self.get_endpoint(endpoint)

                self.assertEqual(
                    response.status_code,
                    status.HTTP_403_FORBIDDEN
                )

    def test_unassigned_user_cannot_access_reports(self):

        self.client.force_authenticate(
            user=self.unassigned_user
        )

        for endpoint in self.ENDPOINTS:

            with self.subTest(endpoint=endpoint):

                response = self.get_endpoint(endpoint)

                self.assertEqual(
                    response.status_code,
                    status.HTTP_403_FORBIDDEN
                )

    def test_unauthenticated_user_cannot_access_reports(self):

        self.client.force_authenticate(
            user=None
        )

        for endpoint in self.ENDPOINTS:

            with self.subTest(endpoint=endpoint):

                response = self.get_endpoint(endpoint)

                self.assertEqual(
                    response.status_code,
                    status.HTTP_401_UNAUTHORIZED
                )

    def test_superuser_can_access_reports(self):

        self.client.force_authenticate(
            user=self.superuser
        )

        for endpoint in self.ENDPOINTS:

            with self.subTest(endpoint=endpoint):

                response = self.get_endpoint(endpoint)

                self.assertEqual(
                    response.status_code,
                    status.HTTP_200_OK,
                    response.data
                )

    def test_inactive_administrator_denied(self):

        self.admin.is_active = False

        self.admin.save(
            update_fields=["is_active"]
        )

        self.client.force_authenticate(
            user=self.admin
        )

        response = self.get_endpoint("dashboard")

        self.assertIn(
            response.status_code,
            [
                status.HTTP_401_UNAUTHORIZED,
                status.HTTP_403_FORBIDDEN
            ]
        )

    def test_reports_are_read_only(self):

        for endpoint in self.ENDPOINTS:

            for method in [
                "post",
                "put",
                "patch",
                "delete"
            ]:

                with self.subTest(
                    endpoint=endpoint,
                    method=method
                ):

                    request = getattr(
                        self.client,
                        method
                    )

                    response = request(
                        f"/api/reports/{endpoint}/",
                        {},
                        format="json"
                    )

                    self.assertEqual(
                        response.status_code,
                        status.HTTP_405_METHOD_NOT_ALLOWED
                    )


# ======================================================
# 6. DASHBOARD RESPONSE TESTS
# ======================================================

class DashboardResponseTests(ReportTestBase):

    def test_dashboard_response_structure(self):

        report = self.get_report()

        expected_fields = [
            "period",
            "kpis",
            "financial",
            "occupancy",
            "warnings",
            "generated_at"
        ]

        for field in expected_fields:

            with self.subTest(field=field):

                self.assertIn(field, report)

    def test_dashboard_kpi_fields(self):

        report = self.get_report()

        expected_fields = [
            "gross_collections",
            "total_refunds",
            "net_collections",
            "total_outstanding",
            "completed_booking_value",
            "collection_rate",
            "current_occupancy_rate",
            "historical_occupancy_rate",
            "adr",
            "revpar",
            "average_length_of_stay",
            "cancellation_rate"
        ]

        for field in expected_fields:

            with self.subTest(field=field):

                self.assertIn(
                    field,
                    report["kpis"]
                )

    def test_reporting_period_metadata(self):

        report = self.get_report()

        self.assertEqual(
            str(report["period"]["start_date"]),
            self.start_date.isoformat()
        )

        self.assertEqual(
            str(report["period"]["end_date"]),
            self.end_date.isoformat()
        )

        self.assertIn(
            "timezone",
            report["period"]
        )

    def test_report_does_not_modify_database(self):

        original_payments = list(
            Payment.objects.order_by("id").values()
        )

        original_bookings = list(
            Booking.objects.order_by("id").values()
        )

        original_rooms = list(
            Room.objects.order_by("id").values()
        )

        self.get_report()

        self.get_outstanding()

        self.assertEqual(
            original_payments,
            list(
                Payment.objects.order_by("id").values()
            )
        )

        self.assertEqual(
            original_bookings,
            list(
                Booking.objects.order_by("id").values()
            )
        )

        self.assertEqual(
            original_rooms,
            list(
                Room.objects.order_by("id").values()
            )
        )


# ======================================================
# 7. EMPTY DATABASE TESTS
# ======================================================

class EmptyReportTests(APITestCase):

    def setUp(self):

        self.admin = User.objects.create_superuser(
            username="empty_report_admin",
            email="empty@example.com",
            password="ReportTest@123"
        )

        self.client.force_authenticate(
            user=self.admin
        )

        today = timezone.localdate()

        self.date_params = {
            "start_date": (
                today - timedelta(days=6)
            ).isoformat(),
            "end_date": today.isoformat()
        }

    def test_empty_dashboard(self):

        response = self.client.get(
            "/api/reports/dashboard/",
            self.date_params
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            response.data
        )

        kpis = response.data["kpis"]

        for field in [
            "gross_collections",
            "total_refunds",
            "net_collections",
            "total_outstanding"
        ]:

            self.assertEqual(
                Decimal(str(kpis[field])),
                Decimal("0")
            )

    def test_empty_room_inventory(self):

        response = self.client.get(
            "/api/reports/dashboard/",
            self.date_params
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        inventory = response.data[
            "occupancy"
        ]["current_inventory"]

        self.assertEqual(
            inventory["total_rooms"],
            0
        )

    def test_empty_outstanding_bookings(self):

        response = self.client.get(
            "/api/reports/outstanding/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK
        )

        self.assertEqual(
            response.data["count"],
            0
        )

        self.assertEqual(
            response.data["results"],
            []
        )