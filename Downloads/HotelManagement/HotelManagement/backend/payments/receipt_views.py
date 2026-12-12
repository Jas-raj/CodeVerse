from django.http import FileResponse
from django.shortcuts import get_object_or_404

from rest_framework.views import APIView

from accounts.permissions import (
    IsReceptionistOrAdmin
)

from .models import Payment

from .receipt import generate_payment_receipt


# ==========================================
# DOWNLOAD PAYMENT OR REFUND RECEIPT
# ==========================================

class PaymentReceiptView(APIView):

    permission_classes = [
        IsReceptionistOrAdmin
    ]

    def get(self, request, payment_id):

        payment = get_object_or_404(

            Payment.objects.select_related(

                "booking",

                "booking__customer",

                "booking__room",

                "recorded_by",

                "original_payment",

            ),

            pk=payment_id

        )

        self.check_object_permissions(
            request,
            payment
        )

        buffer = generate_payment_receipt(
            payment
        )

        receipt_type = (

            "Refund"

            if payment.transaction_type == "Refund"

            else "Payment"

        )

        filename = (

            f"GrandStay_{receipt_type}_"

            f"{payment.id:06d}.pdf"

        )

        response = FileResponse(

            buffer,

            as_attachment=True,

            filename=filename,

            content_type="application/pdf",

        )

        response["Cache-Control"] = (
            "private, no-store"
        )

        response["X-Content-Type-Options"] = (
            "nosniff"
        )

        return response