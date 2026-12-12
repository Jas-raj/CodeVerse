from django.db import models


class Driver(models.Model):

    STATUS_CHOICES = [
        ('Available', 'Available'),
        ('Busy', 'Busy'),
        ('Off Duty', 'Off Duty'),
    ]

    name = models.CharField(max_length=100)

    age = models.PositiveIntegerField()

    gender = models.CharField(max_length=20)

    phone = models.CharField(max_length=20)

    car_company = models.CharField(max_length=50)

    car_model = models.CharField(max_length=50)

    vehicle_number = models.CharField(
        max_length=20,
        unique=True
    )

    location = models.CharField(max_length=100)

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default='Available'
    )

    def __str__(self):
        return self.name