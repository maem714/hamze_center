from datetime import timedelta

from django.contrib.auth.models import User
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import Appointment, CaseNote, Client, StaffProfile, Payment, SessionReport


class RoleAccessControlTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.manager = User.objects.create_user("manager_test", password="SafeTestPass!2026")
        cls.manager.is_superuser = True
        cls.manager.is_staff = True
        cls.manager.save()

        cls.secretary = User.objects.create_user("secretary_test", password="SafeTestPass!2026")
        StaffProfile.objects.create(user=cls.secretary, role="secretary")

        cls.counselor_user = User.objects.create_user("counselor_test", password="SafeTestPass!2026")
        cls.counselor = StaffProfile.objects.create(user=cls.counselor_user, role="counselor")
        cls.other_counselor_user = User.objects.create_user("other_counselor_test", password="SafeTestPass!2026")
        cls.other_counselor = StaffProfile.objects.create(user=cls.other_counselor_user, role="counselor")

        cls.client_user = User.objects.create_user("client_test", password="SafeTestPass!2026")
        cls.client_record = Client.objects.create(user=cls.client_user, full_name="مراجع اول", phone="09120000001")
        cls.other_client_user = User.objects.create_user("other_client_test", password="SafeTestPass!2026")
        cls.other_client = Client.objects.create(user=cls.other_client_user, full_name="مراجع دوم", phone="09120000002")

        cls.appointment = Appointment.objects.create(
            client=cls.client_record,
            counselor=cls.counselor,
            starts_at=timezone.now() + timedelta(days=2),
            duration_minutes=50,
            status="approved",
        )
        cls.other_appointment = Appointment.objects.create(
            client=cls.other_client,
            counselor=cls.other_counselor,
            starts_at=timezone.now() + timedelta(days=3),
            duration_minutes=50,
            status="approved",
        )
        CaseNote.objects.create(client=cls.client_record, counselor=cls.counselor, body="یادداشت محرمانه آزمایشی")
        Payment.objects.create(client=cls.client_record, amount=250000, recorded_by=cls.manager)
        SessionReport.objects.create(
            appointment=cls.appointment,
            client=cls.client_record,
            counselor=cls.counselor,
            session_summary="گزارش آزمایشی محرمانه",
        )

    def test_client_can_open_only_own_client_detail(self):
        self.client.force_login(self.client_user)
        own = self.client.get(reverse("client_detail", args=[self.client_record.pk]))
        other = self.client.get(reverse("client_detail", args=[self.other_client.pk]))
        self.assertEqual(own.status_code, 200)
        self.assertEqual(other.status_code, 302)
        self.assertEqual(own.context["notes"].count(), 0)

    def test_counselor_can_open_assigned_client_but_not_unassigned_client(self):
        self.client.force_login(self.counselor_user)
        own = self.client.get(reverse("client_detail", args=[self.client_record.pk]))
        other = self.client.get(reverse("client_detail", args=[self.other_client.pk]))
        self.assertEqual(own.status_code, 200)
        self.assertEqual(own.context["notes"].count(), 1)
        self.assertEqual(other.status_code, 302)

    def test_counselor_cannot_create_client(self):
        self.client.force_login(self.counselor_user)
        response = self.client.get(reverse("client_create"))
        self.assertEqual(response.status_code, 403)

    def test_client_cannot_create_client(self):
        self.client.force_login(self.client_user)
        response = self.client.get(reverse("client_create"))
        self.assertEqual(response.status_code, 403)

    def test_counselor_cannot_open_finance(self):
        self.client.force_login(self.counselor_user)
        response = self.client.get(reverse("payments"))
        self.assertEqual(response.status_code, 302)

    def test_api_client_sees_only_own_appointments(self):
        api = APIClient()
        api.force_authenticate(user=self.client_user)
        response = api.get("/api/appointments/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([x["id"] for x in response.data], [self.appointment.pk])

    def test_api_counselor_sees_only_assigned_appointments(self):
        api = APIClient()
        api.force_authenticate(user=self.counselor_user)
        response = api.get("/api/appointments/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([x["id"] for x in response.data], [self.appointment.pk])

    def test_api_client_cannot_decide_appointment(self):
        api = APIClient()
        api.force_authenticate(user=self.client_user)
        response = api.post(f"/api/appointments/{self.appointment.pk}/decision/", {"decision": "approved"}, format="json")
        self.assertEqual(response.status_code, 403)

    def test_api_login_rejects_account_without_active_role(self):
        orphan = User.objects.create_user("orphan_test", password="SafeTestPass!2026")
        api = APIClient()
        response = api.post("/api/auth/token/", {"username": orphan.username, "password": "SafeTestPass!2026"}, format="json")
        self.assertEqual(response.status_code, 403)

    def test_manager_and_secretary_have_same_finance_access(self):
        for user in (self.manager, self.secretary):
            self.client.force_login(user)
            self.assertEqual(self.client.get(reverse("payments")).status_code, 200)
            self.assertEqual(self.client.get(reverse("financial_report")).status_code, 200)
            self.client.logout()

    def test_secretary_can_open_staff_management_like_manager(self):
        for user in (self.manager, self.secretary):
            self.client.force_login(user)
            self.assertEqual(self.client.get(reverse("staff_create")).status_code, 200)
            self.client.logout()

    def test_counselor_sees_no_financial_rows_in_client_detail(self):
        self.client.force_login(self.counselor_user)
        response = self.client.get(reverse("client_detail", args=[self.client_record.pk]))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.context["payments"].count(), 0)

    def test_client_sees_no_case_notes_or_session_reports(self):
        self.client.force_login(self.client_user)
        response = self.client.get(reverse("client_detail", args=[self.client_record.pk]))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.context["notes"].count(), 0)
        self.assertEqual(response.context["session_reports"].count(), 0)

    def test_client_cannot_submit_invalid_appointment_choices(self):
        self.client.force_login(self.client_user)
        before = Appointment.objects.count()
        response = self.client.post(reverse("client_portal"), {
            "counselor": self.counselor.pk,
            "starts_at": "۱۴۰۵/۱۲/۲۰ ۱۴:۳۰",
            "duration_minutes": "50",
            "session_type": "not-a-session",
            "mode": "in_person",
        })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(Appointment.objects.count(), before)

    def test_client_cannot_open_staff_or_financial_pages(self):
        self.client.force_login(self.client_user)
        self.assertNotEqual(self.client.get(reverse("payments")).status_code, 200)
        self.assertNotEqual(self.client.get(reverse("financial_report")).status_code, 200)
        self.assertNotEqual(self.client.get(reverse("staff_create")).status_code, 200)

    def test_api_unauthenticated_user_cannot_list_appointments(self):
        api = APIClient()
        response = api.get("/api/appointments/")
        self.assertEqual(response.status_code, 401)

    def test_api_inactive_counselor_cannot_use_appointment_api(self):
        self.counselor.active = False
        self.counselor.save(update_fields=["active"])
        api = APIClient()
        api.force_authenticate(user=self.counselor_user)
        response = api.get("/api/appointments/")
        self.assertEqual(response.status_code, 403)

    def test_counselor_sees_only_own_session_reports(self):
        self.client.force_login(self.counselor_user)
        response = self.client.get(reverse("client_detail", args=[self.client_record.pk]))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.context["session_reports"].count(), 1)

    def test_valid_client_appointment_request_is_pending(self):
        self.client.force_login(self.client_user)
        starts = (timezone.now() + timedelta(days=10)).isoformat()
        before = Appointment.objects.count()
        response = self.client.post(reverse("client_portal"), {
            "counselor": self.counselor.pk,
            "starts_at": starts,
            "duration_minutes": "50",
            "session_type": "individual",
            "mode": "in_person",
            "request_note": "درخواست آزمایشی",
        })
        self.assertEqual(response.status_code, 302)
        self.assertEqual(Appointment.objects.count(), before + 1)
        created = Appointment.objects.latest("pk")
        self.assertEqual(created.status, "pending")
        self.assertEqual(created.client_id, self.client_record.pk)
