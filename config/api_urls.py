from django.urls import path
from core.api import api_token, api_register, ApiLogout, ApiMe, CounselorList, AppointmentListCreate, AppointmentDecision

urlpatterns = [
    path("auth/register/", api_register, name="api_register"),
    path("auth/token/", api_token, name="api_token"),
    path("auth/logout/", ApiLogout.as_view(), name="api_logout"),
    path("me/", ApiMe.as_view(), name="api_me"),
    path("counselors/", CounselorList.as_view(), name="api_counselors"),
    path("appointments/", AppointmentListCreate.as_view(), name="api_appointments"),
    path("appointments/<int:pk>/decision/", AppointmentDecision.as_view(), name="api_appointment_decision"),
]
