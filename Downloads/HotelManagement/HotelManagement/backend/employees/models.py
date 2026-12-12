from django.db import models
from departments.models import Department


class Employee(models.Model):

    name = models.CharField(max_length=100)

    age = models.PositiveIntegerField()

    gender = models.CharField(max_length=20)

    phone = models.CharField(max_length=20)

    email = models.EmailField(unique=True)

    job_title = models.CharField(max_length=100)

    department = models.ForeignKey(
        Department,
        on_delete=models.PROTECT,
        related_name='employees'
    )

    salary = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    joining_date = models.DateField()

    address = models.TextField(blank=True)

    def __str__(self):
        return self.name