# Initial database migration for Hamzeh Counseling Center.
import django.core.validators
import django.db.models.deletion
import django.utils.timezone
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True
    dependencies = [migrations.swappable_dependency(settings.AUTH_USER_MODEL)]
    operations = [
        migrations.CreateModel(
            name="StaffProfile",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("role", models.CharField(choices=[("manager", "مدیر"), ("secretary", "منشی"), ("counselor", "مشاور")], max_length=20)),
                ("phone", models.CharField(blank=True, max_length=20)),
                ("specialty", models.CharField(blank=True, max_length=120)),
                ("active", models.BooleanField(default=True)),
                ("user", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="staff_profile", to=settings.AUTH_USER_MODEL)),
            ],
        ),
        migrations.CreateModel(
            name="Client",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("full_name", models.CharField(max_length=150, verbose_name="نام و نام خانوادگی")),
                ("phone", models.CharField(max_length=20, verbose_name="شماره تماس")),
                ("birth_year", models.PositiveSmallIntegerField(blank=True, null=True, verbose_name="سال تولد")),
                ("notes", models.TextField(blank=True, verbose_name="یادداشت اداری")),
                ("created_at", models.DateTimeField(auto_now_add=True, verbose_name="تاریخ ثبت")),
                ("created_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to=settings.AUTH_USER_MODEL)),
            ],
        ),
        migrations.CreateModel(
            name="Appointment",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("starts_at", models.DateTimeField(verbose_name="زمان شروع")),
                ("duration_minutes", models.PositiveSmallIntegerField(default=50, validators=[django.core.validators.MinValueValidator(15)], verbose_name="مدت جلسه")),
                ("session_type", models.CharField(choices=[("individual", "فردی"), ("couple", "زوج‌درمانی"), ("family", "خانواده"), ("child", "کودک و نوجوان"), ("other", "سایر")], default="individual", max_length=20, verbose_name="نوع جلسه")),
                ("mode", models.CharField(choices=[("in_person", "حضوری"), ("online", "آنلاین")], default="in_person", max_length=20, verbose_name="شیوه برگزاری")),
                ("status", models.CharField(choices=[("pending", "در انتظار تأیید"), ("approved", "تأیید شده"), ("rejected", "رد شده"), ("cancelled", "لغو شده"), ("done", "انجام شده")], default="pending", max_length=20, verbose_name="وضعیت")),
                ("request_note", models.CharField(blank=True, max_length=500, verbose_name="توضیح درخواست")),
                ("decision_note", models.CharField(blank=True, max_length=500, verbose_name="توضیح تصمیم")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("client", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="appointments", to="core.client")),
                ("counselor", models.ForeignKey(limit_choices_to={"role": "counselor"}, on_delete=django.db.models.deletion.PROTECT, to="core.staffprofile")),
                ("decided_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="decided_appointments", to=settings.AUTH_USER_MODEL)),
            ],
            options={"ordering": ["starts_at"]},
        ),
        migrations.CreateModel(
            name="Payment",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("amount", models.PositiveBigIntegerField(validators=[django.core.validators.MinValueValidator(1)], verbose_name="مبلغ (ریال)")),
                ("method", models.CharField(choices=[("cash", "نقدی"), ("card", "کارت‌خوان"), ("transfer", "کارت‌به‌کارت/انتقال"), ("online", "آنلاین")], default="cash", max_length=20, verbose_name="روش پرداخت")),
                ("paid_at", models.DateTimeField(default=django.utils.timezone.now)),
                ("reference", models.CharField(blank=True, max_length=100)),
                ("appointment", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="payments", to="core.appointment")),
                ("client", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="payments", to="core.client")),
                ("recorded_by", models.ForeignKey(null=True, on_delete=django.db.models.deletion.SET_NULL, to=settings.AUTH_USER_MODEL)),
            ],
        ),
        migrations.CreateModel(
            name="CaseNote",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("body", models.TextField(verbose_name="یادداشت محرمانه")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("appointment", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to="core.appointment")),
                ("client", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="case_notes", to="core.client")),
                ("counselor", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to="core.staffprofile")),
            ],
            options={"ordering": ["-created_at"]},
        ),
    ]
