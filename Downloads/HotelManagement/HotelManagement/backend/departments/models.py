from django.db import models


class Department(models.Model):

    name = models.CharField(max_length=100, unique=True)

    budget = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0
    )

    description = models.TextField(blank=True)

    def __str__(self):
        return self.name