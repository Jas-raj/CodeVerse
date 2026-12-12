from django.db.models import Prefetch
from django.shortcuts import get_object_or_404

from django_filters.rest_framework import (
    DjangoFilterBackend
)

from rest_framework import (
    mixins,
    viewsets,
    filters,
    status,
)

from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.permissions import (
    IsAdministrator,
    IsHousekeepingOrAdmin,
)

from rooms.models import Room

from .models import (
    HousekeepingTask,
    HousekeepingInspection,
)

from .serializers import (
    HousekeepingTaskSerializer,
    HousekeepingTaskCreateSerializer,
    TaskAssignmentSerializer,
    CompleteCleaningSerializer,
    TaskPrioritySerializer,
    TaskCancellationSerializer,
    TaskNoteSerializer,
    InspectionCreateSerializer,
    HousekeepingInspectionSerializer,
    HousekeepingActivitySerializer,
    HousekeepingEmployeeSerializer,
)

from .filters import HousekeepingTaskFilter

from .pagination import HousekeepingPagination

from .services import (
    create_manual_task,
    assign_task,
    start_cleaning,
    complete_cleaning,
    update_task_priority,
    cancel_task,
    add_task_note,
    get_housekeeping_employees,
    get_housekeeping_summary,
    get_overdue_tasks,
    get_room_housekeeping_summary,
)

from .inspection_services import (
    perform_inspection,
    get_inspection_history,
    get_task_activity_history,
    get_room_cleaning_history,
    get_task_inspection_summary,
    get_room_inspection_statistics,
)


# ==========================================
# HOUSEKEEPING VIEWSET
# ==========================================

class HousekeepingViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet
):

    serializer_class = HousekeepingTaskSerializer

    permission_classes = [
        IsHousekeepingOrAdmin
    ]

    pagination_class = HousekeepingPagination

    filter_backends = [
        DjangoFilterBackend,
        filters.SearchFilter,
        filters.OrderingFilter,
    ]

    filterset_class = HousekeepingTaskFilter

    search_fields = [
        "task_reference",
        "room__room_number",
        "assigned_to__name",
        "instructions",
        "cleaning_notes",
    ]

    ordering_fields = [
        "id",
        "created_at",
        "updated_at",
        "due_at",
        "completed_at",
        "status",
    ]

    ordering = [
        "-created_at",
        "-id",
    ]

    # ======================================
    # QUERYSET
    # ======================================

    def get_queryset(self):

        return HousekeepingTask.objects.select_related(
            "room",
            "booking",
            "assigned_to",
            "created_by",
            "assigned_by",
            "cleaned_by",
        ).prefetch_related(
            Prefetch(
                "inspections",
                queryset=(
                    HousekeepingInspection.objects
                    .order_by("-inspected_at", "-id")
                )
            )
        ).order_by(
            "-created_at",
            "-id"
        )

    # ======================================
    # RESPONSE HELPERS
    # ======================================

    def task_response(
        self,
        task,
        message,
        response_status=status.HTTP_200_OK
    ):

        task = self.get_queryset().get(
            pk=task.pk
        )

        return Response(
            {
                "message": message,
                "task": self.get_serializer(task).data,
            },
            status=response_status
        )

    def collection_response(
        self,
        queryset,
        serializer_class
    ):

        page = self.paginate_queryset(queryset)

        if page is not None:

            serializer = serializer_class(
                page,
                many=True,
                context=self.get_serializer_context()
            )

            return self.get_paginated_response(
                serializer.data
            )

        serializer = serializer_class(
            queryset,
            many=True,
            context=self.get_serializer_context()
        )

        return Response(serializer.data)

    # ======================================
    # CREATE MANUAL TASK
    # ======================================

    def create(self, request):

        serializer = HousekeepingTaskCreateSerializer(
            data=request.data
        )

        serializer.is_valid(
            raise_exception=True
        )

        task = create_manual_task(
            created_by=request.user,
            **serializer.validated_data
        )

        return self.task_response(
            task=task,
            message=(
                "Housekeeping task created successfully."
            ),
            response_status=status.HTTP_201_CREATED
        )

    # ======================================
    # ASSIGN OR REASSIGN EMPLOYEE
    # ======================================

    @action(
        detail=True,
        methods=["post"],
        permission_classes=[IsAdministrator]
    )
    def assign(self, request, pk=None):

        task = self.get_object()

        serializer = TaskAssignmentSerializer(
            data=request.data
        )

        serializer.is_valid(
            raise_exception=True
        )

        task = assign_task(
            task=task,
            employee=serializer.validated_data[
                "assigned_to"
            ],
            assigned_by=request.user
        )

        return self.task_response(
            task,
            "Employee assigned successfully."
        )

    # ======================================
    # START CLEANING
    # ======================================

    @action(
        detail=True,
        methods=["post"]
    )
    def start(self, request, pk=None):

        task = self.get_object()

        task = start_cleaning(
            task=task,
            performed_by=request.user
        )

        return self.task_response(
            task,
            "Cleaning started successfully."
        )

    # ======================================
    # COMPLETE CLEANING
    # ======================================

    @action(
        detail=True,
        methods=["post"],
        url_path="complete-cleaning"
    )
    def complete_cleaning_action(
        self,
        request,
        pk=None
    ):

        task = self.get_object()

        serializer = CompleteCleaningSerializer(
            data=request.data
        )

        serializer.is_valid(
            raise_exception=True
        )

        task = complete_cleaning(
            task=task,
            performed_by=request.user,
            cleaning_notes=(
                serializer.validated_data[
                    "cleaning_notes"
                ]
            )
        )

        return self.task_response(
            task,
            (
                "Cleaning completed. "
                "Room is awaiting inspection."
            )
        )

    # ======================================
    # PERFORM INSPECTION
    # ======================================

    @action(
        detail=True,
        methods=["post"],
        permission_classes=[IsAdministrator]
    )
    def inspect(self, request, pk=None):

        task = self.get_object()

        serializer = InspectionCreateSerializer(
            data=request.data
        )

        serializer.is_valid(
            raise_exception=True
        )

        data = dict(serializer.validated_data)

        remarks = data.pop("remarks", "")

        result = perform_inspection(
            task=task,
            inspected_by=request.user,
            checklist=data,
            remarks=remarks
        )

        updated_task = self.get_queryset().get(
            pk=result["task"].pk
        )

        message = (
            "Inspection passed. Room marked Clean."
            if result["result"] == "Passed"
            else (
                "Inspection failed. "
                "Task reopened for corrective cleaning."
            )
        )

        return Response(
            {
                "message": message,

                "result": result["result"],

                "requires_recleaning": (
                    result["requires_recleaning"]
                ),

                "room_cleaning_status": (
                    result["room_cleaning_status"]
                ),

                "task": self.get_serializer(
                    updated_task
                ).data,

                "inspection": (
                    HousekeepingInspectionSerializer(
                        result["inspection"]
                    ).data
                ),
            },
            status=status.HTTP_201_CREATED
        )

    # ======================================
    # UPDATE PRIORITY
    # ======================================

    @action(
        detail=True,
        methods=["post"],
        permission_classes=[IsAdministrator]
    )
    def priority(self, request, pk=None):

        task = self.get_object()

        serializer = TaskPrioritySerializer(
            data=request.data
        )

        serializer.is_valid(
            raise_exception=True
        )

        task = update_task_priority(
            task=task,
            priority=serializer.validated_data[
                "priority"
            ],
            performed_by=request.user
        )

        return self.task_response(
            task,
            "Task priority updated successfully."
        )

    # ======================================
    # CANCEL TASK
    # ======================================

    @action(
        detail=True,
        methods=["post"],
        permission_classes=[IsAdministrator]
    )
    def cancel(self, request, pk=None):

        task = self.get_object()

        serializer = TaskCancellationSerializer(
            data=request.data
        )

        serializer.is_valid(
            raise_exception=True
        )

        task = cancel_task(
            task=task,
            reason=serializer.validated_data[
                "reason"
            ],
            performed_by=request.user
        )

        return self.task_response(
            task,
            "Housekeeping task cancelled successfully."
        )

    # ======================================
    # ADD TASK NOTE
    # ======================================

    @action(
        detail=True,
        methods=["post"],
        url_path="add-note"
    )
    def add_note(self, request, pk=None):

        task = self.get_object()

        serializer = TaskNoteSerializer(
            data=request.data
        )

        serializer.is_valid(
            raise_exception=True
        )

        activity = add_task_note(
            task=task,
            note=serializer.validated_data["note"],
            performed_by=request.user
        )

        return Response(
            {
                "message": "Note added successfully.",

                "activity": (
                    HousekeepingActivitySerializer(
                        activity
                    ).data
                ),
            },
            status=status.HTTP_201_CREATED
        )

    # ======================================
    # ACTIVITY HISTORY
    # ======================================

    @action(
        detail=True,
        methods=["get"]
    )
    def activities(self, request, pk=None):

        task = self.get_object()

        activities = get_task_activity_history(
            task,
            request.user
        )

        return self.collection_response(
            activities,
            HousekeepingActivitySerializer
        )

    # ======================================
    # INSPECTION HISTORY
    # ======================================

    @action(
        detail=True,
        methods=["get"]
    )
    def inspections(self, request, pk=None):

        task = self.get_object()

        inspections = get_inspection_history(
            task,
            request.user
        )

        return self.collection_response(
            inspections,
            HousekeepingInspectionSerializer
        )

    # ======================================
    # INSPECTION SUMMARY
    # ======================================

    @action(
        detail=True,
        methods=["get"],
        url_path="inspection-summary"
    )
    def inspection_summary(
        self,
        request,
        pk=None
    ):

        task = self.get_object()

        return Response(
            get_task_inspection_summary(
                task,
                request.user
            )
        )

    # ======================================
    # DASHBOARD SUMMARY
    # ======================================

    @action(
        detail=False,
        methods=["get"]
    )
    def summary(self, request):

        return Response(
            get_housekeeping_summary()
        )

    # ======================================
    # ELIGIBLE EMPLOYEES
    # ======================================

    @action(
        detail=False,
        methods=["get"]
    )
    def employees(self, request):

        employees = get_housekeeping_employees()

        return self.collection_response(
            employees,
            HousekeepingEmployeeSerializer
        )

    # ======================================
    # OVERDUE TASKS
    # ======================================

    @action(
        detail=False,
        methods=["get"]
    )
    def overdue(self, request):

        overdue_ids = get_overdue_tasks().values(
            "pk"
        )

        queryset = self.get_queryset().filter(
            pk__in=overdue_ids
        )

        queryset = self.filter_queryset(
            queryset
        )

        if not request.query_params.get("ordering"):

            queryset = queryset.order_by(
                "due_at",
                "id"
            )

        return self.collection_response(
            queryset,
            HousekeepingTaskSerializer
        )

    # ======================================
    # ELIGIBLE ROOMS FOR MANUAL CLEANING
    # ======================================

    @action(
        detail=False,
        methods=["get"],
        url_path="eligible-rooms"
    )
    def eligible_rooms(self, request):

        rooms = Room.objects.filter(
            availability="Available"
        ).exclude(
            bookings__status="Checked In"
        ).exclude(
            housekeeping_tasks__status__in=(
                HousekeepingTask.ACTIVE_STATUSES
            )
        ).order_by(
            "room_number"
        )

        return Response(
            list(
                rooms.values(
                    "id",
                    "room_number",
                    "room_type",
                    "availability",
                    "cleaning_status",
                )
            )
        )

    # ======================================
    # ROOM CLEANING HISTORY
    # ======================================

    @action(
        detail=False,
        methods=["get"],
        url_path=r"room/(?P<room_id>[0-9]+)/history"
    )
    def room_history(
        self,
        request,
        room_id=None
    ):

        room = get_object_or_404(
            Room,
            pk=room_id
        )

        queryset = get_room_cleaning_history(
            room,
            request.user
        )

        return self.collection_response(
            queryset,
            HousekeepingTaskSerializer
        )

    # ======================================
    # ROOM HOUSEKEEPING SUMMARY
    # ======================================

    @action(
        detail=False,
        methods=["get"],
        url_path=r"room/(?P<room_id>[0-9]+)/summary"
    )
    def room_summary(
        self,
        request,
        room_id=None
    ):

        room = get_object_or_404(
            Room,
            pk=room_id
        )

        return Response(
            {
                "housekeeping": (
                    get_room_housekeeping_summary(
                        room
                    )
                ),

                "inspection_statistics": (
                    get_room_inspection_statistics(
                        room,
                        request.user
                    )
                ),
            }
        )