from rest_framework import viewsets

from accounts.permissions import DriverPermission

from .models import Driver
from .serializers import DriverSerializer


class DriverViewSet(viewsets.ModelViewSet):

    queryset = Driver.objects.all().order_by("-id")

    serializer_class = DriverSerializer

    permission_classes = [DriverPermission]

    filterset_fields = [
        "status",
        "car_company",
    ]

    search_fields = [
        "name",
        "car_company",
        "car_model",
        "vehicle_number",
    ]

    ordering_fields = [
        "name",
        "status",
    ]