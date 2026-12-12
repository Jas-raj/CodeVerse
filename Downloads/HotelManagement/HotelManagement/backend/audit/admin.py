from django.contrib import admin

from accounts.permissions import has_role

from .models import AuditLog


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):

    list_display = (
        "event_id",
        "actor_display",
        "actor_role",
        "module",
        "action",
        "severity",
        "status",
        "entity_label",
        "created_at",
    )

    list_filter = (
        "module",
        "action",
        "severity",
        "status",
        "actor_role",
        "created_at",
    )

    search_fields = (
        "event_id",
        "actor_username",
        "entity_type",
        "entity_id",
        "entity_label",
        "description",
        "request_id",
    )

    ordering = (
        "-created_at",
        "-id"
    )

    date_hierarchy = "created_at"

    list_per_page = 25

    list_select_related = (
        "actor",
    )

    actions = None

    fieldsets = (

        (
            "Event Information",
            {
                "fields": (
                    "event_id",
                    "module",
                    "action",
                    "severity",
                    "status",
                    "description",
                    "created_at",
                )
            }
        ),

        (
            "User Information",
            {
                "fields": (
                    "actor",
                    "actor_username",
                    "actor_role",
                )
            }
        ),

        (
            "Affected Entity",
            {
                "fields": (
                    "entity_type",
                    "entity_id",
                    "entity_label",
                )
            }
        ),

        (
            "Change History",
            {
                "fields": (
                    "old_values",
                    "new_values",
                    "metadata",
                )
            }
        ),

        (
            "Request Information",
            {
                "fields": (
                    "ip_address",
                    "user_agent",
                    "request_method",
                    "request_path",
                    "request_id",
                    "response_status",
                )
            }
        ),
    )

    def get_readonly_fields(
        self,
        request,
        obj=None
    ):

        return tuple(
            field.name
            for field in self.model._meta.fields
        )

    def has_module_permission(self, request):

        return has_role(
            request.user,
            "Administrator"
        )

    def has_view_permission(
        self,
        request,
        obj=None
    ):

        return has_role(
            request.user,
            "Administrator"
        )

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