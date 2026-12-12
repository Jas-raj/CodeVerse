from django.contrib import admin

from django.urls import path, include

from core.views import home


urlpatterns = [

    # Django Admin

    path(
        "admin/",
        admin.site.urls
    ),

    # Backend Home

    path(
        "",
        home,
        name="home"
    ),

    # Authentication

    path(
        "api/auth/",
        include("accounts.urls")
    ),

    # Core Dashboard

    path(
        "api/",
        include("core.urls")
    ),

    # Rooms

    path(
        "api/",
        include("rooms.urls")
    ),

    # Customers

    path(
        "api/",
        include("customers.urls")
    ),

    # Departments

    path(
        "api/",
        include("departments.urls")
    ),

    # Employees

    path(
        "api/",
        include("employees.urls")
    ),

    # Drivers

    path(
        "api/",
        include("drivers.urls")
    ),

    # Bookings

    path(
        "api/",
        include("bookings.urls")
    ),

    # Payments

    path(
        "api/",
        include("payments.urls")
    ),

    # Housekeeping

    path(
        "api/",
        include("housekeeping.urls")
    ),

    # Reports and Analytics

    path(
        "api/",
        include("reports.urls")
    ),

    # Audit Log Management

    path(
        "api/",
        include("audit.urls")
    ),
]