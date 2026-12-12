from django.contrib import admin

from .models import Booking


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):

    list_display = [
        "id",
        "customer",
        "room",
        "check_in",
        "check_out",
        "total_amount",
        "deposit",
        "balance",
        "status",
    ]

    list_filter = [
        "status",
        "check_in",
        "check_out",
    ]

    search_fields = [
        "customer__name",
        "room__room_number",
    ]

    list_select_related = [
        "customer",
        "room",
    ]

    ordering = [
        "-created_at"
    ]

    readonly_fields = [
        "customer",
        "room",
        "check_in",
        "check_out",
        "actual_check_in",
        "actual_check_out",
        "total_amount",
        "deposit",
        "balance",
        "status",
        "created_at",
    ]

    def has_add_permission(self, request):

        return False

    def has_change_permission(self, request, obj=None):

        return False

    def has_delete_permission(self, request, obj=None):

        return False