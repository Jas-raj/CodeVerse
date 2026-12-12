import django_filters

from django import forms

from .models import Payment


# ==========================================
# FILTER FORM VALIDATION
# ==========================================

class PaymentFilterForm(forms.Form):

    def clean(self):

        cleaned_data = super().clean()

        start_date = cleaned_data.get("start_date")

        end_date = cleaned_data.get("end_date")

        min_amount = cleaned_data.get("min_amount")

        max_amount = cleaned_data.get("max_amount")

        if (
            start_date is not None
            and end_date is not None
            and start_date > end_date
        ):

            self.add_error(
                "end_date",
                "End date must not be before start date."
            )

        if (
            min_amount is not None
            and max_amount is not None
            and min_amount > max_amount
        ):

            self.add_error(
                "max_amount",
                "Maximum amount must not be less "
                "than minimum amount."
            )

        return cleaned_data


# ==========================================
# PAYMENT FILTERS
# ==========================================

class PaymentFilter(django_filters.FilterSet):

    start_date = django_filters.DateFilter(
        field_name="created_at",
        lookup_expr="date__gte"
    )

    end_date = django_filters.DateFilter(
        field_name="created_at",
        lookup_expr="date__lte"
    )

    min_amount = django_filters.NumberFilter(
        field_name="amount",
        lookup_expr="gte",
        min_value=0
    )

    max_amount = django_filters.NumberFilter(
        field_name="amount",
        lookup_expr="lte",
        min_value=0
    )

    booking = django_filters.NumberFilter(
        field_name="booking_id"
    )

    recorded_by = django_filters.NumberFilter(
        field_name="recorded_by_id"
    )

    payment_method = django_filters.ChoiceFilter(
        choices=Payment.PAYMENT_METHOD_CHOICES
    )

    transaction_type = django_filters.ChoiceFilter(
        choices=Payment.TRANSACTION_TYPE_CHOICES
    )

    is_legacy = django_filters.BooleanFilter()

    class Meta:

        model = Payment

        form = PaymentFilterForm

        fields = [
            "booking",
            "payment_method",
            "transaction_type",
            "recorded_by",
            "is_legacy",
            "start_date",
            "end_date",
            "min_amount",
            "max_amount",
        ]