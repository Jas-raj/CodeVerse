import uuid

from django.conf import settings
from django.db import models
from django.core.exceptions import ValidationError

from rooms.models import Room
from bookings.models import Booking
from employees.models import Employee


# ==========================================
# TASK REFERENCE GENERATOR
# ==========================================

def generate_task_reference():

    return f"HK-{uuid.uuid4().hex.upper()}"


# ==========================================
# HOUSEKEEPING TASK MODEL
# ==========================================

class HousekeepingTask(models.Model):

    TASK_TYPE_CHOICES = [

        ("Checkout Cleaning", "Checkout Cleaning"),

        ("Routine Cleaning", "Routine Cleaning"),

        ("Deep Cleaning", "Deep Cleaning"),

        ("Recleaning", "Recleaning"),

        ("Other", "Other"),

    ]

    PRIORITY_CHOICES = [

        ("Low", "Low"),

        ("Normal", "Normal"),

        ("High", "High"),

        ("Urgent", "Urgent"),

    ]

    STATUS_CHOICES = [

        ("Pending", "Pending"),

        ("Assigned", "Assigned"),

        ("In Progress", "In Progress"),

        ("Awaiting Inspection", "Awaiting Inspection"),

        ("Completed", "Completed"),

        ("Cancelled", "Cancelled"),

    ]

    ACTIVE_STATUSES = [

        "Pending",

        "Assigned",

        "In Progress",

        "Awaiting Inspection",

    ]

    # Unique task reference

    task_reference = models.CharField(

        max_length=40,

        unique=True,

        default=generate_task_reference,

        editable=False,

    )

    # Room relationship

    room = models.ForeignKey(

        Room,

        on_delete=models.PROTECT,

        related_name="housekeeping_tasks",

    )

    # Optional booking relationship

    booking = models.ForeignKey(

        Booking,

        on_delete=models.PROTECT,

        related_name="housekeeping_tasks",

        null=True,

        blank=True,

    )

    # Task information

    task_type = models.CharField(

        max_length=30,

        choices=TASK_TYPE_CHOICES,

        default="Routine Cleaning",

    )

    priority = models.CharField(

        max_length=20,

        choices=PRIORITY_CHOICES,

        default="Normal",

    )

    status = models.CharField(

        max_length=30,

        choices=STATUS_CHOICES,

        default="Pending",

    )

    # Employee assignment

    assigned_to = models.ForeignKey(

        Employee,

        on_delete=models.PROTECT,

        related_name="housekeeping_assignments",

        null=True,

        blank=True,

    )

    # User responsible for creating the task

    created_by = models.ForeignKey(

        settings.AUTH_USER_MODEL,

        on_delete=models.SET_NULL,

        related_name="created_housekeeping_tasks",

        null=True,

        blank=True,

    )

    # User responsible for assignment

    assigned_by = models.ForeignKey(

        settings.AUTH_USER_MODEL,

        on_delete=models.SET_NULL,

        related_name="assigned_housekeeping_tasks",

        null=True,

        blank=True,

    )

    # User responsible for completing cleaning

    cleaned_by = models.ForeignKey(

        settings.AUTH_USER_MODEL,

        on_delete=models.SET_NULL,

        related_name="cleaned_housekeeping_tasks",

        null=True,

        blank=True,

    )

    # Task notes

    instructions = models.TextField(

        blank=True,

        default="",

    )

    cleaning_notes = models.TextField(

        blank=True,

        default="",

    )

    cancellation_reason = models.TextField(

        blank=True,

        default="",

    )

    # Task timestamps

    due_at = models.DateTimeField(

        null=True,

        blank=True,

    )

    assigned_at = models.DateTimeField(

        null=True,

        blank=True,

    )

    started_at = models.DateTimeField(

        null=True,

        blank=True,

    )

    cleaned_at = models.DateTimeField(

        null=True,

        blank=True,

    )

    completed_at = models.DateTimeField(

        null=True,

        blank=True,

    )

    cancelled_at = models.DateTimeField(

        null=True,

        blank=True,

    )

    created_at = models.DateTimeField(

        auto_now_add=True,

    )

    updated_at = models.DateTimeField(

        auto_now=True,

    )

    class Meta:

        ordering = [

            "-created_at",

            "-id",

        ]

        verbose_name = "Housekeeping Task"

        verbose_name_plural = "Housekeeping Tasks"

        indexes = [

            models.Index(
                fields=["room", "status"]
            ),

            models.Index(
                fields=["status", "created_at"]
            ),

            models.Index(
                fields=["assigned_to", "status"]
            ),

            models.Index(
                fields=["priority", "status"]
            ),

        ]

        constraints = [

            # Prevent multiple active cleaning
            # tasks for the same room.

            models.UniqueConstraint(

                fields=["room"],

                condition=models.Q(

                    status__in=[

                        "Pending",

                        "Assigned",

                        "In Progress",

                        "Awaiting Inspection",

                    ]

                ),

                name="unique_active_housekeeping_room",

            ),

            # Prevent duplicate checkout cleaning
            # tasks for the same booking.

            models.UniqueConstraint(

                fields=["booking"],

                condition=(

                    models.Q(
                        task_type="Checkout Cleaning"
                    )

                    & models.Q(
                        booking__isnull=False
                    )

                    & ~models.Q(
                        status="Cancelled"
                    )

                ),

                name="unique_checkout_cleaning_booking",

            ),

        ]


    def clean(self):

        super().clean()

        errors = {}

        # Booking and task must belong
        # to the same room.

        if self.booking_id and self.room_id:

            if self.booking.room_id != self.room_id:

                errors["booking"] = (

                    "The booking must belong to "
                    "the selected room."

                )

        # Checkout cleaning requires a booking.

        if self.task_type == "Checkout Cleaning":

            if not self.booking_id:

                errors["booking"] = (

                    "Checkout cleaning requires "
                    "a booking."

                )

            elif self.booking.status != "Checked Out":

                errors["booking"] = (

                    "Checkout cleaning requires "
                    "a checked-out booking."

                )

        # Assigned tasks require an employee.

        if self.status in [

            "Assigned",

            "In Progress",

            "Awaiting Inspection",

            "Completed",

        ]:

            if not self.assigned_to_id:

                errors["assigned_to"] = (

                    "An employee must be assigned "
                    "to this task."

                )

            if not self.assigned_at:

                errors["assigned_at"] = (

                    "Assignment time is required."

                )

        # Started tasks require a start time.

        if self.status in [

            "In Progress",

            "Awaiting Inspection",

            "Completed",

        ]:

            if not self.started_at:

                errors["started_at"] = (

                    "Cleaning start time is required."

                )

        # Cleaned tasks require cleaning timestamps.

        if self.status in [

            "Awaiting Inspection",

            "Completed",

        ]:

            if not self.cleaned_at:

                errors["cleaned_at"] = (

                    "Cleaning completion time "
                    "is required."

                )

        # Completed tasks require completion time.

        if self.status == "Completed":

            if not self.completed_at:

                errors["completed_at"] = (

                    "Task completion time is required."

                )

        # Cancelled tasks require a reason.

        if self.status == "Cancelled":

            if not (
                self.cancellation_reason or ""
            ).strip():

                errors["cancellation_reason"] = (

                    "Cancellation reason is required."

                )

            if not self.cancelled_at:

                errors["cancelled_at"] = (

                    "Cancellation time is required."

                )

        # Validate chronological order.

        timestamp_pairs = [

            (
                "assigned_at",
                self.assigned_at,
                "started_at",
                self.started_at,
            ),

            (
                "started_at",
                self.started_at,
                "cleaned_at",
                self.cleaned_at,
            ),

            (
                "cleaned_at",
                self.cleaned_at,
                "completed_at",
                self.completed_at,
            ),

        ]

        for (
            earlier_name,
            earlier_value,
            later_name,
            later_value,
        ) in timestamp_pairs:

            if earlier_value and later_value:

                if later_value < earlier_value:

                    errors[later_name] = (

                        f"{later_name} cannot be "
                        f"earlier than {earlier_name}."

                    )

        if errors:

            raise ValidationError(errors)


    @property
    def is_active(self):

        return self.status in self.ACTIVE_STATUSES


    @property
    def cleaning_duration_minutes(self):

        if not self.started_at:

            return None

        if not self.cleaned_at:

            return None

        duration = (

            self.cleaned_at - self.started_at

        ).total_seconds()

        return round(duration / 60, 2)


    @property
    def is_overdue(self):

        from django.utils import timezone

        if not self.due_at:

            return False

        if not self.is_active:

            return False

        return timezone.now() > self.due_at


    def __str__(self):

        return (

            f"{self.task_reference} | "

            f"Room {self.room.room_number} | "

            f"{self.status}"

        )


# ==========================================
# HOUSEKEEPING INSPECTION MODEL
# ==========================================

class HousekeepingInspection(models.Model):

    RESULT_CHOICES = [

        ("Passed", "Passed"),

        ("Failed", "Failed"),

    ]

    task = models.ForeignKey(

        HousekeepingTask,

        on_delete=models.PROTECT,

        related_name="inspections",

    )

    inspected_by = models.ForeignKey(

        settings.AUTH_USER_MODEL,

        on_delete=models.SET_NULL,

        related_name="housekeeping_inspections",

        null=True,

        blank=True,

    )

    # Inspection checklist

    bathroom_clean = models.BooleanField(

        default=False,

    )

    bed_clean = models.BooleanField(

        default=False,

    )

    floor_clean = models.BooleanField(

        default=False,

    )

    amenities_available = models.BooleanField(

        default=False,

    )

    waste_removed = models.BooleanField(

        default=False,

    )

    # Inspection result

    result = models.CharField(

        max_length=10,

        choices=RESULT_CHOICES,

    )

    remarks = models.TextField(

        blank=True,

        default="",

    )

    inspected_at = models.DateTimeField(

        auto_now_add=True,

    )

    class Meta:

        ordering = [

            "-inspected_at",

            "-id",

        ]

        verbose_name = "Housekeeping Inspection"

        verbose_name_plural = "Housekeeping Inspections"

        indexes = [

            models.Index(

                fields=["task", "inspected_at"]

            ),

        ]


    def clean(self):

        super().clean()

        checklist = [

            self.bathroom_clean,

            self.bed_clean,

            self.floor_clean,

            self.amenities_available,

            self.waste_removed,

        ]

        errors = {}

        if self.result == "Passed":

            if not all(checklist):

                errors["result"] = (

                    "All inspection checklist items "
                    "must pass before approving a room."

                )

        if self.result == "Failed":

            if not (self.remarks or "").strip():

                errors["remarks"] = (

                    "Remarks are required "
                    "for failed inspections."

                )

        if errors:

            raise ValidationError(errors)


    @property
    def checklist_score(self):

        checklist = [

            self.bathroom_clean,

            self.bed_clean,

            self.floor_clean,

            self.amenities_available,

            self.waste_removed,

        ]

        return sum(checklist)


    def __str__(self):

        return (

            f"{self.task.task_reference} | "

            f"{self.result}"

        )


# ==========================================
# HOUSEKEEPING ACTIVITY MODEL
# ==========================================

class HousekeepingActivity(models.Model):

    ACTION_CHOICES = [

        ("Created", "Created"),

        ("Assigned", "Assigned"),

        ("Reassigned", "Reassigned"),

        ("Started", "Started"),

        ("Cleaning Completed", "Cleaning Completed"),

        ("Inspection Passed", "Inspection Passed"),

        ("Inspection Failed", "Inspection Failed"),

        ("Reopened", "Reopened"),

        ("Priority Updated", "Priority Updated"),

        ("Cancelled", "Cancelled"),

        ("Note Added", "Note Added"),

    ]

    task = models.ForeignKey(

        HousekeepingTask,

        on_delete=models.PROTECT,

        related_name="activities",

    )

    performed_by = models.ForeignKey(

        settings.AUTH_USER_MODEL,

        on_delete=models.SET_NULL,

        related_name="housekeeping_activities",

        null=True,

        blank=True,

    )

    action = models.CharField(

        max_length=30,

        choices=ACTION_CHOICES,

    )

    previous_status = models.CharField(

        max_length=30,

        blank=True,

        default="",

    )

    new_status = models.CharField(

        max_length=30,

        blank=True,

        default="",

    )

    description = models.TextField(

        blank=True,

        default="",

    )

    created_at = models.DateTimeField(

        auto_now_add=True,

    )

    class Meta:

        ordering = [

            "-created_at",

            "-id",

        ]

        verbose_name = "Housekeeping Activity"

        verbose_name_plural = "Housekeeping Activities"

        indexes = [

            models.Index(

                fields=["task", "created_at"]

            ),

            models.Index(

                fields=["action", "created_at"]

            ),

        ]


    def __str__(self):

        return (

            f"{self.task.task_reference} | "

            f"{self.action}"

        )