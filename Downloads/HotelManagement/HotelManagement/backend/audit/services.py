import ipaddress
import logging
import math

from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from django.apps import apps
from django.db import transaction

from accounts.permissions import has_role

from .models import AuditLog

from .constants import (
    ENTITY_CONFIG,
    SENSITIVE_FIELDS,
    SAFE_AUDIT_FIELDS,
    WARNING_ACTIONS,
    CRITICAL_ACTIONS,
    MAX_DESCRIPTION_LENGTH,
    MAX_JSON_STRING_LENGTH,
    MAX_JSON_DEPTH,
    MAX_JSON_ITEMS,
)


logger = logging.getLogger(__name__)


# ======================================================
# USER ROLE IDENTIFICATION
# ======================================================

def get_actor_role(user):

    if not user or not user.is_authenticated:

        return "Anonymous"

    if has_role(user, "Administrator"):

        return "Administrator"

    if has_role(user, "Receptionist"):

        return "Receptionist"

    if has_role(user, "Housekeeping"):

        return "Housekeeping"

    return "Unassigned"


# ======================================================
# SAFE STRING CONVERSION
# ======================================================

def safe_text(value, max_length=255):

    if value is None:

        return ""

    value = str(value)

    # Remove control characters.

    value = "".join(
        character
        for character in value
        if character.isprintable()
    )

    return value[:max_length]


# ======================================================
# JSON DATA SANITIZATION
# ======================================================

def sanitize_value(value, depth=0):

    if depth > MAX_JSON_DEPTH:

        return None

    if value is None:

        return None

    if isinstance(value, bool):

        return value

    if isinstance(value, int):

        return value

    if isinstance(value, float):

        return value if math.isfinite(value) else None

    if isinstance(value, Decimal):

        return str(value) if value.is_finite() else None

    if isinstance(value, (datetime, date)):

        return value.isoformat()

    if isinstance(value, UUID):

        return str(value)

    if isinstance(value, str):

        return safe_text(
            value,
            MAX_JSON_STRING_LENGTH
        )

    if isinstance(value, dict):

        sanitized = {}

        for key, item in list(
            value.items()
        )[:MAX_JSON_ITEMS]:

            normalized_key = (
                str(key)
                .strip()
                .lower()
                .replace("-", "_")
                .replace(" ", "_")
            )

            if normalized_key in SENSITIVE_FIELDS:

                continue

            if normalized_key not in SAFE_AUDIT_FIELDS:

                continue

            sanitized[normalized_key] = sanitize_value(
                item,
                depth + 1
            )

        return sanitized

    if isinstance(value, (list, tuple)):

        return [
            sanitize_value(item, depth + 1)
            for item in value[:MAX_JSON_ITEMS]
        ]

    # Unknown objects are not converted to strings,
    # because their string representation may contain
    # sensitive information.

    return None


def sanitize_data(data):

    if not isinstance(data, dict):

        return {}

    return sanitize_value(data)


# ======================================================
# REQUEST INFORMATION
# ======================================================

def get_client_ip(request):

    if request is None:

        return None

    # Do not trust X-Forwarded-For without configuring
    # a trusted reverse proxy.

    raw_ip = request.META.get("REMOTE_ADDR")

    if not raw_ip:

        return None

    try:

        return str(
            ipaddress.ip_address(raw_ip)
        )

    except ValueError:

        return None


def get_request_information(request):

    if request is None:

        return {}

    return {

        "ip_address": get_client_ip(request),

        "user_agent": safe_text(
            request.META.get("HTTP_USER_AGENT", ""),
            500
        ),

        "request_method": safe_text(
            request.method,
            10
        ),

        "request_path": safe_text(
            request.path,
            500
        ),

        "request_id": safe_text(
            getattr(request, "audit_request_id", ""),
            100
        ),
    }


# ======================================================
# EVENT SEVERITY
# ======================================================

def get_event_severity(action, status="Success"):

    if action in CRITICAL_ACTIONS:

        return "Critical"

    if status in ("Failed", "Denied"):

        return "Warning"

    if action in WARNING_ACTIONS:

        return "Warning"

    return "Info"


# ======================================================
# MODEL SNAPSHOT
# ======================================================

def get_entity_snapshot(resource, entity_id):

    if not entity_id:

        return {}

    config = ENTITY_CONFIG.get(resource)

    if not config:

        return {}

    model = apps.get_model(
        config["app"],
        config["model"]
    )

    fields = config["fields"]

    snapshot = model.objects.filter(
        pk=entity_id
    ).values(
        *fields
    ).first()

    if snapshot is None:

        return {}

    return sanitize_data(snapshot)


# ======================================================
# COMPARE OLD AND NEW VALUES
# ======================================================

def compare_snapshots(old_values, new_values):

    old_values = sanitize_data(old_values)

    new_values = sanitize_data(new_values)

    changed_old = {}

    changed_new = {}

    keys = set(old_values) | set(new_values)

    for key in sorted(keys):

        if (
            key not in old_values
            or key not in new_values
            or old_values[key] != new_values[key]
        ):

            if key in old_values:

                changed_old[key] = old_values[key]

            if key in new_values:

                changed_new[key] = new_values[key]

    return {

        "old_values": changed_old,

        "new_values": changed_new,

        "changed_fields": sorted(
            set(changed_old) | set(changed_new)
        ),
    }


# ======================================================
# ENTITY LABEL
# ======================================================

def get_entity_label(resource, entity_id, snapshot=None):

    snapshot = snapshot or {}

    if resource == "rooms":

        room_number = snapshot.get("room_number")

        if room_number:

            return f"Room {room_number}"

    if resource == "payments":

        reference = snapshot.get(
            "transaction_reference"
        )

        if reference:

            return reference

    if resource == "housekeeping":

        reference = snapshot.get(
            "task_reference"
        )

        if reference:

            return reference

    config = ENTITY_CONFIG.get(resource, {})

    entity_type = config.get("model", "")

    if entity_type and entity_id:

        return f"{entity_type} #{entity_id}"

    return ""


# ======================================================
# CENTRAL AUDIT LOG CREATION
# ======================================================

def create_audit_log(
    *,
    module,
    action,
    description,
    user=None,
    request=None,
    status="Success",
    severity=None,
    entity_type="",
    entity_id="",
    entity_label="",
    old_values=None,
    new_values=None,
    metadata=None,
    response_status=None,
    actor_username=None,
):

    if user is None and request is not None:

        user = getattr(request, "user", None)

    authenticated = bool(
        user
        and getattr(user, "is_authenticated", False)
        and user.pk is not None
    )

    actor = user if authenticated else None

    if authenticated:

        username = user.get_username()

    else:

        username = actor_username or ""

    actor_role = get_actor_role(actor)

    request_information = get_request_information(
        request
    )

    severity = severity or get_event_severity(
        action,
        status
    )

    with transaction.atomic():

        return AuditLog.objects.create(

            actor=actor,

            actor_username=safe_text(
                username,
                150
            ),

            actor_role=actor_role,

            module=module,

            action=action,

            severity=severity,

            status=status,

            entity_type=safe_text(
                entity_type,
                100
            ),

            entity_id=safe_text(
                entity_id,
                100
            ),

            entity_label=safe_text(
                entity_label,
                255
            ),

            description=safe_text(
                description,
                MAX_DESCRIPTION_LENGTH
            ),

            old_values=sanitize_data(
                old_values or {}
            ),

            new_values=sanitize_data(
                new_values or {}
            ),

            metadata=sanitize_data(
                metadata or {}
            ),

            response_status=response_status,

            **request_information
        )


# ======================================================
# SAFE AUDIT LOG CREATION
# ======================================================

def record_audit_event(**kwargs):

    try:

        return create_audit_log(**kwargs)

    except Exception:

        # Audit failures must be visible to operators.
        # Never log the complete request or audit payload.

        logger.error(
            "Audit event creation failed: module=%s action=%s",
            kwargs.get("module", "Unknown"),
            kwargs.get("action", "Unknown"),
        )

        return None