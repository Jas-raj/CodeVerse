from django.urls import path

from reports.views import (
    ReportsDashboardView,
    FinancialReportView,
    OccupancyReportView,
    DailyCollectionsView,
    MonthlyCollectionsView,
    DailyOccupancyView,
    MonthlyOccupancyView,
    RoomPerformanceView,
    OutstandingBookingsView,
    PaymentMethodsView,
)


app_name = "reports"


urlpatterns = [

    path(
        "reports/dashboard/",
        ReportsDashboardView.as_view(),
        name="dashboard",
    ),

    path(
        "reports/financial/",
        FinancialReportView.as_view(),
        name="financial",
    ),

    path(
        "reports/occupancy/",
        OccupancyReportView.as_view(),
        name="occupancy",
    ),

    path(
        "reports/daily-collections/",
        DailyCollectionsView.as_view(),
        name="daily-collections",
    ),

    path(
        "reports/monthly-collections/",
        MonthlyCollectionsView.as_view(),
        name="monthly-collections",
    ),

    path(
        "reports/daily-occupancy/",
        DailyOccupancyView.as_view(),
        name="daily-occupancy",
    ),

    path(
        "reports/monthly-occupancy/",
        MonthlyOccupancyView.as_view(),
        name="monthly-occupancy",
    ),

    path(
        "reports/room-performance/",
        RoomPerformanceView.as_view(),
        name="room-performance",
    ),

    path(
        "reports/outstanding/",
        OutstandingBookingsView.as_view(),
        name="outstanding",
    ),

    path(
        "reports/payment-methods/",
        PaymentMethodsView.as_view(),
        name="payment-methods",
    ),
]