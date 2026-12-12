from django.contrib import admin

from .models import (

    HousekeepingTask,

    HousekeepingInspection,

    HousekeepingActivity,

)


# ==========================================
# READ-ONLY ADMIN BASE CLASS
# ==========================================

class ReadOnlyAdmin(admin.ModelAdmin):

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


    def get_readonly_fields(
        self,
        request,
        obj=None
    ):

        return [

            field.name

            for field in self.model._meta.fields

        ]


# ==========================================
# HOUSEKEEPING TASK ADMIN
# ==========================================

@admin.register(HousekeepingTask)
class HousekeepingTaskAdmin(ReadOnlyAdmin):

    list_display = [

        "task_reference",

        "room",

        "task_type",

        "priority",

        "status",

        "assigned_to",

        "due_at",

        "created_at",

    ]

    list_filter = [

        "task_type",

        "priority",

        "status",

        "created_at",

    ]

    search_fields = [

        "task_reference",

        "room__room_number",

        "assigned_to__name",

        "booking__customer__name",

    ]

    list_select_related = [

        "room",

        "booking",

        "assigned_to",

        "created_by",

    ]

    ordering = [

        "-created_at",

    ]

    date_hierarchy = "created_at"

    list_per_page = 25


# ==========================================
# HOUSEKEEPING INSPECTION ADMIN
# ==========================================

@admin.register(HousekeepingInspection)
class HousekeepingInspectionAdmin(ReadOnlyAdmin):

    list_display = [

        "task",

        "result",

        "checklist_score",

        "inspected_by",

        "inspected_at",

    ]

    list_filter = [

        "result",

        "inspected_at",

    ]

    search_fields = [

        "task__task_reference",

        "task__room__room_number",

        "inspected_by__username",

    ]

    list_select_related = [

        "task",

        "task__room",

        "inspected_by",

    ]

    ordering = [

        "-inspected_at",

    ]

    date_hierarchy = "inspected_at"

    list_per_page = 25


# ==========================================
# HOUSEKEEPING ACTIVITY ADMIN
# ==========================================

@admin.register(HousekeepingActivity)
class HousekeepingActivityAdmin(ReadOnlyAdmin):

    list_display = [

        "task",

        "action",

        "previous_status",

        "new_status",

        "performed_by",

        "created_at",

    ]

    list_filter = [

        "action",

        "created_at",

    ]

    search_fields = [

        "task__task_reference",

        "task__room__room_number",

        "performed_by__username",

        "description",

    ]

    list_select_related = [

        "task",

        "task__room",

        "performed_by",

    ]

    ordering = [

        "-created_at",

    ]

    date_hierarchy = "created_at"

    list_per_page = 25