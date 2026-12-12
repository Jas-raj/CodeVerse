from rest_framework import serializers

from rooms.models import Room
from employees.models import Employee

from .models import (
    HousekeepingTask,
    HousekeepingInspection,
    HousekeepingActivity,
)

from .services import (
    get_housekeeping_employees,
    get_employee_workload,
)

from .inspection_services import get_task_actions


# ==========================================
# HOUSEKEEPING TASK SERIALIZER
# ==========================================

class HousekeepingTaskSerializer(
    serializers.ModelSerializer
):

    room_number = serializers.CharField(
        source="room.room_number",
        read_only=True
    )

    room_type = serializers.CharField(
        source="room.room_type",
        read_only=True
    )

    room_availability = serializers.CharField(
        source="room.availability",
        read_only=True
    )

    room_cleaning_status = serializers.CharField(
        source="room.cleaning_status",
        read_only=True
    )

    assigned_to_name = serializers.CharField(
        source="assigned_to.name",
        read_only=True,
        allow_null=True
    )

    created_by_name = serializers.CharField(
        source="created_by.username",
        read_only=True,
        allow_null=True
    )

    assigned_by_name = serializers.CharField(
        source="assigned_by.username",
        read_only=True,
        allow_null=True
    )

    cleaned_by_name = serializers.CharField(
        source="cleaned_by.username",
        read_only=True,
        allow_null=True
    )

    is_active = serializers.BooleanField(
        read_only=True
    )

    is_overdue = serializers.BooleanField(
        read_only=True
    )

    cleaning_duration_minutes = serializers.FloatField(
        read_only=True,
        allow_null=True
    )

    available_actions = serializers.SerializerMethodField()

    inspection_count = serializers.SerializerMethodField()

    latest_inspection_result = (
        serializers.SerializerMethodField()
    )

    class Meta:

        model = HousekeepingTask

        fields = [
            "id",
            "task_reference",
            "room",
            "room_number",
            "room_type",
            "room_availability",
            "room_cleaning_status",
            "booking",
            "task_type",
            "priority",
            "status",
            "assigned_to",
            "assigned_to_name",
            "created_by",
            "created_by_name",
            "assigned_by",
            "assigned_by_name",
            "cleaned_by",
            "cleaned_by_name",
            "instructions",
            "cleaning_notes",
            "cancellation_reason",
            "due_at",
            "assigned_at",
            "started_at",
            "cleaned_at",
            "completed_at",
            "cancelled_at",
            "created_at",
            "updated_at",
            "is_active",
            "is_overdue",
            "cleaning_duration_minutes",
            "inspection_count",
            "latest_inspection_result",
            "available_actions",
        ]

        read_only_fields = fields

    def get_available_actions(self, obj):

        request = self.context.get("request")

        if request is None:
            return []

        return get_task_actions(
            obj,
            request.user
        )

    def get_inspection_count(self, obj):

        return obj.inspections.count()

    def get_latest_inspection_result(self, obj):

        inspection = next(
            iter(obj.inspections.all()),
            None
        )

        return (
            inspection.result
            if inspection
            else None
        )


# ==========================================
# CREATE MANUAL TASK
# ==========================================

class HousekeepingTaskCreateSerializer(
    serializers.Serializer
):

    room = serializers.PrimaryKeyRelatedField(
        queryset=Room.objects.all()
    )

    task_type = serializers.ChoiceField(
        choices=[
            choice
            for choice in HousekeepingTask.TASK_TYPE_CHOICES
            if choice[0] != "Checkout Cleaning"
        ],
        default="Routine Cleaning"
    )

    priority = serializers.ChoiceField(
        choices=HousekeepingTask.PRIORITY_CHOICES,
        default="Normal"
    )

    instructions = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
        max_length=2000
    )

    due_at = serializers.DateTimeField(
        required=False,
        allow_null=True,
        default=None
    )


# ==========================================
# ASSIGN EMPLOYEE
# ==========================================

class TaskAssignmentSerializer(
    serializers.Serializer
):

    assigned_to = serializers.PrimaryKeyRelatedField(
        queryset=Employee.objects.none()
    )

    def __init__(self, *args, **kwargs):

        super().__init__(*args, **kwargs)

        self.fields["assigned_to"].queryset = (
            get_housekeeping_employees()
        )


# ==========================================
# COMPLETE CLEANING
# ==========================================

class CompleteCleaningSerializer(
    serializers.Serializer
):

    cleaning_notes = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
        max_length=2000
    )


# ==========================================
# UPDATE PRIORITY
# ==========================================

class TaskPrioritySerializer(
    serializers.Serializer
):

    priority = serializers.ChoiceField(
        choices=HousekeepingTask.PRIORITY_CHOICES
    )


# ==========================================
# CANCEL TASK
# ==========================================

class TaskCancellationSerializer(
    serializers.Serializer
):

    reason = serializers.CharField(
        max_length=2000,
        allow_blank=False,
        trim_whitespace=True
    )


# ==========================================
# ADD NOTE
# ==========================================

class TaskNoteSerializer(
    serializers.Serializer
):

    note = serializers.CharField(
        max_length=2000,
        allow_blank=False,
        trim_whitespace=True
    )


# ==========================================
# INSPECTION INPUT
# ==========================================

class InspectionCreateSerializer(
    serializers.Serializer
):

    bathroom_clean = serializers.BooleanField(
        required=True
    )

    bed_clean = serializers.BooleanField(
        required=True
    )

    floor_clean = serializers.BooleanField(
        required=True
    )

    amenities_available = serializers.BooleanField(
        required=True
    )

    waste_removed = serializers.BooleanField(
        required=True
    )

    remarks = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
        max_length=2000
    )

    def validate(self, attrs):

        checklist = [
            attrs["bathroom_clean"],
            attrs["bed_clean"],
            attrs["floor_clean"],
            attrs["amenities_available"],
            attrs["waste_removed"],
        ]

        if not all(checklist):

            if not attrs.get("remarks", "").strip():

                raise serializers.ValidationError({
                    "remarks": (
                        "Remarks are required for "
                        "failed inspections."
                    )
                })

        return attrs


# ==========================================
# INSPECTION OUTPUT
# ==========================================

class HousekeepingInspectionSerializer(
    serializers.ModelSerializer
):

    inspected_by_name = serializers.CharField(
        source="inspected_by.username",
        read_only=True,
        allow_null=True
    )

    checklist_score = serializers.IntegerField(
        read_only=True
    )

    class Meta:

        model = HousekeepingInspection

        fields = [
            "id",
            "task",
            "inspected_by",
            "inspected_by_name",
            "bathroom_clean",
            "bed_clean",
            "floor_clean",
            "amenities_available",
            "waste_removed",
            "result",
            "remarks",
            "checklist_score",
            "inspected_at",
        ]

        read_only_fields = fields


# ==========================================
# ACTIVITY HISTORY
# ==========================================

class HousekeepingActivitySerializer(
    serializers.ModelSerializer
):

    performed_by_name = serializers.CharField(
        source="performed_by.username",
        read_only=True,
        allow_null=True
    )

    class Meta:

        model = HousekeepingActivity

        fields = [
            "id",
            "task",
            "performed_by",
            "performed_by_name",
            "action",
            "previous_status",
            "new_status",
            "description",
            "created_at",
        ]

        read_only_fields = fields


# ==========================================
# HOUSEKEEPING EMPLOYEE
# ==========================================

class HousekeepingEmployeeSerializer(
    serializers.ModelSerializer
):

    department_name = serializers.CharField(
        source="department.name",
        read_only=True
    )

    workload = serializers.SerializerMethodField()

    class Meta:

        model = Employee

        fields = [
            "id",
            "name",
            "job_title",
            "department_name",
            "workload",
        ]

        read_only_fields = fields

    def get_workload(self, obj):

        return get_employee_workload(obj)