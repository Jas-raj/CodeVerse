from django.db import transaction

from django.shortcuts import get_object_or_404

from rest_framework import viewsets, status

from rest_framework.decorators import action

from rest_framework.response import Response

from accounts.permissions import RoomPermission

from .models import Room

from .serializers import (
    RoomSerializer,
    RoomCleaningSerializer,
)

from .services import (
    validate_room_creation,
    validate_room_update,
    validate_room_cleaning_update,
    validate_room_deletion,
)


# ==========================================
# ROOM VIEWSET
# ==========================================

class RoomViewSet(viewsets.ModelViewSet):

    queryset = Room.objects.all().order_by(
        "room_number"
    )

    serializer_class = RoomSerializer

    permission_classes = [
        RoomPermission
    ]

    filterset_fields = [
        "room_type",
        "availability",
        "cleaning_status",
    ]

    search_fields = [
        "room_number",
    ]

    ordering_fields = [
        "room_number",
        "price",
    ]


    # ======================================
    # LOCK ROOM
    # ======================================

    def get_locked_room(self):

        existing = self.get_object()

        room = get_object_or_404(
            Room.objects.select_for_update(),
            pk=existing.pk
        )

        self.check_object_permissions(
            self.request,
            room
        )

        return room


    # ======================================
    # CREATE ROOM
    # ======================================

    @transaction.atomic
    def perform_create(self, serializer):

        validate_room_creation(
            serializer.validated_data
        )

        serializer.save()


    # ======================================
    # UPDATE ROOM
    # ======================================

    @transaction.atomic
    def update(
        self,
        request,
        *args,
        **kwargs
    ):

        partial = kwargs.pop(
            "partial",
            False
        )

        room = self.get_locked_room()

        serializer = self.get_serializer(
            room,
            data=request.data,
            partial=partial
        )

        serializer.is_valid(
            raise_exception=True
        )

        validate_room_update(
            room,
            serializer.validated_data
        )

        serializer.save()

        return Response(
            serializer.data,
            status=status.HTTP_200_OK
        )


    # ======================================
    # DELETE ROOM
    # ======================================

    @transaction.atomic
    def destroy(
        self,
        request,
        *args,
        **kwargs
    ):

        room = self.get_locked_room()

        validate_room_deletion(room)

        room.delete()

        return Response(
            status=status.HTTP_204_NO_CONTENT
        )


    # ======================================
    # UPDATE CLEANING STATUS
    # ======================================

    @action(
        detail=True,
        methods=["patch"],
        url_path="cleaning"
    )
    @transaction.atomic
    def update_cleaning(
        self,
        request,
        pk=None
    ):

        room = self.get_locked_room()

        serializer = RoomCleaningSerializer(
            data=request.data
        )

        serializer.is_valid(
            raise_exception=True
        )

        new_status = (
            serializer.validated_data[
                "cleaning_status"
            ]
        )

        validate_room_cleaning_update(
            room,
            new_status
        )

        room.cleaning_status = new_status

        room.save(
            update_fields=[
                "cleaning_status"
            ]
        )

        return Response(
            self.get_serializer(room).data,
            status=status.HTTP_200_OK
        )