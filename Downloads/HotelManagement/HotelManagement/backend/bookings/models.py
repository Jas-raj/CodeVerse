from django.db import models

from customers.models import Customer
from rooms.models import Room


class Booking(models.Model):

    STATUS_CHOICES = [
        ('Reserved', 'Reserved'),
        ('Checked In', 'Checked In'),
        ('Checked Out', 'Checked Out'),
        ('Cancelled', 'Cancelled'),
    ]

    customer = models.ForeignKey(
        Customer,
        on_delete=models.PROTECT,
        related_name='bookings'
    )

    room = models.ForeignKey(
        Room,
        on_delete=models.PROTECT,
        related_name='bookings'
    )

    check_in = models.DateTimeField()

    check_out = models.DateTimeField()

    total_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0
    )

    deposit = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0
    )

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default='Reserved'
    )

    actual_check_in = models.DateTimeField(
        null=True,
        blank=True
    )

    actual_check_out = models.DateTimeField(
        null=True,
        blank=True
    )

    created_at = models.DateTimeField(
        auto_now_add=True
    )

    @property
    def balance(self):
        return self.total_amount - self.deposit

    def __str__(self):
        return (
            f'Booking {self.id} - '
            f'{self.customer.name} - '
            f'Room {self.room.room_number}'
        )