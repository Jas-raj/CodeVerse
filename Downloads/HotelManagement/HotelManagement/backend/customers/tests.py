from django.contrib.auth.models import Group, User
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Customer


class CustomerAPITestCase(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="customer-admin",
            password="TestPass123!",
        )
        admin_group = Group.objects.create(name="Administrator")
        self.admin.groups.add(admin_group)
        self.client.force_authenticate(self.admin)

        self.payload = {
            "name": "Test Customer",
            "gender": "Female",
            "email": "customer@example.com",
            "phone": "9876543210",
            "country": "India",
            "address": "Test Address",
            "id_type": "Aadhaar",
            "id_number": "123456789012",
        }
        self.list_url = reverse("customer-list")

    def test_create_list_and_retrieve_customer(self):
        create_response = self.client.post(
            self.list_url,
            self.payload,
            format="json",
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)

        customer_id = create_response.data["id"]
        list_response = self.client.get(self.list_url)
        detail_response = self.client.get(
            reverse("customer-detail", args=[customer_id])
        )

        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(detail_response.status_code, status.HTTP_200_OK)
        self.assertEqual(detail_response.data["name"], "Test Customer")

    def test_update_customer(self):
        customer = Customer.objects.create(**self.payload)

        response = self.client.patch(
            reverse("customer-detail", args=[customer.id]),
            {"phone": "9999999999"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        customer.refresh_from_db()
        self.assertEqual(customer.phone, "9999999999")

    def test_delete_customer(self):
        customer = Customer.objects.create(**self.payload)

        response = self.client.delete(
            reverse("customer-detail", args=[customer.id])
        )

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Customer.objects.filter(id=customer.id).exists())

    def test_required_fields_are_validated(self):
        response = self.client.post(
            self.list_url,
            {"name": "", "phone": ""},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", response.data)
        self.assertIn("phone", response.data)

    def test_unassigned_user_cannot_manage_customers(self):
        user = User.objects.create_user(
            username="unassigned",
            password="TestPass123!",
        )
        self.client.force_authenticate(user)

        response = self.client.post(
            self.list_url,
            self.payload,
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
