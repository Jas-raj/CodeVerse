import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import (
    MinValueValidator,
    MaxValueValidator
)
from django.db import models


# ======================================================
# AUDIT EVENT IDENTIFIER
# ======================================================

def generate_audit_event_id():

    return f"AUD-{uuid.uuid4().hex.upper()}"


# ======================================================
# AUDIT LOG MODEL
# ======================================================

class AuditLog(models.Model):

    # --------------------------------------------------
    # MODULE CHOICES
    # --------------------------------------------------

    MODULE_CHOICES = [
        ("Authentication", "Authentication"),
        ("Accounts", "Accounts"),
        ("Bookings", "Bookings"),
        ("Payments", "Payments"),
        ("Rooms", "Rooms"),
        ("Customers", "Customers"),
        ("Employees", "Employees"),
        ("Departments", "Departments"),
        ("Drivers", "Drivers"),
        ("Housekeeping", "Housekeeping"),
        ("Reports", "Reports"),
        ("Security", "Security"),
        ("System", "System"),
    ]

    # --------------------------------------------------
    # ACTION CHOICES
    # --------------------------------------------------

    ACTION_CHOICES = [
        ("Login", "Login"),
        ("Login Failed", "Login Failed"),
        ("Logout", "Logout"),
        ("Created", "Created"),
        ("Updated", "Updated"),
        ("Deleted", "Deleted"),
        ("Viewed", "Viewed"),
        ("Rescheduled", "Rescheduled"),
        ("Checked In", "Checked In"),
        ("Checked Out", "Checked Out"),
        ("Cancelled", "Cancelled"),
        ("Payment Recorded", "Payment Recorded"),
        ("Refund Processed", "Refund Processed"),
        ("Invoice Downloaded", "Invoice Downloaded"),
        ("Receipt Downloaded", "Receipt Downloaded"),
        ("Assigned", "Assigned"),
        ("Reassigned", "Reassigned"),
        ("Cleaning Started", "Cleaning Started"),
        ("Cleaning Completed", "Cleaning Completed"),
        ("Inspection Passed", "Inspection Passed"),
        ("Inspection Failed", "Inspection Failed"),
        ("Priority Updated", "Priority Updated"),
        ("Note Added", "Note Added"),
        ("Role Changed", "Role Changed"),
        ("Password Changed", "Password Changed"),
        ("Permission Denied", "Permission Denied"),
        ("Report Viewed", "Report Viewed"),
        ("Report Exported", "Report Exported"),
        ("System Event", "System Event"),
    ]

    # --------------------------------------------------
    # SEVERITY CHOICES
    # --------------------------------------------------

    SEVERITY_CHOICES = [
        ("Info", "Info"),
        ("Warning", "Warning"),
        ("Critical", "Critical"),
    ]

    # --------------------------------------------------
    # STATUS CHOICES
    # --------------------------------------------------

    STATUS_CHOICES = [
        ("Success", "Success"),
        ("Failed", "Failed"),
        ("Denied", "Denied"),
    ]

    # --------------------------------------------------
    # HTTP METHOD CHOICES
    # --------------------------------------------------

    HTTP_METHOD_CHOICES = [
        ("GET", "GET"),
        ("POST", "POST"),
        ("PUT", "PUT"),
        ("PATCH", "PATCH"),
        ("DELETE", "DELETE"),
        ("HEAD", "HEAD"),
        ("OPTIONS", "OPTIONS"),
    ]

    # --------------------------------------------------
    # EVENT IDENTIFICATION
    # --------------------------------------------------

    event_id = models.CharField(
        max_length=40,
        unique=True,
        default=generate_audit_event_id,
        editable=False
    )

    # --------------------------------------------------
    # ACTOR INFORMATION
    # --------------------------------------------------

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs"
    )

    actor_username = models.CharField(
        max_length=150,
        blank=True,
        default=""
    )

    actor_role = models.CharField(
        max_length=50,
        blank=True,
        default=""
    )

    # --------------------------------------------------
    # EVENT CLASSIFICATION
    # --------------------------------------------------

    module = models.CharField(
        max_length=30,
        choices=MODULE_CHOICES
    )

    action = models.CharField(
        max_length=50,
        choices=ACTION_CHOICES
    )

    severity = models.CharField(
        max_length=20,
        choices=SEVERITY_CHOICES,
        default="Info"
    )

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="Success"
    )

    # --------------------------------------------------
    # AFFECTED ENTITY
    # --------------------------------------------------

    entity_type = models.CharField(
        max_length=100,
        blank=True,
        default=""
    )

    entity_id = models.CharField(
        max_length=100,
        blank=True,
        default=""
    )

    entity_label = models.CharField(
        max_length=255,
        blank=True,
        default=""
    )

    # --------------------------------------------------
    # EVENT DESCRIPTION
    # --------------------------------------------------

    description = models.TextField()

    # --------------------------------------------------
    # CHANGE TRACKING
    # --------------------------------------------------

    old_values = models.JSONField(
        default=dict,
        blank=True
    )

    new_values = models.JSONField(
        default=dict,
        blank=True
    )

    metadata = models.JSONField(
        default=dict,
        blank=True
    )

    # --------------------------------------------------
    # REQUEST INFORMATION
    # --------------------------------------------------

    ip_address = models.GenericIPAddressField(
        null=True,
        blank=True
    )

    user_agent = models.CharField(
        max_length=500,
        blank=True,
        default=""
    )

    request_method = models.CharField(
        max_length=10,
        choices=HTTP_METHOD_CHOICES,
        blank=True,
        default=""
    )

    request_path = models.CharField(
        max_length=500,
        blank=True,
        default=""
    )

    request_id = models.CharField(
        max_length=100,
        blank=True,
        default=""
    )

    response_status = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        validators=[
            MinValueValidator(100),
            MaxValueValidator(599)
        ]
    )

    # --------------------------------------------------
    # TIMESTAMP
    # --------------------------------------------------

    created_at = models.DateTimeField(
        auto_now_add=True
    )

    # --------------------------------------------------
    # MODEL CONFIGURATION
    # --------------------------------------------------

    class Meta:

        verbose_name = "Audit Log"

        verbose_name_plural = "Audit Logs"

        ordering = [
            "-created_at",
            "-id"
        ]

        indexes = [

            models.Index(
                fields=["created_at"],
                name="audit_created_idx"
            ),

            models.Index(
                fields=["module", "created_at"],
                name="audit_module_date_idx"
            ),

            models.Index(
                fields=["action", "created_at"],
                name="audit_action_date_idx"
            ),

            models.Index(
                fields=["actor", "created_at"],
                name="audit_actor_date_idx"
            ),

            models.Index(
                fields=["status", "created_at"],
                name="audit_status_date_idx"
            ),

            models.Index(
                fields=["severity", "created_at"],
                name="audit_severity_date_idx"
            ),

            models.Index(
                fields=["entity_type", "entity_id"],
                name="audit_entity_idx"
            ),

            models.Index(
                fields=["request_id"],
                name="audit_request_idx"
            ),
        ]

        constraints = [

            models.CheckConstraint(
                condition=models.Q(
                    response_status__isnull=True
                ) | models.Q(
                    response_status__gte=100,
                    response_status__lte=599
                ),
                name="audit_valid_http_status"
            )
        ]

    # --------------------------------------------------
    # MODEL VALIDATION
    # --------------------------------------------------

    def clean(self):

        super().clean()

        errors = {}

        if not self.description or not self.description.strip():

            errors["description"] = (
                "Audit event description is required."
            )

        if not isinstance(self.old_values, dict):

            errors["old_values"] = (
                "Old values must be a JSON object."
            )

        if not isinstance(self.new_values, dict):

            errors["new_values"] = (
                "New values must be a JSON object."
            )

        if not isinstance(self.metadata, dict):

            errors["metadata"] = (
                "Metadata must be a JSON object."
            )

        if self.entity_id and not self.entity_type:

            errors["entity_type"] = (
                "Entity type is required when an entity ID is provided."
            )

        if self.action == "Login Failed":

            if self.status != "Failed":

                errors["status"] = (
                    "A failed login must have Failed status."
                )

        if self.action == "Permission Denied":

            if self.status != "Denied":

                errors["status"] = (
                    "A permission denied event must have Denied status."
                )

        if errors:

            raise ValidationError(errors)

    # --------------------------------------------------
    # APPEND-ONLY PROTECTION
    # --------------------------------------------------

    def save(self, *args, **kwargs):

        if not self._state.adding:

            raise ValidationError(
                "Existing audit logs cannot be modified."
            )

        if self.pk is not None:

            raise ValidationError(
                "Audit log primary keys must be generated automatically."
            )

        self.full_clean()

        kwargs["force_insert"] = True

        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):

        raise ValidationError(
            "Audit logs cannot be deleted through model instances."
        )

    # --------------------------------------------------
    # DISPLAY PROPERTIES
    # --------------------------------------------------

    @property
    def actor_display(self):

        return self.actor_username or "System / Anonymous"

    @property
    def is_security_event(self):

        return self.module in [
            "Authentication",
            "Accounts",
            "Security"
        ]

    @property
    def is_financial_event(self):

        return self.module == "Payments"

    def __str__(self):

        return (
            f"{self.event_id} | "
            f"{self.module} | "
            f"{self.action} | "
            f"{self.actor_display}"
        )