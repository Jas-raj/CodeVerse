from django.db import models


class Customer(models.Model):

    ID_TYPES = [
        ('Aadhaar', 'Aadhaar'),
        ('Passport', 'Passport'),
        ('Driving License', 'Driving License'),
        ('Other', 'Other'),
    ]

    name = models.CharField(max_length=100)

    gender = models.CharField(max_length=20)

    email = models.EmailField(blank=True)

    phone = models.CharField(max_length=20)

    country = models.CharField(max_length=50)

    address = models.TextField(blank=True)

    id_type = models.CharField(
        max_length=30,
        choices=ID_TYPES
    )

    id_number = models.CharField(max_length=50)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name