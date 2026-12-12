from django.db.models import Count, Q

from django.db.models.functions import TruncDate

from django.utils import timezone

from django_filters.rest_framework import DjangoFilterBackend

from rest_framework import viewsets

from rest_framework.decorators import action

from rest_framework.filters import (
    SearchFilter,
    OrderingFilter,
)

from rest_framework.response import Response

from accounts.permissions import IsAdministrator

from .models import AuditLog

from .serializers import (
    AuditLogListSerializer,
    AuditLogDetailSerializer,
    AuditSummarySerializer,
)

from .filters import AuditLogFilter

from .pagination import AuditLogPagination


# ======================================================
# SECURITY EVENT CONDITIONS
# ======================================================

SECURITY_EVENT_FILTER = (
    Q(
        module__in=[
            "Authentication",
            "Accounts",
            "Security",
        ]
    )
    |
    Q(
        action__in=[
            "Login Failed",
            "Permission Denied",
            "Role Changed",
            "Password Changed",
        ]
    )
)


# ======================================================
# FINANCIAL EVENT CONDITIONS
# ======================================================

FINANCIAL_EVENT_FILTER = (
    Q(module="Payments")
    |
    Q(
        action__in=[
            "Payment Recorded",
            "Refund Processed",
            "Invoice Downloaded",
            "Receipt Downloaded",
        ]
    )
)


# ======================================================
# AUDIT LOG VIEWSET
# ======================================================

class AuditLogViewSet(
    viewsets.ReadOnlyModelViewSet
):

    permission_classes = [
        IsAdministrator
    ]

    pagination_class = AuditLogPagination

    filter_backends = [
        DjangoFilterBackend,
        SearchFilter,
        OrderingFilter,
    ]

    filterset_class = AuditLogFilter

    search_fields = [
        "event_id",
        "actor_username",
        "actor_role",
        "module",
        "action",
        "entity_type",
        "entity_id",
        "entity_label",
        "description",
        "request_id",
    ]

    ordering_fields = [
        "id",
        "created_at",
        "module",
        "action",
        "severity",
        "status",
        "actor_username",
    ]

    ordering = [
        "-created_at",
        "-id",
    ]

    http_method_names = [
        "get",
        "head",
        "options",
    ]

    # --------------------------------------------------
    # BASE QUERYSET
    # --------------------------------------------------

    def get_queryset(self):

        return AuditLog.objects.all().order_by(
            "-created_at",
            "-id"
        )

    # --------------------------------------------------
    # SERIALIZER SELECTION
    # --------------------------------------------------

    def get_serializer_class(self):

        if self.action == "retrieve":

            return AuditLogDetailSerializer

        if self.action == "summary":

            return AuditSummarySerializer

        return AuditLogListSerializer

    # --------------------------------------------------
    # PAGINATED RESPONSE HELPER
    # --------------------------------------------------

    def get_paginated_audit_response(
        self,
        queryset
    ):

        page = self.paginate_queryset(queryset)

        if page is not None:

            serializer = AuditLogListSerializer(
                page,
                many=True,
                context=self.get_serializer_context()
            )

            return self.get_paginated_response(
                serializer.data
            )

        serializer = AuditLogListSerializer(
            queryset,
            many=True,
            context=self.get_serializer_context()
        )

        return Response(serializer.data)

    # ==================================================
    # AUDIT STATISTICS
    # ==================================================

    @action(
        detail=False,
        methods=["get"],
        url_path="summary"
    )
    def summary(self, request):

        queryset = self.filter_queryset(
            self.get_queryset()
        ).order_by()

        today = timezone.localdate()

        # ----------------------------------------------
        # MAIN STATISTICS
        # ----------------------------------------------

        statistics = queryset.aggregate(

            total_events=Count("id"),

            successful_events=Count(
                "id",
                filter=Q(status="Success")
            ),

            failed_events=Count(
                "id",
                filter=Q(status="Failed")
            ),

            denied_events=Count(
                "id",
                filter=Q(status="Denied")
            ),

            info_events=Count(
                "id",
                filter=Q(severity="Info")
            ),

            warning_events=Count(
                "id",
                filter=Q(severity="Warning")
            ),

            critical_events=Count(
                "id",
                filter=Q(severity="Critical")
            ),

            security_events=Count(
                "id",
                filter=SECURITY_EVENT_FILTER
            ),

            financial_events=Count(
                "id",
                filter=FINANCIAL_EVENT_FILTER
            ),

            login_events=Count(
                "id",
                filter=Q(
                    action="Login",
                    status="Success"
                )
            ),

            failed_login_events=Count(
                "id",
                filter=Q(
                    action="Login Failed"
                )
            ),

            permission_denied_events=Count(
                "id",
                filter=Q(
                    action="Permission Denied"
                )
            ),

            unique_actors=Count(
                "actor",
                distinct=True
            ),

            today_events=Count(
                "id",
                filter=Q(
                    created_at__date=today
                )
            ),
        )

        # ----------------------------------------------
        # MODULE BREAKDOWN
        # ----------------------------------------------

        module_breakdown = list(

            queryset.values(
                "module"
            ).annotate(

                count=Count("id")

            ).order_by(
                "-count",
                "module"
            )
        )

        # ----------------------------------------------
        # ACTION BREAKDOWN
        # ----------------------------------------------

        action_breakdown = list(

            queryset.values(
                "action"
            ).annotate(

                count=Count("id")

            ).order_by(
                "-count",
                "action"
            )
        )

        # ----------------------------------------------
        # DAILY BREAKDOWN
        # ----------------------------------------------

        daily_breakdown = list(

            queryset.annotate(

                date=TruncDate(
                    "created_at"
                )

            ).values(
                "date"

            ).annotate(

                count=Count("id"),

                success_count=Count(
                    "id",
                    filter=Q(
                        status="Success"
                    )
                ),

                failed_count=Count(
                    "id",
                    filter=Q(
                        status="Failed"
                    )
                ),

                denied_count=Count(
                    "id",
                    filter=Q(
                        status="Denied"
                    )
                ),

            ).order_by(
                "date"
            )
        )

        statistics.update({

            "module_breakdown": module_breakdown,

            "action_breakdown": action_breakdown,

            "daily_breakdown": daily_breakdown,
        })

        serializer = AuditSummarySerializer(
            statistics
        )

        return Response(
            serializer.data
        )

    # ==================================================
    # SECURITY EVENT HISTORY
    # ==================================================

    @action(
        detail=False,
        methods=["get"],
        url_path="security"
    )
    def security(self, request):

        queryset = self.get_queryset().filter(
            SECURITY_EVENT_FILTER
        )

        queryset = self.filter_queryset(
            queryset
        )

        return self.get_paginated_audit_response(
            queryset
        )

    # ==================================================
    # FINANCIAL EVENT HISTORY
    # ==================================================

    @action(
        detail=False,
        methods=["get"],
        url_path="financial"
    )
    def financial(self, request):

        queryset = self.get_queryset().filter(
            FINANCIAL_EVENT_FILTER
        )

        queryset = self.filter_queryset(
            queryset
        )

        return self.get_paginated_audit_response(
            queryset
        )

    # ==================================================
    # RECENT AUDIT EVENTS
    # ==================================================

    @action(
        detail=False,
        methods=["get"],
        url_path="recent"
    )
    def recent(self, request):

        queryset = self.filter_queryset(
            self.get_queryset()
        )

        queryset = queryset.order_by(
            "-created_at",
            "-id"
        )[:10]

        serializer = AuditLogListSerializer(
            queryset,
            many=True,
            context=self.get_serializer_context()
        )

        return Response(
            serializer.data
        )

    # ==================================================
    # AVAILABLE FILTER CHOICES
    # ==================================================

    @action(
        detail=False,
        methods=["get"],
        url_path="choices"
    )
    def choices(self, request):

        def format_choices(choices):

            return [

                {
                    "value": value,
                    "label": label,
                }

                for value, label in choices
            ]

        return Response({

            "modules": format_choices(
                AuditLog.MODULE_CHOICES
            ),

            "actions": format_choices(
                AuditLog.ACTION_CHOICES
            ),

            "severities": format_choices(
                AuditLog.SEVERITY_CHOICES
            ),

            "statuses": format_choices(
                AuditLog.STATUS_CHOICES
            ),

            "request_methods": format_choices(
                AuditLog.HTTP_METHOD_CHOICES
            ),

            "roles": [
                {
                    "value": "Administrator",
                    "label": "Administrator",
                },
                {
                    "value": "Receptionist",
                    "label": "Receptionist",
                },
                {
                    "value": "Housekeeping",
                    "label": "Housekeeping",
                },
                {
                    "value": "Unassigned",
                    "label": "Unassigned",
                },
                {
                    "value": "Anonymous",
                    "label": "Anonymous",
                },
            ],
        })