from rest_framework.routers import DefaultRouter

from .views import HousekeepingViewSet


router = DefaultRouter()

router.register(
    r"housekeeping",
    HousekeepingViewSet,
    basename="housekeeping"
)

urlpatterns = router.urls