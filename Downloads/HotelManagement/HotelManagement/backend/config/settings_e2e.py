from .settings import *


# =============================================
# END-TO-END TEST DATABASE
# =============================================

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "db_e2e.sqlite3",
    }
}


# =============================================
# LOCAL TEST SERVER
# =============================================

DEBUG = True

ALLOWED_HOSTS = [
    "localhost",
    "127.0.0.1",
    "testserver",
]

SECRET_KEY = "grandstay-local-e2e-testing-only"


# =============================================
# CORS CONFIGURATION
# =============================================

CORS_ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]


# =============================================
# FASTER TEST PASSWORD HASHING
# =============================================

PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.MD5PasswordHasher",
]


# =============================================
# TEST EMAIL BACKEND
# =============================================

EMAIL_BACKEND = (
    "django.core.mail.backends.locmem.EmailBackend"
)