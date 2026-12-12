from django.urls import path

from rest_framework.routers import DefaultRouter

from payments.views import (
    BookingPaymentHistoryView,
    BookingPaymentSummaryView,
)

from .views import BookingViewSet


# ==========================================
# BOOKING ROUTER
# ==========================================

router = DefaultRouter()

router.register(
    r"bookings",
    BookingViewSet,
    basename="booking"
)


# ==========================================
# ADDITIONAL BOOKING PAYMENT ENDPOINTS
# ==========================================

urlpatterns = [

    path(
        "bookings/<int:booking_id>/payments/",
        BookingPaymentHistoryView.as_view(),
        name="booking-payment-history"
    ),

    path(
        "bookings/<int:booking_id>/payment-summary/",
        BookingPaymentSummaryView.as_view(),
        name="booking-payment-summary"
    ),

] + router.urls