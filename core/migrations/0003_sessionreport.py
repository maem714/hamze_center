# Generated for structured confidential reports on completed appointments.
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0002_client_user"),
    ]

    operations = [
        migrations.CreateModel(
            name="SessionReport",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("session_summary", models.TextField(blank=True, verbose_name="خلاصه جلسه")),
                ("interventions", models.TextField(blank=True, verbose_name="مداخلات و روش‌های به‌کاررفته")),
                ("client_response", models.TextField(blank=True, verbose_name="بازخورد و واکنش مراجع")),
                ("homework", models.TextField(blank=True, verbose_name="تمرین یا پیگیری تا جلسه بعد")),
                ("next_session_plan", models.TextField(blank=True, verbose_name="برنامه جلسه بعد")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("appointment", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="session_report", to="core.appointment")),
                ("client", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="session_reports", to="core.client")),
                ("counselor", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="session_reports", to="core.staffprofile")),
            ],
            options={
                "verbose_name": "گزارش تخصصی جلسه",
                "verbose_name_plural": "گزارش‌های تخصصی جلسات",
                "ordering": ["-updated_at"],
            },
        ),
    ]
