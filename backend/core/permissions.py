from rest_framework.permissions import BasePermission, SAFE_METHODS

MANAGER_ROLES = ("ADMIN", "STAFF")


class AdminOrReadOnly(BasePermission):
    """Allow read-only access to all authenticated users and write access to Admin and Managing Staff."""

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and (request.method in SAFE_METHODS or request.user.role in MANAGER_ROLES)
        )


class IsAdminRole(BasePermission):
    """Allow only authenticated ADMIN users (or Django staff) — excludes Managing Staff."""

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and (request.user.role == "ADMIN" or request.user.is_staff)
        )


class FeeAccessPermission(BasePermission):
    """Allow admins & managing staff full fee access and students read-only access; block faculty from student fees."""

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.user.role in MANAGER_ROLES:
            return True
        if request.user.role == "STUDENT":
            return request.method in SAFE_METHODS
        return False
