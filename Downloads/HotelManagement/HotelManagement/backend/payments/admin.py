from django.contrib import admin

from .models import Payment


# ==========================================
# PAYMENT ADMINISTRATION
# ==========================================

@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):

    list_display = [

        "transaction_reference",
        "booking",
        "transaction_type",
        "amount",
        "payment_method",
        "recorded_by",
        "is_legacy",
        "created_at",
    ]

    list_filter = [

        "transaction_type",
        "payment_method",
        "is_legacy",
        "created_at",
    ]

    search_fields = [

        "transaction_reference",
        "external_reference",
        "booking__customer__name",
        "booking__room__room_number",
        "recorded_by__username",
    ]

    ordering = [
        "-created_at"
    ]

    list_select_related = [

        "booking",
        "booking__customer",
        "booking__room",
        "recorded_by",
    ]

    readonly_fields = [

        "booking",
        "transaction_reference",
        "amount",
        "payment_method",
        "transaction_type",
        "original_payment",
        "external_reference",
        "notes",
        "recorded_by",
        "is_legacy",
        "created_at",
    ]

    date_hierarchy = "created_at"

    list_per_page = 25

    # ======================================
    # PREVENT DIRECT PAYMENT CREATION
    # ======================================

    def has_add_permission(self, request):

        return False

    # ======================================
    # PREVENT PAYMENT MODIFICATION
    # ======================================

    def has_change_permission(
        self,
        request,
        obj=None
    ):

        return False

    # ======================================
    # PREVENT PAYMENT DELETION
    # ======================================

    def has_delete_permission(
        self,
        request,
        obj=None
    ):

        return False
    