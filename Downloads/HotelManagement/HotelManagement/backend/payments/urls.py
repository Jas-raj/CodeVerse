from django.urls import path

from rest_framework.routers import DefaultRouter

from .views import PaymentViewSet

from .receipt_views import PaymentReceiptView


# ==========================================
# PAYMENT ROUTER
# ==========================================

router = DefaultRouter()

router.register(

    r"payments",

    PaymentViewSet,

    basename="payment"

)


# ==========================================
# PAYMENT RECEIPT URL
# ==========================================

urlpatterns = [

    path(

        "payments/<int:payment_id>/receipt/",

        PaymentReceiptView.as_view(),

        name="payment-receipt"

    ),

] + router.urls