from django.utils import timezone

from rest_framework.exceptions import ValidationError

from bookings.models import Booking

from housekeeping.models import HousekeepingTask


# ==========================================
# CHECKED-IN BOOKING
# ==========================================

def has_checked_in_booking(room):

    return Booking.objects.filter(
        room=room,
        status="Checked In"
    ).exists()


# ==========================================
# ACTIVE HOUSEKEEPING TASK
# ==========================================

def has_active_housekeeping_task(room):

    return HousekeepingTask.objects.filter(
        room=room,
        status__in=HousekeepingTask.ACTIVE_STATUSES
    ).exists()


# ==========================================
# FUTURE RESERVATIONS
# ==========================================

def has_future_reservation(room):

    return Booking.objects.filter(
        room=room,
        status="Reserved",
        check_out__gt=timezone.now()
    ).exists()


# ==========================================
# ROOM CREATION VALIDATION
# ==========================================

def validate_room_creation(data):

    if data.get("availability") == "Occupied":

        raise ValidationError({
            "availability": (
                "A new room cannot be created "
                "with Occupied status."
            )
        })


# ==========================================
# ROOM AVAILABILITY VALIDATION
# ==========================================

def validate_room_availability_update(
    room,
    new_availability
):

    if new_availability == room.availability:
        return

    if has_checked_in_booking(room):

        raise ValidationError({
            "availability": (
                "The room has a checked-in guest. "
                "Complete checkout first."
            )
        })

    if new_availability == "Occupied":

        raise ValidationError({
            "availability": (
                "Room occupation must be handled "
                "through guest check-in."
            )
        })

    if room.availability == "Occupied":

        raise ValidationError({
            "availability": (
                "Occupied rooms must be released "
                "through guest checkout."
            )
        })

    if new_availability == "Maintenance":

        if has_future_reservation(room):

            raise ValidationError({
                "availability": (
                    "The room has an active reservation."
                )
            })

        if has_active_housekeeping_task(room):

            raise ValidationError({
                "availability": (
                    "Complete the active housekeeping "
                    "task before placing this room "
                    "under maintenance."
                )
            })


# ==========================================
# CLEANING STATUS VALIDATION
# ==========================================

def validate_room_cleaning_update(
    room,
    new_cleaning_status
):

    if new_cleaning_status == "Clean":

        if has_active_housekeeping_task(room):

            raise ValidationError({
                "cleaning_status": (
                    "An active housekeeping task exists. "
                    "Complete cleaning and pass inspection."
                )
            })

    if new_cleaning_status == room.cleaning_status:
        return

    if (
        room.availability == "Occupied"
        or has_checked_in_booking(room)
    ):

        raise ValidationError({
            "cleaning_status": (
                "Cleaning status cannot be changed "
                "while the room is occupied."
            )
        })


# ==========================================
# ROOM UPDATE VALIDATION
# ==========================================

def validate_room_update(room, data):

    new_availability = data.get(
        "availability",
        room.availability
    )

    validate_room_availability_update(
        room,
        new_availability
    )

    if "cleaning_status" in data:

        validate_room_cleaning_update(
            room,
            data["cleaning_status"]
        )


# ==========================================
# ROOM DELETION VALIDATION
# ==========================================

def validate_room_deletion(room):

    if room.availability == "Occupied":

        raise ValidationError({
            "error": (
                "An occupied room cannot be deleted."
            )
        })

    if Booking.objects.filter(room=room).exists():

        raise ValidationError({
            "error": (
                "Rooms with booking history "
                "cannot be deleted."
            )
        })

    if HousekeepingTask.objects.filter(
        room=room
    ).exists():

        raise ValidationError({
            "error": (
                "Rooms with housekeeping history "
                "cannot be deleted."
            )
        })