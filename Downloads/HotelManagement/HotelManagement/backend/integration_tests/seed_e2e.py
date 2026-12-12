import os

os.environ.setdefault(
    "DJANGO_SETTINGS_MODULE",
    "config.settings_e2e"
)

import django

django.setup()

from decimal import Decimal
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.db import transaction
from django.utils import timezone

from customers.models import Customer
from rooms.models import Room
from departments.models import Department
from employees.models import Employee


User = get_user_model()


# =============================================
# DATABASE SAFETY CHECK
# =============================================

def verify_test_database():

    database = settings.DATABASES["default"]

    expected_path = (
        Path(settings.BASE_DIR)
        / "db_e2e.sqlite3"
    ).resolve()

    actual_path = Path(
        database["NAME"]
    ).resolve()

    if (
        database["ENGINE"]
        != "django.db.backends.sqlite3"
        or actual_path != expected_path
    ):
        raise RuntimeError(
            "Seeding refused: not the E2E database."
        )


# =============================================
# CREATE USER
# =============================================

def create_test_user(username, role):

    group, _ = Group.objects.get_or_create(
        name=role
    )

    user, _ = User.objects.get_or_create(
        username=username
    )

    user.email = f"{username}@example.com"

    user.is_active = True

    user.is_staff = (
        role == "Administrator"
    )

    user.is_superuser = False

    user.set_password(
        "GrandStayE2E123!"
    )

    user.save()

    user.groups.set([group])

    return user


# =============================================
# SEED DATABASE
# =============================================

@transaction.atomic
def seed_database():

    verify_test_database()

    create_test_user(
        "e2e_admin",
        "Administrator"
    )

    create_test_user(
        "e2e_receptionist",
        "Receptionist"
    )

    create_test_user(
        "e2e_housekeeping",
        "Housekeeping"
    )

    Customer.objects.get_or_create(
        id_number="E2E-PASSPORT-001",

        defaults={
            "name": "E2E Test Guest",
            "gender": "Male",
            "email": "e2eguest@example.com",
            "phone": "9999999999",
            "country": "India",
            "address": "Test Address",
            "id_type": "Passport",
        }
    )

    rooms = [
        ("901", "Deluxe", "3000.00", "Available"),
        ("902", "Double", "2000.00", "Available"),
        ("903", "Single", "1500.00", "Available"),
        ("904", "Suite", "5000.00", "Maintenance"),
    ]

    for number, room_type, price, availability in rooms:

        Room.objects.get_or_create(
            room_number=number,

            defaults={
                "room_type": room_type,
                "price": Decimal(price),
                "availability": availability,
                "cleaning_status": "Clean",
            }
        )

    department, _ = Department.objects.get_or_create(
        name="Housekeeping",

        defaults={
            "budget": Decimal("100000.00"),
            "description": "E2E Test Department",
        }
    )

    Employee.objects.get_or_create(
        email="e2ecleaner@example.com",

        defaults={
            "name": "E2E Cleaning Employee",
            "age": 30,
            "gender": "Male",
            "phone": "8888888888",
            "job_title": "Housekeeping Staff",
            "department": department,
            "salary": Decimal("25000.00"),
            "joining_date": timezone.localdate(),
            "address": "Test Address",
        }
    )

    print("E2E test data created successfully.")


if __name__ == "__main__":

    seed_database()