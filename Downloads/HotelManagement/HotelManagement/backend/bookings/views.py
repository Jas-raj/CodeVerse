from decimal import Decimal

from django.db import transaction
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import (
    mixins,
    viewsets,
    status,
)

from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError

from accounts.permissions import IsReceptionistOrAdmin

from rooms.models import Room

from payments.serializers import (
    PaymentCreateSerializer,
    PaymentSerializer,
)

from payments.services import (
    record_payment,
    validate_ledger_consistency,
)

from housekeeping.services import (
    create_checkout_cleaning_task,
    get_active_task,
)

from .models import Booking

from .serializers import (
    BookingSerializer,
    RoomAvailabilitySearchSerializer,
    AvailableRoomSerializer,
    BookingRescheduleSerializer,
)

from .services import (
    validate_booking_dates,
    calculate_nights,
    calculate_booking_amount,
    validate_room_availability,
    validate_deposit,
    get_available_rooms,
    get_all_overdue_bookings,
)

from .invoice import generate_invoice


# ==========================================
# BOOKING VIEWSET
# ==========================================

class BookingViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet
):

    queryset = Booking.objects.select_related(
        "customer",
        "room"
    ).order_by(
        "-created_at",
        "-id"
    )

    serializer_class = BookingSerializer

    permission_classes = [
        IsReceptionistOrAdmin
    ]

    filterset_fields = [
        "status",
        "room",
        "customer",
    ]

    search_fields = [
        "customer__name",
        "room__room_number",
    ]

    ordering_fields = [
        "check_in",
        "check_out",
        "total_amount",
        "created_at",
    ]


    # ======================================
    # CREATE BOOKING
    # ======================================

    @transaction.atomic
    def perform_create(self, serializer):

        data = serializer.validated_data

        room = get_object_or_404(
            Room.objects.select_for_update(),
            pk=data["room"].pk
        )

        check_in = data["check_in"]

        check_out = data["check_out"]

        initial_deposit = data.get(
            "deposit",
            Decimal("0.00")
        )

        payment_method = data.pop(
            "payment_method",
            "Unknown"
        )

        external_reference = data.pop(
            "external_reference",
            ""
        )

        payment_notes = data.pop(
            "payment_notes",
            ""
        )

        validate_booking_dates(
            check_in,
            check_out
        )

        validate_room_availability(
            room,
            check_in,
            check_out
        )

        total_amount = calculate_booking_amount(
            room,
            check_in,
            check_out
        )

        validate_deposit(
            initial_deposit,
            total_amount
        )

        booking = serializer.save(
            room=room,
            total_amount=total_amount,
            deposit=Decimal("0.00"),
            status="Reserved"
        )

        if initial_deposit > Decimal("0.00"):

            record_payment(
                booking=booking,
                amount=initial_deposit,
                payment_method=payment_method,
                external_reference=external_reference,
                notes=(
                    payment_notes
                    or "Initial booking deposit"
                ),
                recorded_by=self.request.user,
            )

        booking.refresh_from_db()


    # ======================================
    # LOCK ROOM AND BOOKING
    # ======================================

    def get_locked_booking(self):

        existing = self.get_object()

        room = get_object_or_404(
            Room.objects.select_for_update(),
            pk=existing.room_id
        )

        booking = get_object_or_404(
            Booking.objects.select_for_update(),
            pk=existing.pk
        )

        self.check_object_permissions(
            self.request,
            booking
        )

        return booking, room


    # ======================================
    # CHECK IN
    # ======================================

    @action(
        detail=True,
        methods=["post"],
        url_path="check-in"
    )
    @transaction.atomic
    def check_in(self, request, pk=None):

        booking, room = self.get_locked_booking()

        if booking.status != "Reserved":

            raise ValidationError({
                "error": (
                    "Only reserved bookings "
                    "can be checked in."
                )
            })

        now = timezone.now()

        if now < booking.check_in:

            raise ValidationError({
                "error": (
                    "The scheduled check-in time "
                    "has not arrived."
                )
            })

        if now >= booking.check_out:

            raise ValidationError({
                "error": (
                    "The scheduled booking period "
                    "has expired."
                )
            })

        if room.availability != "Available":

            raise ValidationError({
                "error": "The room is not available."
            })

        if room.cleaning_status != "Clean":

            raise ValidationError({
                "error": (
                    "The room must be cleaned "
                    "before check-in."
                )
            })

        # NEW:
        # Prevent check-in while a housekeeping
        # task remains active.

        active_task = get_active_task(room)

        if active_task:

            raise ValidationError({
                "error": (
                    "The room has an unfinished "
                    "housekeeping task."
                ),
                "housekeeping_task_id": active_task.id,
                "housekeeping_status": active_task.status,
            })

        if Booking.objects.filter(
            room=room,
            status="Checked In"
        ).exclude(
            pk=booking.pk
        ).exists():

            raise ValidationError({
                "error": (
                    "Another guest is already "
                    "checked into this room."
                )
            })

        booking.status = "Checked In"

        booking.actual_check_in = now

        booking.save(
            update_fields=[
                "status",
                "actual_check_in",
            ]
        )

        room.availability = "Occupied"

        room.save(
            update_fields=["availability"]
        )

        return Response(
            self.get_serializer(booking).data,
            status=status.HTTP_200_OK
        )


    # ======================================
    # RECORD ADDITIONAL PAYMENT
    # ======================================

    @action(
        detail=True,
        methods=["post"],
        url_path="payment"
    )
    @transaction.atomic
    def payment(self, request, pk=None):

        serializer = PaymentCreateSerializer(
            data=request.data
        )

        serializer.is_valid(
            raise_exception=True
        )

        booking, room = self.get_locked_booking()

        data = serializer.validated_data

        payment = record_payment(
            booking=booking,
            amount=data["amount"],
            payment_method=data.get(
                "payment_method",
                "Unknown"
            ),
            external_reference=data.get(
                "external_reference",
                ""
            ),
            notes=data.get(
                "notes",
                ""
            ),
            recorded_by=request.user,
        )

        booking.refresh_from_db()

        response_data = dict(
            self.get_serializer(booking).data
        )

        response_data["payment_transaction"] = (
            PaymentSerializer(payment).data
        )

        return Response(
            response_data,
            status=status.HTTP_200_OK
        )


    # ======================================
    # CHECK OUT
    # ======================================

    @action(
        detail=True,
        methods=["post"],
        url_path="check-out"
    )
    @transaction.atomic
    def check_out(self, request, pk=None):

        booking, room = self.get_locked_booking()

        if booking.status != "Checked In":

            raise ValidationError({
                "error": (
                    "Only checked-in bookings "
                    "can be checked out."
                )
            })

        validate_ledger_consistency(booking)

        if booking.balance != Decimal("0.00"):

            raise ValidationError({
                "error": (
                    "Complete all outstanding payments "
                    "before checkout."
                ),
                "balance": str(booking.balance),
            })

        if Booking.objects.filter(
            room=room,
            status="Checked In"
        ).exclude(
            pk=booking.pk
        ).exists():

            raise ValidationError({
                "error": (
                    "Another checked-in booking "
                    "exists for this room."
                )
            })

        # Prevent inconsistent housekeeping states.

        if get_active_task(room):

            raise ValidationError({
                "error": (
                    "An unexpected active housekeeping "
                    "task exists for this occupied room. "
                    "Contact an administrator."
                )
            })

        # Complete booking checkout.

        booking.status = "Checked Out"

        booking.actual_check_out = timezone.now()

        booking.save(
            update_fields=[
                "status",
                "actual_check_out",
            ]
        )

        # Release the room but mark it Dirty.

        room.availability = "Available"

        room.cleaning_status = "Dirty"

        room.save(
            update_fields=[
                "availability",
                "cleaning_status",
            ]
        )

        # NEW:
        # Automatically create the housekeeping task.

        housekeeping_task = (
            create_checkout_cleaning_task(
                booking=booking,
                created_by=request.user,
            )
        )

        response_data = dict(
            self.get_serializer(booking).data
        )

        response_data["housekeeping_task"] = {

            "id": housekeeping_task.id,

            "task_reference": (
                housekeeping_task.task_reference
            ),

            "room": housekeeping_task.room_id,

            "room_number": room.room_number,

            "task_type": housekeeping_task.task_type,

            "priority": housekeeping_task.priority,

            "status": housekeeping_task.status,

            "due_at": (
                housekeeping_task.due_at.isoformat()
                if housekeeping_task.due_at
                else None
            ),

        }

        return Response(
            response_data,
            status=status.HTTP_200_OK
        )


    # ======================================
    # CANCEL BOOKING
    # ======================================

    @action(
        detail=True,
        methods=["post"],
        url_path="cancel"
    )
    @transaction.atomic
    def cancel(self, request, pk=None):

        booking, room = self.get_locked_booking()

        if booking.status != "Reserved":

            raise ValidationError({
                "error": (
                    "Only reserved bookings "
                    "can be cancelled."
                )
            })

        validate_ledger_consistency(booking)

        if booking.deposit > Decimal("0.00"):

            raise ValidationError({
                "error": (
                    "Refund all recorded payments "
                    "before cancelling the booking."
                )
            })

        booking.status = "Cancelled"

        booking.save(
            update_fields=["status"]
        )

        return Response(
            self.get_serializer(booking).data,
            status=status.HTTP_200_OK
        )


    # ======================================
    # DOWNLOAD INVOICE
    # ======================================

    @action(
        detail=True,
        methods=["get"],
        url_path="invoice"
    )
    def invoice(self, request, pk=None):

        booking = self.get_object()

        buffer = generate_invoice(booking)

        response = FileResponse(
            buffer,
            as_attachment=True,
            filename=(
                f"GrandStay_INV-{booking.id:06d}.pdf"
            ),
            content_type="application/pdf",
        )

        response["Cache-Control"] = (
            "private, no-store"
        )

        return response


    # ======================================
    # SEARCH AVAILABLE ROOMS
    # ======================================

    @action(
        detail=False,
        methods=["get"],
        url_path="available-rooms"
    )
    def available_rooms(self, request):

        serializer = RoomAvailabilitySearchSerializer(
            data=request.query_params
        )

        serializer.is_valid(
            raise_exception=True
        )

        data = serializer.validated_data

        check_in = data["check_in"]

        check_out = data["check_out"]

        rooms = get_available_rooms(
            check_in=check_in,
            check_out=check_out,
            room_type=data.get("room_type"),
            min_price=data.get("min_price"),
            max_price=data.get("max_price"),
        )

        nights = calculate_nights(
            check_in,
            check_out
        )

        room_serializer = AvailableRoomSerializer(
            rooms,
            many=True,
            context={
                "nights": nights,
                "request": request,
            }
        )

        return Response({

            "check_in": check_in.isoformat(),

            "check_out": check_out.isoformat(),

            "nights": nights,

            "available_count": rooms.count(),

            "rooms": room_serializer.data,

        })


    # ======================================
    # RESCHEDULE BOOKING
    # ======================================

    @action(
        detail=True,
        methods=["post"],
        url_path="reschedule"
    )
    @transaction.atomic
    def reschedule(self, request, pk=None):

        serializer = BookingRescheduleSerializer(
            data=request.data
        )

        serializer.is_valid(
            raise_exception=True
        )

        booking, room = self.get_locked_booking()

        if booking.status != "Reserved":

            raise ValidationError({
                "error": (
                    "Only reserved bookings "
                    "can be rescheduled."
                )
            })

        validate_ledger_consistency(booking)

        new_check_in = (
            serializer.validated_data["check_in"]
        )

        new_check_out = (
            serializer.validated_data["check_out"]
        )

        if new_check_in < timezone.now():

            raise ValidationError({
                "check_in": (
                    "The new check-in time "
                    "cannot be in the past."
                )
            })

        if (
            new_check_in == booking.check_in
            and new_check_out == booking.check_out
        ):

            raise ValidationError({
                "error": (
                    "The selected dates are unchanged."
                )
            })

        validate_booking_dates(
            new_check_in,
            new_check_out
        )

        validate_room_availability(
            room,
            new_check_in,
            new_check_out,
            exclude_booking_id=booking.id,
        )

        new_total_amount = calculate_booking_amount(
            room,
            new_check_in,
            new_check_out
        )

        if booking.deposit > new_total_amount:

            raise ValidationError({
                "error": (
                    "The new booking amount is less "
                    "than the recorded deposit. "
                    "Refund the excess amount first."
                )
            })

        previous_booking = {

            "check_in": booking.check_in.isoformat(),

            "check_out": booking.check_out.isoformat(),

            "total_amount": str(
                booking.total_amount
            ),

        }

        amount_difference = (
            new_total_amount - booking.total_amount
        )

        booking.check_in = new_check_in

        booking.check_out = new_check_out

        booking.total_amount = new_total_amount

        booking.save(
            update_fields=[
                "check_in",
                "check_out",
                "total_amount",
            ]
        )

        return Response({

            "message": (
                "Booking rescheduled successfully."
            ),

            "previous_booking": previous_booking,

            "amount_difference": str(
                amount_difference
            ),

            "booking": self.get_serializer(
                booking
            ).data,

        })


    # ======================================
    # OVERDUE BOOKINGS
    # ======================================

    @action(
        detail=False,
        methods=["get"],
        url_path="overdue"
    )
    def overdue(self, request):

        now = timezone.now()

        bookings = list(
            get_all_overdue_bookings(
                now=now
            )
        )

        affected_rooms = len({

            booking.room_id

            for booking in bookings

        })

        total_outstanding = sum(

            (
                booking.balance
                for booking in bookings
            ),

            Decimal("0.00")

        )

        serializer = self.get_serializer(
            bookings,
            many=True,
            context={
                **self.get_serializer_context(),
                "overdue_now": now,
            }
        )

        return Response({

            "overdue_count": len(bookings),

            "affected_rooms": affected_rooms,

            "total_outstanding": str(
                total_outstanding
            ),

            "bookings": serializer.data,

        })