from django.contrib import admin
from django.urls import path
from django.contrib.auth import views as auth_views
from django.urls import include
from core import views
urlpatterns = [
    path("api/", include("config.api_urls")),
    path("admin/", admin.site.urls),
    path("login/", auth_views.LoginView.as_view(template_name="core/login.html"), name="login"),
    path("logout/", auth_views.LogoutView.as_view(), name="logout"),
    path("register/", views.register_client, name="register_client"),
    path("", views.dashboard, name="dashboard"),
    path("portal/", views.client_portal, name="client_portal"),
    path("staff/", views.staff_create, name="staff_create"),
    path("clients/", views.clients, name="clients"),
    path("clients/new/", views.client_create, name="client_create"),
    path("clients/<int:pk>/", views.client_detail, name="client_detail"),
    path("clients/<int:pk>/notes/", views.case_note_create, name="case_note_create"),
    path("clients/<int:pk>/notes/<int:note_pk>/edit/", views.case_note_edit, name="case_note_edit"),
    path("clients/<int:pk>/appointments/<int:appointment_pk>/report/", views.session_report_save, name="session_report_save"),
    path("appointments/", views.appointments, name="appointments"),
    path("appointments/new/", views.appointment_create, name="appointment_create"),
    path("appointments/<int:pk>/decision/<str:decision>/", views.appointment_decision, name="appointment_decision"),
    path("calendar/", views.calendar_view, name="calendar"),
    path("payments/", views.payments, name="payments"),
    path("payments/new/", views.payment_create, name="payment_create"),
    path("reports/financial/", views.financial_report, name="financial_report"),
]
