from django.db import models


class Room(models.Model):

    ROOM_TYPES = [
        ('Single', 'Single'),
        ('Double', 'Double'),
        ('Deluxe', 'Deluxe'),
        ('Suite', 'Suite'),
    ]

    AVAILABILITY = [
        ('Available', 'Available'),
        ('Occupied', 'Occupied'),
        ('Maintenance', 'Maintenance'),
    ]

    CLEANING_STATUS = [
        ('Clean', 'Clean'),
        ('Dirty', 'Dirty'),
    ]

    room_number = models.CharField(max_length=10, unique=True)

    room_type = models.CharField(
        max_length=20,
        choices=ROOM_TYPES
    )

    price = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    availability = models.CharField(
        max_length=20,
        choices=AVAILABILITY,
        default='Available'
    )

    cleaning_status = models.CharField(
        max_length=20,
        choices=CLEANING_STATUS,
        default='Clean'
    )

    def __str__(self):
        return self.room_number