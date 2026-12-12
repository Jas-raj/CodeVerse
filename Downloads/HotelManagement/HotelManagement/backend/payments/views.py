from decimal import Decimal

from django.db import transaction
from django.db.models import Sum, Count, Q
from django.shortcuts import get_object_or_404

from django_filters.rest_framework import (
    DjangoFilterBackend
)

from rest_framework import (
    viewsets,
    generics,
    filters,
    status,
)

from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.permissions import (
    IsAdministrator,
    IsReceptionistOrAdmin,
)

from bookings.models import Booking

from .models import Payment

from .serializers import (
    PaymentSerializer,
    BookingPaymentSummarySerializer,
    PaymentSummarySerializer,
    RefundCreateSerializer,
    RefundInformationSerializer,
)

from .services import (
    get_payment_summary,
    get_refund_information,
    record_refund,
)

from .filters import PaymentFilter
from .pagination import PaymentPagination


# ==========================================
# PAYMENT BASE QUERYSET
# ==========================================

def get_payment_queryset():

    return Payment.objects.select_related(
        "booking",
        "booking__customer",
        "booking__room",
        "recorded_by",
        "original_payment"
    ).order_by(
        "-created_at",
        "-id"
    )


# ==========================================
# FINANCIAL AGGREGATION
# ==========================================

def aggregate_payments(queryset):

    result = queryset.aggregate(

        transaction_count=Count("id"),

        payment_count=Count(
            "id",
            filter=Q(transaction_type="Payment")
        ),

        refund_count=Count(
            "id",
            filter=Q(transaction_type="Refund")
        ),

        legacy_transaction_count=Count(
            "id",
            filter=Q(is_legacy=True)
        ),

        total_payments=Sum(
            "amount",
            filter=Q(transaction_type="Payment")
        ),

        total_refunds=Sum(
            "amount",
            filter=Q(transaction_type="Refund")
        ),
    )

    result["total_payments"] = (
        result["total_payments"]
        or Decimal("0.00")
    )

    result["total_refunds"] = (
        result["total_refunds"]
        or Decimal("0.00")
    )

    result["net_collections"] = (
        result["total_payments"]
        - result["total_refunds"]
    )

    return result


# ==========================================
# PAYMENT METHOD BREAKDOWN
# ==========================================

def get_payment_method_breakdown(queryset):

    records = queryset.order_by().values(
        "payment_method"
    ).annotate(

        transaction_count=Count("id"),

        total_payments=Sum(
            "amount",
            filter=Q(transaction_type="Payment")
        ),

        total_refunds=Sum(
            "amount",
            filter=Q(transaction_type="Refund")
        ),

    ).order_by("payment_method")

    result = []

    for record in records:

        total_payments = (
            record["total_payments"]
            or Decimal("0.00")
        )

        total_refunds = (
            record["total_refunds"]
            or Decimal("0.00")
        )

        result.append({
            "payment_method":
                record["payment_method"],

            "transaction_count":
                record["transaction_count"],

            "total_payments":
                total_payments,

            "total_refunds":
                total_refunds,

            "net_collections":
                total_payments - total_refunds,
        })

    return result


# ==========================================
# COMMON FILTER CONFIGURATION
# ==========================================

class PaymentFilterMixin:

    serializer_class = PaymentSerializer

    pagination_class = PaymentPagination

    filter_backends = [
        DjangoFilterBackend,
        filters.SearchFilter,
        filters.OrderingFilter,
    ]

    filterset_class = PaymentFilter

    search_fields = [
        "transaction_reference",
        "external_reference",
        "booking__customer__name",
        "booking__room__room_number",
        "recorded_by__username",
    ]

    ordering_fields = [
        "id",
        "created_at",
        "amount",
        "payment_method",
        "transaction_type",
    ]

    ordering = [
        "-created_at",
        "-id",
    ]


# ==========================================
# PAYMENT VIEWSET
# ==========================================

class PaymentViewSet(
    PaymentFilterMixin,
    viewsets.ReadOnlyModelViewSet
):

    permission_classes = [
        IsReceptionistOrAdmin
    ]

    def get_queryset(self):

        return get_payment_queryset()


    # ======================================
    # OVERALL PAYMENT SUMMARY
    # ======================================

    @action(
        detail=False,
        methods=["get"],
        url_path="summary",
        permission_classes=[IsAdministrator]
    )
    def summary(self, request):

        queryset = self.filter_queryset(
            self.get_queryset()
        )

        result = aggregate_payments(
            queryset
        )

        result["payment_methods"] = (
            get_payment_method_breakdown(
                queryset
            )
        )

        serializer = PaymentSummarySerializer(
            result
        )

        return Response(
            serializer.data
        )


    # ======================================
    # CHECK REFUNDABLE AMOUNT
    # ======================================

    @action(
        detail=True,
        methods=["get"],
        url_path="refundable",
        permission_classes=[IsAdministrator]
    )
    def refundable(self, request, pk=None):

        payment = self.get_object()

        result = get_refund_information(
            payment
        )

        serializer = RefundInformationSerializer(
            result
        )

        return Response(
            serializer.data
        )


    # ======================================
    # PROCESS REFUND
    # ======================================

    @action(
        detail=True,
        methods=["post"],
        url_path="refund",
        permission_classes=[IsAdministrator]
    )
    @transaction.atomic
    def refund(self, request, pk=None):

        original_payment = self.get_object()

        input_serializer = RefundCreateSerializer(
            data=request.data
        )

        input_serializer.is_valid(
            raise_exception=True
        )

        data = input_serializer.validated_data

        refund = record_refund(
            original_payment=original_payment,
            amount=data["amount"],
            reason=data["reason"],
            payment_method=data.get("payment_method"),
            external_reference=data["external_reference"],
            recorded_by=request.user
        )

        booking = Booking.objects.get(
            pk=refund.booking_id
        )

        original_payment = (
            get_payment_queryset().get(
                pk=original_payment.pk
            )
        )

        refund_data = PaymentSerializer(
            refund
        ).data

        refund_information = (
            RefundInformationSerializer(
                get_refund_information(
                    original_payment
                )
            ).data
        )

        booking_summary = (
            BookingPaymentSummarySerializer(
                get_payment_summary(booking)
            ).data
        )

        return Response({

            "message":
                "Refund recorded successfully.",

            "refund_transaction":
                refund_data,

            "refund_information":
                refund_information,

            "booking_summary":
                booking_summary,

            "can_cancel_booking": (
                booking.status == "Reserved"
                and booking.deposit == Decimal("0.00")
            ),

        }, status=status.HTTP_201_CREATED)


# ==========================================
# BOOKING PAYMENT HISTORY
# ==========================================

class BookingPaymentHistoryView(
    PaymentFilterMixin,
    generics.ListAPIView
):

    permission_classes = [
        IsReceptionistOrAdmin
    ]

    def get_queryset(self):

        booking = get_object_or_404(
            Booking,
            pk=self.kwargs["booking_id"]
        )

        self.check_object_permissions(
            self.request,
            booking
        )

        return get_payment_queryset().filter(
            booking=booking
        )


# ==========================================
# BOOKING PAYMENT SUMMARY
# ==========================================

class BookingPaymentSummaryView(
    generics.GenericAPIView
):

    permission_classes = [
        IsReceptionistOrAdmin
    ]

    serializer_class = (
        BookingPaymentSummarySerializer
    )

    def get(self, request, booking_id):

        booking = get_object_or_404(
            Booking,
            pk=booking_id
        )

        self.check_object_permissions(
            request,
            booking
        )

        result = get_payment_summary(
            booking
        )

        serializer = self.get_serializer(
            result
        )

        return Response(
            serializer.data
        )