from rest_framework import viewsets

from accounts.permissions import IsReceptionistOrAdmin

from .models import Customer
from .serializers import CustomerSerializer


class CustomerViewSet(viewsets.ModelViewSet):

    queryset = Customer.objects.all().order_by("-id")

    serializer_class = CustomerSerializer

    permission_classes = [IsReceptionistOrAdmin]

    filterset_fields = [
        "gender",
        "country",
        "id_type",
    ]

    search_fields = [
        "name",
        "phone",
        "email",
    ]

    ordering_fields = [
        "name",
        "created_at",
    ]