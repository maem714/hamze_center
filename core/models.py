from django.db import models
from django.contrib.auth.models import User
from django.core.validators import MinValueValidator
from django.utils import timezone

class StaffProfile(models.Model):
    ROLE_CHOICES = [("manager", "مدیر"), ("secretary", "منشی"), ("counselor", "مشاور")]
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="staff_profile")
    role = models.CharField(max_length=20, choices=ROLE_CHOICES)
    phone = models.CharField(max_length=20, blank=True)
    specialty = models.CharField(max_length=120, blank=True)
    active = models.BooleanField(default=True)
    def __str__(self): return f"{self.user.get_full_name() or self.user.username} - {self.get_role_display()}"

class Client(models.Model):
    user = models.OneToOneField(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="client_profile")
    full_name = models.CharField("نام و نام خانوادگی", max_length=150)
    phone = models.CharField("شماره تماس", max_length=20)
    birth_year = models.PositiveSmallIntegerField("سال تولد", null=True, blank=True)
    notes = models.TextField("یادداشت اداری", blank=True)
    created_at = models.DateTimeField("تاریخ ثبت", auto_now_add=True)
    created_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL)
    def __str__(self): return self.full_name

class Appointment(models.Model):
    STATUS = [("pending", "در انتظار تأیید"), ("approved", "تأیید شده"),
              ("rejected", "رد شده"), ("cancelled", "لغو شده"), ("done", "انجام شده")]
    SESSION = [("individual", "فردی"), ("couple", "زوج‌درمانی"), ("family", "خانواده"), ("child", "کودک و نوجوان"), ("other", "سایر")]
    MODE = [("in_person", "حضوری"), ("online", "آنلاین")]
    client = models.ForeignKey(Client, on_delete=models.PROTECT, related_name="appointments")
    counselor = models.ForeignKey(StaffProfile, on_delete=models.PROTECT, limit_choices_to={"role":"counselor"})
    starts_at = models.DateTimeField("زمان شروع")
    duration_minutes = models.PositiveSmallIntegerField("مدت جلسه", default=50, validators=[MinValueValidator(15)])
    session_type = models.CharField("نوع جلسه", max_length=20, choices=SESSION, default="individual")
    mode = models.CharField("شیوه برگزاری", max_length=20, choices=MODE, default="in_person")
    status = models.CharField("وضعیت", max_length=20, choices=STATUS, default="pending")
    request_note = models.CharField("توضیح درخواست", max_length=500, blank=True)
    decision_note = models.CharField("توضیح تصمیم", max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    decided_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="decided_appointments")
    class Meta:
        ordering = ["starts_at"]
    def __str__(self): return f"{self.client} - {self.starts_at:%Y-%m-%d %H:%M}"

class Payment(models.Model):
    METHOD = [("cash", "نقدی"), ("card", "کارت‌خوان"), ("transfer", "کارت‌به‌کارت/انتقال"), ("online", "آنلاین")]
    client = models.ForeignKey(Client, on_delete=models.PROTECT, related_name="payments")
    appointment = models.ForeignKey(Appointment, null=True, blank=True, on_delete=models.SET_NULL, related_name="payments")
    amount = models.PositiveBigIntegerField("مبلغ (ریال)", validators=[MinValueValidator(1)])
    method = models.CharField("روش پرداخت", max_length=20, choices=METHOD, default="cash")
    paid_at = models.DateTimeField(default=timezone.now)
    reference = models.CharField(max_length=100, blank=True)
    recorded_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL)
    def __str__(self): return f"{self.client} - {self.amount}"

class CaseNote(models.Model):
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="case_notes")
    counselor = models.ForeignKey(StaffProfile, on_delete=models.PROTECT)
    appointment = models.ForeignKey(Appointment, null=True, blank=True, on_delete=models.SET_NULL)
    body = models.TextField("یادداشت محرمانه")
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        ordering = ["-created_at"]


class SessionReport(models.Model):
    """گزارش تخصصی محرمانه و ساختاریافته برای یک جلسه انجام‌شده."""
    appointment = models.OneToOneField(Appointment, on_delete=models.CASCADE, related_name="session_report")
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="session_reports")
    counselor = models.ForeignKey(StaffProfile, on_delete=models.PROTECT, related_name="session_reports")
    session_summary = models.TextField("خلاصه جلسه", blank=True)
    interventions = models.TextField("مداخلات و روش‌های به‌کاررفته", blank=True)
    client_response = models.TextField("بازخورد و واکنش مراجع", blank=True)
    homework = models.TextField("تمرین یا پیگیری تا جلسه بعد", blank=True)
    next_session_plan = models.TextField("برنامه جلسه بعد", blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        verbose_name = "گزارش تخصصی جلسه"
        verbose_name_plural = "گزارش‌های تخصصی جلسات"

    def __str__(self):
        return f"گزارش {self.client} - {self.appointment.starts_at:%Y-%m-%d}"
