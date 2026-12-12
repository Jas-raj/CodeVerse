from django.db import transaction
from django.utils import timezone
from django.core.exceptions import (
    ValidationError as DjangoValidationError
)

from rest_framework.exceptions import ValidationError

from accounts.permissions import has_role

from rooms.models import Room

from .models import (
    HousekeepingTask,
    HousekeepingInspection,
)

from .services import (
    require_administrator,
    require_housekeeping_access,
    validate_text,
    get_locked_task,
    validate_room_for_cleaning,
    save_task,
    record_activity,
    mark_room_dirty,
    get_available_task_actions,
)


# ==========================================
# INSPECTION CHECKLIST
# ==========================================

INSPECTION_FIELDS = [
    "bathroom_clean",
    "bed_clean",
    "floor_clean",
    "amenities_available",
    "waste_removed",
]


# ==========================================
# VALIDATE INSPECTION CHECKLIST
# ==========================================

def validate_inspection_checklist(checklist):

    if not isinstance(checklist, dict):
        raise ValidationError({
            "checklist": "Invalid inspection checklist."
        })

    validated = {}

    for field in INSPECTION_FIELDS:

        if field not in checklist:
            raise ValidationError({
                field: "This checklist item is required."
            })

        if not isinstance(checklist[field], bool):
            raise ValidationError({
                field: "Value must be true or false."
            })

        validated[field] = checklist[field]

    return validated


# ==========================================
# SAVE INSPECTION
# ==========================================

def save_inspection(inspection):

    try:
        inspection.full_clean()

    except DjangoValidationError as error:
        raise ValidationError(error.message_dict)

    inspection.save()

    return inspection


# ==========================================
# MARK ROOM CLEAN
# ==========================================

def mark_room_clean(room):

    validate_room_for_cleaning(room)

    if HousekeepingTask.objects.filter(
        room=room,
        status__in=HousekeepingTask.ACTIVE_STATUSES
    ).exists():

        raise ValidationError({
            "room": (
                "The room still has an active "
                "housekeeping task."
            )
        })

    room.cleaning_status = "Clean"

    room.save(
        update_fields=["cleaning_status"]
    )

    return room


# ==========================================
# PERFORM ROOM INSPECTION
# ==========================================

@transaction.atomic
def perform_inspection(
    task,
    inspected_by,
    checklist,
    remarks=""
):

    require_administrator(inspected_by)

    checklist = validate_inspection_checklist(
        checklist
    )

    remarks = validate_text(
        remarks,
        "remarks"
    )

    task, room = get_locked_task(task)

    if task.status != "Awaiting Inspection":

        raise ValidationError({
            "status": (
                "Only tasks awaiting inspection "
                "can be inspected."
            )
        })

    validate_room_for_cleaning(room)

    # Automatically determine the result.

    passed = all(checklist.values())

    result = "Passed" if passed else "Failed"

    if not passed and not remarks:

        raise ValidationError({
            "remarks": (
                "Remarks are required when "
                "an inspection fails."
            )
        })

    previous_status = task.status

    cleaning_duration = (
        task.cleaning_duration_minutes
    )

    # Save inspection history.

    inspection = HousekeepingInspection(
        task=task,
        inspected_by=inspected_by,
        bathroom_clean=checklist["bathroom_clean"],
        bed_clean=checklist["bed_clean"],
        floor_clean=checklist["floor_clean"],
        amenities_available=checklist[
            "amenities_available"
        ],
        waste_removed=checklist["waste_removed"],
        result=result,
        remarks=remarks,
    )

    save_inspection(inspection)

    # ======================================
    # SUCCESSFUL INSPECTION
    # ======================================

    if passed:

        task.status = "Completed"

        task.completed_at = timezone.now()

        save_task(task)

        mark_room_clean(room)

        record_activity(
            task=task,
            action="Inspection Passed",
            performed_by=inspected_by,
            previous_status=previous_status,
            new_status="Completed",
            description=(
                "All five inspection items passed. "
                f"Cleaning duration: "
                f"{cleaning_duration} minutes. "
                "Room marked Clean."
            ),
        )

    # ======================================
    # FAILED INSPECTION
    # ======================================

    else:

        failed_items = [
            field.replace("_", " ").title()
            for field, value in checklist.items()
            if not value
        ]

        record_activity(
            task=task,
            action="Inspection Failed",
            performed_by=inspected_by,
            previous_status=previous_status,
            new_status=previous_status,
            description=(
                f"Failed items: "
                f"{', '.join(failed_items)}. "
                f"Cleaning duration: "
                f"{cleaning_duration} minutes. "
                f"Remarks: {remarks}"
            ),
        )

        # Retain the original employee assignment
        # and reset the cleaning attempt.

        task.status = "Assigned"

        task.started_at = None

        task.cleaned_at = None

        task.cleaned_by = None

        task.completed_at = None

        task.cleaning_notes = ""

        # Escalate failed cleaning tasks.

        if task.priority != "Urgent":
            task.priority = "High"

        save_task(task)

        mark_room_dirty(room)

        record_activity(
            task=task,
            action="Reopened",
            performed_by=inspected_by,
            previous_status=previous_status,
            new_status="Assigned",
            description=(
                "Task reopened for corrective cleaning. "
                f"Instructions: {remarks}"
            ),
        )

    return {
        "task": task,
        "inspection": inspection,
        "result": result,
        "room_cleaning_status": room.cleaning_status,
        "requires_recleaning": not passed,
    }


# ==========================================
# INSPECTION HISTORY
# ==========================================

def get_inspection_history(task, user):

    require_housekeeping_access(user)

    return task.inspections.select_related(
        "inspected_by"
    ).order_by(
        "-inspected_at",
        "-id"
    )


# ==========================================
# TASK ACTIVITY HISTORY
# ==========================================

def get_task_activity_history(task, user):

    require_housekeeping_access(user)

    return task.activities.select_related(
        "performed_by"
    ).order_by(
        "-created_at",
        "-id"
    )


# ==========================================
# ROOM CLEANING HISTORY
# ==========================================

def get_room_cleaning_history(room, user):

    require_housekeeping_access(user)

    return HousekeepingTask.objects.filter(
        room=room
    ).select_related(
        "room",
        "booking",
        "assigned_to",
        "created_by",
        "assigned_by",
        "cleaned_by",
    ).prefetch_related(
        "inspections",
        "activities",
    ).order_by(
        "-created_at",
        "-id"
    )


# ==========================================
# TASK INSPECTION SUMMARY
# ==========================================

def get_task_inspection_summary(task, user):

    require_housekeeping_access(user)

    inspections = task.inspections.all()

    latest_inspection = inspections.order_by(
        "-inspected_at",
        "-id"
    ).first()

    return {

        "task_id": task.id,

        "task_reference": task.task_reference,

        "task_status": task.status,

        "inspection_count": inspections.count(),

        "passed_inspections": inspections.filter(
            result="Passed"
        ).count(),

        "failed_inspections": inspections.filter(
            result="Failed"
        ).count(),

        "latest_result": (
            latest_inspection.result
            if latest_inspection
            else None
        ),

        "latest_inspected_at": (
            latest_inspection.inspected_at
            if latest_inspection
            else None
        ),

        "latest_checklist_score": (
            latest_inspection.checklist_score
            if latest_inspection
            else None
        ),

        "latest_remarks": (
            latest_inspection.remarks
            if latest_inspection
            else ""
        ),

        "cleaning_duration_minutes": (
            task.cleaning_duration_minutes
        ),

        "completed_at": task.completed_at,

    }


# ==========================================
# ROOM INSPECTION STATISTICS
# ==========================================

def get_room_inspection_statistics(room, user):

    require_housekeeping_access(user)

    inspections = HousekeepingInspection.objects.filter(
        task__room=room
    )

    total = inspections.count()

    passed = inspections.filter(
        result="Passed"
    ).count()

    failed = inspections.filter(
        result="Failed"
    ).count()

    pass_rate = (
        round((passed / total) * 100, 2)
        if total
        else 0
    )

    completed_tasks = HousekeepingTask.objects.filter(
        room=room,
        status="Completed"
    )

    durations = [
        task.cleaning_duration_minutes
        for task in completed_tasks
        if task.cleaning_duration_minutes is not None
    ]

    average_duration = (
        round(sum(durations) / len(durations), 2)
        if durations
        else None
    )

    return {

        "room_id": room.id,

        "room_number": room.room_number,

        "cleaning_status": room.cleaning_status,

        "total_inspections": total,

        "passed_inspections": passed,

        "failed_inspections": failed,

        "inspection_pass_rate": pass_rate,

        "completed_cleaning_tasks": (
            completed_tasks.count()
        ),

        "average_cleaning_duration_minutes": (
            average_duration
        ),

    }


# ==========================================
# UPDATED AVAILABLE TASK ACTIONS
# ==========================================

def get_task_actions(task, user):

    actions = get_available_task_actions(
        task,
        user
    )

    if (
        task.status == "Awaiting Inspection"
        and has_role(user, "Administrator")
    ):

        actions.append("inspect")

    return actions