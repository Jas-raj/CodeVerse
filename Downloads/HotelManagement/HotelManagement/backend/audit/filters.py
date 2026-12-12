from django import forms

from django_filters import rest_framework as filters

from .models import AuditLog


# ======================================================
# FILTER VALIDATION
# ======================================================

class AuditLogFilterForm(forms.Form):

    def clean(self):

        cleaned_data = super().clean()

        start_date = cleaned_data.get("start_date")

        end_date = cleaned_data.get("end_date")

        if (
            start_date
            and end_date
            and start_date > end_date
        ):

            self.add_error(
                "end_date",
                "End date must be on or after start date."
            )

        return cleaned_data


# ======================================================
# AUDIT LOG FILTERS
# ======================================================

class AuditLogFilter(filters.FilterSet):

    module = filters.ChoiceFilter(
        choices=AuditLog.MODULE_CHOICES
    )

    action = filters.ChoiceFilter(
        choices=AuditLog.ACTION_CHOICES
    )

    severity = filters.ChoiceFilter(
        choices=AuditLog.SEVERITY_CHOICES
    )

    status = filters.ChoiceFilter(
        choices=AuditLog.STATUS_CHOICES
    )

    actor = filters.NumberFilter(
        field_name="actor_id"
    )

    actor_username = filters.CharFilter(
        field_name="actor_username",
        lookup_expr="icontains"
    )

    actor_role = filters.CharFilter(
        field_name="actor_role",
        lookup_expr="iexact"
    )

    entity_type = filters.CharFilter(
        field_name="entity_type",
        lookup_expr="iexact"
    )

    entity_id = filters.CharFilter(
        field_name="entity_id",
        lookup_expr="exact"
    )

    event_id = filters.CharFilter(
        field_name="event_id",
        lookup_expr="iexact"
    )

    request_id = filters.CharFilter(
        field_name="request_id",
        lookup_expr="exact"
    )

    request_method = filters.ChoiceFilter(
        choices=AuditLog.HTTP_METHOD_CHOICES
    )

    response_status = filters.NumberFilter(
        field_name="response_status"
    )

    start_date = filters.DateFilter(
        field_name="created_at",
        lookup_expr="date__gte"
    )

    end_date = filters.DateFilter(
        field_name="created_at",
        lookup_expr="date__lte"
    )

    class Meta:

        model = AuditLog

        form = AuditLogFilterForm

        fields = (
            "module",
            "action",
            "severity",
            "status",
            "actor",
            "actor_username",
            "actor_role",
            "entity_type",
            "entity_id",
            "event_id",
            "request_id",
            "request_method",
            "response_status",
            "start_date",
            "end_date",
        )