from rest_framework.permissions import (
    BasePermission,
    SAFE_METHODS,
)


def has_role(user, *roles):

    if not user or not user.is_authenticated:
        return False

    if not user.is_active:
        return False

    if user.is_superuser:
        return True

    return user.groups.filter(
        name__in=roles
    ).exists()


class IsAdministrator(BasePermission):

    message = "Administrator access required."

    def has_permission(self, request, view):

        return has_role(
            request.user,
            "Administrator"
        )


class IsReceptionistOrAdmin(BasePermission):

    message = "Receptionist or administrator access required."

    def has_permission(self, request, view):

        return has_role(
            request.user,
            "Administrator",
            "Receptionist"
        )


class IsHousekeepingOrAdmin(BasePermission):

    message = "Housekeeping or administrator access required."

    def has_permission(self, request, view):

        return has_role(
            request.user,
            "Administrator",
            "Housekeeping"
        )


class RoomPermission(BasePermission):

    def has_permission(self, request, view):

        user = request.user

        if has_role(user, "Administrator"):
            return True

        if request.method in SAFE_METHODS:
            return has_role(
                user,
                "Receptionist",
                "Housekeeping"
            )

        if getattr(view, "action", None) == "update_cleaning":
            return has_role(user, "Housekeeping")

        return False


class DriverPermission(BasePermission):

    def has_permission(self, request, view):

        if has_role(request.user, "Administrator"):
            return True

        if request.method in SAFE_METHODS:
            return has_role(
                request.user,
                "Receptionist"
            )

        return False