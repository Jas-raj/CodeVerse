from datetime import datetime, timedelta

from django.db import transaction
from django.utils import timezone
from django.core.exceptions import (
    ValidationError as DjangoValidationError
)

from rest_framework.exceptions import (
    ValidationError,
    PermissionDenied,
)

from accounts.permissions import has_role

from rooms.models import Room
from bookings.models import Booking
from employees.models import Employee

from .models import (
    HousekeepingTask,
    HousekeepingActivity,
)


# ==========================================
# CONSTANTS
# ==========================================

ACTIVE_STATUSES = HousekeepingTask.ACTIVE_STATUSES

VALID_TASK_TYPES = [
    choice[0]
    for choice in HousekeepingTask.TASK_TYPE_CHOICES
]

VALID_PRIORITIES = [
    choice[0]
    for choice in HousekeepingTask.PRIORITY_CHOICES
]

HOUSEKEEPING_DEPARTMENT = "Housekeeping"

MAX_NOTES_LENGTH = 2000


# ==========================================
# PERMISSION VALIDATION
# ==========================================

def require_administrator(user):

    if not has_role(user, "Administrator"):

        raise PermissionDenied(
            "Administrator access is required."
        )


def require_housekeeping_access(user):

    if not has_role(
        user,
        "Administrator",
        "Housekeeping"
    ):

        raise PermissionDenied(
            "Housekeeping or administrator "
            "access is required."
        )


# ==========================================
# TEXT VALIDATION
# ==========================================

def validate_text(
    value,
    field_name,
    required=False,
    max_length=MAX_NOTES_LENGTH
):

    if not isinstance(value, str):

        raise ValidationError({
            field_name: "Value must be text."
        })

    value = value.strip()

    if required and not value:

        raise ValidationError({
            field_name: "This field is required."
        })

    if len(value) > max_length:

        raise ValidationError({
            field_name: (
                f"Maximum {max_length} "
                "characters are allowed."
            )
        })

    return value


# ==========================================
# MODEL VALIDATION AND SAVE
# ==========================================

def save_task(task):

    try:

        task.full_clean()

    except DjangoValidationError as error:

        raise ValidationError(
            error.message_dict
        )

    task.save()

    return task


# ==========================================
# ACTIVITY HISTORY
# ==========================================

def record_activity(
    task,
    action,
    performed_by=None,
    previous_status="",
    new_status="",
    description=""
):

    activity = HousekeepingActivity(
        task=task,
        action=action,
        performed_by=performed_by,
        previous_status=previous_status,
        new_status=new_status,
        description=description,
    )

    try:

        activity.full_clean()

    except DjangoValidationError as error:

        raise ValidationError(
            error.message_dict
        )

    activity.save()

    return activity


# ==========================================
# LOCK ROOM AND HOUSEKEEPING TASK
# ==========================================

def get_locked_task(task):

    existing = HousekeepingTask.objects.get(
        pk=task.pk
    )

    # Consistent lock order:
    # Room -> Housekeeping Task

    room = Room.objects.select_for_update().get(
        pk=existing.room_id
    )

    task = (
        HousekeepingTask.objects
        .select_for_update()
        .get(pk=existing.pk)
    )

    return task, room


# ==========================================
# GET ACTIVE TASK
# ==========================================

def get_active_task(room):

    return HousekeepingTask.objects.filter(
        room=room,
        status__in=ACTIVE_STATUSES
    ).first()


# ==========================================
# VALIDATE ROOM FOR CLEANING
# ==========================================

def validate_room_for_cleaning(room):

    if room.availability == "Occupied":

        raise ValidationError({
            "room": (
                "Cannot clean an occupied room."
            )
        })

    if room.availability == "Maintenance":

        raise ValidationError({
            "room": (
                "Cannot clean a room "
                "under maintenance."
            )
        })

    if Booking.objects.filter(
        room=room,
        status="Checked In"
    ).exists():

        raise ValidationError({
            "room": (
                "The room has an active "
                "checked-in guest."
            )
        })


# ==========================================
# VALIDATE TASK DETAILS
# ==========================================

def validate_task_details(
    task_type,
    priority,
    instructions,
    due_at
):

    if task_type not in VALID_TASK_TYPES:

        raise ValidationError({
            "task_type": (
                "Invalid cleaning task type."
            )
        })

    if priority not in VALID_PRIORITIES:

        raise ValidationError({
            "priority": "Invalid task priority."
        })

    validate_text(
        instructions,
        "instructions"
    )

    if due_at is not None:

        if not isinstance(due_at, datetime):

            raise ValidationError({
                "due_at": "Invalid due date."
            })

        if timezone.is_naive(due_at):

            raise ValidationError({
                "due_at": (
                    "Due date must include "
                    "timezone information."
                )
            })

        if due_at <= timezone.now():

            raise ValidationError({
                "due_at": (
                    "Due date must be in the future."
                )
            })


# ==========================================
# MARK ROOM DIRTY
# ==========================================

def mark_room_dirty(room):

    if room.cleaning_status != "Dirty":

        room.cleaning_status = "Dirty"

        room.save(
            update_fields=["cleaning_status"]
        )

    return room


# ==========================================
# INTERNAL TASK CREATION
# ==========================================

def _create_task(
    room,
    task_type,
    priority,
    created_by,
    booking=None,
    instructions="",
    due_at=None
):

    validate_room_for_cleaning(room)

    validate_task_details(
        task_type,
        priority,
        instructions,
        due_at
    )

    active_task = get_active_task(room)

    if active_task:

        raise ValidationError({
            "room": (
                "An active housekeeping task "
                "already exists for this room."
            ),
            "existing_task_id": active_task.id,
        })

    task = HousekeepingTask(
        room=room,
        booking=booking,
        task_type=task_type,
        priority=priority,
        status="Pending",
        created_by=created_by,
        instructions=instructions.strip(),
        due_at=due_at,
    )

    save_task(task)

    mark_room_dirty(room)

    record_activity(
        task=task,
        action="Created",
        performed_by=created_by,
        new_status="Pending",
        description=(
            f"{task_type} task created "
            f"for room {room.room_number}."
        )
    )

    return task


# ==========================================
# MANUAL HOUSEKEEPING TASK
# ==========================================

@transaction.atomic
def create_manual_task(
    room,
    created_by,
    task_type="Routine Cleaning",
    priority="Normal",
    instructions="",
    due_at=None
):

    require_administrator(created_by)

    if task_type == "Checkout Cleaning":

        raise ValidationError({
            "task_type": (
                "Checkout cleaning tasks "
                "are created automatically."
            )
        })

    room = Room.objects.select_for_update().get(
        pk=room.pk
    )

    return _create_task(
        room=room,
        task_type=task_type,
        priority=priority,
        created_by=created_by,
        instructions=instructions,
        due_at=due_at,
    )


# ==========================================
# CHECKOUT CLEANING SCHEDULE
# ==========================================

def get_checkout_cleaning_schedule(room):

    now = timezone.now()

    next_booking = Booking.objects.filter(
        room=room,
        status="Reserved",
        check_out__gt=now
    ).order_by(
        "check_in",
        "id"
    ).first()

    default_due_at = now + timedelta(hours=2)

    if next_booking is None:

        return "High", default_due_at

    if next_booking.check_in <= (
        now + timedelta(hours=2)
    ):

        due_at = max(
            now + timedelta(minutes=5),
            next_booking.check_in
        )

        return "Urgent", due_at

    return "High", default_due_at


# ==========================================
# AUTOMATIC CHECKOUT CLEANING
# ==========================================

@transaction.atomic
def create_checkout_cleaning_task(
    booking,
    created_by
):

    if not has_role(
        created_by,
        "Administrator",
        "Receptionist"
    ):

        raise PermissionDenied(
            "You cannot initiate checkout cleaning."
        )

    room = Room.objects.select_for_update().get(
        pk=booking.room_id
    )

    booking = Booking.objects.select_for_update().get(
        pk=booking.pk
    )

    if booking.status != "Checked Out":

        raise ValidationError({
            "booking": (
                "Checkout cleaning requires "
                "a checked-out booking."
            )
        })

    existing_task = HousekeepingTask.objects.filter(
        booking=booking,
        task_type="Checkout Cleaning"
    ).exclude(
        status="Cancelled"
    ).first()

    if existing_task:

        return existing_task

    priority, due_at = (
        get_checkout_cleaning_schedule(room)
    )

    return _create_task(
        room=room,
        booking=booking,
        task_type="Checkout Cleaning",
        priority=priority,
        created_by=created_by,
        instructions=(
            f"Prepare room {room.room_number} "
            f"after checkout of booking #{booking.id}. "
            "Replace used linen, sanitize the bathroom, "
            "remove waste and replenish amenities."
        ),
        due_at=due_at,
    )


# ==========================================
# GET ELIGIBLE HOUSEKEEPING EMPLOYEES
# ==========================================

def get_housekeeping_employees():

    return Employee.objects.filter(
        department__name__iexact=
            HOUSEKEEPING_DEPARTMENT
    ).select_related(
        "department"
    ).order_by(
        "name",
        "id"
    )


# ==========================================
# VALIDATE EMPLOYEE ELIGIBILITY
# ==========================================

def validate_housekeeping_employee(employee):

    if employee is None:

        raise ValidationError({
            "assigned_to": (
                "An employee must be selected."
            )
        })

    if not get_housekeeping_employees().filter(
        pk=employee.pk
    ).exists():

        raise ValidationError({
            "assigned_to": (
                "Only employees belonging to the "
                "Housekeeping department can be assigned."
            )
        })

    if get_employee_workload(employee)["is_busy"]:

        raise ValidationError({
            "assigned_to": (
                "This employee is already assigned "
                "to an active cleaning task."
            )
        })

    return employee


# ==========================================
# EMPLOYEE WORKLOAD
# ==========================================

def get_employee_workload(employee):

    active_tasks = HousekeepingTask.objects.filter(
        assigned_to=employee,
        status__in=ACTIVE_STATUSES
    )

    return {

        "employee_id": employee.id,

        "employee_name": employee.name,

        "assigned_tasks": active_tasks.filter(
            status="Assigned"
        ).count(),

        "in_progress_tasks": active_tasks.filter(
            status="In Progress"
        ).count(),

        "awaiting_inspection_tasks": (
            active_tasks.filter(
                status="Awaiting Inspection"
            ).count()
        ),

        "total_active_tasks": (
            active_tasks.count()
        ),

        "completed_tasks": (
            HousekeepingTask.objects.filter(
                assigned_to=employee,
                status="Completed"
            ).count()
        ),

        "is_busy": active_tasks.filter(
            status="In Progress"
        ).exists(),

    }


# ==========================================
# ASSIGN OR REASSIGN TASK
# ==========================================

@transaction.atomic
def assign_task(
    task,
    employee,
    assigned_by
):

    require_administrator(assigned_by)

    task, room = get_locked_task(task)

    if task.status not in [
        "Pending",
        "Assigned"
    ]:

        raise ValidationError({
            "status": (
                "Only pending or assigned tasks "
                "can be assigned or reassigned."
            )
        })

    validate_room_for_cleaning(room)

    employee = (
        Employee.objects
        .select_for_update()
        .get(pk=employee.pk)
    ) if employee is not None else None

    validate_housekeeping_employee(employee)

    if task.assigned_to_id == employee.id:

        raise ValidationError({
            "assigned_to": (
                "This employee is already "
                "assigned to the task."
            )
        })

    previous_status = task.status

    previous_employee = task.assigned_to

    is_reassignment = (
        previous_employee is not None
    )

    task.assigned_to = employee

    task.assigned_by = assigned_by

    task.assigned_at = timezone.now()

    task.status = "Assigned"

    save_task(task)

    mark_room_dirty(room)

    if is_reassignment:

        action = "Reassigned"

        description = (
            f"Task reassigned from "
            f"{previous_employee.name} "
            f"to {employee.name}."
        )

    else:

        action = "Assigned"

        description = (
            f"Task assigned to {employee.name}."
        )

    record_activity(
        task=task,
        action=action,
        performed_by=assigned_by,
        previous_status=previous_status,
        new_status=task.status,
        description=description,
    )

    return task


# ==========================================
# START CLEANING
# ==========================================

@transaction.atomic
def start_cleaning(
    task,
    performed_by
):

    require_housekeeping_access(performed_by)

    task, room = get_locked_task(task)

    if task.status != "Assigned":

        raise ValidationError({
            "status": (
                "Only assigned tasks "
                "can be started."
            )
        })

    if not task.assigned_to_id:

        raise ValidationError({
            "assigned_to": (
                "Assign an employee before "
                "starting cleaning."
            )
        })

    validate_room_for_cleaning(room)

    employee = (
        Employee.objects
        .select_for_update()
        .get(pk=task.assigned_to_id)
    )

    validate_housekeeping_employee(employee)

    # An employee may have multiple queued
    # tasks, but only one In Progress task.

    if HousekeepingTask.objects.filter(
        assigned_to=employee,
        status="In Progress"
    ).exclude(
        pk=task.pk
    ).exists():

        raise ValidationError({
            "assigned_to": (
                "The assigned employee is "
                "already cleaning another room."
            )
        })

    previous_status = task.status

    task.status = "In Progress"

    task.started_at = timezone.now()

    save_task(task)

    mark_room_dirty(room)

    record_activity(
        task=task,
        action="Started",
        performed_by=performed_by,
        previous_status=previous_status,
        new_status=task.status,
        description=(
            f"Cleaning started for "
            f"room {room.room_number}."
        )
    )

    return task


# ==========================================
# COMPLETE CLEANING
# ==========================================

@transaction.atomic
def complete_cleaning(
    task,
    performed_by,
    cleaning_notes=""
):

    require_housekeeping_access(performed_by)

    cleaning_notes = validate_text(
        cleaning_notes,
        "cleaning_notes"
    )

    task, room = get_locked_task(task)

    if task.status != "In Progress":

        raise ValidationError({
            "status": (
                "Only tasks currently in progress "
                "can complete cleaning."
            )
        })

    validate_room_for_cleaning(room)

    if not task.started_at:

        raise ValidationError({
            "started_at": (
                "Cleaning start time is missing."
            )
        })

    previous_status = task.status

    task.status = "Awaiting Inspection"

    task.cleaned_at = timezone.now()

    task.cleaned_by = performed_by

    task.cleaning_notes = cleaning_notes

    save_task(task)

    # IMPORTANT:
    # Keep the room Dirty until an inspection
    # has been successfully completed.

    mark_room_dirty(room)

    duration = task.cleaning_duration_minutes

    record_activity(
        task=task,
        action="Cleaning Completed",
        performed_by=performed_by,
        previous_status=previous_status,
        new_status=task.status,
        description=(
            f"Cleaning completed in "
            f"{duration} minutes. "
            "Room is awaiting quality inspection."
        )
    )

    return task


# ==========================================
# UPDATE TASK PRIORITY
# ==========================================

@transaction.atomic
def update_task_priority(
    task,
    priority,
    performed_by
):

    require_administrator(performed_by)

    if priority not in VALID_PRIORITIES:

        raise ValidationError({
            "priority": "Invalid task priority."
        })

    task, room = get_locked_task(task)

    if not task.is_active:

        raise ValidationError({
            "status": (
                "Priority can only be changed "
                "for active tasks."
            )
        })

    if task.priority == priority:

        raise ValidationError({
            "priority": (
                "The task already has this priority."
            )
        })

    previous_priority = task.priority

    task.priority = priority

    save_task(task)

    record_activity(
        task=task,
        action="Priority Updated",
        performed_by=performed_by,
        previous_status=task.status,
        new_status=task.status,
        description=(
            f"Priority changed from "
            f"{previous_priority} to {priority}."
        )
    )

    return task


# ==========================================
# ADD TASK NOTE
# ==========================================

@transaction.atomic
def add_task_note(
    task,
    note,
    performed_by
):

    require_housekeeping_access(performed_by)

    note = validate_text(
        note,
        "note",
        required=True
    )

    task, room = get_locked_task(task)

    if not task.is_active:

        raise ValidationError({
            "status": (
                "Notes can only be added "
                "to active tasks."
            )
        })

    activity = record_activity(
        task=task,
        action="Note Added",
        performed_by=performed_by,
        previous_status=task.status,
        new_status=task.status,
        description=note,
    )

    return activity


# ==========================================
# CANCEL HOUSEKEEPING TASK
# ==========================================

@transaction.atomic
def cancel_task(
    task,
    reason,
    performed_by
):

    require_administrator(performed_by)

    reason = validate_text(
        reason,
        "reason",
        required=True
    )

    task, room = get_locked_task(task)

    if task.status not in [
        "Pending",
        "Assigned"
    ]:

        raise ValidationError({
            "status": (
                "Only pending or assigned tasks "
                "can be cancelled."
            )
        })

    # Checkout cleaning is mandatory.
    # It cannot be cancelled through
    # the normal task lifecycle.

    if task.task_type == "Checkout Cleaning":

        raise ValidationError({
            "task_type": (
                "Mandatory checkout cleaning "
                "tasks cannot be cancelled."
            )
        })

    previous_status = task.status

    task.status = "Cancelled"

    task.cancellation_reason = reason

    task.cancelled_at = timezone.now()

    save_task(task)

    # Cancellation does not mean the room
    # has been cleaned.

    mark_room_dirty(room)

    record_activity(
        task=task,
        action="Cancelled",
        performed_by=performed_by,
        previous_status=previous_status,
        new_status=task.status,
        description=reason,
    )

    return task


# ==========================================
# AVAILABLE TASK ACTIONS
# ==========================================

def get_available_task_actions(
    task,
    user
):

    actions = []

    is_admin = has_role(
        user,
        "Administrator"
    )

    can_clean = has_role(
        user,
        "Administrator",
        "Housekeeping"
    )

    if not task.is_active:

        return actions

    if is_admin:

        if task.status == "Pending":

            actions.append("assign")

        if task.status == "Assigned":

            actions.append("reassign")

        if (
            task.status in ["Pending", "Assigned"]
            and task.task_type != "Checkout Cleaning"
        ):

            actions.append("cancel")

        actions.append("update_priority")

    if can_clean:

        if task.status == "Assigned":

            actions.append("start")

        if task.status == "In Progress":

            actions.append("complete_cleaning")

        actions.append("add_note")

    return actions


# ==========================================
# ROOM HOUSEKEEPING SUMMARY
# ==========================================

def get_room_housekeeping_summary(room):

    active_task = get_active_task(room)

    completed_tasks = (
        HousekeepingTask.objects.filter(
            room=room,
            status="Completed"
        )
    )

    last_completed_task = (
        completed_tasks.order_by(
            "-completed_at",
            "-id"
        ).first()
    )

    return {

        "room_id": room.id,

        "room_number": room.room_number,

        "availability": room.availability,

        "cleaning_status": room.cleaning_status,

        "has_active_task": (
            active_task is not None
        ),

        "active_task_id": (
            active_task.id
            if active_task
            else None
        ),

        "active_task_status": (
            active_task.status
            if active_task
            else None
        ),

        "active_task_priority": (
            active_task.priority
            if active_task
            else None
        ),

        "completed_task_count": (
            completed_tasks.count()
        ),

        "last_cleaned_at": (
            last_completed_task.completed_at
            if last_completed_task
            else None
        ),

    }


# ==========================================
# OVERDUE HOUSEKEEPING TASKS
# ==========================================

def get_overdue_tasks():

    return HousekeepingTask.objects.filter(
        status__in=ACTIVE_STATUSES,
        due_at__lt=timezone.now()
    ).select_related(
        "room",
        "booking",
        "assigned_to"
    ).order_by(
        "due_at",
        "id"
    )


# ==========================================
# HOUSEKEEPING DASHBOARD SUMMARY
# ==========================================

def get_housekeeping_summary():

    tasks = HousekeepingTask.objects.all()

    return {

        "total_tasks": tasks.count(),

        "pending_tasks": tasks.filter(
            status="Pending"
        ).count(),

        "assigned_tasks": tasks.filter(
            status="Assigned"
        ).count(),

        "in_progress_tasks": tasks.filter(
            status="In Progress"
        ).count(),

        "awaiting_inspection_tasks": tasks.filter(
            status="Awaiting Inspection"
        ).count(),

        "completed_tasks": tasks.filter(
            status="Completed"
        ).count(),

        "cancelled_tasks": tasks.filter(
            status="Cancelled"
        ).count(),

        "active_tasks": tasks.filter(
            status__in=ACTIVE_STATUSES
        ).count(),

        "urgent_tasks": tasks.filter(
            status__in=ACTIVE_STATUSES,
            priority="Urgent"
        ).count(),

        "overdue_tasks": (
            get_overdue_tasks().count()
        ),

        "clean_rooms": Room.objects.filter(
            cleaning_status="Clean"
        ).count(),

        "dirty_rooms": Room.objects.filter(
            cleaning_status="Dirty"
        ).count(),

        "housekeeping_employees": (
            get_housekeeping_employees().count()
        ),

    }