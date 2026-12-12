from django.core.management.base import BaseCommand
from django.contrib.auth.models import Group


class Command(BaseCommand):

    help = "Create GrandStay user roles"

    def handle(self, *args, **options):

        roles = [
            "Administrator",
            "Receptionist",
            "Housekeeping",
        ]

        for role in roles:

            group, created = Group.objects.get_or_create(
                name=role
            )

            if created:
                self.stdout.write(
                    self.style.SUCCESS(f"Created: {role}")
                )
            else:
                self.stdout.write(
                    f"Already exists: {role}"
                )

        self.stdout.write(
            self.style.SUCCESS(
                "All roles configured successfully."
            )
        )