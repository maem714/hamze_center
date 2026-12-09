from django.contrib import admin
from django import forms
from django.utils import timezone
from .templatetags.jalali import jalali
from .models import StaffProfile, Client, Appointment, Payment, CaseNote, SessionReport
from .jalali_utils import parse_jalali_datetime

@admin.register(StaffProfile)
class StaffProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "role", "phone", "specialty", "active")
    list_filter = ("role", "active")

@admin.register(Client)
class ClientAdmin(admin.ModelAdmin):
    list_display = ("full_name", "phone", "created_at_jalali")
    search_fields = ("full_name", "phone")
    @admin.display(description="تاریخ ثبت", ordering="created_at")
    def created_at_jalali(self, obj): return jalali(obj.created_at, "%Y/%m/%d %H:%M")

class AppointmentAdminForm(forms.ModelForm):
    starts_at = forms.CharField(label="زمان شروع (شمسی)", widget=forms.TextInput(attrs={"placeholder": "۱۴۰۵/۰۹/۱۷ ۱۴:۳۰", "dir": "ltr"}))
    class Meta:
        model = Appointment
        fields = "__all__"
    def clean_starts_at(self):
        value = parse_jalali_datetime(self.cleaned_data["starts_at"])
        if not value: raise forms.ValidationError("تاریخ و ساعت شمسی معتبر وارد کنید؛ نمونه: ۱۴۰۵/۰۹/۱۷ ۱۴:۳۰")
        return value

class PaymentAdminForm(forms.ModelForm):
    paid_at = forms.CharField(label="تاریخ پرداخت (شمسی)", required=False, widget=forms.TextInput(attrs={"placeholder": "۱۴۰۵/۰۹/۱۷ ۱۴:۳۰", "dir": "ltr"}))
    class Meta:
        model = Payment
        fields = "__all__"
    def clean_paid_at(self):
        raw = self.cleaned_data.get("paid_at")
        if not raw: return timezone.now()
        value = parse_jalali_datetime(raw)
        if not value: raise forms.ValidationError("تاریخ و ساعت شمسی معتبر وارد کنید؛ نمونه: ۱۴۰۵/۰۹/۱۷ ۱۴:۳۰")
        return value

@admin.register(Appointment)
class AppointmentAdmin(admin.ModelAdmin):
    form = AppointmentAdminForm
    list_display = ("client", "counselor", "starts_at_jalali", "status")
    list_filter = ("status", "session_type", "mode")
    @admin.display(description="زمان شروع", ordering="starts_at")
    def starts_at_jalali(self, obj): return jalali(obj.starts_at, "%Y/%m/%d %H:%M")

@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    form = PaymentAdminForm
    list_display = ("client", "amount", "method", "paid_at_jalali")
    @admin.display(description="تاریخ پرداخت", ordering="paid_at")
    def paid_at_jalali(self, obj): return jalali(obj.paid_at, "%Y/%m/%d %H:%M")

@admin.register(CaseNote)
class CaseNoteAdmin(admin.ModelAdmin):
    list_display = ("client", "counselor", "created_at_jalali")
    @admin.display(description="تاریخ ثبت", ordering="created_at")
    def created_at_jalali(self, obj): return jalali(obj.created_at, "%Y/%m/%d %H:%M")


@admin.register(SessionReport)
class SessionReportAdmin(admin.ModelAdmin):
    list_display = ("client", "appointment", "counselor", "updated_at")
    list_filter = ("counselor",)
    search_fields = ("client__full_name", "session_summary", "interventions")
    readonly_fields = ("created_at", "updated_at")
