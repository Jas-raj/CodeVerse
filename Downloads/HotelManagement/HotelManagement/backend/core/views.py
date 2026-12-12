from django.http import JsonResponse
from django.db.models import Sum

from rest_framework.decorators import (
    api_view,
    permission_classes,
)

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from accounts.permissions import has_role

from rooms.models import Room
from customers.models import Customer
from bookings.models import Booking
from employees.models import Employee
from drivers.models import Driver

from bookings.services import get_all_overdue_bookings


# ==========================================
# HOME API
# ==========================================

def home(request):

    return JsonResponse({
        "message": "GrandStay Hotel Management API",
        "status": "Running"
    })


# ==========================================
# DASHBOARD API
# ==========================================

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def dashboard(request):

    user = request.user

    # Identify user role

    admin = has_role(
        user,
        "Administrator"
    )

    receptionist = has_role(
        user,
        "Receptionist"
    )

    housekeeping = has_role(
        user,
        "Housekeeping"
    )

    # Reject unauthorized users

    if not (
        admin
        or receptionist
        or housekeeping
    ):

        return Response(
            {
                "detail":
                    "No authorized role assigned."
            },
            status=status.HTTP_403_FORBIDDEN
        )


    # ======================================
    # COMMON DASHBOARD STATISTICS
    # ======================================

    total_rooms = Room.objects.count()

    occupied_rooms = Room.objects.filter(
        availability="Occupied"
    ).count()

    data = {

        "role": (
            "Administrator"
            if admin
            else "Receptionist"
            if receptionist
            else "Housekeeping"
        ),

        "total_rooms": total_rooms,

        "available_rooms": Room.objects.filter(
            availability="Available"
        ).count(),

        "occupied_rooms": occupied_rooms,

        "maintenance_rooms": Room.objects.filter(
            availability="Maintenance"
        ).count(),

        "occupancy_rate": (
            round(
                occupied_rooms / total_rooms * 100,
                2
            )
            if total_rooms
            else 0
        ),
    }


    # ======================================
    # ADMINISTRATOR AND RECEPTIONIST
    # ======================================

    if admin or receptionist:

        data.update({

            "total_customers":
                Customer.objects.count(),

            "total_bookings":
                Booking.objects.count(),

            "active_bookings":
                Booking.objects.filter(
                    status="Checked In"
                ).count(),

            "reserved_bookings":
                Booking.objects.filter(
                    status="Reserved"
                ).count(),

            "available_drivers":
                Driver.objects.filter(
                    status="Available"
                ).count(),

            "overdue_bookings":
                get_all_overdue_bookings().count(),
        })


    # ======================================
    # ADMINISTRATOR AND HOUSEKEEPING
    # ======================================

    if admin or housekeeping:

        data.update({

            "clean_rooms":
                Room.objects.filter(
                    cleaning_status="Clean"
                ).count(),

            "dirty_rooms":
                Room.objects.filter(
                    cleaning_status="Dirty"
                ).count(),
        })


    # ======================================
    # ADMINISTRATOR ONLY
    # ======================================

    if admin:

        data.update({

            "total_employees":
                Employee.objects.count(),

            "completed_booking_value":
                Booking.objects.filter(
                    status="Checked Out"
                ).aggregate(
                    total=Sum("total_amount")
                )["total"] or 0,
        })


    return Response(data)