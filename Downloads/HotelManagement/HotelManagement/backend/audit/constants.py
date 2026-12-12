# ======================================================
# API MODULE MAPPING
# ======================================================

MODULE_MAPPING = {
    "auth": "Authentication",
    "accounts": "Accounts",
    "bookings": "Bookings",
    "payments": "Payments",
    "rooms": "Rooms",
    "customers": "Customers",
    "employees": "Employees",
    "departments": "Departments",
    "drivers": "Drivers",
    "housekeeping": "Housekeeping",
    "reports": "Reports",
}


# ======================================================
# HTTP METHOD ACTIONS
# ======================================================

METHOD_ACTIONS = {
    "POST": "Created",
    "PUT": "Updated",
    "PATCH": "Updated",
    "DELETE": "Deleted",
    "GET": "Viewed",
}


# ======================================================
# CUSTOM API ACTIONS
# ======================================================

CUSTOM_ACTIONS = {
    "login": "Login",
    "logout": "Logout",
    "check-in": "Checked In",
    "check-out": "Checked Out",
    "checkin": "Checked In",
    "checkout": "Checked Out",
    "cancel": "Cancelled",
    "reschedule": "Rescheduled",
    "payment": "Payment Recorded",
    "refund": "Refund Processed",
    "invoice": "Invoice Downloaded",
    "receipt": "Receipt Downloaded",
    "assign": "Assigned",
    "reassign": "Reassigned",
    "start": "Cleaning Started",
    "complete-cleaning": "Cleaning Completed",
    "priority": "Priority Updated",
    "add-note": "Note Added",
    "cleaning": "Updated",
    "change-password": "Password Changed",
    "change-role": "Role Changed",
    "export": "Report Exported",
}


# ======================================================
# SENSITIVE FIELDS
# ======================================================

SENSITIVE_FIELDS = {
    "password",
    "old_password",
    "new_password",
    "confirm_password",
    "password_confirmation",
    "access",
    "refresh",
    "access_token",
    "refresh_token",
    "token",
    "authorization",
    "cookie",
    "sessionid",
    "csrf_token",
    "csrfmiddlewaretoken",
    "secret",
    "secret_key",
    "api_key",
    "private_key",
    "card_number",
    "cvv",
    "pin",
    "otp",
    "id_number",
    "aadhaar",
    "passport_number",
    "email",
    "phone",
    "address",
    "external_reference",
    "notes",
    "remarks",
    "instructions",
    "cleaning_notes",
    "cancellation_reason",
}


# ======================================================
# SAFE MODEL SNAPSHOT FIELDS
# ======================================================

ENTITY_CONFIG = {

    "rooms": {
        "app": "rooms",
        "model": "Room",
        "fields": (
            "room_number",
            "room_type",
            "price",
            "availability",
            "cleaning_status",
        ),
    },

    "bookings": {
        "app": "bookings",
        "model": "Booking",
        "fields": (
            "room_id",
            "customer_id",
            "check_in",
            "check_out",
            "actual_check_in",
            "actual_check_out",
            "total_amount",
            "deposit",
            "status",
        ),
    },

    "payments": {
        "app": "payments",
        "model": "Payment",
        "fields": (
            "booking_id",
            "transaction_reference",
            "transaction_type",
            "payment_method",
            "amount",
            "original_payment_id",
            "is_legacy",
        ),
    },

    "customers": {
        "app": "customers",
        "model": "Customer",
        "fields": (
            "created_at",
        ),
    },

    "employees": {
        "app": "employees",
        "model": "Employee",
        "fields": (
            "department_id",
            "job_title",
            "joining_date",
        ),
    },

    "departments": {
        "app": "departments",
        "model": "Department",
        "fields": (
            "budget",
        ),
    },

    "drivers": {
        "app": "drivers",
        "model": "Driver",
        "fields": (
            "status",
        ),
    },

    "housekeeping": {
        "app": "housekeeping",
        "model": "HousekeepingTask",
        "fields": (
            "task_reference",
            "room_id",
            "booking_id",
            "task_type",
            "priority",
            "status",
            "assigned_to_id",
            "assigned_at",
            "started_at",
            "cleaned_at",
            "completed_at",
            "cancelled_at",
            "due_at",
        ),
    },
}


# ======================================================
# SAFE AUDIT PAYLOAD FIELDS
# ======================================================

SAFE_AUDIT_FIELDS = {
    "id",
    "booking_id",
    "room_id",
    "customer_id",
    "employee_id",
    "department_id",
    "payment_id",
    "task_id",
    "room_number",
    "room_type",
    "price",
    "availability",
    "cleaning_status",
    "check_in",
    "check_out",
    "actual_check_in",
    "actual_check_out",
    "total_amount",
    "deposit",
    "status",
    "amount",
    "payment_method",
    "transaction_type",
    "transaction_reference",
    "original_payment_id",
    "is_legacy",
    "task_reference",
    "task_type",
    "priority",
    "assigned_to_id",
    "assigned_at",
    "started_at",
    "cleaned_at",
    "completed_at",
    "cancelled_at",
    "due_at",
    "created_at",
    "joining_date",
    "job_title",
    "budget",
    "result",
    "role",
    "previous_role",
    "new_role",
    "source",
    "changed_fields",
    "snapshot_scope",
    "related_entity_id",
    "related_entity_type",
}


# ======================================================
# SECURITY AND FINANCIAL ACTIONS
# ======================================================

WARNING_ACTIONS = {
    "Login Failed",
    "Permission Denied",
    "Cancelled",
    "Deleted",
    "Inspection Failed",
    "Refund Processed",
}

CRITICAL_ACTIONS = {
    "Role Changed",
    "Password Changed",
}


# ======================================================
# CONFIGURATION
# ======================================================

WRITE_METHODS = {
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
}

MAX_DESCRIPTION_LENGTH = 1000

MAX_JSON_STRING_LENGTH = 500

MAX_JSON_DEPTH = 5

MAX_JSON_ITEMS = 100