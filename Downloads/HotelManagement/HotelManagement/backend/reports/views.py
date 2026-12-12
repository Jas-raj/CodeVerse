from decimal import Decimal

from django.db.models import (
    Sum,
    Value,
    Q,
)

from django.db.models.functions import Coalesce

from django.utils import timezone

from rest_framework.views import APIView

from rest_framework.response import Response

from rest_framework.permissions import IsAuthenticated

from accounts.permissions import IsAdministrator

from reports.serializers import (
    ReportDateRangeSerializer,
    OutstandingBookingFilterSerializer,
    OutstandingBookingSerializer,
    serialize_report_data,
)

from reports.pagination import (
    OutstandingBookingPagination,
)

from reports.services import (
    ZERO,
    money,
    money_field,
    get_financial_report,
    get_daily_collections,
    get_monthly_collections,
    get_payment_method_breakdown,
    get_room_type_collections,
    get_outstanding_bookings,
    get_outstanding_summary,
)

from reports.occupancy_services import (
    get_occupancy_report,
    get_daily_occupancy,
    get_monthly_occupancy,
    get_room_type_performance,
)


# ======================================================
# BASE REPORT VIEW
# ======================================================

class BaseReportView(APIView):

    permission_classes = [
        IsAuthenticated,
        IsAdministrator,
    ]

    def get_report_dates(self, request):

        serializer = ReportDateRangeSerializer(
            data=request.query_params
        )

        serializer.is_valid(
            raise_exception=True
        )

        return (

            serializer.validated_data["start_date"],

            serializer.validated_data["end_date"],
        )

    def get_period_information(
        self,
        start_date,
        end_date,
    ):

        return {

            "start_date": start_date.isoformat(),

            "end_date": end_date.isoformat(),

            "total_days": (
                end_date - start_date
            ).days + 1,

            "timezone": (
                timezone.get_current_timezone_name()
            ),

            "currency": "INR",
        }

    def report_response(
        self,
        data,
        status_code=200,
    ):

        response = Response(

            serialize_report_data(data),

            status=status_code,
        )

        response["Cache-Control"] = (
            "private, no-store"
        )

        return response


# ======================================================
# BASE PERIOD REPORT VIEW
# ======================================================

class PeriodReportView(BaseReportView):

    report_name = ""

    def get_report_data(
        self,
        start_date,
        end_date,
    ):

        raise NotImplementedError(
            "Subclasses must implement get_report_data."
        )

    def get(self, request):

        start_date, end_date = (
            self.get_report_dates(request)
        )

        data = self.get_report_data(
            start_date,
            end_date,
        )

        return self.report_response({

            "report": self.report_name,

            "period": self.get_period_information(
                start_date,
                end_date,
            ),

            "generated_at": (
                timezone.now().isoformat()
            ),

            "results": data,
        })


# ======================================================
# COMBINED DASHBOARD REPORT
# ======================================================

class ReportsDashboardView(BaseReportView):

    def get(self, request):

        start_date, end_date = (
            self.get_report_dates(request)
        )

        financial_report = get_financial_report(

            start_date=start_date,

            end_date=end_date,
        )

        occupancy_report = get_occupancy_report(

            start_date=start_date,

            end_date=end_date,
        )

        financial_summary = financial_report[
            "financial_summary"
        ]

        outstanding_summary = financial_report[
            "outstanding_summary"
        ]

        historical_occupancy = occupancy_report[
            "historical_occupancy"
        ]

        current_inventory = occupancy_report[
            "current_inventory"
        ]

        booking_analytics = occupancy_report[
            "booking_analytics"
        ]

        length_of_stay = occupancy_report[
            "length_of_stay"
        ]

        completed_bookings = financial_report[
            "completed_booking_summary"
        ]

        kpis = {

            "gross_collections": financial_summary[
                "gross_collections"
            ],

            "total_refunds": financial_summary[
                "total_refunds"
            ],

            "net_collections": financial_summary[
                "net_collections"
            ],

            "total_outstanding": outstanding_summary[
                "total_outstanding"
            ],

            "collection_rate": outstanding_summary[
                "collection_rate"
            ],

            "completed_booking_value": (
                completed_bookings[
                    "completed_booking_value"
                ]
            ),

            "estimated_room_revenue": (
                historical_occupancy[
                    "estimated_room_revenue"
                ]
            ),

            "current_occupancy_rate": current_inventory[
                "occupancy_rate"
            ],

            "historical_occupancy_rate": (
                historical_occupancy[
                    "occupancy_rate"
                ]
            ),

            "adr": historical_occupancy["adr"],

            "revpar": historical_occupancy["revpar"],

            "average_length_of_stay": length_of_stay[
                "average_length_of_stay"
            ],

            "cancellation_rate": booking_analytics[
                "cancellation_rate"
            ],

            "total_rooms": current_inventory[
                "total_rooms"
            ],

            "occupied_rooms": current_inventory[
                "occupied_rooms"
            ],

            "ready_rooms": current_inventory[
                "ready_rooms"
            ],

            "maintenance_rooms": current_inventory[
                "maintenance_rooms"
            ],

            "total_bookings": booking_analytics[
                "total_bookings"
            ],

            "unpaid_booking_count": outstanding_summary[
                "unpaid_booking_count"
            ],
        }

        return self.report_response({

            "report": "dashboard",

            "period": self.get_period_information(
                start_date,
                end_date,
            ),

            "generated_at": (
                timezone.now().isoformat()
            ),

            "kpis": kpis,

            "financial": financial_report,

            "occupancy": occupancy_report,

            "warnings": {

                "contains_legacy_payments": (
                    financial_report[
                        "legacy_payment_summary"
                    ]["contains_legacy_data"]
                ),

                "has_missing_stay_timestamps": (
                    occupancy_report[
                        "data_quality"
                    ]["has_missing_timestamps"]
                ),

                "historical_metrics_are_estimated": True,

                "capacity_exceeded": (
                    historical_occupancy[
                        "capacity_exceeded"
                    ]
                ),
            },
        })


# ======================================================
# COMPLETE FINANCIAL REPORT
# ======================================================

class FinancialReportView(BaseReportView):

    def get(self, request):

        start_date, end_date = (
            self.get_report_dates(request)
        )

        report = get_financial_report(

            start_date=start_date,

            end_date=end_date,
        )

        return self.report_response(report)


# ======================================================
# COMPLETE OCCUPANCY REPORT
# ======================================================

class OccupancyReportView(BaseReportView):

    def get(self, request):

        start_date, end_date = (
            self.get_report_dates(request)
        )

        report = get_occupancy_report(

            start_date=start_date,

            end_date=end_date,
        )

        return self.report_response(report)


# ======================================================
# DAILY COLLECTIONS
# ======================================================

class DailyCollectionsView(PeriodReportView):

    report_name = "daily_collections"

    def get_report_data(
        self,
        start_date,
        end_date,
    ):

        return get_daily_collections(

            start_date=start_date,

            end_date=end_date,
        )


# ======================================================
# MONTHLY COLLECTIONS
# ======================================================

class MonthlyCollectionsView(PeriodReportView):

    report_name = "monthly_collections"

    def get_report_data(
        self,
        start_date,
        end_date,
    ):

        return get_monthly_collections(

            start_date=start_date,

            end_date=end_date,
        )


# ======================================================
# DAILY OCCUPANCY
# ======================================================

class DailyOccupancyView(PeriodReportView):

    report_name = "daily_occupancy"

    def get_report_data(
        self,
        start_date,
        end_date,
    ):

        return get_daily_occupancy(

            start_date=start_date,

            end_date=end_date,
        )


# ======================================================
# MONTHLY OCCUPANCY
# ======================================================

class MonthlyOccupancyView(PeriodReportView):

    report_name = "monthly_occupancy"

    def get_report_data(
        self,
        start_date,
        end_date,
    ):

        return get_monthly_occupancy(

            start_date=start_date,

            end_date=end_date,
        )


# ======================================================
# ROOM TYPE PERFORMANCE
# ======================================================

class RoomPerformanceView(BaseReportView):

    def get(self, request):

        start_date, end_date = (
            self.get_report_dates(request)
        )

        performance = get_room_type_performance(

            start_date=start_date,

            end_date=end_date,
        )

        collections = get_room_type_collections(

            start_date=start_date,

            end_date=end_date,
        )

        collections_by_type = {

            row["room_type"]: row

            for row in collections
        }

        results = []

        for row in performance:

            room_type = row["room_type"]

            collection_data = (
                collections_by_type.get(
                    room_type,
                    {},
                )
            )

            results.append({

                **row,

                "gross_collections": (
                    collection_data.get(
                        "gross_collections",
                        ZERO,
                    )
                ),

                "total_refunds": (
                    collection_data.get(
                        "total_refunds",
                        ZERO,
                    )
                ),

                "net_collections": (
                    collection_data.get(
                        "net_collections",
                        ZERO,
                    )
                ),

                "payment_count": (
                    collection_data.get(
                        "payment_count",
                        0,
                    )
                ),

                "refund_count": (
                    collection_data.get(
                        "refund_count",
                        0,
                    )
                ),

                "collection_share": (
                    collection_data.get(
                        "collection_share"
                    )
                ),
            })

        return self.report_response({

            "report": "room_performance",

            "period": self.get_period_information(
                start_date,
                end_date,
            ),

            "generated_at": (
                timezone.now().isoformat()
            ),

            "results": results,

            "notes": [

                "Historical occupancy and room "
                "revenue are estimates.",

                "Collections are based on payment "
                "transaction dates.",

                "Estimated room revenue and actual "
                "collections are different metrics.",

                "Room categories use current "
                "room information.",
            ],
        })


# ======================================================
# PAYMENT METHOD BREAKDOWN
# ======================================================

class PaymentMethodsView(PeriodReportView):

    report_name = "payment_methods"

    def get_report_data(
        self,
        start_date,
        end_date,
    ):

        return get_payment_method_breakdown(

            start_date=start_date,

            end_date=end_date,
        )


# ======================================================
# OUTSTANDING BOOKING PAYMENTS
# ======================================================

class OutstandingBookingsView(BaseReportView):

    def get_filtered_queryset(
        self,
        validated_data,
    ):

        queryset = get_outstanding_bookings()

        search = validated_data.get(
            "search",
            "",
        ).strip()

        status = validated_data.get(
            "status"
        )

        room_type = validated_data.get(
            "room_type"
        )

        minimum = validated_data.get(
            "min_balance"
        )

        maximum = validated_data.get(
            "max_balance"
        )

        ordering = validated_data.get(
            "ordering",
            "-outstanding_balance",
        )

        if search:

            search_filter = (

                Q(
                    customer__name__icontains=search
                )

                |

                Q(
                    room__room_number__icontains=search
                )

                |

                Q(
                    customer__phone__icontains=search
                )
            )

            if (
                search.isascii()
                and search.isdecimal()
                and len(search) <= 18
            ):

                search_filter |= Q(
                    id=int(search)
                )

            queryset = queryset.filter(
                search_filter
            )

        if status:

            queryset = queryset.filter(
                status=status
            )

        if room_type:

            queryset = queryset.filter(
                room__room_type=room_type
            )

        if minimum is not None:

            queryset = queryset.filter(
                outstanding_balance__gte=minimum
            )

        if maximum is not None:

            queryset = queryset.filter(
                outstanding_balance__lte=maximum
            )

        return queryset.order_by(
            ordering,
            "id",
        )

    def get(self, request):

        filter_serializer = (
            OutstandingBookingFilterSerializer(
                data=request.query_params
            )
        )

        filter_serializer.is_valid(
            raise_exception=True
        )

        queryset = self.get_filtered_queryset(

            filter_serializer.validated_data
        )

        filtered_totals = queryset.aggregate(

            filtered_outstanding=Coalesce(

                Sum(
                    "outstanding_balance",
                    output_field=money_field(),
                ),

                Value(
                    ZERO,
                    output_field=money_field(),
                ),

                output_field=money_field(),
            ),

            filtered_booking_value=Coalesce(

                Sum(
                    "total_amount",
                    output_field=money_field(),
                ),

                Value(
                    ZERO,
                    output_field=money_field(),
                ),

                output_field=money_field(),
            ),

            filtered_amount_paid=Coalesce(

                Sum(
                    "deposit",
                    output_field=money_field(),
                ),

                Value(
                    ZERO,
                    output_field=money_field(),
                ),

                output_field=money_field(),
            ),
        )

        paginator = OutstandingBookingPagination()

        page = paginator.paginate_queryset(

            queryset,

            request,

            view=self,
        )

        serializer = OutstandingBookingSerializer(

            page,

            many=True,
        )

        return self.report_response({

            "report": "outstanding_bookings",

            "scope": "current_active_bookings",

            "generated_at": (
                timezone.now().isoformat()
            ),

            "currency": "INR",

            "summary": get_outstanding_summary(),

            "filtered_summary": {

                "booking_count": (
                    paginator.page.paginator.count
                ),

                "total_booking_value": money(
                    filtered_totals[
                        "filtered_booking_value"
                    ]
                ),

                "amount_paid": money(
                    filtered_totals[
                        "filtered_amount_paid"
                    ]
                ),

                "total_outstanding": money(
                    filtered_totals[
                        "filtered_outstanding"
                    ]
                ),
            },

            "count": (
                paginator.page.paginator.count
            ),

            "next": paginator.get_next_link(),

            "previous": paginator.get_previous_link(),

            "results": serializer.data,

            "notes": [

                "Only Reserved and Checked In "
                "bookings with positive outstanding "
                "balances are included.",

                "The global summary is not affected "
                "by search or table filters.",

                "The filtered summary includes all "
                "matching records across every page.",

                "Outstanding balances represent "
                "current amounts, not historical "
                "balances for a selected date.",
            ],
        })