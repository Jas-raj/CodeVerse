from rest_framework import viewsets

from accounts.permissions import IsAdministrator

from .models import Department
from .serializers import DepartmentSerializer


class DepartmentViewSet(viewsets.ModelViewSet):

    queryset = Department.objects.all().order_by("name")

    serializer_class = DepartmentSerializer

    permission_classes = [IsAdministrator]

    search_fields = [
        "name",
    ]

    ordering_fields = [
        "name",
        "budget",
    ]