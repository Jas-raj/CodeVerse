from decimal import Decimal
from math import ceil

from django.utils import timezone
from rest_framework.exceptions import ValidationError

from rooms.models import Room
from .models import Booking


ACTIVE_BOOKING_STATUSES = ["Reserved", "Checked In"]


# ==========================================
# VALIDATE BOOKING DATES
# ==========================================

def validate_booking_dates(check_in, check_out):

    if check_out <= check_in:
        raise ValidationError({
            "check_out": "Check-out must be after check-in."
        })

    if check_out <= timezone.now():
        raise ValidationError({
            "check_out": "Check-out must be in the future."
        })


# ==========================================
# CALCULATE NIGHTS
# ==========================================

def calculate_nights(check_in, check_out):

    return max(
        1,
        ceil((check_out - check_in).total_seconds() / 86400)
    )


# ==========================================
# CALCULATE BOOKING AMOUNT
# ==========================================

def calculate_booking_amount(room, check_in, check_out):

    total = (
        Decimal(str(room.price)) *
        calculate_nights(check_in, check_out)
    ).quantize(Decimal("0.01"))

    if total < 0:
        raise ValidationError({
            "total_amount": "Booking amount cannot be negative."
        })

    if total > Decimal("9999999999.99"):
        raise ValidationError({
            "total_amount": "Booking amount exceeds the allowed limit."
        })

    return total


# ==========================================
# CHECK CONFLICTING BOOKINGS
# ==========================================

def get_conflicting_bookings(
    room,
    check_in,
    check_out,
    exclude_booking_id=None
):

    bookings = Booking.objects.filter(
        room=room,
        status__in=ACTIVE_BOOKING_STATUSES,
        check_in__lt=check_out,
        check_out__gt=check_in
    )

    if exclude_booking_id is not None:
        bookings = bookings.exclude(id=exclude_booking_id)

    return bookings


# ==========================================
# CHECK OVERDUE BOOKINGS FOR A ROOM
# ==========================================

def get_overdue_bookings(room, exclude_booking_id=None):

    bookings = Booking.objects.filter(
        room=room,
        status="Checked In",
        check_out__lte=timezone.now()
    )

    if exclude_booking_id is not None:
        bookings = bookings.exclude(id=exclude_booking_id)

    return bookings


# ==========================================
# VALIDATE ROOM AVAILABILITY
# ==========================================

def validate_room_availability(
    room,
    check_in,
    check_out,
    exclude_booking_id=None
):

    validate_booking_dates(check_in, check_out)

    if room.availability == "Maintenance":
        raise ValidationError({
            "room": "This room is currently under maintenance."
        })

    if get_overdue_bookings(
        room,
        exclude_booking_id
    ).exists():

        raise ValidationError({
            "room": "This room has an overdue guest who has not checked out."
        })

    if get_conflicting_bookings(
        room,
        check_in,
        check_out,
        exclude_booking_id
    ).exists():

        raise ValidationError({
            "room": "This room is already booked for the selected date range."
        })


# ==========================================
# VALIDATE DEPOSIT
# ==========================================

def validate_deposit(deposit, total_amount):

    deposit = Decimal(str(deposit))

    if deposit < 0:
        raise ValidationError({
            "deposit": "Deposit cannot be negative."
        })

    if deposit > total_amount:
        raise ValidationError({
            "deposit": "Deposit cannot exceed the total booking amount."
        })


# ==========================================
# SEARCH AVAILABLE ROOMS
# ==========================================

def get_available_rooms(
    check_in,
    check_out,
    room_type=None,
    min_price=None,
    max_price=None
):

    validate_booking_dates(check_in, check_out)

    conflicting = Booking.objects.filter(
        status__in=ACTIVE_BOOKING_STATUSES,
        check_in__lt=check_out,
        check_out__gt=check_in
    ).values_list("room_id", flat=True)

    overdue = get_all_overdue_bookings().order_by().values_list(
        "room_id",
        flat=True
    )

    rooms = Room.objects.exclude(
        availability="Maintenance"
    ).exclude(
        id__in=conflicting
    ).exclude(
        id__in=overdue
    )

    if room_type:
        rooms = rooms.filter(room_type=room_type)

    if min_price is not None:
        rooms = rooms.filter(price__gte=min_price)

    if max_price is not None:
        rooms = rooms.filter(price__lte=max_price)

    return rooms.order_by("price", "room_number")


# ==========================================
# GET ALL OVERDUE BOOKINGS
# ==========================================

def get_all_overdue_bookings(now=None):

    if now is None:
        now = timezone.now()

    return Booking.objects.filter(
        status="Checked In",
        check_out__lte=now
    ).select_related(
        "customer",
        "room"
    ).order_by("check_out")


# ==========================================
# CALCULATE OVERDUE DURATION
# ==========================================

def calculate_overdue_duration(booking, now=None):

    if now is None:
        now = timezone.now()

    overdue = (
        booking.status == "Checked In"
        and booking.check_out <= now
    )

    total_minutes = (
        max(
            0,
            int((now - booking.check_out).total_seconds() / 60)
        )
        if overdue else 0
    )

    hours, minutes = divmod(total_minutes, 60)

    return {
        "is_overdue": overdue,
        "overdue_hours": hours,
        "overdue_minutes": total_minutes,
        "overdue_duration": f"{hours}h {minutes}m",
    }