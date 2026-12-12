from rest_framework.decorators import (
    api_view,
    permission_classes
)

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def profile(request):

    user = request.user

    groups = list(
        user.groups.values_list("name", flat=True)
    )

    if user.is_superuser or "Administrator" in groups:
        role = "Administrator"

    elif "Receptionist" in groups:
        role = "Receptionist"

    elif "Housekeeping" in groups:
        role = "Housekeeping"

    else:
        role = "Unassigned"

    return Response({
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "is_staff": user.is_staff,
        "is_superuser": user.is_superuser,
        "role": role,
        "groups": groups,
    })