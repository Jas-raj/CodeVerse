from django.contrib import admin

from .models import Room


@admin.register(Room)
class RoomAdmin(admin.ModelAdmin):

    list_display = [
        "room_number",
        "room_type",
        "price",
        "availability",
        "cleaning_status",
    ]

    list_filter = [
        "room_type",
        "availability",
        "cleaning_status",
    ]

    search_fields = [
        "room_number",
    ]

    ordering = [
        "room_number",
    ]

    list_per_page = 25

    def has_add_permission(self, request):

        return False

    def has_change_permission(
        self,
        request,
        obj=None
    ):

        return False

    def has_delete_permission(
        self,
        request,
        obj=None
    ):

        return False