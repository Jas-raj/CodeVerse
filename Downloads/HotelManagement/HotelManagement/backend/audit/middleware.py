import json
import logging
import uuid

from django.contrib.auth import get_user_model

from .constants import (
    MODULE_MAPPING,
    METHOD_ACTIONS,
    CUSTOM_ACTIONS,
    ENTITY_CONFIG,
    WRITE_METHODS,
)

from .services import (
    safe_text,
    get_entity_snapshot,
    compare_snapshots,
    get_entity_label,
    record_audit_event,
)


logger = logging.getLogger(__name__)

User = get_user_model()


class AuditMiddleware:

    def __init__(self, get_response):

        self.get_response = get_response

    # ==================================================
    # MAIN REQUEST PROCESSING
    # ==================================================

    def __call__(self, request):

        request.audit_request_id = uuid.uuid4().hex

        route = self.parse_route(request)

        old_values = {}

        login_username = ""

        if route:

            try:

                if (
                    route["resource"] == "auth"
                    and route["action"] == "login"
                    and request.method == "POST"
                ):

                    login_username = self.get_login_username(
                        request
                    )

                if (
                    request.method in WRITE_METHODS
                    and route["entity_id"]
                ):

                    old_values = get_entity_snapshot(
                        route["resource"],
                        route["entity_id"]
                    )

            except Exception:

                logger.error(
                    "Audit request preparation failed."
                )

        # Execute the existing API normally.

        response = self.get_response(request)

        response["X-Request-ID"] = (
            request.audit_request_id
        )

        if route:

            try:

                self.process_audit_event(
                    request=request,
                    response=response,
                    route=route,
                    old_values=old_values,
                    login_username=login_username,
                )

            except Exception:

                logger.error(
                    "Audit response processing failed."
                )

        return response

    # ==================================================
    # API ROUTE PARSING
    # ==================================================

    def parse_route(self, request):

        parts = request.path_info.strip("/").split("/")

        if len(parts) < 2:

            return None

        if parts[0] != "api":

            return None

        resource = parts[1]

        if resource not in MODULE_MAPPING:

            return None

        entity_id = None

        action = ""

        remaining = parts[2:]

        if remaining:

            if remaining[0].isdigit():

                entity_id = int(remaining[0])

                if len(remaining) > 1:

                    action = remaining[1]

            else:

                action = remaining[0]

        return {

            "resource": resource,

            "module": MODULE_MAPPING[resource],

            "entity_id": entity_id,

            "action": action,
        }

    # ==================================================
    # LOGIN USERNAME EXTRACTION
    # ==================================================

    def get_login_username(self, request):

        content_type = request.content_type or ""

        if content_type != "application/json":

            return ""

        try:

            content_length = int(
                request.META.get("CONTENT_LENGTH") or 0
            )

            if content_length <= 0 or content_length > 16384:

                return ""

            body = request.body

            if len(body) > 16384:

                return ""

            data = json.loads(
                body.decode("utf-8")
            )

            if not isinstance(data, dict):

                return ""

            username = data.get("username", "")

            if not isinstance(username, str):

                return ""

            return safe_text(username, 150)

        except (ValueError, UnicodeError):

            return ""

    # ==================================================
    # AUTHENTICATED USER IDENTIFICATION
    # ==================================================

    def get_request_user(self, request):

        user = getattr(request, "user", None)

        if user and user.is_authenticated:

            return user

        return None

    # ==================================================
    # RESPONSE DATA
    # ==================================================

    def get_response_data(self, response):

        data = getattr(response, "data", None)

        if isinstance(data, dict):

            return data

        return {}

    # ==================================================
    # CREATED ENTITY IDENTIFICATION
    # ==================================================

    def get_created_entity_id(self, resource, data):

        nested_keys = {

            "bookings": "booking",

            "payments": "payment",

            "housekeeping": "task",

            "rooms": "room",

            "customers": "customer",

            "employees": "employee",

            "departments": "department",

            "drivers": "driver",
        }

        entity_id = data.get("id")

        if entity_id is None:

            nested_key = nested_keys.get(resource)

            nested_data = data.get(nested_key, {})

            if isinstance(nested_data, dict):

                entity_id = nested_data.get("id")

        if (
            isinstance(entity_id, int)
            and not isinstance(entity_id, bool)
            and entity_id > 0
        ):

            return entity_id

        if (
            isinstance(entity_id, str)
            and entity_id.isdigit()
        ):

            return int(entity_id)

        return None

    # ==================================================
    # AUDIT EVENT SELECTION
    # ==================================================

    def should_record(self, request, response, route):

        method = request.method

        resource = route["resource"]

        action = route["action"]

        status_code = response.status_code

        if method in ("OPTIONS", "HEAD"):

            return False

        # Avoid unnecessary token refresh audit noise.

        if resource == "auth" and action == "refresh":

            return status_code in (401, 403)

        # Always record recognized API authorization
        # failures.

        if status_code in (401, 403):

            return True

        # Record important write operations.

        if method in WRITE_METHODS:

            return True

        # Financial report access.

        if resource == "reports" and method == "GET":

            return True

        # Invoice and receipt downloads.

        if method == "GET" and action in (
            "invoice",
            "receipt",
        ):

            return True

        # Routine list requests and dashboard polling
        # are not recorded.

        return False

    # ==================================================
    # DETERMINE EVENT STATUS
    # ==================================================

    def get_event_status(self, status_code):

        if status_code in (401, 403):

            return "Denied"

        if 200 <= status_code < 300:

            return "Success"

        return "Failed"

    # ==================================================
    # DETERMINE EVENT ACTION
    # ==================================================

    def get_event_action(
        self,
        request,
        response,
        route
    ):

        resource = route["resource"]

        action = route["action"]

        status_code = response.status_code

        response_data = self.get_response_data(
            response
        )

        if (
            resource == "auth"
            and action == "login"
            and request.method == "POST"
        ):

            if 200 <= status_code < 300:

                return "Login"

            return "Login Failed"

        if status_code in (401, 403):

            return "Permission Denied"

        if resource == "reports":

            if action == "export":

                return "Report Exported"

            return "Report Viewed"

        if resource == "housekeeping" and action == "inspect":

            result = response_data.get("result")

            if result == "Passed":

                return "Inspection Passed"

            if result == "Failed":

                return "Inspection Failed"

            return "Updated"

        if action in CUSTOM_ACTIONS:

            return CUSTOM_ACTIONS[action]

        return METHOD_ACTIONS.get(
            request.method,
            "System Event"
        )

    # ==================================================
    # EVENT DESCRIPTION
    # ==================================================

    def build_description(
        self,
        module,
        action,
        event_status,
        entity_label
    ):

        description = f"{module}: {action}"

        if entity_label:

            description += f" — {entity_label}"

        description += f" ({event_status})."

        return description

    # ==================================================
    # MAIN AUDIT EVENT PROCESSING
    # ==================================================

    def process_audit_event(
        self,
        *,
        request,
        response,
        route,
        old_values,
        login_username
    ):

        if not self.should_record(
            request,
            response,
            route
        ):

            return

        resource = route["resource"]

        module = route["module"]

        entity_id = route["entity_id"]

        response_data = self.get_response_data(
            response
        )

        status_code = response.status_code

        event_status = self.get_event_status(
            status_code
        )

        action = self.get_event_action(
            request,
            response,
            route
        )

        user = self.get_request_user(request)

        # ==============================================
        # LOGIN EVENTS
        # ==============================================

        if action in ("Login", "Login Failed"):

            if action == "Login":

                if user is None and login_username:

                    user = User.objects.filter(
                        username=login_username,
                        is_active=True
                    ).first()

                event_status = "Success"

            else:

                event_status = "Failed"

                user = None

            record_audit_event(

                module="Authentication",

                action=action,

                description=self.build_description(
                    "Authentication",
                    action,
                    event_status,
                    ""
                ),

                user=user,

                actor_username=login_username,

                request=request,

                status=event_status,

                response_status=status_code,

                metadata={
                    "source": "middleware"
                },
            )

            return

        # ==============================================
        # ENTITY IDENTIFICATION
        # ==============================================

        config = ENTITY_CONFIG.get(resource, {})

        entity_type = config.get("model", "")

        if (
            event_status == "Success"
            and request.method == "POST"
            and entity_id is None
            and config
            and not route["action"]
        ):

            entity_id = self.get_created_entity_id(
                resource,
                response_data
            )

        # ==============================================
        # BEFORE AND AFTER SNAPSHOTS
        # ==============================================

        new_values = {}

        if (
            event_status == "Success"
            and request.method in WRITE_METHODS
            and entity_id
            and request.method != "DELETE"
        ):

            new_values = get_entity_snapshot(
                resource,
                entity_id
            )

        entity_label = get_entity_label(
            resource,
            entity_id,
            new_values or old_values
        )

        if event_status != "Success":

            # Do not expose existing database values
            # when an operation was rejected.

            old_values = {}

            new_values = {}

        changes = compare_snapshots(
            old_values,
            new_values
        )

        metadata = {

            "source": "middleware",

            "snapshot_scope": "primary_entity",

            "changed_fields": changes[
                "changed_fields"
            ],
        }

        # ==============================================
        # RELATED FINANCIAL TRANSACTION
        # ==============================================

        if event_status == "Success":

            related_transaction = (
                response_data.get("payment_transaction")
                or response_data.get("refund_transaction")
            )

            if isinstance(related_transaction, dict):

                related_id = related_transaction.get("id")

                if isinstance(related_id, int):

                    metadata["related_entity_id"] = related_id

                    metadata["related_entity_type"] = "Payment"

        # ==============================================
        # SAVE AUDIT RECORD
        # ==============================================

        record_audit_event(

            module=module,

            action=action,

            description=self.build_description(
                module,
                action,
                event_status,
                entity_label
            ),

            user=user,

            request=request,

            status=event_status,

            entity_type=entity_type,

            entity_id=entity_id or "",

            entity_label=entity_label,

            old_values=changes["old_values"],

            new_values=changes["new_values"],

            metadata=metadata,

            response_status=status_code,
        )