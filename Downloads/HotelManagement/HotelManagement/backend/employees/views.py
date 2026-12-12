from rest_framework import viewsets

from accounts.permissions import IsAdministrator

from .models import Employee
from .serializers import EmployeeSerializer


class EmployeeViewSet(viewsets.ModelViewSet):

    queryset = Employee.objects.select_related(
        "department"
    ).all().order_by("-id")

    serializer_class = EmployeeSerializer

    permission_classes = [IsAdministrator]

    filterset_fields = [
        "department",
        "gender",
        "job_title",
    ]

    search_fields = [
        "name",
        "email",
        "job_title",
    ]

    ordering_fields = [
        "name",
        "salary",
        "joining_date",
    ]