from datetime import timedelta

from django.contrib.auth import get_user_model

from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import (
    AccessToken,
    RefreshToken
)

from .base import HotelIntegrationTestCase


User = get_user_model()


class AuthenticationSecurityTests(
    HotelIntegrationTestCase
):

    LOGIN_URL = "/api/auth/login/"
    REFRESH_URL = "/api/auth/refresh/"
    PROFILE_URL = "/api/auth/profile/"

    def setUp(self):

        super().setUp()

        # Use real JWT authentication instead of
        # force_authenticate() for these tests.

        self.client = APIClient()

    # =============================================
    # AUTHENTICATION HELPERS
    # =============================================

    def login(self, username, password):

        return self.client.post(
            self.LOGIN_URL,
            {
                "username": username,
                "password": password
            },
            format="json"
        )

    def authenticate_token(self, token):

        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {token}"
        )

    def get_admin_tokens(self):

        response = self.login(
            "integration_admin",
            "TestAdmin@123"
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)

        return response.data

    # =============================================
    # LOGIN TESTS
    # =============================================

    def test_01_administrator_login(self):

        response = self.get_admin_tokens()

        self.assertTrue(response["access"])
        self.assertTrue(response["refresh"])

    def test_02_receptionist_login(self):

        response = self.login(
            "integration_receptionist",
            "TestReception@123"
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)

    def test_03_housekeeping_login(self):

        response = self.login(
            "integration_housekeeper",
            "TestCleaning@123"
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)

    def test_04_incorrect_password_rejected(self):

        response = self.login(
            "integration_admin",
            "IncorrectPassword"
        )

        self.assertEqual(response.status_code, 401)

        self.assertNotIn("access", response.data)
        self.assertNotIn("refresh", response.data)

    def test_05_nonexistent_user_rejected(self):

        response = self.login(
            "nonexistent_user",
            "RandomPassword"
        )

        self.assertEqual(response.status_code, 401)

        self.assertNotIn("access", response.data)

    def test_06_missing_username_rejected(self):

        response = self.client.post(
            self.LOGIN_URL,
            {
                "password": "TestAdmin@123"
            },
            format="json"
        )

        self.assertEqual(response.status_code, 400)

    def test_07_missing_password_rejected(self):

        response = self.client.post(
            self.LOGIN_URL,
            {
                "username": "integration_admin"
            },
            format="json"
        )

        self.assertEqual(response.status_code, 400)

    def test_08_empty_credentials_rejected(self):

        response = self.login("", "")

        self.assertEqual(response.status_code, 400)

    def test_09_inactive_user_login_rejected(self):

        self.admin.is_active = False

        self.admin.save(
            update_fields=["is_active"]
        )

        response = self.login(
            "integration_admin",
            "TestAdmin@123"
        )

        self.assertEqual(response.status_code, 401)

        self.assertNotIn("access", response.data)

    # =============================================
    # ACCESS TOKEN TESTS
    # =============================================

    def test_10_valid_access_token(self):

        tokens = self.get_admin_tokens()

        self.authenticate_token(
            tokens["access"]
        )

        response = self.client.get(
            self.PROFILE_URL
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        self.assertEqual(
            response.data["username"],
            "integration_admin"
        )

    def test_11_missing_access_token_rejected(self):

        response = self.client.get(
            self.PROFILE_URL
        )

        self.assertEqual(response.status_code, 401)

    def test_12_invalid_access_token_rejected(self):

        self.authenticate_token(
            "invalid.jwt.token"
        )

        response = self.client.get(
            self.PROFILE_URL
        )

        self.assertEqual(response.status_code, 401)

    def test_13_expired_access_token_rejected(self):

        token = AccessToken.for_user(
            self.admin
        )

        token.set_exp(
            lifetime=timedelta(minutes=-10)
        )

        self.authenticate_token(str(token))

        response = self.client.get(
            self.PROFILE_URL
        )

        self.assertEqual(response.status_code, 401)

    def test_14_tampered_access_token_rejected(self):

        tokens = self.get_admin_tokens()

        header, payload, signature = (
            tokens["access"].split(".")
        )

        replacement = (
            "A" if signature[0] != "A" else "B"
        )

        modified_signature = (
            replacement + signature[1:]
        )

        tampered_token = (
            f"{header}.{payload}.{modified_signature}"
        )

        self.authenticate_token(tampered_token)

        response = self.client.get(
            self.PROFILE_URL
        )

        self.assertEqual(response.status_code, 401)

    def test_15_refresh_token_cannot_access_api(self):

        tokens = self.get_admin_tokens()

        self.authenticate_token(
            tokens["refresh"]
        )

        response = self.client.get(
            self.PROFILE_URL
        )

        self.assertEqual(response.status_code, 401)

    def test_16_token_of_deactivated_user_rejected(self):

        tokens = self.get_admin_tokens()

        self.admin.is_active = False

        self.admin.save(
            update_fields=["is_active"]
        )

        self.authenticate_token(
            tokens["access"]
        )

        response = self.client.get(
            self.PROFILE_URL
        )

        self.assertEqual(response.status_code, 401)

    def test_17_token_of_deleted_user_rejected(self):

        user = User.objects.create_user(
            username="temporary_user",
            password="TemporaryPassword123"
        )

        token = str(
            AccessToken.for_user(user)
        )

        user.delete()

        self.authenticate_token(token)

        response = self.client.get(
            self.PROFILE_URL
        )

        self.assertEqual(response.status_code, 401)

    # =============================================
    # REFRESH TOKEN TESTS
    # =============================================

    def test_18_valid_refresh_token(self):

        tokens = self.get_admin_tokens()

        response = self.client.post(
            self.REFRESH_URL,
            {
                "refresh": tokens["refresh"]
            },
            format="json"
        )

        self.assertEqual(
            response.status_code,
            200,
            response.data
        )

        self.assertIn("access", response.data)

        self.authenticate_token(
            response.data["access"]
        )

        profile = self.client.get(
            self.PROFILE_URL
        )

        self.assertEqual(profile.status_code, 200)

    def test_19_invalid_refresh_token_rejected(self):

        response = self.client.post(
            self.REFRESH_URL,
            {
                "refresh": "invalid.refresh.token"
            },
            format="json"
        )

        self.assertEqual(response.status_code, 401)

    def test_20_expired_refresh_token_rejected(self):

        token = RefreshToken.for_user(
            self.admin
        )

        token.set_exp(
            lifetime=timedelta(days=-1)
        )

        response = self.client.post(
            self.REFRESH_URL,
            {
                "refresh": str(token)
            },
            format="json"
        )

        self.assertEqual(response.status_code, 401)

    def test_21_access_token_cannot_refresh(self):

        tokens = self.get_admin_tokens()

        response = self.client.post(
            self.REFRESH_URL,
            {
                "refresh": tokens["access"]
            },
            format="json"
        )

        self.assertEqual(response.status_code, 401)

    def test_22_missing_refresh_token_rejected(self):

        response = self.client.post(
            self.REFRESH_URL,
            {},
            format="json"
        )

        self.assertEqual(response.status_code, 400)

    # =============================================
    # USER PROFILE TESTS
    # =============================================

    def test_23_administrator_profile_role(self):

        tokens = self.get_admin_tokens()

        self.authenticate_token(
            tokens["access"]
        )

        response = self.client.get(
            self.PROFILE_URL
        )

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.data["role"],
            "Administrator"
        )

    def test_24_receptionist_profile_role(self):

        tokens = self.login(
            "integration_receptionist",
            "TestReception@123"
        )

        self.assertEqual(tokens.status_code, 200)

        self.authenticate_token(
            tokens.data["access"]
        )

        response = self.client.get(
            self.PROFILE_URL
        )

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.data["role"],
            "Receptionist"
        )

    def test_25_housekeeping_profile_role(self):

        tokens = self.login(
            "integration_housekeeper",
            "TestCleaning@123"
        )

        self.assertEqual(tokens.status_code, 200)

        self.authenticate_token(
            tokens.data["access"]
        )

        response = self.client.get(
            self.PROFILE_URL
        )

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.data["role"],
            "Housekeeping"
        )

    def test_26_password_not_exposed_in_profile(self):

        tokens = self.get_admin_tokens()

        self.authenticate_token(
            tokens["access"]
        )

        response = self.client.get(
            self.PROFILE_URL
        )

        self.assertEqual(response.status_code, 200)

        self.assertNotIn(
            "password",
            response.data
        )

        self.assertNotIn(
            self.admin.password,
            str(response.data)
        )

        self.assertNotIn(
            "TestAdmin@123",
            str(response.data)
        )