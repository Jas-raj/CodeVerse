import django_filters

from django import forms
from django.db.models import Q
from django.utils import timezone

from .models import HousekeepingTask


# ==========================================
# FILTER VALIDATION
# ==========================================

class HousekeepingFilterForm(forms.Form):

    def clean(self):

        cleaned_data = super().clean()

        start_date = cleaned_data.get("start_date")

        end_date = cleaned_data.get("end_date")

        if start_date and end_date:

            if start_date > end_date:

                raise forms.ValidationError(
                    "Start date cannot be after end date."
                )

        return cleaned_data


# ==========================================
# HOUSEKEEPING FILTERS
# ==========================================

class HousekeepingTaskFilter(
    django_filters.FilterSet
):

    status = django_filters.ChoiceFilter(
        choices=HousekeepingTask.STATUS_CHOICES
    )

    priority = django_filters.ChoiceFilter(
        choices=HousekeepingTask.PRIORITY_CHOICES
    )

    task_type = django_filters.ChoiceFilter(
        choices=HousekeepingTask.TASK_TYPE_CHOICES
    )

    room = django_filters.NumberFilter(
        field_name="room_id"
    )

    booking = django_filters.NumberFilter(
        field_name="booking_id"
    )

    assigned_to = django_filters.NumberFilter(
        field_name="assigned_to_id"
    )

    start_date = django_filters.DateFilter(
        field_name="created_at",
        lookup_expr="date__gte"
    )

    end_date = django_filters.DateFilter(
        field_name="created_at",
        lookup_expr="date__lte"
    )

    is_active = django_filters.BooleanFilter(
        method="filter_active"
    )

    is_overdue = django_filters.BooleanFilter(
        method="filter_overdue"
    )

    is_unassigned = django_filters.BooleanFilter(
        field_name="assigned_to",
        lookup_expr="isnull"
    )

    class Meta:

        model = HousekeepingTask

        form = HousekeepingFilterForm

        fields = [
            "status",
            "priority",
            "task_type",
            "room",
            "booking",
            "assigned_to",
            "start_date",
            "end_date",
            "is_active",
            "is_overdue",
            "is_unassigned",
        ]

    def filter_active(
        self,
        queryset,
        name,
        value
    ):

        condition = Q(
            status__in=HousekeepingTask.ACTIVE_STATUSES
        )

        if value:

            return queryset.filter(condition)

        return queryset.exclude(condition)

    def filter_overdue(
        self,
        queryset,
        name,
        value
    ):

        condition = Q(
            status__in=HousekeepingTask.ACTIVE_STATUSES,
            due_at__lt=timezone.now()
        )

        if value:

            return queryset.filter(condition)

        return queryset.exclude(condition)