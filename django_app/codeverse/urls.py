from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.contrib.auth import views as auth_views
from django.urls import include, path

from blog.forms import EmailAuthenticationForm
from blog.views import uploaded_image

urlpatterns = [
    path("admin/", admin.site.urls),
    path("media/images/<str:filename>", uploaded_image, name="uploaded_image"),
    path("login/", auth_views.LoginView.as_view(
        template_name="blog/login.html", authentication_form=EmailAuthenticationForm
    ), name="login"),
    path("logout/", auth_views.LogoutView.as_view(), name="logout"),
    path("password/", auth_views.PasswordChangeView.as_view(
        template_name="blog/form.html", success_url="/profile/"
    ), name="password_change"),
    path("", include("blog.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
