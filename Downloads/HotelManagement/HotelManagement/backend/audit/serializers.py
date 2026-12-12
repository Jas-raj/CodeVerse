from rest_framework import serializers

from .models import AuditLog


# ======================================================
# AUDIT LIST SERIALIZER
# ======================================================

class AuditLogListSerializer(serializers.ModelSerializer):

    actor_display = serializers.CharField(
        read_only=True
    )

    is_security_event = serializers.BooleanField(
        read_only=True
    )

    is_financial_event = serializers.SerializerMethodField()

    changed_fields_count = serializers.SerializerMethodField()

    class Meta:

        model = AuditLog

        fields = (
            "id",
            "event_id",
            "actor",
            "actor_username",
            "actor_display",
            "actor_role",
            "module",
            "action",
            "severity",
            "status",
            "entity_type",
            "entity_id",
            "entity_label",
            "description",
            "request_method",
            "response_status",
            "is_security_event",
            "is_financial_event",
            "changed_fields_count",
            "created_at",
        )

        read_only_fields = fields

    def get_changed_fields_count(self, obj):

        old_values = obj.old_values or {}

        new_values = obj.new_values or {}

        return len(
            set(old_values.keys()) |
            set(new_values.keys())
        )

    def get_is_financial_event(self, obj):

        return (
            obj.module == "Payments"
            or obj.action in (
                "Payment Recorded",
                "Refund Processed",
                "Invoice Downloaded",
                "Receipt Downloaded",
            )
        )


# ======================================================
# AUDIT DETAIL SERIALIZER
# ======================================================

class AuditLogDetailSerializer(
    AuditLogListSerializer
):

    changed_fields = serializers.SerializerMethodField()

    class Meta(AuditLogListSerializer.Meta):

        fields = (
            AuditLogListSerializer.Meta.fields
            + (
                "old_values",
                "new_values",
                "metadata",
                "changed_fields",
                "ip_address",
                "user_agent",
                "request_path",
                "request_id",
            )
        )

        read_only_fields = fields

    def get_changed_fields(self, obj):

        old_values = obj.old_values or {}

        new_values = obj.new_values or {}

        return sorted(
            set(old_values.keys()) |
            set(new_values.keys())
        )


# ======================================================
# AUDIT STATISTICS SERIALIZERS
# ======================================================

class AuditModuleSummarySerializer(
    serializers.Serializer
):

    module = serializers.CharField()

    count = serializers.IntegerField()


class AuditActionSummarySerializer(
    serializers.Serializer
):

    action = serializers.CharField()

    count = serializers.IntegerField()


class AuditDailySummarySerializer(
    serializers.Serializer
):

    date = serializers.DateField()

    count = serializers.IntegerField()

    success_count = serializers.IntegerField()

    failed_count = serializers.IntegerField()

    denied_count = serializers.IntegerField()


class AuditSummarySerializer(
    serializers.Serializer
):

    total_events = serializers.IntegerField()

    successful_events = serializers.IntegerField()

    failed_events = serializers.IntegerField()

    denied_events = serializers.IntegerField()

    info_events = serializers.IntegerField()

    warning_events = serializers.IntegerField()

    critical_events = serializers.IntegerField()

    security_events = serializers.IntegerField()

    financial_events = serializers.IntegerField()

    login_events = serializers.IntegerField()

    failed_login_events = serializers.IntegerField()

    permission_denied_events = serializers.IntegerField()

    unique_actors = serializers.IntegerField()

    today_events = serializers.IntegerField()

    module_breakdown = AuditModuleSummarySerializer(
        many=True
    )

    action_breakdown = AuditActionSummarySerializer(
        many=True
    )

    daily_breakdown = AuditDailySummarySerializer(
        many=True
    )